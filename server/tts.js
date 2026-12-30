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
    timeout: 20000,
  },
});

const ASSAMESE_SCRIPT_RE = /[\u0980-\u09FF]/;
const MAX_TEXT_LENGTH = 600;
const MAX_CACHE_ENTRIES = 80;
// v3: native Sivasagar/Jorhat Assamese (Axomiya) using Zephyr + dynamic IPA phonology guide
const CACHE_VERSION = 'v3';
const CACHE_DIR = path.join(os.tmpdir(), `bjvn-tts-cache-${CACHE_VERSION}`);
const GEMINI_MODELS = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'];
const FALLBACK_TTL_MS = 5 * 60 * 1000;

try {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
} catch {
  // Memory cache still works if temp dir cannot be created
}

// Stores { buffer, audioBase64, mimeType, voice, lang, provider, expiresAt? }
const ttsCache = new Map();
const inFlightSyntheses = new Map();
const modelCooldownUntil = new Map();

// Serialize upstream Gemini TTS calls (concurrency = 1) to prevent burst 429 rate-limit errors
let synthesisQueue = Promise.resolve();

function getDiskCachePath(cacheKey) {
  const hash = crypto.createHash('sha256').update(cacheKey).digest('hex').slice(0, 24);
  return path.join(CACHE_DIR, `${hash}.wav`);
}

function normalizeTextForSpeech(text, isAssamese) {
  let out = text
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();

  if (isAssamese) {
    // Ensure authentic Assamese code points (convert Bengali র -> Assamese ৰ)
    out = out.replace(/\u09B0/g, '\u09F0');
    out = out.replace(/\u09AF\u09BC/g, '\u09DF');
  }
  return out;
}

// Generates an exact Upper-Assam (Sivasagar/Jorhat) IPA transcription for ANY Assamese message
// so Gemini TTS pronounces native Axomiya phonology instead of drifting toward Bengali.
async function generateAssameseIpa(normalizedText) {
  if (!process.env.GEMINI_API_KEY) return null;
  try {
    const inter = await audioAi.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: [
        {
          type: 'text',
          text: [
            'Convert this Assamese (Axomiya) sentence into ONE single line of strict standard Upper Assam (Sivasagar/Jorhat) IPA transcription enclosed in forward slashes /.../.',
            'Rules: শ/ষ/স -> velar fricative x (never ʃ), চ/ছ -> alveolar s (never tʃ), জ/ঝ/য -> z (never dʒ), ৰ -> tap r, ৱ -> w, authentic Assamese rounded/centralized vowels (ɔ, ʊ, o, a, i, e, u).',
            'Output ONLY the /.../ IPA string, nothing else.',
            `Sentence: ${normalizedText}`,
          ].join('\n'),
        },
      ],
      store: false,
    });
    const raw = (inter?.output_text || '').trim();
    const match = raw.match(/\/[^/\n]+\//);
    return match ? match[0] : null;
  } catch {
    return null;
  }
}

function buildStylePrompt(isAssamese, assameseIpa) {
  if (isAssamese) {
    const parts = [
      'Native Assamese woman born and raised in Sivasagar, Upper Assam, speaking natural everyday standard Axomiya warmly to school children (NOT reading a formal news script).',
      'Zero Bengali, Bangla, or Hindi accent. Keep the flatter, gentle Upper Assam melody and natural vowel reduction with soft breathing pauses.',
    ];
    if (assameseIpa) {
      parts.push(`Strict Assamese IPA guide: ${assameseIpa}.`);
    }
    parts.push(
      'Notice crisp velar [x] for স/শ/ষ (never [ʃ]), crisp alveolar [s] for চ/ছ (never [tʃ]), soft [z] for জ/য (never [dʒ]), tap [r] for ৰ, [w] for ৱ.'
    );
    return parts.join(' ');
  }

  return 'Speak naturally like a warm, confident human male school announcer in clear Indian English with crisp articulation, natural cadence, soft breathing pauses, and a welcoming tone.';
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
          provider: 'gemini-cache',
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
  if (/per day|daily|16h|\d+h/i.test(msg)) {
    return 30 * 60 * 1000;
  }
  return 60 * 1000;
}

async function synthesizeWithGeminiModel({ model, speechText, isAssamese, assameseIpa, includeLanguageTag }) {
  // Zephyr scored highest (8/10) for authentic native Upper Assam Assamese; Charon is crisp male English
  const voice = isAssamese ? 'Zephyr' : 'Charon';
  const style = buildStylePrompt(isAssamese, assameseIpa);

  const speechConfigEntry = { voice };
  if (includeLanguageTag) {
    speechConfigEntry.language = isAssamese ? 'as-IN' : 'en-IN';
  }

  return audioAi.interactions.create({
    model,
    input: [
      {
        type: 'text',
        text: speechText,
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

async function synthesizeWithGoogleFallback(speechText, isAssamese) {
  const chunks = splitTextForTts(speechText, 175);
  const langCandidates = isAssamese ? ['as', 'bn'] : ['en-IN', 'en'];

  for (const tl of langCandidates) {
    try {
      const mp3Buffers = [];
      for (const chunk of chunks) {
        const url = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(chunk)}`;
        const resp = await fetch(url, {
          headers: { 'User-Agent': 'Mozilla/5.0' },
          signal: AbortSignal.timeout(8000),
        });
        if (!resp.ok) throw new Error(`Fallback TTS HTTP ${resp.status}`);
        const ab = await resp.arrayBuffer();
        const buf = Buffer.from(ab);
        if (buf.length < 200) throw new Error('Fallback TTS returned empty audio');
        mp3Buffers.push(buf);
      }

      const combined = Buffer.concat(mp3Buffers);
      return {
        buffer: combined,
        audioBase64: combined.toString('base64'),
        mimeType: 'audio/mpeg',
        voice: isAssamese ? `backup-${tl}` : 'backup-en',
        lang: isAssamese ? 'as' : 'en',
        provider: `fallback-${tl}`,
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
  const voice = isAssamese ? 'Zephyr' : 'Charon';
  const speechText = normalizeTextForSpeech(rawText, isAssamese);
  const cacheKey = `${CACHE_VERSION}:${lang}:${speechText}`;

  const cached = loadFromCache(cacheKey, lang, voice);
  if (cached) return cached;

  const inflight = inFlightSyntheses.get(cacheKey);
  if (inflight) return inflight;

  const promise = runInSerialQueue(async () => {
    const cachedAfterWait = loadFromCache(cacheKey, lang, voice);
    if (cachedAfterWait) return cachedAfterWait;

    if (process.env.GEMINI_API_KEY) {
      const assameseIpa = isAssamese ? await generateAssameseIpa(speechText) : null;

      for (const model of GEMINI_MODELS) {
        const cooldown = modelCooldownUntil.get(model) || 0;
        if (Date.now() < cooldown) continue;

        try {
          let interaction;
          try {
            interaction = await synthesizeWithGeminiModel({
              model,
              speechText,
              isAssamese,
              assameseIpa,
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
                speechText,
                isAssamese,
                assameseIpa,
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
              provider: model,
            };
            saveGeminiCache(cacheKey, entry);
            return entry;
          }
        } catch (err) {
          const status = extractHttpStatus(err);
          if (status === 429) {
            modelCooldownUntil.set(model, Date.now() + parseCooldownMs(err));
          }
        }
      }
    }

    const fallbackEntry = await synthesizeWithGoogleFallback(speechText, isAssamese);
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
      res.setHeader('X-TTS-Provider', entry.provider || 'gemini');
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
        provider: entry.provider || 'gemini',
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
