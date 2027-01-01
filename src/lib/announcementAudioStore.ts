import { doc, getDoc, setDoc, deleteDoc } from 'firebase/firestore';
import { db } from '@/firebase';
import type { CachedAudioEntry } from '@/lib/tvAudioEngine';

const COLLECTION = 'announcementAudio';
const CHUNK_CHAR_SIZE = 480_000; // Strictly under Firestore 1 MiB document cap
export const MAX_AUDIO_FILE_BYTES = 3.5 * 1024 * 1024; // 3.5 MB raw audio clip cap
const IDB_NAME = 'bjvn-announcement-audio-v1';
const IDB_STORE = 'clips';

const memoryCache = new Map<string, CachedAudioEntry>();
const inFlightLoads = new Map<string, Promise<{ entry: CachedAudioEntry | null; error: string | null }>>();

export interface StoredAnnouncementAudioMeta {
  id: string;
  audioMode: 'custom';
  audioMimeType: string;
  audioFileName: string;
  audioChunks: number;
  audioSizeBytes: number;
  audioDurationSec: number;
  audioUpdatedAt: number;
  source: 'upload' | 'recorded';
}

export interface AnnouncementAudioItemRef {
  id: string;
  text: string;
  audioMode?: 'none' | 'custom';
  audioMimeType?: string;
  audioFileName?: string;
  audioChunks?: number;
  audioSizeBytes?: number;
  audioDurationSec?: number;
  audioUpdatedAt?: number;
  source?: 'upload' | 'recorded';
}

function makeCacheKey(id: string, updatedAt?: number): string {
  return `${id}:${updatedAt || 0}`;
}

function openAudioIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const database = req.result;
        if (!database.objectStoreNames.contains(IDB_STORE)) {
          database.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet(key: string): Promise<{ bytes: ArrayBuffer; mimeType: string; durationSec: number } | null> {
  const database = await openAudioIdb();
  if (!database) return null;
  return new Promise((resolve) => {
    try {
      const tx = database.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => {
        const val = req.result;
        if (val && val.bytes instanceof ArrayBuffer && val.bytes.byteLength > 0) {
          resolve(val);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbPut(
  key: string,
  value: { bytes: ArrayBuffer; mimeType: string; durationSec: number }
): Promise<void> {
  const database = await openAudioIdb();
  if (!database) return;
  return new Promise((resolve) => {
    try {
      const tx = database.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbDeletePrefix(id: string): Promise<void> {
  const database = await openAudioIdb();
  if (!database) return;
  return new Promise((resolve) => {
    try {
      const tx = database.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) return;
        if (typeof cursor.key === 'string' && cursor.key.startsWith(`${id}:`)) {
          cursor.delete();
        }
        cursor.continue();
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export function normalizeAudioMimeType(fileOrType: string, fileName?: string): string {
  const raw = (fileOrType || '').toLowerCase().split(';')[0].trim();
  if (raw.startsWith('audio/')) {
    if (raw === 'audio/mp3' || raw === 'audio/x-mp3') return 'audio/mpeg';
    if (raw === 'audio/x-wav' || raw === 'audio/wave') return 'audio/wav';
    if (raw === 'audio/x-m4a') return 'audio/mp4';
    return raw;
  }
  const lower = (fileName || '').toLowerCase();
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.ogg')) return 'audio/ogg';
  if (lower.endsWith('.m4a') || lower.endsWith('.mp4')) return 'audio/mp4';
  if (lower.endsWith('.webm')) return 'audio/webm';
  if (lower.endsWith('.aac')) return 'audio/aac';
  return 'audio/mpeg';
}

export function isSupportedAudioFile(file: File): boolean {
  const type = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();
  if (type.startsWith('audio/')) return true;
  return /\.(mp3|wav|ogg|m4a|mp4|webm|aac)$/i.test(name);
}

export function formatAudioSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function formatDurationSec(sec?: number): string {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return '0:00';
  const total = Math.max(1, Math.round(sec));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function probeAudioDurationSec(blob: Blob): Promise<number> {
  if (typeof window === 'undefined') return Promise.resolve(0);
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const el = new Audio();
    el.preload = 'metadata';
    const done = (dur: number) => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore
      }
      resolve(Number.isFinite(dur) && dur > 0 ? Math.round(dur * 10) / 10 : 0);
    };
    const timer = window.setTimeout(() => done(0), 2500);
    el.onloadedmetadata = () => {
      window.clearTimeout(timer);
      done(el.duration);
    };
    el.onerror = () => {
      window.clearTimeout(timer);
      done(0);
    };
    el.src = url;
  });
}

function buildEntry(
  bytes: ArrayBuffer,
  mimeType: string,
  durationSec: number,
  lang: 'en' | 'as',
  voice?: string
): CachedAudioEntry {
  const blob = new Blob([bytes], { type: mimeType });
  const blobUrl = URL.createObjectURL(blob);
  const estimatedDurationMs =
    durationSec > 0 ? Math.round(durationSec * 1000) : Math.max(2000, Math.round((bytes.byteLength / 6000) * 1000));
  return {
    wavBytes: bytes,
    blobUrl,
    streamUrl: blobUrl,
    decoded: null,
    estimatedDurationMs,
    voice: voice || 'Custom Audio',
    lang,
  };
}

function chunkDocId(id: string, index: number): string {
  return `${id}_${index}`;
}

export async function saveAnnouncementAudioBlob(
  id: string,
  blob: Blob,
  options: {
    fileName?: string;
    source: 'upload' | 'recorded';
    durationSec?: number;
    previousChunks?: number;
    lang?: 'en' | 'as';
  }
): Promise<StoredAnnouncementAudioMeta> {
  if (!blob || blob.size < 100) {
    throw new Error('Audio clip is empty.');
  }
  if (blob.size > MAX_AUDIO_FILE_BYTES) {
    throw new Error(
      `Audio file is too large (${formatAudioSize(blob.size)}). Maximum allowed size is ${formatAudioSize(MAX_AUDIO_FILE_BYTES)}.`
    );
  }

  const fileName = (options.fileName || (options.source === 'recorded' ? 'recorded-announcement.webm' : 'announcement-audio')).trim();
  const mimeType = normalizeAudioMimeType(blob.type, fileName);
  const bytes = await blob.arrayBuffer();
  const durationSec =
    options.durationSec && options.durationSec > 0
      ? Math.round(options.durationSec * 10) / 10
      : await probeAudioDurationSec(blob);
  const base64 = arrayBufferToBase64(bytes);

  const chunks: string[] = [];
  for (let i = 0; i < base64.length; i += CHUNK_CHAR_SIZE) {
    chunks.push(base64.slice(i, i + CHUNK_CHAR_SIZE));
  }
  const updatedAt = Date.now();

  // Persist chunks to Firestore announcementAudio collection (public read, admin write)
  for (let i = 0; i < chunks.length; i++) {
    await setDoc(doc(db, COLLECTION, chunkDocId(id, i)), {
      itemId: id,
      chunkIndex: i,
      totalChunks: chunks.length,
      mimeType,
      fileName,
      durationSec,
      sizeBytes: bytes.byteLength,
      source: options.source,
      data: chunks[i],
      updatedAt,
    });
  }

  // Delete any stale trailing chunks from a larger previous clip
  const prevCount = options.previousChunks || 0;
  for (let i = chunks.length; i < prevCount; i++) {
    try {
      await deleteDoc(doc(db, COLLECTION, chunkDocId(id, i)));
    } catch {
      // Ignore missing trailing chunk
    }
  }

  // Clear old local caches for this item and store fresh entry immediately
  await idbDeletePrefix(id);
  for (const key of Array.from(memoryCache.keys())) {
    if (key.startsWith(`${id}:`)) {
      const old = memoryCache.get(key);
      if (old?.blobUrl?.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(old.blobUrl);
        } catch {
          // Ignore
        }
      }
      memoryCache.delete(key);
    }
  }

  const cacheKey = makeCacheKey(id, updatedAt);
  await idbPut(cacheKey, { bytes, mimeType, durationSec });
  memoryCache.set(
    cacheKey,
    buildEntry(bytes, mimeType, durationSec, options.lang || 'as', options.source === 'recorded' ? 'Recorded Audio' : 'Uploaded Audio')
  );

  return {
    id,
    audioMode: 'custom',
    audioMimeType: mimeType,
    audioFileName: fileName,
    audioChunks: chunks.length,
    audioSizeBytes: bytes.byteLength,
    audioDurationSec: durationSec,
    audioUpdatedAt: updatedAt,
    source: options.source,
  };
}

export async function deleteAnnouncementAudioChunks(id: string, chunkCount = 1): Promise<void> {
  await idbDeletePrefix(id);
  for (const key of Array.from(memoryCache.keys())) {
    if (key.startsWith(`${id}:`)) {
      const old = memoryCache.get(key);
      if (old?.blobUrl?.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(old.blobUrl);
        } catch {
          // Ignore
        }
      }
      memoryCache.delete(key);
    }
  }
  const safeCount = Math.max(0, Math.min(12, chunkCount));
  for (let i = 0; i < safeCount; i++) {
    try {
      await deleteDoc(doc(db, COLLECTION, chunkDocId(id, i)));
    } catch {
      // Silently ignore missing or unauthorized delete in offline preview
    }
  }
}

export async function loadAnnouncementAudioEntry(
  item: AnnouncementAudioItemRef,
  lang: 'en' | 'as' = 'as'
): Promise<{ entry: CachedAudioEntry | null; error: string | null }> {
  if (!item?.id || item.audioMode !== 'custom') {
    return { entry: null, error: 'No custom audio attached' };
  }

  const cacheKey = makeCacheKey(item.id, item.audioUpdatedAt);
  const mem = memoryCache.get(cacheKey);
  if (mem) return { entry: mem, error: null };

  const inflight = inFlightLoads.get(cacheKey);
  if (inflight) return inflight;

  const promise = (async (): Promise<{ entry: CachedAudioEntry | null; error: string | null }> => {
    try {
      const local = await idbGet(cacheKey);
      if (local) {
        const entry = buildEntry(
          local.bytes,
          local.mimeType || item.audioMimeType || 'audio/mpeg',
          local.durationSec || item.audioDurationSec || 0,
          lang,
          item.source === 'recorded' ? 'Recorded Audio' : 'Uploaded Audio'
        );
        memoryCache.set(cacheKey, entry);
        return { entry, error: null };
      }

      const totalChunks = Math.max(1, item.audioChunks || 1);
      const snaps = await Promise.all(
        Array.from({ length: totalChunks }, (_, idx) =>
          getDoc(doc(db, COLLECTION, chunkDocId(item.id, idx)))
        )
      );

      let mimeType = item.audioMimeType || 'audio/mpeg';
      let durationSec = item.audioDurationSec || 0;
      const parts: string[] = [];

      for (const snap of snaps) {
        if (!snap.exists()) {
          return { entry: null, error: 'Audio clip not found in cloud storage. Please re-upload.' };
        }
        const data = snap.data() as {
          data?: string;
          mimeType?: string;
          durationSec?: number;
        };
        if (typeof data?.data !== 'string' || !data.data) {
          return { entry: null, error: 'Stored audio clip is corrupted. Please re-upload.' };
        }
        if (data.mimeType) mimeType = data.mimeType;
        if (typeof data.durationSec === 'number' && data.durationSec > 0) durationSec = data.durationSec;
        parts.push(data.data);
      }

      const bytes = base64ToArrayBuffer(parts.join(''));
      await idbPut(cacheKey, { bytes, mimeType, durationSec });
      const entry = buildEntry(
        bytes,
        mimeType,
        durationSec,
        lang,
        item.source === 'recorded' ? 'Recorded Audio' : 'Uploaded Audio'
      );
      memoryCache.set(cacheKey, entry);
      return { entry, error: null };
    } catch {
      return { entry: null, error: 'Unable to load announcement audio.' };
    } finally {
      inFlightLoads.delete(cacheKey);
    }
  })();

  inFlightLoads.set(cacheKey, promise);
  return promise;
}
