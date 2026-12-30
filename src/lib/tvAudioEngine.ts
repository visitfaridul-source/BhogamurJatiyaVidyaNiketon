// Shared Web Audio + HTMLAudio fallback engine for TV Mode chimes and Gemini TTS WAV playback.
// Keeps one persistent AudioContext, never deadlocks on Chrome's pending ctx.resume(),
// and unlocks cleanly on the very first user gesture.

const ASSAMESE_SCRIPT_RE = /[\u0980-\u09FF]/;

let sharedCtx: AudioContext | null = null;
let activeSource: AudioBufferSourceNode | null = null;
let activeFallbackAudio: HTMLAudioElement | null = null;
let activeEndTimer: number | null = null;

export interface CachedAudioEntry {
  wavBytes: ArrayBuffer;
  blobUrl: string;
  decoded: AudioBuffer | null;
  estimatedDurationMs: number;
  voice?: string;
  lang: 'en' | 'as';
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

    const timer = window.setTimeout(() => {
      done(ctx.state === 'running');
    }, timeoutMs);

    try {
      // Invoke resume() synchronously before awaiting so Chrome keeps user-gesture activation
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
  if (!ctx) return Promise.resolve(false);

  // Trigger resume() and silent tick synchronously inside user gesture call stack
  if (ctx.state === 'running') {
    playSilentTick(ctx);
    return Promise.resolve(true);
  }

  return resumeCtxWithTimeout(ctx, 400).then((ok) => {
    if (ok) {
      playSilentTick(ctx);
    }
    return ok;
  });
}

export function isAudioUnlocked(): boolean {
  return !!sharedCtx && sharedCtx.state === 'running';
}

function clearEndTimer(): void {
  if (activeEndTimer !== null) {
    window.clearTimeout(activeEndTimer);
    activeEndTimer = null;
  }
}

export function stopTvAudio(): void {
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
  if (activeFallbackAudio) {
    try {
      activeFallbackAudio.onended = null;
      activeFallbackAudio.onerror = null;
      activeFallbackAudio.pause();
      activeFallbackAudio.currentTime = 0;
    } catch {
      // Ignore cleanup errors
    }
    activeFallbackAudio = null;
  }
}

export async function playTvChime(tone: 'announcement' | 'bell' = 'announcement'): Promise<boolean> {
  const ctx = getSharedAudioContext();
  if (!ctx) return false;

  const ready = ctx.state === 'running' ? true : await resumeCtxWithTimeout(ctx, 250);
  if (!ready || ctx.state !== 'running') {
    return false;
  }

  return new Promise((resolve) => {
    try {
      const now = ctx.currentTime;
      const playTone = (freq: number, offset: number, dur: number, vol: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + offset);
        gain.gain.setValueAtTime(0.001, now + offset);
        gain.gain.exponentialRampToValueAtTime(vol, now + offset + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + dur + 0.02);
      };

      if (tone === 'bell') {
        playTone(659.25, 0, 0.42, 0.14);
        playTone(523.25, 0.34, 0.58, 0.12);
        window.setTimeout(() => resolve(true), 920);
      } else {
        playTone(880, 0, 0.22, 0.11);
        playTone(1174.66, 0.14, 0.32, 0.1);
        window.setTimeout(() => resolve(true), 440);
      }
    } catch {
      resolve(false);
    }
  });
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binaryString = window.atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
}

function estimateWavDurationMs(wavBytes: ArrayBuffer): number {
  try {
    if (wavBytes.byteLength > 44) {
      const view = new DataView(wavBytes);
      const byteRate = view.getUint32(28, true);
      if (byteRate > 0) {
        return Math.max(1000, Math.round(((wavBytes.byteLength - 44) / byteRate) * 1000));
      }
    }
  } catch {
    // Fallback below
  }
  return 6000;
}

export async function prefetchAnnouncementTts(
  text: string,
  lang?: 'en' | 'as'
): Promise<{ entry: CachedAudioEntry | null; error: string | null }> {
  const clean = text.trim();
  if (!clean) return { entry: null, error: null };

  const resolvedLang: 'en' | 'as' = lang || (isAssameseScript(clean) ? 'as' : 'en');
  const cacheKey = `${resolvedLang}:${clean}`;

  const existing = audioCache.get(cacheKey);
  if (existing) return { entry: existing, error: null };

  const inflight = inFlightRequests.get(cacheKey);
  if (inflight) return inflight;

  const promise = (async (): Promise<{ entry: CachedAudioEntry | null; error: string | null }> => {
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: clean, lang: resolvedLang }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.audioBase64) {
        return {
          entry: null,
          error: typeof data?.error === 'string' ? data.error : 'Speech unavailable',
        };
      }

      const mime = data.mimeType || 'audio/wav';
      const wavBytes = base64ToArrayBuffer(data.audioBase64);
      const blob = new Blob([wavBytes], { type: mime });
      const blobUrl = URL.createObjectURL(blob);

      const entry: CachedAudioEntry = {
        wavBytes,
        blobUrl,
        decoded: null,
        estimatedDurationMs: estimateWavDurationMs(wavBytes),
        voice: data.voice,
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

  // Primary path: persistent Web Audio API (no CORS/Blob autoplay quirks once unlocked)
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
        const source = ctx.createBufferSource();
        source.buffer = entry.decoded;
        source.connect(ctx.destination);
        activeSource = source;

        const durationMs = Math.max(800, Math.round(entry.decoded.duration * 1000));
        activeEndTimer = window.setTimeout(() => {
          if (activeSource === source) activeSource = null;
          finish();
        }, durationMs + 700);

        source.onended = () => {
          if (activeSource === source) activeSource = null;
          finish();
        };

        callbacks.onStart?.();
        source.start(0);
        return 'played';
      } catch {
        // Fall through to HTMLAudioElement fallback
      }
    }
  }

  // Fallback path: HTMLAudioElement with Blob URL
  try {
    if (callbacks.isCancelled?.()) return 'error';
    stopTvAudio();
    const audio = new Audio(entry.blobUrl);
    audio.preload = 'auto';
    audio.volume = 1.0;
    activeFallbackAudio = audio;

    audio.onplay = () => {
      callbacks.onStart?.();
      activeEndTimer = window.setTimeout(() => {
        if (activeFallbackAudio === audio) activeFallbackAudio = null;
        finish();
      }, entry.estimatedDurationMs + 1200);
    };
    audio.onended = () => {
      if (activeFallbackAudio === audio) activeFallbackAudio = null;
      finish();
    };
    audio.onerror = () => {
      if (activeFallbackAudio === audio) activeFallbackAudio = null;
      finish();
    };

    await audio.play();
    return 'played';
  } catch (err) {
    clearEndTimer();
    const name = (err as { name?: string })?.name;
    if (name === 'NotAllowedError') return 'blocked';
    return 'error';
  }
}

export async function previewAnnouncementVoice(
  text: string,
  lang?: 'en' | 'as'
): Promise<{ status: 'played' | 'blocked' | 'error'; error: string | null }> {
  const clean = text.trim();
  if (!clean) return { status: 'error', error: 'Text is empty' };

  // Synchronously kick off unlock inside the click handler before awaiting /api/tts
  const unlockPromise = unlockTvAudio();
  const { entry, error } = await prefetchAnnouncementTts(clean, lang);
  await unlockPromise;

  if (!entry) return { status: 'error', error: error || 'Speech unavailable' };
  await playTvChime('announcement');
  const status = await playCachedTts(entry, {});
  return { status, error: status === 'error' ? 'Unable to play audio' : null };
}
