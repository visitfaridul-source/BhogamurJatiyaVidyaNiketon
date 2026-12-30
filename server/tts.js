import 'dotenv/config';
import { GoogleGenAI } from '@google/genai';

// Audio transcription and TTS require v1beta (SDK 3.0+ defaults to v1).
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ASSAMESE_SCRIPT_RE = /[\u0980-\u09FF]/;
const MAX_TEXT_LENGTH = 600;
const MAX_CACHE_ENTRIES = 60;
const ttsCache = new Map();

function getFromCache(key) {
  const entry = ttsCache.get(key);
  if (!entry) return null;
  // Refresh LRU position
  ttsCache.delete(key);
  ttsCache.set(key, entry);
  return entry;
}

function saveToCache(key, value) {
  if (ttsCache.has(key)) ttsCache.delete(key);
  ttsCache.set(key, value);
  if (ttsCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = ttsCache.keys().next().value;
    if (oldestKey !== undefined) ttsCache.delete(oldestKey);
  }
}

async function synthesizeWithGemini({ text, isAssamese, includeLanguageTag }) {
  const voice = isAssamese ? 'Kore' : 'Charon';
  const style = isAssamese
    ? 'Clear, warm, natural female Assamese school announcer voice with fluent Assamese pronunciation and gentle, respectful pacing'
    : 'Clear, warm, natural male school announcer voice with crisp English pronunciation and calm, confident pacing';

  const speechConfigEntry = { voice };
  if (includeLanguageTag) {
    speechConfigEntry.language = isAssamese ? 'as-IN' : 'en-US';
  }

  return audioAi.interactions.create({
    model: 'gemini-3.8-flash-lite-tts',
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

export function registerTtsRoutes(app) {
  app.post('/api/tts', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(503).json({
          error: 'GEMINI_API_KEY is not configured on the server.',
        });
      }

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
      const isAssamese = requestedLang === 'as' || ASSAMESE_SCRIPT_RE.test(rawText);
      const lang = isAssamese ? 'as' : 'en';
      const voice = isAssamese ? 'Kore' : 'Charon';
      const cacheKey = `${lang}:${rawText}`;

      const cached = getFromCache(cacheKey);
      if (cached) {
        return res.json(cached);
      }

      let interaction;
      try {
        interaction = await synthesizeWithGemini({
          text: rawText,
          isAssamese,
          includeLanguageTag: true,
        });
      } catch (firstErr) {
        // Retry once without explicit BCP-47 tag if Assamese language code is rejected
        const status = extractHttpStatus(firstErr);
        if (isAssamese && (status === 400 || /language/i.test(String(firstErr?.message || '')))) {
          interaction = await synthesizeWithGemini({
            text: rawText,
            isAssamese: true,
            includeLanguageTag: false,
          });
        } else {
          throw firstErr;
        }
      }

      const audio = interaction?.output_audio;
      if (!audio?.data) {
        return res.status(502).json({
          error: 'No audio was returned by the speech service.',
        });
      }

      const payload = {
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
        voice,
        lang,
      };
      saveToCache(cacheKey, payload);
      return res.json(payload);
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
