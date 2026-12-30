// Shared Web Audio engine for TV Mode announcement chimes and Gemini TTS WAV playback.
// Using one persistent AudioContext keeps audio unlocked across async /api/tts fetches.

const ASSAMESE_SCRIPT_RE = /[\u0980-\u09FF]/;

let sharedCtx: AudioContext | null = null;
let activeSource: AudioBufferSourceNode | null = null;
let activeFallbackAudio: HTMLAudioElement | null = null;

interface CachedAudioEntry {
  wavBytes: ArrayBuffer;
  blobUrl: string;
  decoded: AudioBuffer | null;
}

const audioCache = new Map<string, CachedAudioEntry>();
const inFlightRequests = new Map<string, Promise<CachedAudioEntry | null>>();

export function isAssameseScript(text?: string): boolean {
  return !!text && ASSAMESE_SCRIPT_RE.test(text);
}

export function getSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (sharedCtx) return sharedCtx;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    sharedCtx = new AudioCtx();
    return sharedCtx;
  } catch {
    return null;
  }
}

export async function unlockTvAudio(): Promise<boolean> {
  const ctx = getSharedAudioContext();
  if (!ctx) return false;
  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    // Play a tiny silent tick to firmly unlock Web Audio on iOS/Chrome/Android TV
    if (ctx.state === 'running') {
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
      return true;
    }
  } catch {
    // Autoplay blocked until next gesture
  }
  return ctx.state === 'running';
}

export function isAudioUnlocked(): boolean {
  return !!sharedCtx && sharedCtx.state === 'running';
}

export function stopTvAudio(): void {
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

export function playTvChime(tone: 'announcement' | 'bell' = 'announcement'): Promise<void> {
  return new Promise((resolve) => {
    const ctx = getSharedAudioContext();
    if (!ctx) {
      resolve();
      return;
    }

    const startChime = () => {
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
          window.setTimeout(resolve, 920);
        } else {
          playTone(880, 0, 0.22, 0.1);
          playTone(1174.66, 0.14, 0.32, 0.09);
          window.setTimeout(resolve, 440);
        }
      } catch {
        resolve();
      }
    };

    if (ctx.state === 'suspended') {
      ctx
        .resume()
        .then(startChime)
        .catch(() => resolve());
    } else {
      startChime();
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
  if (inflight) {
    const entry = await inflight;
    return { entry, error: entry ? null : 'Speech unavailable' };
  }

  let lastError: string | null = null;
  const promise = (async (): Promise<CachedAudioEntry | null> => {
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: clean, lang: resolvedLang }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.audioBase64) {
        lastError = typeof data?.error === 'string' ? data.error : 'Speech unavailable';
        return null;
      }

      const mime = data.mimeType || 'audio/wav';
      const wavBytes = base64ToArrayBuffer(data.audioBase64);
      const blob = new Blob([wavBytes], { type: mime });
      const blobUrl = URL.createObjectURL(blob);

      const entry: CachedAudioEntry = {
        wavBytes,
        blobUrl,
        decoded: null,
      };
      audioCache.set(cacheKey, entry);
      return entry;
    } catch {
      lastError = 'Unable to reach speech service';
      return null;
    } finally {
      inFlightRequests.delete(cacheKey);
    }
  })();

  inFlightRequests.set(cacheKey, promise);
  const entry = await promise;
  return { entry, error: lastError };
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

  const ctx = getSharedAudioContext();
  if (ctx) {
    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      if (callbacks.isCancelled?.()) return 'error';

      if (ctx.state === 'running') {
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
        source.onended = () => {
          if (activeSource === source) activeSource = null;
          callbacks.onEnd?.();
        };
        callbacks.onStart?.();
        source.start(0);
        return 'played';
      }
    } catch {
      // Fall through to HTML Audio fallback below
    }
  }

  // Fallback to Blob URL HTMLAudioElement
  try {
    if (callbacks.isCancelled?.()) return 'error';
    stopTvAudio();
    const audio = new Audio(entry.blobUrl);
    activeFallbackAudio = audio;
    audio.onplay = () => callbacks.onStart?.();
    audio.onended = () => {
      if (activeFallbackAudio === audio) activeFallbackAudio = null;
      callbacks.onEnd?.();
    };
    audio.onerror = () => {
      if (activeFallbackAudio === audio) activeFallbackAudio = null;
      callbacks.onEnd?.();
    };
    await audio.play();
    return 'played';
  } catch (err) {
    const name = (err as { name?: string })?.name;
    if (name === 'NotAllowedError') return 'blocked';
    return 'error';
  }
}
