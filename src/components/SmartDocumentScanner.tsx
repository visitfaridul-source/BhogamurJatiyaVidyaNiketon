import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Camera,
  Check,
  Crop,
  Flashlight,
  FlashlightOff,
  RefreshCcw,
  RotateCw,
  ScanLine,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  applyDocumentEnhancement,
  DEFAULT_DOCUMENT_QUAD,
  detectDocumentQuad,
  DocumentQuad,
  EnhancementMode,
  orderQuadCorners,
  Point2D,
  rotateCanvas90,
  warpDocumentQuad,
} from '../lib/documentScanner';
import { optimizeDocumentSource } from '../lib/utils';

interface SmartDocumentScannerProps {
  title: string;
  onCapture: (optimizedDataUrl: string) => void;
  onClose: () => void;
}

const ENHANCEMENT_MODES: Array<{ id: EnhancementMode; label: string }> = [
  { id: 'auto', label: 'Auto Clean BG' },
  { id: 'color', label: 'Color Boost' },
  { id: 'bw', label: 'Crisp B&W' },
  { id: 'original', label: 'Original' },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function quadMaxDelta(a: DocumentQuad, b: DocumentQuad): number {
  let maxD = 0;
  for (let i = 0; i < 4; i++) {
    const d = Math.hypot(a[i].x - b[i].x, a[i].y - b[i].y);
    if (d > maxD) maxD = d;
  }
  return maxD;
}

function quadToSvgPoints(q: DocumentQuad): string {
  return q.map((p) => `${(p.x * 100).toFixed(2)},${(p.y * 100).toFixed(2)}`).join(' ');
}

function quadCutoutPath(q: DocumentQuad): string {
  const outer = 'M0,0 H100 V100 H0 Z';
  const inner = `M${(q[0].x * 100).toFixed(2)},${(q[0].y * 100).toFixed(2)} L${(
    q[1].x * 100
  ).toFixed(2)},${(q[1].y * 100).toFixed(2)} L${(q[2].x * 100).toFixed(2)},${(
    q[2].y * 100
  ).toFixed(2)} L${(q[3].x * 100).toFixed(2)},${(q[3].y * 100).toFixed(2)} Z`;
  return `${outer} ${inner}`;
}

const FOCUS_SETTLE_MS = 1250;
const ANALYSIS_INTERVAL_MS = 125;
const REQUIRED_STABLE_FRAMES = 11;
const MIN_SHARPNESS = 0.25;
const MIN_CONFIDENCE = 0.5;
const MAX_CORNER_DRIFT = 0.022;

export default function SmartDocumentScanner({
  title,
  onCapture,
  onClose,
}: SmartDocumentScannerProps) {
  const [step, setStep] = useState<'camera' | 'review' | 'adjust'>('camera');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [autoCapture, setAutoCapture] = useState(true);
  const [flashOn, setFlashOn] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  // Live detection & focus state
  const [videoAspect, setVideoAspect] = useState<number>(4 / 3);
  const [liveDetected, setLiveDetected] = useState(false);
  const [liveQuad, setLiveQuad] = useState<DocumentQuad>(DEFAULT_DOCUMENT_QUAD);
  const [lockProgress, setLockProgress] = useState(0);
  const [focusMessage, setFocusMessage] = useState('Focusing camera...');

  // Review & crop adjustment state
  const [editableQuad, setEditableQuad] = useState<DocumentQuad>(DEFAULT_DOCUMENT_QUAD);
  const [enhancementMode, setEnhancementMode] = useState<EnhancementMode>('auto');
  const [rawPreviewUrl, setRawPreviewUrl] = useState<string>('');
  const [rawAspect, setRawAspect] = useState<number>(4 / 3);
  const [scannedPreviewUrl, setScannedPreviewUrl] = useState<string>('');
  const [draggingCorner, setDraggingCorner] = useState<number | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const adjustOverlayRef = useRef<HTMLDivElement>(null);

  const rawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const warpedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const finalCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Live tracking refs (avoids stale closures inside rAF loop)
  const smoothedQuadRef = useRef<DocumentQuad>(DEFAULT_DOCUMENT_QUAD);
  const stableFramesRef = useRef(0);
  const autoCapturedLockRef = useRef(false);
  const autoCaptureEnabledRef = useRef(autoCapture);
  const facingModeRef = useRef(facingMode);
  const cameraStartedAtRef = useRef<number>(0);

  useEffect(() => {
    autoCaptureEnabledRef.current = autoCapture;
  }, [autoCapture]);

  useEffect(() => {
    facingModeRef.current = facingMode;
  }, [facingMode]);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          const caps = track.getCapabilities?.() as Record<string, unknown> | undefined;
          if (caps && caps.torch) {
            track
              .applyConstraints({ advanced: [{ torch: false }] } as unknown as MediaTrackConstraints)
              .catch(() => {});
          }
        } catch {
          // Ignore unsupported capability inspection on stop
        }
        track.stop();
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCameraStream = useCallback(
    async (mode: 'environment' | 'user') => {
      setCameraError(null);
      setFlashOn(false);
      setTorchSupported(false);
      setFocusMessage('Focusing camera...');
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Camera is unavailable in this browser. Upload an image to scan it.');
        return;
      }
      try {
        stopCameraStream();
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: mode,
            width: { ideal: 1920 },
            height: { ideal: 1440 },
          },
          audio: false,
        });
        streamRef.current = stream;
        cameraStartedAtRef.current = performance.now();

        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack) {
          try {
            const caps = (videoTrack.getCapabilities?.() || {}) as Record<string, unknown>;
            const hasTorch = Boolean(caps.torch) && mode === 'environment';
            setTorchSupported(hasTorch);

            const focusModes = caps.focusMode;
            if (Array.isArray(focusModes) && focusModes.includes('continuous')) {
              videoTrack
                .applyConstraints({
                  advanced: [{ focusMode: 'continuous' }],
                } as unknown as MediaTrackConstraints)
                .catch(() => {});
            }
          } catch {
            setTorchSupported(false);
          }
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch {
        stopCameraStream();
        setCameraError('Camera permission denied or unavailable. You can upload an image below to auto-scan it.');
      }
    },
    [stopCameraStream]
  );

  const handleToggleFlash = async () => {
    const nextFlash = !flashOn;
    const videoTrack = streamRef.current?.getVideoTracks?.()[0];

    if (videoTrack && torchSupported) {
      try {
        await videoTrack.applyConstraints({
          advanced: [{ torch: nextFlash }],
        } as unknown as MediaTrackConstraints);
        setFlashOn(nextFlash);
        return;
      } catch {
        setTorchSupported(false);
      }
    }

    // Fallback: toggle clean bright screen fill-light when hardware LED torch is unavailable
    setFlashOn(nextFlash);
  };

  const renderWarpedWithMode = useCallback(
    (warpedCanvas: HTMLCanvasElement, mode: EnhancementMode) => {
      const enhanced = applyDocumentEnhancement(warpedCanvas, mode);
      finalCanvasRef.current = enhanced;
      setScannedPreviewUrl(enhanced.toDataURL('image/jpeg', 0.92));
    },
    []
  );

  const processCapturedCanvas = useCallback(
    (rawCanvas: HTMLCanvasElement, initialQuad: DocumentQuad) => {
      setIsProcessing(true);
      try {
        rawCanvasRef.current = rawCanvas;
        setRawAspect(rawCanvas.width / Math.max(1, rawCanvas.height));
        setRawPreviewUrl(rawCanvas.toDataURL('image/jpeg', 0.9));

        const cleanQuad = orderQuadCorners(initialQuad);
        setEditableQuad(cleanQuad);

        const warped = warpDocumentQuad(rawCanvas, cleanQuad, 1280, false);
        warpedCanvasRef.current = warped;
        renderWarpedWithMode(warped, 'auto');
        setEnhancementMode('auto');
        setStep('review');
      } finally {
        setIsProcessing(false);
      }
    },
    [renderWarpedWithMode]
  );

  const captureFromVideo = useCallback(
    (quadToUse: DocumentQuad) => {
      const video = videoRef.current;
      if (!video || !video.videoWidth || !video.videoHeight) return;

      const rawCanvas = document.createElement('canvas');
      rawCanvas.width = video.videoWidth;
      rawCanvas.height = video.videoHeight;
      const ctx = rawCanvas.getContext('2d');
      if (!ctx) return;

      if (facingModeRef.current === 'user') {
        ctx.translate(rawCanvas.width, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, 0, 0, rawCanvas.width, rawCanvas.height);

      stopCameraStream();
      processCapturedCanvas(rawCanvas, quadToUse);
    },
    [processCapturedCanvas, stopCameraStream]
  );

  // Start / stop camera when entering or leaving camera step
  useEffect(() => {
    if (step === 'camera') {
      autoCapturedLockRef.current = false;
      stableFramesRef.current = 0;
      setLockProgress(0);
      setLiveDetected(false);
      startCameraStream(facingMode);
    } else {
      stopCameraStream();
    }
    return () => {
      stopCameraStream();
    };
  }, [step, facingMode, startCameraStream, stopCameraStream]);

  // Real-time live document area detection loop
  useEffect(() => {
    if (step !== 'camera') return;
    let rafId = 0;
    let lastAnalyzeTime = 0;
    let cancelled = false;

    const tick = (now: number) => {
      if (cancelled) return;
      const video = videoRef.current;

      if (
        video &&
        video.readyState >= 2 &&
        video.videoWidth > 0 &&
        video.videoHeight > 0 &&
        now - lastAnalyzeTime >= ANALYSIS_INTERVAL_MS &&
        !autoCapturedLockRef.current
      ) {
        lastAnalyzeTime = now;
        const aspect = video.videoWidth / video.videoHeight;
        setVideoAspect((prev) => (Math.abs(prev - aspect) > 0.02 ? aspect : prev));

        const elapsedSinceStart =
          cameraStartedAtRef.current > 0 ? now - cameraStartedAtRef.current : FOCUS_SETTLE_MS;
        const isWarmingUp = elapsedSinceStart < FOCUS_SETTLE_MS;

        const result = detectDocumentQuad(video, facingModeRef.current === 'user');
        if (result.detected) {
          const prevQuad = smoothedQuadRef.current;
          const nextQuad: DocumentQuad = [
            { x: lerp(prevQuad[0].x, result.quad[0].x, 0.36), y: lerp(prevQuad[0].y, result.quad[0].y, 0.36) },
            { x: lerp(prevQuad[1].x, result.quad[1].x, 0.36), y: lerp(prevQuad[1].y, result.quad[1].y, 0.36) },
            { x: lerp(prevQuad[2].x, result.quad[2].x, 0.36), y: lerp(prevQuad[2].y, result.quad[2].y, 0.36) },
            { x: lerp(prevQuad[3].x, result.quad[3].x, 0.36), y: lerp(prevQuad[3].y, result.quad[3].y, 0.36) },
          ];
          const delta = quadMaxDelta(prevQuad, nextQuad);
          smoothedQuadRef.current = nextQuad;
          setLiveQuad(nextQuad);
          setLiveDetected(true);

          const isSharpEnough = result.sharpness >= MIN_SHARPNESS;
          const isConfidentEnough = result.confidence >= MIN_CONFIDENCE;
          const isSteady = delta < MAX_CORNER_DRIFT;

          if (isWarmingUp) {
            stableFramesRef.current = 0;
            setLockProgress(0);
            setFocusMessage('Focusing camera — hold steady...');
          } else if (!isSharpEnough) {
            stableFramesRef.current = Math.max(0, stableFramesRef.current - 1);
            setLockProgress(Math.round((stableFramesRef.current / REQUIRED_STABLE_FRAMES) * 100));
            setFocusMessage('Sharpening image — hold still...');
          } else if (isSteady && isConfidentEnough) {
            stableFramesRef.current = Math.min(
              REQUIRED_STABLE_FRAMES,
              stableFramesRef.current + 1
            );
            const progress = Math.round(
              (stableFramesRef.current / REQUIRED_STABLE_FRAMES) * 100
            );
            setLockProgress(progress);
            setFocusMessage(
              autoCaptureEnabledRef.current
                ? progress >= 95
                  ? 'Clear & steady — capturing...'
                  : `Seeing clearly — hold steady (${progress}%)`
                : 'Document clear & ready — tap Capture'
            );

            if (
              autoCaptureEnabledRef.current &&
              stableFramesRef.current >= REQUIRED_STABLE_FRAMES
            ) {
              autoCapturedLockRef.current = true;
              captureFromVideo(nextQuad);
              return;
            }
          } else {
            stableFramesRef.current = Math.max(1, stableFramesRef.current - 1);
            const progress = Math.round(
              (stableFramesRef.current / REQUIRED_STABLE_FRAMES) * 100
            );
            setLockProgress(progress);
            setFocusMessage('Keep camera steady inside frame');
          }
        } else {
          stableFramesRef.current = Math.max(0, stableFramesRef.current - 2);
          setLockProgress(Math.round((stableFramesRef.current / REQUIRED_STABLE_FRAMES) * 100));
          if (stableFramesRef.current === 0) {
            setLiveDetected(false);
          }
          setFocusMessage(
            isWarmingUp ? 'Focusing camera...' : 'Point camera at all 4 document edges'
          );
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [step, captureFromVideo]);

  const handleUploadToScan = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onloadend = () => {
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h) return;

        // Downscale extreme camera photos safely to 1800px max edge for crisp & fast warping
        const maxInEdge = 1800;
        let targetW = w;
        let targetH = h;
        if (w > maxInEdge || h > maxInEdge) {
          const r = Math.min(maxInEdge / w, maxInEdge / h);
          targetW = Math.round(w * r);
          targetH = Math.round(h * r);
        }

        const rawCanvas = document.createElement('canvas');
        rawCanvas.width = targetW;
        rawCanvas.height = targetH;
        const ctx = rawCanvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, targetW, targetH);

        const detected = detectDocumentQuad(rawCanvas, false);
        const initialQuad = detected.detected
          ? detected.quad
          : ([
              { x: 0.03, y: 0.03 },
              { x: 0.97, y: 0.03 },
              { x: 0.97, y: 0.97 },
              { x: 0.03, y: 0.97 },
            ] as DocumentQuad);

        stopCameraStream();
        processCapturedCanvas(rawCanvas, initialQuad);
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleModeChange = (mode: EnhancementMode) => {
    setEnhancementMode(mode);
    if (warpedCanvasRef.current) {
      renderWarpedWithMode(warpedCanvasRef.current, mode);
    }
  };

  const handleRotate = () => {
    if (!warpedCanvasRef.current) return;
    const rotated = rotateCanvas90(warpedCanvasRef.current);
    warpedCanvasRef.current = rotated;
    renderWarpedWithMode(rotated, enhancementMode);
  };

  const handleApplyAdjustedCrop = () => {
    if (!rawCanvasRef.current) return;
    const ordered = orderQuadCorners(editableQuad);
    setEditableQuad(ordered);
    const warped = warpDocumentQuad(rawCanvasRef.current, ordered, 1280, false);
    warpedCanvasRef.current = warped;
    renderWarpedWithMode(warped, enhancementMode);
    setStep('review');
  };

  const handleSaveScannedDocument = () => {
    const targetCanvas = finalCanvasRef.current || warpedCanvasRef.current;
    if (!targetCanvas) return;
    const optimized = optimizeDocumentSource(targetCanvas, 1280, 195_000);
    if (optimized) {
      onCapture(optimized);
    }
  };

  const updateDraggedCorner = (clientX: number, clientY: number) => {
    if (draggingCorner === null || !adjustOverlayRef.current) return;
    const rect = adjustOverlayRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = Math.max(0.01, Math.min(0.99, (clientX - rect.left) / rect.width));
    const ny = Math.max(0.01, Math.min(0.99, (clientY - rect.top) / rect.height));
    setEditableQuad((prev) => {
      const next = [...prev] as DocumentQuad;
      next[draggingCorner] = { x: nx, y: ny };
      return next;
    });
  };

  const handleClose = () => {
    setFlashOn(false);
    stopCameraStream();
    onClose();
  };

  const handleHeaderBack = () => {
    if (step === 'adjust') {
      setStep('review');
    } else if (step === 'review') {
      setStep('camera');
    } else {
      handleClose();
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[120] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={handleClose}
    >
      <div
        className="bg-slate-900 text-white rounded-2xl w-full max-w-xl max-h-[94vh] overflow-hidden shadow-2xl border border-slate-700/80 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="px-3 sm:px-4 py-2.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={handleHeaderBack}
              className="min-h-[38px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-100 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              aria-label="Back"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            <ScanLine className="w-4 h-4 text-emerald-400 shrink-0 hidden sm:block" />
            <h3 className="text-sm font-semibold text-white truncate">{title}</h3>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {step === 'camera' && (
              <>
                <button
                  type="button"
                  onClick={handleToggleFlash}
                  disabled={Boolean(cameraError)}
                  className={`min-h-[38px] inline-flex items-center gap-1 px-2.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 ${
                    flashOn
                      ? 'bg-amber-400/20 border-amber-400/70 text-amber-200'
                      : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                  }`}
                  title={
                    flashOn
                      ? 'Turn Flashlight Off'
                      : torchSupported
                        ? 'Turn Flashlight On'
                        : 'Turn Screen Light On'
                  }
                  aria-label={flashOn ? 'Flash Off' : 'Flash On'}
                >
                  {flashOn ? (
                    <Flashlight className="w-4 h-4 text-amber-300" />
                  ) : (
                    <FlashlightOff className="w-4 h-4 text-slate-300" />
                  )}
                  <span>{flashOn ? 'Flash On' : 'Flash Off'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAutoCapture((prev) => !prev)}
                  className={`min-h-[38px] px-2.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    autoCapture
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                      : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  Auto: {autoCapture ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFlashOn(false);
                    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
                  }}
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 transition-colors cursor-pointer"
                  title="Switch Camera"
                  aria-label="Switch Camera"
                >
                  <RefreshCcw className="w-4 h-4" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={handleClose}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg hover:bg-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer"
              aria-label="Close scanner"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Viewport Workspace */}
        <div className="p-3 sm:p-4 flex-1 overflow-y-auto flex flex-col items-center justify-center bg-slate-950/60 min-h-[280px]">
          {step === 'camera' && (
            <div className="w-full flex flex-col items-center gap-3">
              {cameraError ? (
                <div className="w-full rounded-xl border border-slate-700 bg-slate-900/80 p-6 text-center space-y-3">
                  <p className="text-sm text-rose-300 font-medium">{cameraError}</p>
                  <button
                    type="button"
                    onClick={() => uploadInputRef.current?.click()}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
                  >
                    <Upload className="w-4 h-4" /> Choose Photo to Auto-Scan
                  </button>
                </div>
              ) : (
                <div
                  className={`relative w-full max-h-[58vh] rounded-xl overflow-hidden bg-black border shadow-inner flex items-center justify-center transition-all ${
                    flashOn && !torchSupported
                      ? 'border-white ring-8 ring-white/80'
                      : 'border-slate-800'
                  }`}
                  style={{ aspectRatio: `${videoAspect}` }}
                >
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className={`w-full h-full object-contain transition-[filter] ${
                      facingMode === 'user' ? 'scale-x-[-1]' : ''
                    } ${flashOn && !torchSupported ? 'brightness-110' : ''}`}
                  />

                  {/* Screen fill-light border glow when hardware torch isn't available */}
                  {flashOn && !torchSupported && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 border-[14px] border-white/75 rounded-xl"
                    />
                  )}

                  {/* Live Document Boundary Polygon Overlay */}
                  <svg
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    className="pointer-events-none absolute inset-0 w-full h-full"
                  >
                    {liveDetected ? (
                      <>
                        <path
                          d={quadCutoutPath(liveQuad)}
                          fill="rgba(2, 6, 23, 0.48)"
                          fillRule="evenodd"
                        />
                        <polygon
                          points={quadToSvgPoints(liveQuad)}
                          fill="rgba(16, 185, 129, 0.08)"
                          stroke={lockProgress >= 75 ? '#10b981' : '#38bdf8'}
                          strokeWidth="0.9"
                          strokeLinejoin="round"
                        />
                        {liveQuad.map((pt: Point2D, idx: number) => (
                          <circle
                            key={idx}
                            cx={pt.x * 100}
                            cy={pt.y * 100}
                            r="1.7"
                            fill={lockProgress >= 75 ? '#10b981' : '#38bdf8'}
                            stroke="#ffffff"
                            strokeWidth="0.5"
                          />
                        ))}
                      </>
                    ) : (
                      <rect
                        x="8"
                        y="8"
                        width="84"
                        height="84"
                        rx="2"
                        fill="none"
                        stroke="rgba(255,255,255,0.45)"
                        strokeWidth="0.6"
                        strokeDasharray="3 2.5"
                      />
                    )}
                  </svg>

                  {/* Scrim Prompt with Focus & Stability Meter */}
                  <div className="pointer-events-none absolute top-2.5 left-1/2 -translate-x-1/2 max-w-[92%] flex flex-col items-center gap-1">
                    <div className="px-3 py-1.5 rounded-lg bg-slate-950/85 border border-white/15 text-xs font-medium text-white whitespace-nowrap flex items-center gap-2 shadow-sm">
                      <span>{focusMessage}</span>
                    </div>
                    {autoCapture && liveDetected && lockProgress > 0 && (
                      <div className="w-40 h-1.5 rounded-full bg-slate-950/85 overflow-hidden border border-white/15">
                        <div
                          className="h-full bg-emerald-400 transition-[width] duration-100"
                          style={{ width: `${lockProgress}%` }}
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}

              <input
                ref={uploadInputRef}
                type="file"
                accept="image/*"
                onChange={handleUploadToScan}
                className="hidden"
              />
            </div>
          )}

          {step === 'review' && (
            <div className="w-full flex flex-col items-center gap-3">
              <div className="w-full max-h-[54vh] rounded-xl bg-slate-950 border border-slate-800 p-2 flex items-center justify-center overflow-hidden">
                {scannedPreviewUrl ? (
                  <img
                    src={scannedPreviewUrl}
                    alt="Scanned document preview"
                    className="max-h-[50vh] w-auto max-w-full object-contain rounded-lg shadow-md bg-white"
                  />
                ) : (
                  <span className="text-xs text-slate-400">Processing scan...</span>
                )}
              </div>

              {/* Background Auto-Adjust Filter Modes */}
              <div className="w-full flex flex-wrap items-center justify-between gap-2 bg-slate-900/90 border border-slate-800 rounded-xl p-1.5">
                <span className="text-[11px] font-medium text-slate-300 px-2 inline-flex items-center gap-1.5 shrink-0">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                  Background:
                </span>
                <div className="flex flex-wrap items-center gap-1 flex-1 justify-end">
                  {ENHANCEMENT_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleModeChange(m.id)}
                      className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        enhancementMode === m.id
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 'adjust' && rawPreviewUrl && (
            <div className="w-full flex flex-col items-center gap-2.5">
              <p className="text-xs text-slate-300 text-center">
                Drag any corner circle to adjust the cropped document boundary.
              </p>
              <div
                ref={adjustOverlayRef}
                className="relative w-full max-h-[56vh] rounded-xl overflow-hidden bg-black border border-slate-700 touch-none select-none"
                style={{ aspectRatio: `${rawAspect}` }}
                onPointerMove={(e) => {
                  if (draggingCorner !== null) {
                    updateDraggedCorner(e.clientX, e.clientY);
                  }
                }}
                onPointerUp={() => setDraggingCorner(null)}
                onPointerCancel={() => setDraggingCorner(null)}
              >
                <img
                  src={rawPreviewUrl}
                  alt="Adjust document corners"
                  draggable={false}
                  className="w-full h-full object-contain pointer-events-none select-none"
                />

                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 w-full h-full"
                >
                  <path
                    d={quadCutoutPath(editableQuad)}
                    fill="rgba(2, 6, 23, 0.58)"
                    fillRule="evenodd"
                  />
                  <polygon
                    points={quadToSvgPoints(editableQuad)}
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="0.9"
                    strokeLinejoin="round"
                  />
                </svg>

                {editableQuad.map((corner, idx) => (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`Corner handle ${idx + 1}`}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      (e.currentTarget as HTMLButtonElement).setPointerCapture(e.pointerId);
                      setDraggingCorner(idx);
                    }}
                    onPointerMove={(e) => {
                      if (draggingCorner === idx) {
                        updateDraggedCorner(e.clientX, e.clientY);
                      }
                    }}
                    onPointerUp={() => setDraggingCorner(null)}
                    style={{
                      left: `${corner.x * 100}%`,
                      top: `${corner.y * 100}%`,
                    }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center cursor-grab active:cursor-grabbing touch-none"
                  >
                    <span
                      className={`w-5 h-5 rounded-full border-2 border-white shadow-md transition-transform ${
                        draggingCorner === idx
                          ? 'bg-emerald-400 scale-125'
                          : 'bg-emerald-500/90'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Action Bar */}
        <div className="px-4 py-3 bg-slate-950 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
          {step === 'camera' && (
            <>
              <button
                type="button"
                onClick={() => uploadInputRef.current?.click()}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-4 h-4" /> Scan Photo
              </button>

              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={handleClose}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-700 text-xs font-semibold text-slate-300 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back
                </button>
                {!cameraError && (
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() =>
                      captureFromVideo(liveDetected ? liveQuad : DEFAULT_DOCUMENT_QUAD)
                    }
                    className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold shadow-sm whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    {liveDetected ? 'Scan Detected Area' : 'Capture Frame'}
                  </button>
                )}
              </div>
            </>
          )}

          {step === 'review' && (
            <>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setStep('camera')}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Retake
                </button>
                <button
                  type="button"
                  onClick={() => setStep('adjust')}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Crop className="w-3.5 h-3.5" /> Adjust Area
                </button>
                <button
                  type="button"
                  onClick={handleRotate}
                  title="Rotate 90°"
                  aria-label="Rotate 90 degrees"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 cursor-pointer"
                >
                  <RotateCw className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleSaveScannedDocument}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-sm whitespace-nowrap shrink-0 ml-auto cursor-pointer"
              >
                <Check className="w-4 h-4" /> Use Scanned Document
              </button>
            </>
          )}

          {step === 'adjust' && (
            <>
              <button
                type="button"
                onClick={() => setStep('review')}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-700 text-xs font-semibold text-slate-300 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Back
              </button>
              <button
                type="button"
                onClick={handleApplyAdjustedCrop}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 ml-auto cursor-pointer"
              >
                <Check className="w-4 h-4" /> Apply Crop &amp; Auto-Adjust
              </button>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
