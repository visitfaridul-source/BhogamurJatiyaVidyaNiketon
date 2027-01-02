// Bulletproof multi-tier audio engine for TV Mode chimes and human-like Gemini TTS speech.
// Tier 1: Persistent Web Audio API (AudioBufferSourceNode)
// Tier 2: Persistent HTMLAudioElement (Blob URL -> direct /api/tts/audio WAV stream)
// Tier 3: Natural browser speechSynthesis fallback only if the /api/tts endpoint is unreachable

const ASSAMESE_SCRIPT_RE = /[\u0980-\u09FF]/;

// Tiny valid 1-sample silent PCM WAV used to unlock HTMLAudioElement inside user gestures
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';

let sharedCtx: AudioContext | null = null;
let sharedAudioEl: HTMLAudioElement | null = null;
let unlockAudioEl: HTMLAudioElement | null = null;
let sharedAudioUnlocked = false;
let activeSource: AudioBufferSourceNode | null = null;
let activeEndTimer: number | null = null;
let activePlayGen = 0;
let speechSynthActive = false;

export interface CachedAudioEntry {
  wavBytes: ArrayBuffer;
  blobUrl: string;
  streamUrl: string;
  decoded: AudioBuffer | null;
  estimatedDurationMs: number;
  voice?: string;
  lang: 'en' | 'as' | 'en-us';
}

const audioCache = new Map<string, CachedAudioEntry>();
const inFlightRequests = new Map<string, Promise<{ entry: CachedAudioEntry | null; error: string | null }>>();

export function isAssameseScript(text?: string): boolean {
  return !!text && ASSAMESE_SCRIPT_RE.test(text);
}

export function getSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (sharedCtx) return sharedCtx;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    sharedCtx = new AudioCtx();
    return sharedCtx;
  } catch {
    return null;
  }
}

function getSharedAudioElement(): HTMLAudioElement | null {
  if (typeof window === 'undefined') return null;
  if (sharedAudioEl) return sharedAudioEl;
  try {
    const el = new Audio();
    el.preload = 'auto';
    el.volume = 1.0;
    sharedAudioEl = el;
    return el;
  } catch {
    return null;
  }
}

function resumeCtxWithTimeout(ctx: AudioContext, timeoutMs = 250): Promise<boolean> {
  if (ctx.state === 'running') return Promise.resolve(true);
  if (ctx.state === 'closed') return Promise.resolve(false);

  return new Promise((resolve) => {
    let settled = false;
    const done = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(ok);
    };

    const timer = window.setTimeout(() => done(ctx.state === 'running'), timeoutMs);

    try {
      ctx
        .resume()
        .then(() => done(ctx.state === 'running'))
        .catch(() => done(false));
    } catch {
      done(false);
    }
  });
}

function playSilentTick(ctx: AudioContext): void {
  try {
    const buf = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start(0);
  } catch {
    // Ignore tick failure
  }
}

export function unlockTvAudio(): Promise<boolean> {
  const ctx = getSharedAudioContext();
  const el = getSharedAudioElement();

  // Unlock using a dedicated silent audio element so real announcement playback is NEVER muted or paused
  if (!sharedAudioUnlocked && typeof window !== 'undefined') {
    try {
      if (!unlockAudioEl) {
        unlockAudioEl = new Audio();
        unlockAudioEl.preload = 'auto';
        unlockAudioEl.src = SILENT_WAV_DATA_URI;
      }
      unlockAudioEl.muted = true;
      const p = unlockAudioEl.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          try {
            unlockAudioEl?.pause();
          } catch {
            // Ignore
          }
          sharedAudioUnlocked = true;
        }).catch(() => {
          // Will retry on next user gesture
        });
      }
    } catch {
      // Ignore unlock failure
    }
  }
  // Ensure the real playback element is always unmuted and ready
  if (el) {
    el.muted = false;
    el.volume = 1.0;
  }

  if (!ctx) return Promise.resolve(sharedAudioUnlocked);

  if (ctx.state === 'running') {
    playSilentTick(ctx);
    return Promise.resolve(true);
  }

  return resumeCtxWithTimeout(ctx, 400).then((ok) => {
    if (ok) {
      playSilentTick(ctx);
      return true;
    }
    return sharedAudioUnlocked;
  });
}

export function isAudioUnlocked(): boolean {
  return (!!sharedCtx && sharedCtx.state === 'running') || sharedAudioUnlocked;
}

function clearEndTimer(): void {
  if (activeEndTimer !== null) {
    window.clearTimeout(activeEndTimer);
    activeEndTimer = null;
  }
}

export function stopTvAudio(): void {
  activePlayGen += 1;
  clearEndTimer();
  if (activeSource) {
    try {
      activeSource.onended = null;
      activeSource.stop();
      activeSource.disconnect();
    } catch {
      // Already stopped
    }
    activeSource = null;
  }
  if (sharedAudioEl) {
    try {
      sharedAudioEl.onended = null;
      sharedAudioEl.onerror = null;
      sharedAudioEl.onplay = null;
      sharedAudioEl.pause();
      if (sharedAudioEl.readyState >= 1) sharedAudioEl.currentTime = 0;
    } catch {
      // Ignore cleanup errors
    }
  }
  if (speechSynthActive && typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
    speechSynthActive = false;
  }
}

export async function playTvChime(tone: 'announcement' | 'bell' | 'airport' = 'announcement'): Promise<boolean> {
  const ctx = getSharedAudioContext();
  if (!ctx) return false;

  const ready = ctx.state === 'running' ? true : await resumeCtxWithTimeout(ctx, 250);
  if (!ready || ctx.state !== 'running') {
    return false;
  }

  return new Promise((resolve) => {
    try {
      const now = ctx.currentTime;
      const playTone = (
        freq: number,
        offset: number,
        dur: number,
        vol: number,
        type: OscillatorType = 'sine',
        attack = 0.025
      ) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now + offset);
        gain.gain.setValueAtTime(0.0008, now + offset);
        gain.gain.exponentialRampToValueAtTime(vol, now + offset + attack);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + offset + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + dur + 0.04);
      };

      if (tone === 'airport') {
        // Classic warm ascending 4-note international airport terminal PA chime (F4 -> A4 -> C5 -> F5)
        // Each bell blends fundamental sine + soft octave shimmer for authentic terminal resonance
        const notes: [number, number, number][] = [
          [349.23, 0.0, 1.05],  // F4
          [440.0, 0.34, 1.05],  // A4
          [523.25, 0.68, 1.1],  // C5
          [698.46, 1.02, 1.55], // F5 (held resonant top chime)
        ];
        notes.forEach(([freq, offset, dur]) => {
          playTone(freq, offset, dur, 0.16, 'sine', 0.018);
          playTone(freq * 2, offset, dur * 0.7, 0.045, 'triangle', 0.012);
          playTone(freq * 3, offset, dur * 0.35, 0.012, 'sine', 0.01);
        });
        window.setTimeout(() => resolve(true), 2150);
      } else if (tone === 'bell') {
        playTone(659.25, 0, 0.45, 0.16);
        playTone(523.25, 0.34, 0.6, 0.14);
        window.setTimeout(() => resolve(true), 920);
      } else {
        playTone(880, 0, 0.24, 0.15);
        playTone(1174.66, 0.14, 0.34, 0.14);
        window.setTimeout(() => resolve(true), 460);
      }
    } catch {
      resolve(false);
    }
  });
}

function estimateAudioDurationMs(bytes: ArrayBuffer, contentType: string): number {
  try {
    if (contentType.includes('wav') && bytes.byteLength > 44) {
      const view = new DataView(bytes);
      const byteRate = view.getUint32(28, true);
      if (byteRate > 0) {
        // Walk RIFF chunks so extra metadata chunks never skew duration estimates
        let offset = 12;
        let dataBytes = bytes.byteLength - 44;
        while (offset + 8 <= bytes.byteLength) {
          const id =
            String.fromCharCode(view.getUint8(offset)) +
            String.fromCharCode(view.getUint8(offset + 1)) +
            String.fromCharCode(view.getUint8(offset + 2)) +
            String.fromCharCode(view.getUint8(offset + 3));
          const sz = view.getUint32(offset + 4, true);
          if (id === 'data') {
            dataBytes = sz;
            break;
          }
          offset += 8 + sz + (sz % 2);
        }
        return Math.max(1000, Math.round((dataBytes / byteRate) * 1000));
      }
    }
    if (contentType.includes('mpeg') || contentType.includes('mp3')) {
      return Math.min(30000, Math.max(1500, Math.round((bytes.byteLength / 4000) * 1000)));
    }
  } catch {
    // Fallback below
  }
  return 6000;
}

function normalizeAnnouncementMatchKey(text: string, lang: 'en' | 'as' | 'en-us'): string {
  const out = String(text || '')
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\u09B0/g, '\u09F0')
    .replace(/\u09AF\u09BC/g, '\u09DF')
    .replace(/[\s—–,.;:!?।-]+/g, ' ')
    .trim()
    .toLowerCase();
  return `${lang === 'en-us' ? 'en' : lang}:${out}`;
}

const BUNDLED_GREETING_AUDIO = new Map<string, { url: string; voice: string }>([
  [
    normalizeAnnouncementMatchKey(
      'Welcome — Wishing all students and teachers a disciplined and productive day.',
      'en'
    ),
    { url: '/audio/welcome-en.wav', voice: 'Charon' },
  ],
  [
    normalizeAnnouncementMatchKey(
      'Welcome — wishing the students and teachers a disciplined and productive day',
      'en'
    ),
    { url: '/audio/welcome-en-us.wav', voice: 'Puck' },
  ],
  [
    normalizeAnnouncementMatchKey(
      'স্বাগতম — সকলো ছাত্ৰ-ছাত্ৰী আৰু শিক্ষক-শিক্ষয়িত্ৰীলৈ এটি শৃংখলাবদ্ধ আৰু ফলপ্ৰসূ দিনৰ শুভেচ্ছা জনালোঁ।',
      'as'
    ),
    { url: '/audio/welcome-as.wav', voice: 'Kore' },
  ],
  [
    normalizeAnnouncementMatchKey(
      'স্বাগতম — ছাত্ৰ-ছাত্ৰী আৰু শিক্ষক-শিক্ষয়িত্ৰীলৈ এটি শৃংখলাবদ্ধ আৰু ফলপ্ৰসূ দিনৰ শুভেচ্ছা জনালোঁ।',
      'as'
    ),
    { url: '/audio/welcome-as-short.wav', voice: 'Kore' },
  ],
  [
    normalizeAnnouncementMatchKey(
      'স্বাগতম — সকলো ছাত্ৰ-ছাত্ৰী আৰু শিক্ষক-শিক্ষয়িত্ৰীলৈ শৃংখলাবদ্ধ আৰু ফলপ্ৰসূ দিনৰ শুভেচ্ছা।',
      'as'
    ),
    { url: '/audio/welcome-as.wav', voice: 'Kore' },
  ],
  [
    normalizeAnnouncementMatchKey(
      'সুপ্ৰভাত, সকলোকে। মৰমৰ ছাত্ৰ-ছাত্ৰীসকল, অনুগ্ৰহ কৰি অলপ মনোযোগ দিবা। পুৱাৰ প্ৰাৰ্থনা সভা আৰম্ভ কৰাৰ পূৰ্বে আমি সকলোৱে কথা-বতৰা বন্ধ কৰি নিজৰ মনটোক স্থিৰ কৰোঁ আহা। মই সকলো ছাত্ৰ-ছাত্ৰীক বিনম্ৰ অনুৰোধ জনাইছোঁ যে তোমালোকে পোন হৈ থিয় হোৱা, কান্ধ দুটা চিধা কৰা আৰু নিজৰ মাজৰ ব্যৱধানটো ঠিক কৰি প্ৰতিটো শাৰী সুন্দৰ, শৃংখলাবদ্ধ আৰু সমানকৈ সজাই লোৱা। সন্মুখৰ শাৰীৰ পৰা একেবাৰে শেষৰ শাৰীলৈকে গোটেই খেলপথাৰখনত এক শান্ত নিস্তব্ধতা বিৰাজ কৰক। শৃংখলা আৰু শ্ৰদ্ধাৰেহে উৎকৰ্ষতাৰ আৰম্ভণি হয়—গতিকে আহা, আমি সকলোৱে নিৰৱতা বজাই ৰাখি একাগ্র মন আৰু কৃতজ্ঞ হৃদয়েৰে আমাৰ পুৱাৰ প্ৰাৰ্থনা আৰম্ভ কৰোঁ।',
      'as'
    ),
    { url: '/audio/morning-assembly-as.wav', voice: 'Kore' },
  ],
  [
    normalizeAnnouncementMatchKey(
      'সন্মানীয় শিক্ষক-শিক্ষয়ত্ৰীসকল আৰু মৰমৰ ছাত্ৰ-ছাত্ৰীসকল, অনুগ্ৰহ কৰি মনোযোগ দিব। জিৰণিৰ সময়ছোৱাত সকলো দায়িত্বশীল শিক্ষকক খেলপথাৰ, বাৰাণ্ডা আৰু ছাঁয়াযুক্ত ঠাইসমূহত দৃষ্টি ৰাখিবলৈ বিনম্ৰ অনুৰোধ জনালোঁ। ছাত্ৰ-ছাত্ৰীসকলে নিৰাপদভাৱে খেল-ধেমালি কৰক আৰু কোনো ধৰণৰ দুষ্টালি বা বিশৃংখলতাৰ পৰা আঁতৰি থাকক।',
      'as'
    ),
    { url: '/audio/leisure-break-as.wav', voice: 'Kore' },
  ],
  [
    normalizeAnnouncementMatchKey(
      'সন্মানীয় শিক্ষক-শিক্ষয়ত্ৰীসকল আৰু মৰমৰ ছাত্ৰ-ছাত্ৰীসকল, অনুগ্ৰহ কৰি মনোযোগ দিব। আজিৰ পাঠদান সমাপ্ত হৈছে। দায়িত্বশীল শিক্ষকসকলক মূল গেট, বাৰাণ্ডা, বাছ-ষ্টপ আৰু শ্ৰেণীকক্ষসমূহ খালী নোহোৱালৈকে তদাৰকী কৰিবলৈ বিনম্ৰ অনুৰোধ জনালোঁ। ছাত্ৰ-ছাত্ৰীসকলে শান্তভাৱে শাৰী পাতি ওলাই যাওক, ভিৰ বা দৌৰাদৌৰি নকৰিব আৰু নিৰাপদে ঘৰলৈ উভতি যাওক।',
      'as'
    ),
    { url: '/audio/school-dismissal-as.wav', voice: 'Kore' },
  ],
  [
    normalizeAnnouncementMatchKey(
      'সন্মানীয় শিক্ষক-শিক্ষয়ত্ৰীসকল আৰু মৰমৰ ছাত্ৰ-ছাত্ৰীসকল, অনুগ্ৰহ কৰি মনোযোগ দিব। এইটো ঘণ্টা সমাপ্ত হৈছে। সকলোৱে শান্তভাৱে পৰৱৰ্তী পাঠদানৰ বাবে সাজু হওক আৰু দায়িত্বশীল শিক্ষকসকলক নিজৰ শ্ৰেণীকক্ষলৈ আগবাঢ়ি যাবলৈ বিনম্ৰ অনুৰোধ জনালোঁ।',
      'as'
    ),
    { url: '/audio/period-change-as.wav', voice: 'Kore' },
  ],
]);

export function buildTtsStreamUrl(text: string, lang: 'en' | 'as' | 'en-us'): string {
  const bundled = BUNDLED_GREETING_AUDIO.get(normalizeAnnouncementMatchKey(text, lang));
  if (bundled && (lang !== 'en-us' || bundled.voice === 'Puck')) return bundled.url;
  const params = new URLSearchParams({
    text: text.normalize('NFC').trim(),
    lang,
    v: lang === 'as' ? '6' : lang === 'en-us' ? '1' : '4',
  });
  return `/api/tts/audio?${params.toString()}`;
}

export async function prefetchAnnouncementTts(
  text: string,
  lang?: 'en' | 'as' | 'en-us',
  options?: { timeoutMs?: number; skipRetry?: boolean }
): Promise<{ entry: CachedAudioEntry | null; error: string | null }> {
  const clean = text.trim();
  if (!clean) return { entry: null, error: null };

  const resolvedLang: 'en' | 'as' | 'en-us' = lang || (isAssameseScript(clean) ? 'as' : 'en');
  const bundledMatch = BUNDLED_GREETING_AUDIO.get(normalizeAnnouncementMatchKey(clean, resolvedLang));
  const bundled = bundledMatch && (resolvedLang !== 'en-us' || bundledMatch.voice === 'Puck') ? bundledMatch : undefined;
  const cacheKey = bundled ? `bundled:${bundled.url}` : `${resolvedLang}:${clean}`;

  const existing = audioCache.get(cacheKey);
  if (existing) return { entry: existing, error: null };

  const inflight = inFlightRequests.get(cacheKey);
  if (inflight) return inflight;

  const streamUrl = bundled ? bundled.url : buildTtsStreamUrl(clean, resolvedLang);
  const fetchTimeoutMs = options?.timeoutMs || 16000;

  const promise = (async (): Promise<{ entry: CachedAudioEntry | null; error: string | null }> => {
    try {
      const fetchAudioUrl = async (url: string) => {
        const controller = new AbortController();
        const timeoutId = window.setTimeout(() => controller.abort(), fetchTimeoutMs);
        try {
          const isImmutable = url.includes('/api/tts/audio') && url.includes('v=');
          const res = await fetch(url, {
            method: 'GET',
            cache: isImmutable ? 'force-cache' : 'default',
            signal: controller.signal,
          });
          if (!res.ok) return { ok: false as const, res, htmlFallback: false };
          const ct = (res.headers.get('content-type') || '').toLowerCase();
          if (ct.includes('text/html')) {
            return { ok: false as const, res, htmlFallback: true };
          }
          if (!ct.includes('audio') && !url.endsWith('.wav')) {
            return { ok: false as const, res, htmlFallback: false };
          }
          const bytes = await res.arrayBuffer();
          if (!bytes || bytes.byteLength < 100) {
            return { ok: false as const, res, htmlFallback: false };
          }
          return {
            ok: true as const,
            bytes,
            contentType: ct.includes('audio') ? ct : 'audio/wav',
            voice: res.headers.get('x-tts-voice') || bundled?.voice || undefined,
          };
        } finally {
          window.clearTimeout(timeoutId);
        }
      };

      // Try exact bundled studio WAV first (identical across AI Studio, Shared URL, and every browser)
      let result = await fetchAudioUrl(streamUrl);
      let resolvedUrl = streamUrl;

      // Retry transient failures so pure studio audio always wins over falling back
      if (!result.ok && !bundled && !result.htmlFallback && !options?.skipRetry) {
        await new Promise((r) => window.setTimeout(r, 450));
        result = await fetchAudioUrl(streamUrl);
      }

      // Only fall back to dynamic /api/tts/audio if the bundled file itself failed to load
      if (!result.ok && bundled) {
        const apiUrl = `/api/tts/audio?${new URLSearchParams({
          text: clean.normalize('NFC'),
          lang: resolvedLang,
          v: resolvedLang === 'as' ? '6' : resolvedLang === 'en-us' ? '1' : '4',
        }).toString()}`;
        result = await fetchAudioUrl(apiUrl);
        resolvedUrl = apiUrl;
      }

      if (!result.ok) {
        if (result.htmlFallback) {
          return {
            entry: null,
            error: 'TTS backend server is not active on this host. Use the live server URL or default greeting.',
          };
        }
        const errJson = await result.res.json().catch(() => ({}));
        return {
          entry: null,
          error: typeof errJson?.error === 'string' ? errJson.error : 'Speech unavailable',
        };
      }

      const blob = new Blob([result.bytes], { type: result.contentType });
      const blobUrl = URL.createObjectURL(blob);

      const entry: CachedAudioEntry = {
        wavBytes: result.bytes,
        blobUrl,
        streamUrl: resolvedUrl,
        decoded: null,
        estimatedDurationMs: estimateAudioDurationMs(result.bytes, result.contentType),
        voice: result.voice,
        lang: resolvedLang,
      };
      audioCache.set(cacheKey, entry);
      return { entry, error: null };
    } catch {
      return { entry: null, error: 'Unable to reach speech service' };
    } finally {
      inFlightRequests.delete(cacheKey);
    }
  })();

  inFlightRequests.set(cacheKey, promise);
  return promise;
}

async function tryHtmlAudioPlay(
  url: string,
  estimatedDurationMs: number,
  callbacks: {
    onStart?: () => void;
    onEnd?: () => void;
    isCancelled?: () => boolean;
  },
  finish: () => void,
  gen: number
): Promise<'played' | 'blocked' | 'error'> {
  const el = getSharedAudioElement();
  if (!el) return 'error';
  try {
    if (callbacks.isCancelled?.() || gen !== activePlayGen) return 'error';
    el.muted = false;
    el.volume = 1.0;
    el.defaultPlaybackRate = 1.0;
    el.playbackRate = 1.0;
    el.src = url;
    try {
      // Safari/iOS throws InvalidStateError if currentTime is written before metadata loads
      if (el.readyState >= 1) el.currentTime = 0;
    } catch {
      // Safe to ignore on fresh src assignment
    }

    el.onplay = () => {
      if (gen !== activePlayGen) return;
      sharedAudioUnlocked = true;
      callbacks.onStart?.();
      clearEndTimer();
      const realDurationMs =
        Number.isFinite(el.duration) && el.duration > 0
          ? Math.round(el.duration * 1000)
          : estimatedDurationMs;
      activeEndTimer = window.setTimeout(() => {
        if (gen === activePlayGen) finish();
      }, realDurationMs + 1400);
    };
    el.onended = () => {
      if (gen === activePlayGen) finish();
    };
    el.onerror = () => {
      if (gen === activePlayGen) finish();
    };

    await el.play();
    sharedAudioUnlocked = true;
    return 'played';
  } catch (err) {
    if (gen !== activePlayGen) return 'error';
    clearEndTimer();
    const name = (err as { name?: string })?.name;
    if (name === 'NotAllowedError') return 'blocked';
    return 'error';
  }
}

export function playBrowserSpeechFallback(
  text: string,
  lang: 'en' | 'as' | 'en-us',
  callbacks: {
    onStart?: () => void;
    onEnd?: () => void;
    isCancelled?: () => boolean;
  }
): Promise<'played' | 'blocked' | 'error'> {
  // NEVER use browser speechSynthesis for Assamese — every browser substitutes Bengali/Hindi/robotic voices
  if (lang === 'as') {
    return Promise.resolve('error');
  }
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return Promise.resolve('error');
  }
  if (callbacks.isCancelled?.()) return Promise.resolve('error');

  return new Promise((resolve) => {
    try {
      const synth = window.speechSynthesis;
      synth.cancel();
      const utter = new SpeechSynthesisUtterance(text.trim());
      const voices = synth.getVoices();

      if (lang === 'en-us') {
        utter.lang = 'en-US';
        const usVoices = voices.filter((v) => /en[-_]?us/i.test(v.lang));
        const match =
          usVoices.find((v) => /google us english/i.test(v.name)) ||
          usVoices.find((v) => /aria|jenny|ava|andrew|guy|allison|samantha|nicky|aaron|alex|enhanced|premium|natural/i.test(v.name)) ||
          usVoices.find((v) => /zira|david|mark/i.test(v.name)) ||
          usVoices[0] ||
          voices.find((v) => /en/i.test(v.lang));
        if (match) {
          utter.voice = match;
          utter.lang = match.lang || 'en-US';
        }
        utter.rate = 0.93;
        utter.pitch = 1.0;
      } else {
        utter.lang = 'en-IN';
        const match =
          voices.find((v) => /en[-_]?in/i.test(v.lang) && /male|prabhat|rishi|google/i.test(v.name)) ||
          voices.find((v) => /en[-_]?in/i.test(v.lang)) ||
          voices.find((v) => /en[-_]?(us|gb)/i.test(v.lang) && /male|daniel|david|alex|google/i.test(v.name)) ||
          voices.find((v) => /en/i.test(v.lang));
        if (match) {
          utter.voice = match;
          utter.lang = match.lang;
        }
        utter.rate = 0.96;
        utter.pitch = 0.96;
      }

      let started = false;
      utter.onstart = () => {
        started = true;
        speechSynthActive = true;
        callbacks.onStart?.();
        resolve('played');
      };
      utter.onend = () => {
        speechSynthActive = false;
        callbacks.onEnd?.();
      };
      utter.onerror = (ev) => {
        speechSynthActive = false;
        callbacks.onEnd?.();
        if (!started) {
          resolve(ev.error === 'not-allowed' ? 'blocked' : 'error');
        }
      };

      synth.speak(utter);

      window.setTimeout(() => {
        if (!started) resolve('blocked');
      }, 900);
    } catch {
      resolve('error');
    }
  });
}

export async function playCachedTts(
  entry: CachedAudioEntry,
  callbacks: {
    onStart?: () => void;
    onEnd?: () => void;
    isCancelled?: () => boolean;
  }
): Promise<'played' | 'blocked' | 'error'> {
  if (callbacks.isCancelled?.()) return 'error';

  let ended = false;
  const finish = () => {
    if (ended) return;
    ended = true;
    clearEndTimer();
    callbacks.onEnd?.();
  };

  // Tier 1: persistent Web Audio API (AudioBufferSourceNode)
  const ctx = getSharedAudioContext();
  if (ctx) {
    const ready = ctx.state === 'running' ? true : await resumeCtxWithTimeout(ctx, 250);
    if (callbacks.isCancelled?.()) return 'error';

    if (ready && ctx.state === 'running') {
      try {
        if (!entry.decoded) {
          // Clone buffer because decodeAudioData detaches the passed ArrayBuffer
          entry.decoded = await ctx.decodeAudioData(entry.wavBytes.slice(0));
        }
        if (callbacks.isCancelled?.()) return 'error';

        stopTvAudio();
        const myGen = activePlayGen;
        const source = ctx.createBufferSource();
        source.buffer = entry.decoded;
        source.playbackRate.value = 1.0;
        source.connect(ctx.destination);
        activeSource = source;

        const durationMs = Math.max(800, Math.round(entry.decoded.duration * 1000));
        activeEndTimer = window.setTimeout(() => {
          if (activePlayGen === myGen) {
            if (activeSource === source) activeSource = null;
            finish();
          }
        }, durationMs + 700);

        source.onended = () => {
          if (activePlayGen === myGen) {
            if (activeSource === source) activeSource = null;
            finish();
          }
        };

        callbacks.onStart?.();
        source.start(0);
        return 'played';
      } catch {
        // Fall through to Tier 2 HTMLAudioElement
      }
    }
  }

  // Tier 2A: persistent HTMLAudioElement via Blob URL
  stopTvAudio();
  const htmlGen = activePlayGen;
  const blobResult = await tryHtmlAudioPlay(
    entry.blobUrl,
    entry.estimatedDurationMs,
    callbacks,
    finish,
    htmlGen
  );
  if (blobResult === 'played' || blobResult === 'blocked') return blobResult;

  // Tier 2B: persistent HTMLAudioElement via direct binary WAV endpoint URL
  if (callbacks.isCancelled?.()) return 'error';
  return tryHtmlAudioPlay(
    entry.streamUrl,
    entry.estimatedDurationMs,
    callbacks,
    finish,
    htmlGen
  );
}

export async function previewAnnouncementVoice(
  text: string,
  lang?: 'en' | 'as'
): Promise<{ status: 'played' | 'blocked' | 'error'; error: string | null; usedFallback?: boolean }> {
  const clean = text.trim();
  if (!clean) return { status: 'error', error: 'Text is empty' };

  const resolvedLang: 'en' | 'as' = lang || (isAssameseScript(clean) ? 'as' : 'en');

  // Synchronously unlock both Web Audio & HTMLAudio inside the click handler
  const unlockPromise = unlockTvAudio();
  const { entry, error } = await prefetchAnnouncementTts(clean, resolvedLang);
  await unlockPromise;

  if (entry) {
    await playTvChime('announcement');
    const status = await playCachedTts(entry, {});
    if (status === 'played' || status === 'blocked') {
      return { status, error: status === 'blocked' ? 'Browser blocked audio — click again.' : null };
    }
  }

  // Never substitute browser speechSynthesis for Assamese (guarantees pure studio Axomiya voice on every browser)
  if (resolvedLang === 'as') {
    return {
      status: 'error',
      error: error || 'Pure Assamese studio voice is temporarily busy. Please tap Test again.',
    };
  }

  // Fallback to browser speechSynthesis only for English if /api/tts fails
  const fallbackStatus = await playBrowserSpeechFallback(clean, resolvedLang, {});
  if (fallbackStatus === 'played') {
    return { status: 'played', error: null, usedFallback: true };
  }
  return { status: fallbackStatus, error: error || 'Unable to play voice' };
}

export interface ProxyCalloutEntry {
  teacherName: string;
  className: string;
  section?: string;
  subject?: string;
}

function formatClassForPa(className: string, section?: string): string {
  const cleanClass = String(className || '')
    .replace(/\bXI\b/g, '11')
    .replace(/\bXII\b/g, '12')
    .replace(/\bIX\b/g, '9')
    .replace(/\bVIII\b/g, '8')
    .replace(/\bVII\b/g, '7')
    .replace(/\bVI\b/g, '6')
    .replace(/\bIV\b/g, '4')
    .replace(/\bV\b/g, '5')
    .replace(/\bIII\b/g, '3')
    .replace(/\bII\b/g, '2')
    .replace(/\bI\b/g, '1')
    .trim();
  const label = /^class\b/i.test(cleanClass) || /^(nursery|lkg|ukg|kg)/i.test(cleanClass)
    ? cleanClass
    : `Class ${cleanClass}`;
  const sec = String(section || '').trim();
  return sec ? `${label}, Section ${sec}` : label;
}

function formatPeriodLabelForPa(periodLabel?: string): string {
  const raw = String(periodLabel || '').trim();
  if (!raw) return 'next';
  return raw.replace(/\s*period$/i, '').trim();
}

export function buildProxyPeriodAnnouncementText(
  periodLabel: string | undefined,
  proxyEntries: ProxyCalloutEntry[]
): string {
  const p = formatPeriodLabelForPa(periodLabel);
  const intro = `Attention please. The ${p} period is now beginning.`;

  const valid = (proxyEntries || []).filter(
    (e) => e && e.teacherName && e.teacherName.trim() && e.className && e.className.trim()
  );

  if (valid.length === 0) {
    return `${intro} All teachers, please proceed to your scheduled classes. Thank you.`;
  }

  if (valid.length === 1) {
    const entry = valid[0];
    const cls = formatClassForPa(entry.className, entry.section);
    const subj = entry.subject && entry.subject.trim() ? ` for ${entry.subject.trim()}` : '';
    return `${intro} ${entry.teacherName.trim()}, please proceed to ${cls}${subj} for your proxy class. Thank you.`;
  }

  const lines = valid.slice(0, 6).map((entry) => {
    const cls = formatClassForPa(entry.className, entry.section);
    const subj = entry.subject && entry.subject.trim() ? ` (${entry.subject.trim()})` : '';
    return `${entry.teacherName.trim()}, please proceed to ${cls}${subj}.`;
  });
  return `${intro} Proxy assignments: ${lines.join(' ')} Thank you for your cooperation.`;
}

export async function playAirportProxyAnnouncement(
  text: string,
  callbacks: {
    chime?: 'airport' | 'bell' | 'announcement';
    lang?: 'en-us' | 'en';
    onChimeStart?: () => void;
    onStart?: () => void;
    onEnd?: () => void;
    isCancelled?: () => boolean;
  }
): Promise<'played' | 'blocked' | 'error'> {
  const clean = text.trim();
  if (!clean) return 'error';
  if (callbacks.isCancelled?.()) return 'error';

  const chimeTone = callbacks.chime || 'airport';
  const targetLang = callbacks.lang || 'en-us';

  const unlockPromise = unlockTvAudio();
  // Kick off studio TTS fetch in parallel with the chime
  const ttsPromise = prefetchAnnouncementTts(clean, targetLang, { timeoutMs: 8000, skipRetry: true });
  await unlockPromise;
  if (callbacks.isCancelled?.()) return 'error';

  callbacks.onChimeStart?.();
  const chimePlayed = await playTvChime(chimeTone);
  if (callbacks.isCancelled?.()) return 'error';

  // Prefer studio Gemini WAV when live backend is active
  const { entry } = await ttsPromise;
  if (callbacks.isCancelled?.()) return 'error';

  if (entry) {
    const status = await playCachedTts(entry, {
      isCancelled: callbacks.isCancelled,
      onStart: callbacks.onStart,
      onEnd: callbacks.onEnd,
    });
    if (status === 'played' || status === 'blocked') return status;
  }

  // Fallback for static Render hosts (no /api/tts server): cleanest available browser voice
  const fallback = await playBrowserSpeechFallback(clean, targetLang, {
    isCancelled: callbacks.isCancelled,
    onStart: callbacks.onStart,
    onEnd: callbacks.onEnd,
  });
  if (fallback === 'error' && !chimePlayed) return 'blocked';
  return fallback;
}

export async function playMorningAssemblyAnnouncement(
  text: string,
  callbacks: {
    chime?: 'airport' | 'bell' | 'announcement' | 'none';
    onChimeStart?: () => void;
    onStart?: () => void;
    onEnd?: () => void;
    isCancelled?: () => boolean;
  }
): Promise<'played' | 'blocked' | 'error'> {
  const clean = text.trim();
  if (!clean) return 'error';
  if (callbacks.isCancelled?.()) return 'error';

  const chimeTone = callbacks.chime || 'airport';
  const resolvedLang: 'as' | 'en' = isAssameseScript(clean) ? 'as' : 'en';

  const unlockPromise = unlockTvAudio();
  const ttsPromise = prefetchAnnouncementTts(clean, resolvedLang, { timeoutMs: 25000 });
  await unlockPromise;
  if (callbacks.isCancelled?.()) return 'error';

  if (chimeTone !== 'none') {
    callbacks.onChimeStart?.();
    await playTvChime(chimeTone);
    if (callbacks.isCancelled?.()) return 'error';
  }

  const { entry } = await ttsPromise;
  if (callbacks.isCancelled?.()) return 'error';

  if (!entry) return 'error';
  return playCachedTts(entry, {
    isCancelled: callbacks.isCancelled,
    onStart: callbacks.onStart,
    onEnd: callbacks.onEnd,
  });
}

export async function playLeisureBreakAnnouncement(
  text: string,
  callbacks: {
    chime?: 'airport' | 'bell' | 'announcement' | 'none';
    onChimeStart?: () => void;
    onStart?: () => void;
    onEnd?: () => void;
    isCancelled?: () => boolean;
  }
): Promise<'played' | 'blocked' | 'error'> {
  return playMorningAssemblyAnnouncement(text, {
    ...callbacks,
    chime: callbacks.chime || 'bell',
  });
}

export async function playDismissalAnnouncement(
  text: string,
  callbacks: {
    chime?: 'airport' | 'bell' | 'announcement' | 'none';
    onChimeStart?: () => void;
    onStart?: () => void;
    onEnd?: () => void;
    isCancelled?: () => boolean;
  }
): Promise<'played' | 'blocked' | 'error'> {
  return playMorningAssemblyAnnouncement(text, {
    ...callbacks,
    chime: callbacks.chime || 'bell',
  });
}

export async function playPeriodChangeAnnouncement(
  text: string,
  callbacks: {
    chime?: 'airport' | 'bell' | 'announcement' | 'none';
    onChimeStart?: () => void;
    onStart?: () => void;
    onEnd?: () => void;
    isCancelled?: () => boolean;
  }
): Promise<'played' | 'blocked' | 'error'> {
  return playMorningAssemblyAnnouncement(text, {
    ...callbacks,
    chime: callbacks.chime || 'bell',
  });
}
