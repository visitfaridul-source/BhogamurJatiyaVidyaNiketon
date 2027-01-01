import React, { useEffect, useRef, useState } from 'react';
import {
  Plus,
  Trash2,
  Play,
  Square,
  Loader2,
  Upload,
  Mic,
  ArrowUp,
  ArrowDown,
  FileAudio,
  X,
  RotateCcw,
  Volume2,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import type { AnnouncementAudioItem } from '@/context/WebsiteContext';
import {
  MAX_AUDIO_FILE_BYTES,
  deleteAnnouncementAudioChunks,
  formatAudioSize,
  formatDurationSec,
  isSupportedAudioFile,
  loadAnnouncementAudioEntry,
  saveAnnouncementAudioBlob,
} from '@/lib/announcementAudioStore';
import {
  playCachedTts,
  playTvChime,
  previewAnnouncementVoice,
  stopTvAudio,
  unlockTvAudio,
} from '@/lib/tvAudioEngine';
import { auth } from '@/firebase';

const SAMPLE_ASSAMESE_GREETING =
  'স্বাগতম — ছাত্ৰ-ছাত্ৰী আৰু শিক্ষক-শিক্ষয়িত্ৰীলৈ এটি শৃংখলাবদ্ধ আৰু ফলপ্ৰসূ দিনৰ শুভেচ্ছা জনালোঁ।';

const AUDIO_ACCEPT = 'audio/*,.mp3,.wav,.ogg,.m4a,.mp4,.webm,.aac';

function generateItemId(): string {
  return `ann_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function pickRecorderMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const type of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(type)) return type;
    } catch {
      // Ignore
    }
  }
  return '';
}

function extFromMime(mime: string): string {
  const m = (mime || '').toLowerCase();
  if (m.includes('mp4') || m.includes('m4a')) return 'm4a';
  if (m.includes('ogg')) return 'ogg';
  if (m.includes('wav')) return 'wav';
  if (m.includes('mpeg') || m.includes('mp3')) return 'mp3';
  return 'webm';
}

interface AnnouncementAudioManagerProps {
  items: AnnouncementAudioItem[];
  onChange: (nextItems: AnnouncementAudioItem[]) => void;
}

export function AnnouncementAudioManager({ items, onChange }: AnnouncementAudioManagerProps) {
  const [newText, setNewText] = useState('');
  const [statusMsg, setStatusMsg] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);

  // Hidden file inputs
  const newUploadInputRef = useRef<HTMLInputElement | null>(null);
  const rowUploadInputRef = useRef<HTMLInputElement | null>(null);
  const rowUploadTargetIdRef = useRef<string | null>(null);

  // Built-in mic recorder state
  const [recorderOpen, setRecorderOpen] = useState(false);
  const [recorderTargetId, setRecorderTargetId] = useState<string | null>(null); // null = new item
  const [recorderCaption, setRecorderCaption] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [recordElapsedSec, setRecordElapsedSec] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedPreviewUrl, setRecordedPreviewUrl] = useState<string | null>(null);
  const [isSavingRecording, setIsSavingRecording] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordedChunksRef = useRef<BlobPart[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordStartMsRef = useRef<number>(0);

  const cleanupRecorderStream = () => {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // Ignore
        }
      });
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
  };

  useEffect(() => {
    return () => {
      cleanupRecorderStream();
      if (recordedPreviewUrl) {
        try {
          URL.revokeObjectURL(recordedPreviewUrl);
        } catch {
          // Ignore
        }
      }
    };
  }, [recordedPreviewUrl]);

  const activeCount = items.filter((item) => item.enabled !== false).length;

  const showSuccess = (text: string) => setStatusMsg({ kind: 'success', text });
  const showError = (text: string) => setStatusMsg({ kind: 'error', text });

  const ensureAuthForUpload = (): boolean => {
    if (!auth.currentUser) {
      showError('Please sign in as admin first so uploaded/recorded audio can sync to all browsers.');
      return false;
    }
    return true;
  };

  const handleAddTextMessage = () => {
    const text = newText.trim();
    if (!text) return;
    const item: AnnouncementAudioItem = {
      id: generateItemId(),
      text,
      enabled: true,
      audioMode: 'none',
    };
    onChange([...items, item]);
    setNewText('');
    showSuccess('Announcement added.');
  };

  const handleAddAssameseSample = () => {
    const exists = items.some((x) => (x.text || '').trim() === SAMPLE_ASSAMESE_GREETING);
    if (exists) {
      showSuccess('Assamese greeting is already in your list.');
      return;
    }
    onChange([
      ...items,
      {
        id: generateItemId(),
        text: SAMPLE_ASSAMESE_GREETING,
        enabled: true,
        audioMode: 'none',
      },
    ]);
    showSuccess('Pure Assamese greeting added.');
  };

  const handleToggleItem = (id: string) => {
    onChange(items.map((item) => (item.id === id ? { ...item, enabled: !item.enabled } : item)));
  };

  const handleUpdateText = (id: string, text: string) => {
    onChange(items.map((item) => (item.id === id ? { ...item, text } : item)));
  };

  const handleMoveItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onChange(next);
  };

  const handleDeleteItem = async (item: AnnouncementAudioItem) => {
    if (playingId === item.id) {
      stopTvAudio();
      setPlayingId(null);
    }
    if (item.audioMode === 'custom') {
      await deleteAnnouncementAudioChunks(item.id, item.audioChunks || 1);
    }
    onChange(items.filter((x) => x.id !== item.id));
    showSuccess('Announcement removed.');
  };

  const handleRemoveCustomAudio = async (item: AnnouncementAudioItem) => {
    if (playingId === item.id) {
      stopTvAudio();
      setPlayingId(null);
    }
    setBusyId(item.id);
    try {
      await deleteAnnouncementAudioChunks(item.id, item.audioChunks || 1);
      onChange(
        items.map((x) =>
          x.id === item.id
            ? {
                ...x,
                audioMode: 'none',
                audioMimeType: undefined,
                audioFileName: undefined,
                audioChunks: undefined,
                audioSizeBytes: undefined,
                audioDurationSec: undefined,
                audioUpdatedAt: undefined,
                source: undefined,
              }
            : x
        )
      );
      showSuccess('Custom audio removed.');
    } catch {
      showError('Unable to remove audio right now.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUploadFile = async (file: File, targetItemId: string | null) => {
    setStatusMsg(null);
    if (!ensureAuthForUpload()) return;
    if (!isSupportedAudioFile(file)) {
      showError('Unsupported file. Please choose MP3, WAV, M4A, OGG, or WebM audio.');
      return;
    }
    if (file.size > MAX_AUDIO_FILE_BYTES) {
      showError(
        `File is too large (${formatAudioSize(file.size)}). Max allowed is ${formatAudioSize(MAX_AUDIO_FILE_BYTES)}.`
      );
      return;
    }

    const existing = targetItemId ? items.find((x) => x.id === targetItemId) : null;
    const itemId = existing?.id || generateItemId();
    setBusyId(existing ? existing.id : '__new_upload__');

    try {
      const meta = await saveAnnouncementAudioBlob(itemId, file, {
        fileName: file.name,
        source: 'upload',
        previousChunks: existing?.audioChunks || 0,
        lang: /[\u0980-\u09FF]/.test(existing?.text || newText) ? 'as' : 'en',
      });

      if (existing) {
        onChange(
          items.map((x) =>
            x.id === existing.id
              ? {
                  ...x,
                  ...meta,
                }
              : x
          )
        );
        showSuccess(`Audio attached to announcement (${formatAudioSize(meta.audioSizeBytes)}).`);
      } else {
        const cleanLabel = newText.trim() || file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
        const newItem: AnnouncementAudioItem = {
          id: itemId,
          text: cleanLabel,
          enabled: true,
          ...meta,
        };
        onChange([...items, newItem]);
        setNewText('');
        showSuccess(`Uploaded audio announcement (${formatAudioSize(meta.audioSizeBytes)}).`);
      }
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to upload audio file.');
    } finally {
      setBusyId(null);
    }
  };

  const openRecorder = (targetItem: AnnouncementAudioItem | null) => {
    setStatusMsg(null);
    if (recordedPreviewUrl) {
      URL.revokeObjectURL(recordedPreviewUrl);
      setRecordedPreviewUrl(null);
    }
    setRecordedBlob(null);
    setRecordElapsedSec(0);
    setRecorderTargetId(targetItem?.id || null);
    setRecorderCaption(targetItem ? targetItem.text || '' : newText.trim());
    setRecorderOpen(true);
  };

  const closeRecorder = () => {
    if (isRecording && mediaRecorderRef.current) {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore
      }
    }
    cleanupRecorderStream();
    setIsRecording(false);
    if (recordedPreviewUrl) {
      URL.revokeObjectURL(recordedPreviewUrl);
      setRecordedPreviewUrl(null);
    }
    setRecordedBlob(null);
    setRecordElapsedSec(0);
    setRecorderOpen(false);
    setRecorderTargetId(null);
  };

  const startRecording = async () => {
    setStatusMsg(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      showError('Microphone recording is not supported in this browser.');
      return;
    }
    try {
      if (recordedPreviewUrl) {
        URL.revokeObjectURL(recordedPreviewUrl);
        setRecordedPreviewUrl(null);
      }
      setRecordedBlob(null);
      recordedChunksRef.current = [];

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const mimeType = pickRecorderMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32000 })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const finalType = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(recordedChunksRef.current, { type: finalType });
        cleanupRecorderStream();
        setIsRecording(false);
        if (blob.size > 100) {
          setRecordedBlob(blob);
          setRecordedPreviewUrl(URL.createObjectURL(blob));
        } else {
          showError('Recording was too short. Please try again.');
        }
      };

      mediaRecorderRef.current = recorder;
      recordStartMsRef.current = Date.now();
      setRecordElapsedSec(0);
      setIsRecording(true);
      recorder.start(250);

      recordTimerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - recordStartMsRef.current) / 1000);
        setRecordElapsedSec(elapsed);
        if (elapsed >= 120) {
          try {
            recorder.stop();
          } catch {
            // Ignore
          }
        }
      }, 250);
    } catch {
      cleanupRecorderStream();
      setIsRecording(false);
      showError('Microphone permission denied. Please allow microphone access to record.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        cleanupRecorderStream();
        setIsRecording(false);
      }
    }
  };

  const handleSaveRecording = async () => {
    if (!recordedBlob) return;
    if (!ensureAuthForUpload()) return;

    const existing = recorderTargetId ? items.find((x) => x.id === recorderTargetId) : null;
    const itemId = existing?.id || generateItemId();
    const ext = extFromMime(recordedBlob.type);
    const fileName = `recorded-${new Date().toISOString().slice(0, 10)}.${ext}`;
    setIsSavingRecording(true);
    setStatusMsg(null);

    try {
      const meta = await saveAnnouncementAudioBlob(itemId, recordedBlob, {
        fileName,
        source: 'recorded',
        durationSec: Math.max(1, recordElapsedSec),
        previousChunks: existing?.audioChunks || 0,
        lang: /[\u0980-\u09FF]/.test(recorderCaption) ? 'as' : 'en',
      });

      if (existing) {
        onChange(
          items.map((x) =>
            x.id === existing.id
              ? {
                  ...x,
                  text: recorderCaption.trim() || x.text,
                  ...meta,
                }
              : x
          )
        );
        showSuccess(`Recorded audio saved (${formatDurationSec(meta.audioDurationSec)}).`);
      } else {
        const newItem: AnnouncementAudioItem = {
          id: itemId,
          text: recorderCaption.trim() || 'Recorded Announcement',
          enabled: true,
          ...meta,
        };
        onChange([...items, newItem]);
        setNewText('');
        showSuccess(`Recorded announcement added (${formatDurationSec(meta.audioDurationSec)}).`);
      }
      closeRecorder();
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to save recording.');
    } finally {
      setIsSavingRecording(false);
    }
  };

  const handlePlayTest = async (item: AnnouncementAudioItem) => {
    if (playingId === item.id) {
      stopTvAudio();
      setPlayingId(null);
      return;
    }

    setStatusMsg(null);
    stopTvAudio();
    setPlayingId(item.id);
    const isAssamese = /[\u0980-\u09FF]/.test(item.text || '');

    if (item.audioMode === 'custom') {
      const unlockPromise = unlockTvAudio();
      const { entry, error } = await loadAnnouncementAudioEntry(item, isAssamese ? 'as' : 'en');
      await unlockPromise;

      if (!entry) {
        setPlayingId(null);
        showError(error || 'Unable to load custom audio clip.');
        return;
      }

      await playTvChime('announcement');
      const status = await playCachedTts(entry, {
        onEnd: () => {
          setPlayingId((cur) => (cur === item.id ? null : cur));
        },
      });
      if (status !== 'played') {
        setPlayingId(null);
        showError(status === 'blocked' ? 'Browser blocked audio — click Test again.' : 'Unable to play audio clip.');
      }
      return;
    }

    const result = await previewAnnouncementVoice(item.text || '', isAssamese ? 'as' : 'en');
    setPlayingId(null);
    if (result.status !== 'played') {
      showError(result.error || 'Click again to enable audio.');
    }
  };

  const targetRecorderItem = recorderTargetId ? items.find((x) => x.id === recorderTargetId) : null;

  return (
    <div className="space-y-3">
      {/* Hidden file inputs */}
      <input
        ref={newUploadInputRef}
        type="file"
        accept={AUDIO_ACCEPT}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void handleUploadFile(file, null);
        }}
      />
      <input
        ref={rowUploadInputRef}
        type="file"
        accept={AUDIO_ACCEPT}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          const targetId = rowUploadTargetIdRef.current;
          e.target.value = '';
          rowUploadTargetIdRef.current = null;
          if (file && targetId) void handleUploadFile(file, targetId);
        }}
      />

      {/* Add bar: text + quick actions (Message / Assamese Sample / Upload Audio / Record Audio) */}
      <div className="flex flex-col lg:flex-row gap-2">
        <input
          type="text"
          value={newText}
          onChange={(e) => setNewText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && newText.trim()) {
              e.preventDefault();
              handleAddTextMessage();
            }
          }}
          placeholder="Write English or Assamese (অসমীয়া) announcement or label for audio..."
          className={`flex-1 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-cyan-500 ${
            /[\u0980-\u09FF]/.test(newText) ? 'font-tiro text-base' : ''
          }`}
        />
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleAddTextMessage}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold whitespace-nowrap cursor-pointer transition"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Text
          </button>
          <button
            type="button"
            onClick={handleAddAssameseSample}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold whitespace-nowrap cursor-pointer transition font-tiro"
          >
            <Plus className="w-3.5 h-3.5" />
            অসমীয়া Sample
          </button>
          <button
            type="button"
            disabled={busyId === '__new_upload__'}
            onClick={() => newUploadInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs font-extrabold whitespace-nowrap cursor-pointer transition"
          >
            {busyId === '__new_upload__' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Upload className="w-3.5 h-3.5" />
            )}
            Upload Audio
          </button>
          <button
            type="button"
            onClick={() => openRecorder(null)}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold whitespace-nowrap cursor-pointer transition"
          >
            <Mic className="w-3.5 h-3.5" />
            Record Audio
          </button>
        </div>
      </div>

      {/* Built-in Microphone Recorder Panel */}
      {recorderOpen && (
        <div className="rounded-xl border border-rose-300 bg-rose-50/70 p-3 space-y-2.5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                  isRecording ? 'bg-rose-600 animate-pulse' : 'bg-rose-400'
                }`}
              />
              <span className="text-xs font-extrabold text-rose-900 truncate">
                {targetRecorderItem
                  ? `Record Audio for: ${(targetRecorderItem.text || 'Announcement').slice(0, 40)}`
                  : 'Record New Audio Announcement'}
              </span>
            </div>
            <button
              type="button"
              onClick={closeRecorder}
              className="p-1 text-rose-500 hover:text-rose-800 rounded cursor-pointer"
              title="Close recorder"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <input
            type="text"
            value={recorderCaption}
            onChange={(e) => setRecorderCaption(e.target.value)}
            placeholder="Announcement caption / text shown on TV screen..."
            className={`w-full px-3 py-1.5 rounded-lg border border-rose-200 bg-white text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-400 ${
              /[\u0980-\u09FF]/.test(recorderCaption) ? 'font-tiro text-base' : ''
            }`}
          />

          <div className="flex flex-wrap items-center gap-2">
            {!isRecording && !recordedBlob && (
              <button
                type="button"
                onClick={startRecording}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer transition"
              >
                <Mic className="w-3.5 h-3.5" />
                Start Recording
              </button>
            )}

            {isRecording && (
              <>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-rose-300 text-rose-700 text-xs font-black tabular-nums">
                  <span className="w-2 h-2 rounded-full bg-rose-600 animate-ping" />
                  Recording {formatDurationSec(recordElapsedSec)}
                </span>
                <button
                  type="button"
                  onClick={stopRecording}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold cursor-pointer transition"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  Stop
                </button>
              </>
            )}

            {!isRecording && recordedBlob && recordedPreviewUrl && (
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full">
                <audio controls src={recordedPreviewUrl} className="h-9 flex-1 min-w-[200px]" />
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-600 whitespace-nowrap">
                    {formatDurationSec(recordElapsedSec)} · {formatAudioSize(recordedBlob.size)}
                  </span>
                  <button
                    type="button"
                    onClick={startRecording}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Retake
                  </button>
                  <button
                    type="button"
                    disabled={isSavingRecording}
                    onClick={handleSaveRecording}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold cursor-pointer"
                  >
                    {isSavingRecording ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    Save &amp; Upload
                  </button>
                </div>
              </div>
            )}
          </div>
          <p className="text-[11px] text-rose-800/80">
            Voice is compressed automatically so it syncs fast to every browser on your Render site (max 2 min / {formatAudioSize(MAX_AUDIO_FILE_BYTES)}).
          </p>
        </div>
      )}

      {/* Status feedback */}
      {statusMsg && (
        <div
          className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold border ${
            statusMsg.kind === 'error'
              ? 'bg-rose-50 text-rose-700 border-rose-200'
              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
          }`}
        >
          {statusMsg.kind === 'error' ? (
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          )}
          <span className="flex-1">{statusMsg.text}</span>
          <button
            type="button"
            onClick={() => setStatusMsg(null)}
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Active summary strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-slate-600 px-0.5">
        <span className="inline-flex items-center gap-1.5">
          <Volume2 className="w-3.5 h-3.5 text-indigo-600" />
          <span>
            {activeCount} of {items.length} announcement{items.length === 1 ? '' : 's'} active for TV playback
          </span>
        </span>
        <span className="text-slate-500">
          Toggle ON/OFF to choose which audio plays
        </span>
      </div>

      {/* Saved announcements list */}
      {items.length === 0 ? (
        <div className="text-center py-4 text-xs font-medium text-slate-500 bg-white/70 rounded-lg border border-dashed border-slate-300">
          No announcements added yet. Add text, upload MP3/WAV, or record from your microphone above.
        </div>
      ) : (
        <div className="space-y-2">
          {items.map((item, idx) => {
            const isAssamese = /[\u0980-\u09FF]/.test(item.text || '');
            const isEnabled = item.enabled !== false;
            const hasCustom = item.audioMode === 'custom';
            const isBusy = busyId === item.id;
            const isPlaying = playingId === item.id;

            return (
              <div
                key={item.id}
                className={`rounded-xl border transition-all p-2.5 space-y-2 ${
                  isEnabled
                    ? 'bg-white border-slate-200 shadow-xs'
                    : 'bg-slate-100/80 border-slate-200/80 opacity-70'
                }`}
              >
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                  {/* ON / OFF switch */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isEnabled}
                    title={isEnabled ? 'Turn OFF (skip in TV mode)' : 'Turn ON (play in TV mode)'}
                    onClick={() => handleToggleItem(item.id)}
                    className={`relative inline-flex items-center h-6 w-11 rounded-full transition-colors cursor-pointer shrink-0 ${
                      isEnabled ? 'bg-emerald-500' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block w-4 h-4 rounded-full bg-white shadow transform transition-transform ${
                        isEnabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>

                  <span
                    className={`text-[10px] font-black px-1.5 py-0.5 rounded shrink-0 tabular-nums ${
                      isEnabled ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {isEnabled ? 'ON' : 'OFF'}
                  </span>

                  <span className="text-[10px] font-black text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded shrink-0 tabular-nums">
                    #{idx + 1}
                  </span>

                  <input
                    type="text"
                    value={item.text || ''}
                    onChange={(e) => handleUpdateText(item.id, e.target.value)}
                    placeholder="Announcement text..."
                    className={`flex-1 min-w-[160px] text-slate-800 bg-transparent border border-transparent focus:border-indigo-300 focus:bg-slate-50 focus:outline-none rounded px-1.5 py-1 ${
                      isAssamese ? 'font-tiro text-sm sm:text-base' : 'text-xs sm:text-sm'
                    }`}
                  />

                  <div className="flex items-center gap-1 shrink-0 ml-auto">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveItem(idx, -1)}
                      title="Move up"
                      className="p-1 text-slate-400 hover:text-indigo-600 disabled:opacity-30 rounded cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === items.length - 1}
                      onClick={() => handleMoveItem(idx, 1)}
                      title="Move down"
                      className="p-1 text-slate-400 hover:text-indigo-600 disabled:opacity-30 rounded cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteItem(item)}
                      title="Delete announcement"
                      className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Audio source badge + action buttons */}
                <div className="flex flex-wrap items-center justify-between gap-2 pl-0 sm:pl-[86px]">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    {hasCustom ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200 max-w-full">
                        <FileAudio className="w-3 h-3 shrink-0" />
                        <span className="truncate max-w-[160px]">
                          {item.source === 'recorded' ? 'Recorded' : item.audioFileName || 'Uploaded Audio'}
                        </span>
                        {item.audioDurationSec ? (
                          <span className="text-sky-600 tabular-nums">
                            · {formatDurationSec(item.audioDurationSec)}
                          </span>
                        ) : null}
                        {item.audioSizeBytes ? (
                          <span className="text-sky-600 tabular-nums">
                            · {formatAudioSize(item.audioSizeBytes)}
                          </span>
                        ) : null}
                      </span>
                    ) : (
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                          isAssamese
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                        }`}
                      >
                        {isAssamese ? 'Axomiya Studio Voice' : 'IN-EN Studio Voice'}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handlePlayTest(item)}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-bold border cursor-pointer transition ${
                        isPlaying
                          ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300'
                          : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200'
                      }`}
                    >
                      {isPlaying ? (
                        <>
                          <Square className="w-2.5 h-2.5 fill-current" />
                          Stop
                        </>
                      ) : (
                        <>
                          <Play className="w-3 h-3" />
                          Test
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        rowUploadTargetIdRef.current = item.id;
                        rowUploadInputRef.current?.click();
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-bold bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 cursor-pointer disabled:opacity-50"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Upload className="w-3 h-3" />
                      )}
                      {hasCustom ? 'Replace Audio' : 'Upload'}
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => openRecorder(item)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer disabled:opacity-50"
                    >
                      <Mic className="w-3 h-3" />
                      Record
                    </button>

                    {hasCustom && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleRemoveCustomAudio(item)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-200 cursor-pointer disabled:opacity-50"
                      >
                        <X className="w-3 h-3" />
                        Clear Audio
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
