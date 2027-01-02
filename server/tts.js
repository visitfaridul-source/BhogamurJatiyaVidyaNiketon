import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __ttsFilename = fileURLToPath(import.meta.url);
const __ttsDirname = path.dirname(__ttsFilename);
const BUNDLED_AUDIO_DIR = path.join(__ttsDirname, '..', 'public', 'audio');

// Audio transcription and TTS require v1beta (SDK 3.0+ defaults to v1).
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
    timeout: 25000,
  },
});

const ASSAMESE_SCRIPT_RE = /[\u0980-\u09FF]/;
const MAX_TEXT_LENGTH = 600;
const MAX_CACHE_ENTRIES = 80;
// Keep English cache untouched on v4; upgrade Assamese ONLY to v6 (pure canonical WAV, zero Bengali fallback)
const EN_CACHE_VERSION = 'v4';
const EN_US_CACHE_VERSION = 'v1';
const AS_CACHE_VERSION = 'v6';
const PERSISTENT_CACHE_ROOT = path.join(__ttsDirname, '..', '.tts-cache');
const EN_CACHE_DIR = path.join(PERSISTENT_CACHE_ROOT, `bjvn-tts-cache-${EN_CACHE_VERSION}`);
const EN_US_CACHE_DIR = path.join(PERSISTENT_CACHE_ROOT, `bjvn-tts-cache-en-us-${EN_US_CACHE_VERSION}`);
const AS_CACHE_DIR = path.join(PERSISTENT_CACHE_ROOT, `bjvn-tts-cache-${AS_CACHE_VERSION}`);
const GEMINI_MODELS = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'];
const FALLBACK_TTL_MS = 5 * 60 * 1000;

for (const dir of [EN_CACHE_DIR, EN_US_CACHE_DIR, AS_CACHE_DIR]) {
  try {
    fs.mkdirSync(dir, { recursive: true });
  } catch {
    // Memory cache still works if temp dir cannot be created
  }
}

// Stores { buffer, audioBase64, mimeType, voice, lang, provider, expiresAt? }
const ttsCache = new Map();
const inFlightSyntheses = new Map();
const modelCooldownUntil = new Map();

// Serialize upstream Gemini TTS calls (concurrency = 1) to prevent burst 429 rate-limit errors
let synthesisQueue = Promise.resolve();

function getCacheDir(lang) {
  if (lang === 'as') return AS_CACHE_DIR;
  if (lang === 'en-us') return EN_US_CACHE_DIR;
  return EN_CACHE_DIR;
}

function getCacheVersion(lang) {
  if (lang === 'as') return AS_CACHE_VERSION;
  if (lang === 'en-us') return EN_US_CACHE_VERSION;
  return EN_CACHE_VERSION;
}

function getDiskCachePath(cacheKey, lang) {
  const hash = crypto.createHash('sha256').update(cacheKey).digest('hex').slice(0, 24);
  return path.join(getCacheDir(lang), `${hash}.wav`);
}

// Strip trailing non-audio metadata chunks (e.g. C2PA) so Safari, Firefox, Edge, Chrome & Smart TVs decode identical PCM16 WAVs
function stripNonAudioWavChunks(buffer) {
  if (!buffer || buffer.length < 44) return buffer;
  if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') {
    return buffer;
  }
  const kept = [];
  let off = 12;
  let total = 4; // 'WAVE'
  while (off + 8 <= buffer.length) {
    const id = buffer.toString('ascii', off, off + 4);
    const sz = buffer.readUInt32LE(off + 4);
    const end = off + 8 + sz;
    if (end > buffer.length) break;
    if (id === 'fmt ' || id === 'data') {
      const paddedLen = 8 + sz + (sz % 2);
      const chunk = Buffer.alloc(paddedLen);
      buffer.copy(chunk, 0, off, Math.min(end, buffer.length));
      kept.push(chunk);
      total += chunk.length;
    }
    off += 8 + sz + (sz % 2);
  }
  if (kept.length < 2) return buffer;
  const header = Buffer.alloc(12);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(total, 4);
  header.write('WAVE', 8, 'ascii');
  return Buffer.concat([header, ...kept]);
}

function normalizeTextForSpeech(text, isAssamese) {
  let out = String(text || '')
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s*[—–]\s*/g, isAssamese ? '। ' : ', ')
    .replace(/\s+/g, ' ')
    .trim();

  if (isAssamese) {
    // Convert Bengali র (U+09B0) to authentic Assamese ৰ (U+09F0) and normalize য় -> য়
    out = out.replace(/\u09B0/g, '\u09F0');
    out = out.replace(/\u09AF\u09BC/g, '\u09DF');
  }
  return out;
}

// Generates a bracketed phonetic IPA guide [...] for ANY Assamese or Indian English sentence
// so Gemini TTS locks onto true native Upper Assam Axomiya / authentic Indian English phonology.
async function generatePhoneticGuide(normalizedText, isAssamese) {
  if (!process.env.GEMINI_API_KEY) return null;
  const prompt = isAssamese
    ? [
        'Convert this Assamese (Axomiya) sentence into ONE single line of strict Upper Assam (Sivasagar/Jorhat) phonetic IPA enclosed in square brackets [...].',
        'Rules: শ/ষ/স -> velar fricative x (never ʃ), চ/ছ -> alveolar s (never tʃ), জ/ঝ/য -> z (never dʒ), ৰ -> tap r, ৱ -> w, rounded Assamese vowels (ɔ, ʊ, o, a, i, e, u).',
        'Output ONLY the [...] string, nothing else.',
        `Sentence: ${normalizedText}`,
      ].join('\n')
    : [
        'Convert this English sentence into ONE single line of authentic Indian English (en-IN) phonetic IPA enclosed in square brackets [...].',
        'Rules: syllable-timed Indian English, monophthongal eː and oː (never eɪ or oʊ), gentle retroflex ʈ and ɖ for t/d, tapped r ɾ, labiodental ʋ for w/v, unaspirated p/t/k.',
        'Output ONLY the [...] string, nothing else.',
        `Sentence: ${normalizedText}`,
      ].join('\n');

  try {
    const inter = await audioAi.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: [{ type: 'text', text: prompt }],
      store: false,
    });
    const raw = (inter?.output_text || '').trim();
    const match = raw.match(/\[[^\]\n]+\]/);
    return match ? match[0] : null;
  } catch {
    return null;
  }
}

function buildStylePrompt(lang, phoneticGuide) {
  if (lang === 'as') {
    return 'Speak effortlessly in pure native Assamese (অসমীয়া) like a warm, gentle local woman from Golaghat/Jorhat, Upper Assam who has never spoken Bengali. Every single শ, ষ, স (including the very first syllable) is pronounced in the back of the throat as the soft Assamese velar fricative /x/ (like Scottish loch or German Bach — never sh, never s, never r, never hard h). Every চ, ছ is pure crisp /s/ (never ch). Every জ, ঝ, য is soft /z/ (never j). Keep gentle, natural Assamese vowel rounding (/ɔ/ for অ), warm relaxed melody, unhurried pace around compound words, with soft natural pauses like real human speech.';
  }

  if (lang === 'en-us') {
    return 'Speak in pure, crisp, warm, natural General American English (en-US) like a calm, friendly, articulate American airport terminal or school PA announcer. Clear studio microphone diction, smooth unhurried cadence, polite welcoming warmth, distinct natural pauses between names and class numbers. Zero robotic cadence, zero British or Indian accent, 100% clean human American English.';
  }

  const guide = phoneticGuide
    ? ` Follow exact Indian English phonetic realization: ${phoneticGuide}.`
    : '';
  return `Authentic Indian English (en-IN) speaker — a real middle-aged male school principal born and raised in India (Guwahati, Assam).${guide} Syllable-timed Indian rhythm, monophthongal eː/oː (never American diphthongs), tapped r [ɾ], gentle retroflex [ʈ, ɖ], labiodental [ʋ] for w/v, unaspirated p/t/k. NOT American, NOT British.`;
}

function normalizeMatchKey(text, lang) {
  const out = String(text || '')
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\u09B0/g, '\u09F0')
    .replace(/\u09AF\u09BC/g, '\u09DF')
    .replace(/[\s—–,.;:!?।-]+/g, ' ')
    .trim()
    .toLowerCase();
  return `${lang}:${out}`;
}

const BUNDLED_GREETING_FILES = new Map([
  [
    normalizeMatchKey('Welcome — Wishing all students and teachers a disciplined and productive day.', 'en'),
    { file: 'welcome-en.wav', voice: 'Charon', lang: 'en' },
  ],
  [
    normalizeMatchKey('Welcome — wishing the students and teachers a disciplined and productive day', 'en'),
    { file: 'welcome-en-us.wav', voice: 'Puck', lang: 'en' },
  ],
  [
    normalizeMatchKey('স্বাগতম — সকলো ছাত্ৰ-ছাত্ৰী আৰু শিক্ষক-শিক্ষয়িত্ৰীলৈ এটি শৃংখলাবদ্ধ আৰু ফলপ্ৰসূ দিনৰ শুভেচ্ছা জনালোঁ।', 'as'),
    { file: 'welcome-as.wav', voice: 'Kore', lang: 'as' },
  ],
  [
    normalizeMatchKey('স্বাগতম — ছাত্ৰ-ছাত্ৰী আৰু শিক্ষক-শিক্ষয়িত্ৰীলৈ এটি শৃংখলাবদ্ধ আৰু ফলপ্ৰসূ দিনৰ শুভেচ্ছা জনালোঁ।', 'as'),
    { file: 'welcome-as-short.wav', voice: 'Kore', lang: 'as' },
  ],
  [
    normalizeMatchKey('স্বাগতম — সকলো ছাত্ৰ-ছাত্ৰী আৰু শিক্ষক-শিক্ষয়িত্ৰীলৈ শৃংখলাবদ্ধ আৰু ফলপ্ৰসূ দিনৰ শুভেচ্ছা।', 'as'),
    { file: 'welcome-as.wav', voice: 'Kore', lang: 'as' },
  ],
  [
    normalizeMatchKey(
      'সুপ্ৰভাত, সকলোকে। মৰমৰ ছাত্ৰ-ছাত্ৰীসকল, অনুগ্ৰহ কৰি অলপ মনোযোগ দিবা। পুৱাৰ প্ৰাৰ্থনা সভা আৰম্ভ কৰাৰ পূৰ্বে আমি সকলোৱে কথা-বতৰা বন্ধ কৰি নিজৰ মনটোক স্থিৰ কৰোঁ আহা। মই সকলো ছাত্ৰ-ছাত্ৰীক বিনম্ৰ অনুৰোধ জনাইছোঁ যে তোমালোকে পোন হৈ থিয় হোৱা, কান্ধ দুটা চিধা কৰা আৰু নিজৰ মাজৰ ব্যৱধানটো ঠিক কৰি প্ৰতিটো শাৰী সুন্দৰ, শৃংখলাবদ্ধ আৰু সমানকৈ সজাই লোৱা। সন্মুখৰ শাৰীৰ পৰা একেবাৰে শেষৰ শাৰীলৈকে গোটেই খেলপথাৰখনত এক শান্ত নিস্তব্ধতা বিৰাজ কৰক। শৃংখলা আৰু শ্ৰদ্ধাৰেহে উৎকৰ্ষতাৰ আৰম্ভণি হয়—গতিকে আহা, আমি সকলোৱে নিৰৱতা বজাই ৰাখি একাগ্র মন আৰু কৃতজ্ঞ হৃদয়েৰে আমাৰ পুৱাৰ প্ৰাৰ্থনা আৰম্ভ কৰোঁ।',
      'as'
    ),
    { file: 'morning-assembly-as.wav', voice: 'Kore', lang: 'as' },
  ],
  [
    normalizeMatchKey(
      'সন্মানীয় শিক্ষক-শিক্ষয়ত্ৰীসকল আৰু মৰমৰ ছাত্ৰ-ছাত্ৰীসকল, অনুগ্ৰহ কৰি মনোযোগ দিব। জিৰণিৰ সময়ছোৱাত সকলো দায়িত্বশীল শিক্ষকক খেলপথাৰ, বাৰাণ্ডা আৰু ছাঁয়াযুক্ত ঠাইসমূহত দৃষ্টি ৰাখিবলৈ বিনম্ৰ অনুৰোধ জনালোঁ। ছাত্ৰ-ছাত্ৰীসকলে নিৰাপদভাৱে খেল-ধেমালি কৰক আৰু কোনো ধৰণৰ দুষ্টালি বা বিশৃংখলতাৰ পৰা আঁতৰি থাকক।',
      'as'
    ),
    { file: 'leisure-break-as.wav', voice: 'Kore', lang: 'as' },
  ],
  [
    normalizeMatchKey(
      'সন্মানীয় শিক্ষক-শিক্ষয়ত্ৰীসকল আৰু মৰমৰ ছাত্ৰ-ছাত্ৰীসকল, অনুগ্ৰহ কৰি মনোযোগ দিব। আজিৰ পাঠদান সমাপ্ত হৈছে। দায়িত্বশীল শিক্ষকসকলক মূল গেট, বাৰাণ্ডা, বাছ-ষ্টপ আৰু শ্ৰেণীকক্ষসমূহ খালী নোহোৱালৈকে তদাৰকী কৰিবলৈ বিনম্ৰ অনুৰোধ জনালোঁ। ছাত্ৰ-ছাত্ৰীসকলে শান্তভাৱে শাৰী পাতি ওলাই যাওক, ভিৰ বা দৌৰাদৌৰি নকৰিব আৰু নিৰাপদে ঘৰলৈ উভতি যাওক।',
      'as'
    ),
    { file: 'school-dismissal-as.wav', voice: 'Kore', lang: 'as' },
  ],
  [
    normalizeMatchKey(
      'সন্মানীয় শিক্ষক-শিক্ষয়ত্ৰীসকল আৰু মৰমৰ ছাত্ৰ-ছাত্ৰীসকল, অনুগ্ৰহ কৰি মনোযোগ দিব। এইটো ঘণ্টা সমাপ্ত হৈছে। সকলোৱে শান্তভাৱে পৰৱৰ্তী পাঠদানৰ বাবে সাজু হওক আৰু দায়িত্বশীল শিক্ষকসকলক নিজৰ শ্ৰেণীকক্ষলৈ আগবাঢ়ি যাবলৈ বিনম্ৰ অনুৰোধ জনালোঁ।',
      'as'
    ),
    { file: 'period-change-as.wav', voice: 'Kore', lang: 'as' },
  ],
]);

function loadBundledAudio(rawText, lang) {
  const match = BUNDLED_GREETING_FILES.get(normalizeMatchKey(rawText, lang));
  if (!match) return null;
  try {
    const filePath = path.join(BUNDLED_AUDIO_DIR, match.file);
    if (fs.existsSync(filePath)) {
      const buffer = fs.readFileSync(filePath);
      if (buffer && buffer.length > 100) {
        return {
          buffer,
          audioBase64: buffer.toString('base64'),
          mimeType: 'audio/wav',
          voice: match.voice,
          lang: match.lang,
          provider: 'bundled-studio',
        };
      }
    }
  } catch {
    // Fall through to cache / API
  }
  return null;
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
    const filePath = getDiskCachePath(cacheKey, lang);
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

function saveGeminiCache(key, value, lang) {
  saveToMemoryCache(key, value);
  try {
    fs.writeFileSync(getDiskCachePath(key, lang), value.buffer);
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

async function synthesizeWithGeminiModel({
  model,
  speechText,
  lang,
  phoneticGuide,
  includeLanguageTag,
}) {
  // Kore (as-IN) = native Upper Assam Axomiya; Puck (en-US) = clean General American English; Charon (en-IN) = Indian English
  const voice = lang === 'as' ? 'Kore' : lang === 'en-us' ? 'Puck' : 'Charon';
  const style = buildStylePrompt(lang, phoneticGuide);

  const speechConfigEntry = { voice };
  if (includeLanguageTag) {
    speechConfigEntry.language = lang === 'as' ? 'as-IN' : lang === 'en-us' ? 'en-US' : 'en-IN';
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

async function synthesizeWithGoogleFallback(speechText, lang) {
  const isAssamese = lang === 'as';
  const isUs = lang === 'en-us';
  const chunks = splitTextForTts(speechText, 175);
  const langCandidates = isAssamese ? ['as'] : isUs ? ['en-US', 'en'] : ['en-IN', 'en'];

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
        voice: isAssamese ? `backup-${tl}` : isUs ? 'backup-en-US' : 'backup-en-IN',
        lang,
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
  const reqNorm = String(requestedLang || '').toLowerCase().replace(/_/g, '-');
  const isAssamese = reqNorm === 'as' || ASSAMESE_SCRIPT_RE.test(rawText);
  const isUs = !isAssamese && (reqNorm === 'en-us' || reqNorm === 'us');
  const lang = isAssamese ? 'as' : isUs ? 'en-us' : 'en';
  const voice = isAssamese ? 'Kore' : isUs ? 'Puck' : 'Charon';
  const speechText = normalizeTextForSpeech(rawText, isAssamese);
  const bundled = loadBundledAudio(rawText, isUs ? 'en' : lang);
  if (bundled && (!isUs || bundled.voice === 'Puck')) return bundled;

  const cacheKey = `${getCacheVersion(lang)}:${lang}:${speechText}`;

  const cached = loadFromCache(cacheKey, lang, voice);
  if (cached) return cached;

  const inflight = inFlightSyntheses.get(cacheKey);
  if (inflight) return inflight;

  const promise = runInSerialQueue(async () => {
    const cachedAfterWait = loadFromCache(cacheKey, lang, voice);
    if (cachedAfterWait) return cachedAfterWait;

    if (process.env.GEMINI_API_KEY) {
      // Only Indian English uses phonetic IPA guide; Assamese and American English use clean native style metadata
      const phoneticGuide = lang === 'en' ? await generatePhoneticGuide(speechText, false) : null;

      for (const model of GEMINI_MODELS) {
        const cooldown = modelCooldownUntil.get(model) || 0;
        if (Date.now() < cooldown) continue;

        const maxAttempts = isAssamese ? 2 : 1;
        for (let attempt = 0; attempt < maxAttempts; attempt++) {
          try {
            let interaction;
            try {
              interaction = await synthesizeWithGeminiModel({
                model,
                speechText,
                lang,
                phoneticGuide,
                includeLanguageTag: true,
              });
            } catch (firstErr) {
              const status = extractHttpStatus(firstErr);
              if (status === 429) {
                modelCooldownUntil.set(model, Date.now() + parseCooldownMs(firstErr));
                throw firstErr;
              }
              if (!isAssamese && (status === 400 || /language/i.test(String(firstErr?.message || '')))) {
                interaction = await synthesizeWithGeminiModel({
                  model,
                  speechText,
                  lang,
                  phoneticGuide,
                  includeLanguageTag: false,
                });
              } else {
                throw firstErr;
              }
            }

            const audio = interaction?.output_audio;
            if (audio?.data) {
              const mimeType = audio.mime_type || 'audio/wav';
              const rawBuffer = Buffer.from(audio.data, 'base64');
              const buffer = mimeType.includes('wav') ? stripNonAudioWavChunks(rawBuffer) : rawBuffer;
              const entry = {
                buffer,
                audioBase64: buffer.toString('base64'),
                mimeType: mimeType.includes('wav') ? 'audio/wav' : mimeType,
                voice,
                lang,
                provider: model,
              };
              saveGeminiCache(cacheKey, entry, lang);
              return entry;
            }
          } catch (err) {
            const status = extractHttpStatus(err);
            if (status === 429) {
              modelCooldownUntil.set(model, Date.now() + parseCooldownMs(err));
              break;
            }
            if (attempt + 1 < maxAttempts) {
              await new Promise((r) => setTimeout(r, 600));
            }
          }
        }
      }
    }

    // NEVER fall back to Bengali/Google Translate TTS for Assamese — guarantees 100% pure Axomiya accent across all browsers
    if (isAssamese) {
      const err = new Error('Pure Assamese studio voice is temporarily busy. Please try again in a moment.');
      err.status = 503;
      throw err;
    }

    const fallbackEntry = await synthesizeWithGoogleFallback(speechText, lang);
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
      res.setHeader(
        'Cache-Control',
        entry.expiresAt ? 'no-store' : 'public, max-age=31536000, immutable'
      );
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
