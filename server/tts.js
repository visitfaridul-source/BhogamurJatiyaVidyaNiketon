import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';

// Audio transcription and TTS require v1beta (SDK 3.0+ defaults to v1).
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
    timeout: 15000,
  },
});

const ASSAMESE_SCRIPT_RE = /[\u0980-\u09FF]/;
const MAX_TEXT_LENGTH = 600;
const MAX_CACHE_ENTRIES = 80;
const CACHE_DIR = path.join(os.tmpdir(), 'bjvn-tts-cache-v1');
const GEMINI_MODELS = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'];
const FALLBACK_TTL_MS = 10 * 60 * 1000;

try {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
} catch {
  // Memory cache still works if temp dir cannot be created
}

// Stores { buffer, audioBase64, mimeType, voice, lang, expiresAt? }
const ttsCache = new Map();
const inFlightSyntheses = new Map();
// Tracks models currently rate-limited (429) so we skip them in 0ms instead of hanging 30s
const modelCooldownUntil = new Map();

// Serialize upstream Gemini TTS calls (concurrency = 1) to prevent burst 429 rate-limit errors
let synthesisQueue = Promise.resolve();

function getDiskCachePath(cacheKey) {
  const hash = crypto.createHash('sha256').update(cacheKey).digest('hex').slice(0, 24);
  return path.join(CACHE_DIR, `${hash}.wav`);
}

function loadFromCache(cacheKey, lang, voice) {
  const mem = ttsCache.get(cacheKey);
  if (mem) {
    if (mem.expiresAt && Date.now() > mem.expiresAt) {
      ttsCache.delete(cacheKey);
    } else {
      ttsCache.delete(cacheKey);
      ttsCache.set(cacheKey, mem);
      return mem;
    }
  }

  try {
    const filePath = getDiskCachePath(cacheKey);
    if (fs.existsSync(filePath)) {
      const buffer = fs.readFileSync(filePath);
      if (buffer && buffer.length > 100) {
        const entry = {
          buffer,
          audioBase64: buffer.toString('base64'),
          mimeType: 'audio/wav',
          voice,
          lang,
        };
        saveToMemoryCache(cacheKey, entry);
        return entry;
      }
    }
  } catch {
    // Ignore disk read error
  }
  return null;
}

function saveToMemoryCache(key, value) {
  if (ttsCache.has(key)) ttsCache.delete(key);
  ttsCache.set(key, value);
  if (ttsCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = ttsCache.keys().next().value;
    if (oldestKey !== undefined) ttsCache.delete(oldestKey);
  }
}

function saveGeminiCache(key, value) {
  saveToMemoryCache(key, value);
  try {
    fs.writeFileSync(getDiskCachePath(key), value.buffer);
  } catch {
    // Ignore disk write error
  }
}

function extractHttpStatus(err) {
  const code = err?.status || err?.statusCode || err?.code;
  if (typeof code === 'number' && code >= 400 && code < 600) return code;
  const msg = String(err?.message || '');
  if (/API_KEY_INVALID|invalid api key/i.test(msg)) return 400;
  if (/PERMISSION_DENIED/i.test(msg)) return 403;
  if (/RESOURCE_EXHAUSTED|quota|429/i.test(msg)) return 429;
  if (/NOT_FOUND/i.test(msg)) return 404;
  return 500;
}

function parseCooldownMs(err) {
  const msg = String(err?.message || '');
  // If daily Free Tier quota is exhausted, cool down for 30 minutes (or retry check later)
  if (/per day|daily|16h|\d+h/i.test(msg)) {
    return 30 * 60 * 1000;
  }
  return 60 * 1000;
}

async function synthesizeWithGeminiModel({ model, text, isAssamese, includeLanguageTag }) {
  const voice = isAssamese ? 'Kore' : 'Charon';
  const style = isAssamese
    ? 'Speak naturally like a warm, caring human female school announcer in Assamese with clear pronunciation, natural breathing pauses, and respectful pacing'
    : 'Speak naturally like a warm, confident human male school announcer in clear Indian English with crisp articulation, natural cadence, and welcoming tone';

  const speechConfigEntry = { voice };
  if (includeLanguageTag) {
    speechConfigEntry.language = isAssamese ? 'as-IN' : 'en-IN';
  }

  return audioAi.interactions.create({
    model,
    input: [
      {
        type: 'text',
        text,
        annotations: [
          {
            type: 'speech_metadata',
            style,
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [speechConfigEntry],
    },
    store: false,
  });
}

function splitTextForTts(text, maxChunk = 175) {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxChunk) return [normalized];

  const parts = normalized.split(/(?<=[।.!?,;—])\s+/);
  const chunks = [];
  let current = '';

  for (const part of parts) {
    if (!part) continue;
    if ((current + ' ' + part).trim().length <= maxChunk) {
      current = (current + ' ' + part).trim();
    } else {
      if (current) chunks.push(current);
      if (part.length <= maxChunk) {
        current = part;
      } else {
        const words = part.split(' ');
        let wBuf = '';
        for (const w of words) {
          if ((wBuf + ' ' + w).trim().length <= maxChunk) {
            wBuf = (wBuf + ' ' + w).trim();
          } else {
            if (wBuf) chunks.push(wBuf);
            wBuf = w;
          }
        }
        current = wBuf;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks.length > 0 ? chunks : [normalized.slice(0, maxChunk)];
}

async function synthesizeWithGoogleFallback(text, isAssamese) {
  const chunks = splitTextForTts(text, 175);
  // Try 'as' (Assamese) first for Assamese text, then 'bn' (closest phonetic script) if unsupported
  const langCandidates = isAssamese ? ['as', 'bn'] : ['en-IN', 'en'];

  for (const tl of langCandidates) {
    try {
      const mp3Buffers = [];
      for (const chunk of chunks) {
        const url = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(chunk)}`;
        const resp = await fetch(url, {
          headers: {
            'User-Agent': 'Mozilla/5.0',
          },
          signal: AbortSignal.timeout(8000),
        });
        if (!resp.ok) {
          throw new Error(`Fallback TTS HTTP ${resp.status}`);
        }
        const ab = await resp.arrayBuffer();
        const buf = Buffer.from(ab);
        if (buf.length < 200) {
          throw new Error('Fallback TTS returned empty audio');
        }
        mp3Buffers.push(buf);
      }

      const combined = Buffer.concat(mp3Buffers);
      return {
        buffer: combined,
        audioBase64: combined.toString('base64'),
        mimeType: 'audio/mpeg',
        voice: isAssamese ? `backup-${tl}` : 'backup-en',
        lang: isAssamese ? 'as' : 'en',
        expiresAt: Date.now() + FALLBACK_TTL_MS,
      };
    } catch {
      // Try next candidate language code
    }
  }

  throw new Error('All speech synthesis providers are temporarily unavailable.');
}

function runInSerialQueue(fn) {
  const next = synthesisQueue.then(fn, fn);
  synthesisQueue = next.catch(() => {});
  return next;
}

async function getOrSynthesizeTts(rawText, requestedLang) {
  const isAssamese = requestedLang === 'as' || ASSAMESE_SCRIPT_RE.test(rawText);
  const lang = isAssamese ? 'as' : 'en';
  const voice = isAssamese ? 'Kore' : 'Charon';
  const cacheKey = `${lang}:${rawText}`;

  const cached = loadFromCache(cacheKey, lang, voice);
  if (cached) return cached;

  const inflight = inFlightSyntheses.get(cacheKey);
  if (inflight) return inflight;

  const promise = runInSerialQueue(async () => {
    const cachedAfterWait = loadFromCache(cacheKey, lang, voice);
    if (cachedAfterWait) return cachedAfterWait;

    // 1. Try flagship Gemini TTS models (skip any currently on 429 cooldown in 0ms)
    if (process.env.GEMINI_API_KEY) {
      for (const model of GEMINI_MODELS) {
        const cooldown = modelCooldownUntil.get(model) || 0;
        if (Date.now() < cooldown) continue;

        try {
          let interaction;
          try {
            interaction = await synthesizeWithGeminiModel({
              model,
              text: rawText,
              isAssamese,
              includeLanguageTag: true,
            });
          } catch (firstErr) {
            const status = extractHttpStatus(firstErr);
            if (status === 429) {
              modelCooldownUntil.set(model, Date.now() + parseCooldownMs(firstErr));
              throw firstErr;
            }
            if (status === 400 || /language/i.test(String(firstErr?.message || ''))) {
              interaction = await synthesizeWithGeminiModel({
                model,
                text: rawText,
                isAssamese,
                includeLanguageTag: false,
              });
            } else {
              throw firstErr;
            }
          }

          const audio = interaction?.output_audio;
          if (audio?.data) {
            const mimeType = audio.mime_type || 'audio/wav';
            const buffer = Buffer.from(audio.data, 'base64');
            const entry = {
              buffer,
              audioBase64: audio.data,
              mimeType,
              voice,
              lang,
            };
            saveGeminiCache(cacheKey, entry);
            return entry;
          }
        } catch (err) {
          const status = extractHttpStatus(err);
          if (status === 429) {
            modelCooldownUntil.set(model, Date.now() + parseCooldownMs(err));
          }
          // Continue cleanly to next model or fallback provider
        }
      }
    }

    // 2. Seamless zero-quota fallback MP3 speech when Gemini TTS models are on cooldown
    const fallbackEntry = await synthesizeWithGoogleFallback(rawText, isAssamese);
    saveToMemoryCache(cacheKey, fallbackEntry);
    return fallbackEntry;
  });

  inFlightSyntheses.set(cacheKey, promise);
  try {
    return await promise;
  } finally {
    inFlightSyntheses.delete(cacheKey);
  }
}

export function registerTtsRoutes(app) {
  app.get('/api/tts/audio', async (req, res) => {
    try {
      const rawText = typeof req.query?.text === 'string' ? req.query.text.trim() : '';
      if (!rawText) {
        return res.status(400).json({ error: 'Text is required.' });
      }
      if (rawText.length > MAX_TEXT_LENGTH) {
        return res.status(400).json({ error: `Text must be ${MAX_TEXT_LENGTH} characters or fewer.` });
      }
      const requestedLang = typeof req.query?.lang === 'string' ? req.query.lang.toLowerCase() : '';
      const entry = await getOrSynthesizeTts(rawText, requestedLang);

      res.setHeader('Content-Type', entry.mimeType);
      res.setHeader('Content-Length', String(entry.buffer.length));
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', entry.expiresAt ? 'public, max-age=300' : 'public, max-age=86400');
      res.setHeader('X-TTS-Voice', entry.voice);
      res.setHeader('X-TTS-Lang', entry.lang);
      return res.status(200).send(entry.buffer);
    } catch (err) {
      const status = extractHttpStatus(err);
      const message =
        err instanceof Error && err.message ? err.message : 'Failed to synthesize announcement speech.';
      return res.status(status).json({ error: message });
    }
  });

  app.post('/api/tts', async (req, res) => {
    try {
      const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      if (!rawText) {
        return res.status(400).json({ error: 'Text is required for speech synthesis.' });
      }
      if (rawText.length > MAX_TEXT_LENGTH) {
        return res.status(400).json({
          error: `Text must be ${MAX_TEXT_LENGTH} characters or fewer.`,
        });
      }

      const requestedLang = typeof req.body?.lang === 'string' ? req.body.lang.toLowerCase() : '';
      const entry = await getOrSynthesizeTts(rawText, requestedLang);

      return res.json({
        audioBase64: entry.audioBase64,
        mimeType: entry.mimeType,
        voice: entry.voice,
        lang: entry.lang,
      });
    } catch (err) {
      const status = extractHttpStatus(err);
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Failed to synthesize announcement speech.';
      return res.status(status).json({ error: message });
    }
  });
}
