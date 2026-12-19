export interface Point2D {
  x: number; // normalized [0..1]
  y: number; // normalized [0..1]
}

export type DocumentQuad = [Point2D, Point2D, Point2D, Point2D]; // TL, TR, BR, BL

export type EnhancementMode = 'auto' | 'color' | 'bw' | 'original';

export interface QuadDetectionResult {
  detected: boolean;
  quad: DocumentQuad;
  confidence: number;
  sharpness: number; // normalized [0..1]
}

export const DEFAULT_DOCUMENT_QUAD: DocumentQuad = [
  { x: 0.08, y: 0.08 },
  { x: 0.92, y: 0.08 },
  { x: 0.92, y: 0.92 },
  { x: 0.08, y: 0.92 },
];

function getSourceDimensions(
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement
): { width: number; height: number } {
  if (source instanceof HTMLVideoElement) {
    return { width: source.videoWidth, height: source.videoHeight };
  }
  if (source instanceof HTMLImageElement) {
    return {
      width: source.naturalWidth || source.width,
      height: source.naturalHeight || source.height,
    };
  }
  return { width: source.width, height: source.height };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function dist(a: Point2D, b: Point2D): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function quadArea(q: DocumentQuad): number {
  let area = 0;
  for (let i = 0; i < 4; i++) {
    const p1 = q[i];
    const p2 = q[(i + 1) % 4];
    area += p1.x * p2.y - p2.x * p1.y;
  }
  return Math.abs(area) * 0.5;
}

function isConvexQuad(q: DocumentQuad): boolean {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i];
    const b = q[(i + 1) % 4];
    const c = q[(i + 2) % 4];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) < 1e-6) return false;
    const s = cross > 0 ? 1 : -1;
    if (sign === 0) sign = s;
    else if (sign !== s) return false;
  }
  return true;
}

function cornerAnglesValid(q: DocumentQuad, w: number, h: number): boolean {
  for (let i = 0; i < 4; i++) {
    const prev = q[(i + 3) % 4];
    const curr = q[i];
    const next = q[(i + 1) % 4];
    const v1x = (prev.x - curr.x) * w;
    const v1y = (prev.y - curr.y) * h;
    const v2x = (next.x - curr.x) * w;
    const v2y = (next.y - curr.y) * h;
    const len1 = Math.hypot(v1x, v1y);
    const len2 = Math.hypot(v2x, v2y);
    if (len1 < 8 || len2 < 8) return false;
    const cosAngle = clamp((v1x * v2x + v1y * v2y) / (len1 * len2), -1, 1);
    const deg = (Math.acos(cosAngle) * 180) / Math.PI;
    if (deg < 52 || deg > 128) return false;
  }
  return true;
}

export function orderQuadCorners(points: Point2D[]): DocumentQuad {
  if (points.length !== 4) return [...DEFAULT_DOCUMENT_QUAD] as DocumentQuad;
  const sortedBySum = [...points].sort((a, b) => a.x + a.y - (b.x + b.y));
  const tl = sortedBySum[0];
  const br = sortedBySum[3];
  const remaining = [sortedBySum[1], sortedBySum[2]].sort(
    (a, b) => a.y - a.x - (b.y - b.x)
  );
  const tr = remaining[0];
  const bl = remaining[1];
  return [
    { x: clamp(tl.x, 0.01, 0.99), y: clamp(tl.y, 0.01, 0.99) },
    { x: clamp(tr.x, 0.01, 0.99), y: clamp(tr.y, 0.01, 0.99) },
    { x: clamp(br.x, 0.01, 0.99), y: clamp(br.y, 0.01, 0.99) },
    { x: clamp(bl.x, 0.01, 0.99), y: clamp(bl.y, 0.01, 0.99) },
  ];
}

interface LineCandidate {
  cos: number;
  sin: number;
  rho: number; // relative to image center
  score: number;
  anchorCoord: number; // y at cx for horizontal, x at cy for vertical
}

function intersectLines(
  hLine: LineCandidate,
  vLine: LineCandidate,
  cx: number,
  cy: number
): Point2D | null {
  const det = hLine.cos * vLine.sin - vLine.cos * hLine.sin;
  if (Math.abs(det) < 0.25) return null;
  const rx = (hLine.rho * vLine.sin - vLine.rho * hLine.sin) / det;
  const ry = (hLine.cos * vLine.rho - vLine.cos * hLine.rho) / det;
  return { x: rx + cx, y: ry + cy };
}

let workCanvas: HTMLCanvasElement | null = null;

/**
 * Detects a document's 4-corner quadrilateral in a live video frame or still image
 * using oriented Sobel edges + dual-axis Hough line scoring + interior contrast check.
 */
export function detectDocumentQuad(
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
  mirrorX = false
): QuadDetectionResult {
  const { width: srcW, height: srcH } = getSourceDimensions(source);
  if (!srcW || !srcH) {
    return { detected: false, quad: DEFAULT_DOCUMENT_QUAD, confidence: 0, sharpness: 0 };
  }

  const W = 180;
  const H = clamp(Math.round((srcH / srcW) * W), 100, 260);

  if (!workCanvas) {
    workCanvas = document.createElement('canvas');
  }
  workCanvas.width = W;
  workCanvas.height = H;
  const ctx = workCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return { detected: false, quad: DEFAULT_DOCUMENT_QUAD, confidence: 0, sharpness: 0 };
  }

  ctx.save();
  if (mirrorX) {
    ctx.translate(W, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, 0, 0, W, H);
  ctx.restore();

  const rgba = ctx.getImageData(0, 0, W, H).data;
  const total = W * H;
  const luma = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    const p = i * 4;
    luma[i] = 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2];
  }

  // 3x3 smoothing to suppress paper grain and fine text noise
  const smooth = new Float32Array(total);
  for (let y = 1; y < H - 1; y++) {
    const row = y * W;
    for (let x = 1; x < W - 1; x++) {
      const idx = row + x;
      smooth[idx] =
        (luma[idx - W - 1] +
          2 * luma[idx - W] +
          luma[idx - W + 1] +
          2 * luma[idx - 1] +
          4 * luma[idx] +
          2 * luma[idx + 1] +
          luma[idx + W - 1] +
          2 * luma[idx + W] +
          luma[idx + W + 1]) /
        16;
    }
  }

  const gxArr = new Float32Array(total);
  const gyArr = new Float32Array(total);
  const magArr = new Float32Array(total);
  let magSum = 0;
  let interiorCount = 0;

  for (let y = 3; y < H - 3; y++) {
    const row = y * W;
    for (let x = 3; x < W - 3; x++) {
      const idx = row + x;
      const gx =
        -smooth[idx - W - 1] +
        smooth[idx - W + 1] -
        2 * smooth[idx - 1] +
        2 * smooth[idx + 1] -
        smooth[idx + W - 1] +
        smooth[idx + W + 1];
      const gy =
        -smooth[idx - W - 1] -
        2 * smooth[idx - W] -
        smooth[idx - W + 1] +
        smooth[idx + W - 1] +
        2 * smooth[idx + W] +
        smooth[idx + W + 1];
      const mag = Math.abs(gx) + Math.abs(gy);
      gxArr[idx] = gx;
      gyArr[idx] = gy;
      magArr[idx] = mag;
      magSum += mag;
      interiorCount++;
    }
  }

  const meanMag = interiorCount > 0 ? magSum / interiorCount : 0;
  const edgeThreshold = clamp(meanMag * 2.1, 30, 95);

  const cx = W * 0.5;
  const cy = H * 0.5;
  const maxRho = Math.ceil(Math.hypot(W, H) * 0.65);
  const rhoBins = maxRho * 2 + 1;

  // Horizontal-ish edge angles (normal near 90 deg -> edge line angle -24..+24 deg)
  const hAngles: Array<{ cos: number; sin: number }> = [];
  for (let deg = 66; deg <= 114; deg += 2) {
    const rad = (deg * Math.PI) / 180;
    hAngles.push({ cos: Math.cos(rad), sin: Math.sin(rad) });
  }

  // Vertical-ish edge angles (normal near 0 deg -> edge line angle -24..+24 deg from vertical)
  const vAngles: Array<{ cos: number; sin: number }> = [];
  for (let deg = -24; deg <= 24; deg += 2) {
    const rad = (deg * Math.PI) / 180;
    vAngles.push({ cos: Math.cos(rad), sin: Math.sin(rad) });
  }

  const hAcc = new Float32Array(hAngles.length * rhoBins);
  const vAcc = new Float32Array(vAngles.length * rhoBins);

  for (let y = 4; y < H - 4; y++) {
    const row = y * W;
    const dy = y - cy;
    for (let x = 4; x < W - 4; x++) {
      const idx = row + x;
      const mag = magArr[idx];
      if (mag < edgeThreshold) continue;

      const agx = Math.abs(gxArr[idx]);
      const agy = Math.abs(gyArr[idx]);
      const dx = x - cx;
      const weight = Math.min(mag, 220);

      if (agy > agx * 1.15) {
        for (let ai = 0; ai < hAngles.length; ai++) {
          const { cos, sin } = hAngles[ai];
          const rhoIdx = Math.round(dx * cos + dy * sin) + maxRho;
          if (rhoIdx >= 0 && rhoIdx < rhoBins) {
            hAcc[ai * rhoBins + rhoIdx] += weight;
          }
        }
      } else if (agx > agy * 1.15) {
        for (let ai = 0; ai < vAngles.length; ai++) {
          const { cos, sin } = vAngles[ai];
          const rhoIdx = Math.round(dx * cos + dy * sin) + maxRho;
          if (rhoIdx >= 0 && rhoIdx < rhoBins) {
            vAcc[ai * rhoBins + rhoIdx] += weight;
          }
        }
      }
    }
  }

  const extractPeaks = (
    acc: Float32Array,
    angles: Array<{ cos: number; sin: number }>,
    isHorizontal: boolean,
    wantLowSide: boolean
  ): LineCandidate[] => {
    const candidates: LineCandidate[] = [];
    for (let ai = 0; ai < angles.length; ai++) {
      const { cos, sin } = angles[ai];
      const base = ai * rhoBins;
      for (let ri = 2; ri < rhoBins - 2; ri++) {
        const val = acc[base + ri];
        if (val < 650) continue;
        // Local 1D peak along rho
        if (val < acc[base + ri - 1] || val < acc[base + ri + 1]) continue;

        const rho = ri - maxRho;
        const anchorCoord = isHorizontal
          ? cy + rho / (Math.abs(sin) > 0.2 ? sin : 1)
          : cx + rho / (Math.abs(cos) > 0.2 ? cos : 1);

        if (isHorizontal) {
          if (wantLowSide && (anchorCoord < H * 0.02 || anchorCoord > H * 0.48)) continue;
          if (!wantLowSide && (anchorCoord < H * 0.52 || anchorCoord > H * 0.98)) continue;
        } else {
          if (wantLowSide && (anchorCoord < W * 0.02 || anchorCoord > W * 0.48)) continue;
          if (!wantLowSide && (anchorCoord < W * 0.52 || anchorCoord > W * 0.98)) continue;
        }

        candidates.push({ cos, sin, rho, score: val, anchorCoord });
      }
    }

    candidates.sort((a, b) => b.score - a.score);
    const chosen: LineCandidate[] = [];
    for (const c of candidates) {
      const tooClose = chosen.some(
        (existing) => Math.abs(existing.anchorCoord - c.anchorCoord) < 10
      );
      if (!tooClose) {
        chosen.push(c);
        if (chosen.length >= 4) break;
      }
    }
    return chosen;
  };

  const topLines = extractPeaks(hAcc, hAngles, true, true);
  const bottomLines = extractPeaks(hAcc, hAngles, true, false);
  const leftLines = extractPeaks(vAcc, vAngles, false, true);
  const rightLines = extractPeaks(vAcc, vAngles, false, false);

  const measureSharpness = (quadForBox?: DocumentQuad): number => {
    let minX = Math.round(W * 0.18);
    let maxX = Math.round(W * 0.82);
    let minY = Math.round(H * 0.18);
    let maxY = Math.round(H * 0.82);

    if (quadForBox) {
      const xs = quadForBox.map((p) => p.x * W);
      const ys = quadForBox.map((p) => p.y * H);
      minX = clamp(Math.floor(Math.min(...xs)) - 2, 2, W - 4);
      maxX = clamp(Math.ceil(Math.max(...xs)) + 2, minX + 4, W - 3);
      minY = clamp(Math.floor(Math.min(...ys)) - 2, 2, H - 4);
      maxY = clamp(Math.ceil(Math.max(...ys)) + 2, minY + 4, H - 3);
    }

    let lapSum = 0;
    let crispHits = 0;
    let count = 0;
    for (let y = minY; y <= maxY; y += 2) {
      const row = y * W;
      for (let x = minX; x <= maxX; x += 2) {
        const idx = row + x;
        const lap = Math.abs(
          4 * luma[idx] - luma[idx - 1] - luma[idx + 1] - luma[idx - W] - luma[idx + W]
        );
        lapSum += Math.min(lap, 95);
        if (lap >= 14) crispHits++;
        count++;
      }
    }
    if (count < 20) return 0;
    const meanLap = lapSum / count;
    const crispRatio = crispHits / count;
    return clamp((meanLap / 20) * 0.55 + (crispRatio / 0.28) * 0.45, 0, 1);
  };

  if (
    topLines.length === 0 ||
    bottomLines.length === 0 ||
    leftLines.length === 0 ||
    rightLines.length === 0
  ) {
    return {
      detected: false,
      quad: DEFAULT_DOCUMENT_QUAD,
      confidence: 0,
      sharpness: measureSharpness(),
    };
  }

  const sampleEdgeStrengthAndContrast = (p1: Point2D, p2: Point2D, center: Point2D): number => {
    const steps = 16;
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy);
    if (len < 12) return 0;

    // Outward normal away from quad center
    let nx = -dy / len;
    let ny = dx / len;
    const midX = (p1.x + p2.x) * 0.5;
    const midY = (p1.y + p2.y) * 0.5;
    if ((center.x - midX) * nx + (center.y - midY) * ny > 0) {
      nx = -nx;
      ny = -ny;
    }

    let strongEdgeHits = 0;
    let contrastSum = 0;
    let validSamples = 0;

    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const sx = p1.x + dx * t;
      const sy = p1.y + dy * t;
      const ix = Math.round(sx);
      const iy = Math.round(sy);
      if (ix < 2 || ix >= W - 2 || iy < 2 || iy >= H - 2) continue;

      let localMaxMag = 0;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const m = magArr[(iy + oy) * W + (ix + ox)];
          if (m > localMaxMag) localMaxMag = m;
        }
      }
      if (localMaxMag >= edgeThreshold) {
        strongEdgeHits += Math.min(1.3, localMaxMag / Math.max(edgeThreshold, 40));
      }

      const inX = clamp(Math.round(sx - nx * 4), 0, W - 1);
      const inY = clamp(Math.round(sy - ny * 4), 0, H - 1);
      const outX = clamp(Math.round(sx + nx * 4), 0, W - 1);
      const outY = clamp(Math.round(sy + ny * 4), 0, H - 1);
      contrastSum += Math.abs(luma[inY * W + inX] - luma[outY * W + outX]);
      validSamples++;
    }

    if (validSamples < 8) return 0;
    const edgeRatio = strongEdgeHits / validSamples;
    const avgContrast = contrastSum / validSamples;
    return edgeRatio * 0.72 + Math.min(1, avgContrast / 38) * 0.28;
  };

  let bestQuad: DocumentQuad | null = null;
  let bestScore = 0;

  for (const t of topLines) {
    for (const b of bottomLines) {
      if (b.anchorCoord - t.anchorCoord < H * 0.26) continue;
      for (const l of leftLines) {
        for (const r of rightLines) {
          if (r.anchorCoord - l.anchorCoord < W * 0.26) continue;

          const tlPx = intersectLines(t, l, cx, cy);
          const trPx = intersectLines(t, r, cx, cy);
          const brPx = intersectLines(b, r, cx, cy);
          const blPx = intersectLines(b, l, cx, cy);
          if (!tlPx || !trPx || !brPx || !blPx) continue;

          const normQuad: DocumentQuad = [
            { x: tlPx.x / W, y: tlPx.y / H },
            { x: trPx.x / W, y: trPx.y / H },
            { x: brPx.x / W, y: brPx.y / H },
            { x: blPx.x / W, y: blPx.y / H },
          ];

          const inBounds = normQuad.every(
            (p) => p.x >= -0.04 && p.x <= 1.04 && p.y >= -0.04 && p.y <= 1.04
          );
          if (!inBounds) continue;
          if (!isConvexQuad(normQuad)) continue;
          if (!cornerAnglesValid(normQuad, W, H)) continue;

          const area = quadArea(normQuad);
          if (area < 0.14 || area > 0.94) continue;

          const centerPx = {
            x: (tlPx.x + trPx.x + brPx.x + blPx.x) * 0.25,
            y: (tlPx.y + trPx.y + brPx.y + blPx.y) * 0.25,
          };

          const sTop = sampleEdgeStrengthAndContrast(tlPx, trPx, centerPx);
          const sRight = sampleEdgeStrengthAndContrast(trPx, brPx, centerPx);
          const sBottom = sampleEdgeStrengthAndContrast(brPx, blPx, centerPx);
          const sLeft = sampleEdgeStrengthAndContrast(blPx, tlPx, centerPx);

          const minSide = Math.min(sTop, sRight, sBottom, sLeft);
          const avgSide = (sTop + sRight + sBottom + sLeft) * 0.25;
          if (minSide < 0.22) continue;

          const combinedScore = avgSide * 0.72 + minSide * 0.28 + area * 0.08;
          if (combinedScore > bestScore) {
            bestScore = combinedScore;
            bestQuad = [
              { x: clamp(normQuad[0].x, 0.01, 0.99), y: clamp(normQuad[0].y, 0.01, 0.99) },
              { x: clamp(normQuad[1].x, 0.01, 0.99), y: clamp(normQuad[1].y, 0.01, 0.99) },
              { x: clamp(normQuad[2].x, 0.01, 0.99), y: clamp(normQuad[2].y, 0.01, 0.99) },
              { x: clamp(normQuad[3].x, 0.01, 0.99), y: clamp(normQuad[3].y, 0.01, 0.99) },
            ];
          }
        }
      }
    }
  }

  const confidence = clamp(bestScore, 0, 1);
  if (!bestQuad || confidence < 0.46) {
    return {
      detected: false,
      quad: DEFAULT_DOCUMENT_QUAD,
      confidence,
      sharpness: measureSharpness(),
    };
  }

  return {
    detected: true,
    quad: bestQuad,
    confidence,
    sharpness: measureSharpness(bestQuad),
  };
}

/**
 * Solves 8x8 linear system (Gaussian elimination with partial pivoting)
 * for 2D projective homography mapping dst (0,0)-(w,h) to src quad.
 */
function computeHomography(
  dstPts: [Point2D, Point2D, Point2D, Point2D],
  srcPts: [Point2D, Point2D, Point2D, Point2D]
): number[] {
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const x = dstPts[i].x;
    const y = dstPts[i].y;
    const u = srcPts[i].x;
    const v = srcPts[i].y;
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }

  const n = 8;
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(A[row][col]) > Math.abs(A[pivot][col])) {
        pivot = row;
      }
    }
    [A[col], A[pivot]] = [A[pivot], A[col]];
    [b[col], b[pivot]] = [b[pivot], b[col]];

    const div = A[col][col] || 1e-12;
    for (let j = col; j < n; j++) A[col][j] /= div;
    b[col] /= div;

    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = A[row][col];
      for (let j = col; j < n; j++) {
        A[row][j] -= factor * A[col][j];
      }
      b[row] -= factor * b[col];
    }
  }

  return [b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], 1];
}

/**
 * Perspective-warps the selected 4-corner document quadrilateral into a crisp flat rectangle
 * with bilinear interpolation.
 */
export function warpDocumentQuad(
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
  quad: DocumentQuad,
  maxEdge = 1280,
  mirrorX = false
): HTMLCanvasElement {
  const { width: srcW, height: srcH } = getSourceDimensions(source);
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = srcW;
  srcCanvas.height = srcH;
  const sCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
  if (!sCtx) return srcCanvas;

  sCtx.save();
  if (mirrorX) {
    sCtx.translate(srcW, 0);
    sCtx.scale(-1, 1);
  }
  sCtx.drawImage(source, 0, 0, srcW, srcH);
  sCtx.restore();

  const ordered = orderQuadCorners(quad);
  const pxQuad: [Point2D, Point2D, Point2D, Point2D] = [
    { x: ordered[0].x * srcW, y: ordered[0].y * srcH },
    { x: ordered[1].x * srcW, y: ordered[1].y * srcH },
    { x: ordered[2].x * srcW, y: ordered[2].y * srcH },
    { x: ordered[3].x * srcW, y: ordered[3].y * srcH },
  ];

  const widthTop = dist(pxQuad[0], pxQuad[1]);
  const widthBottom = dist(pxQuad[3], pxQuad[2]);
  const heightLeft = dist(pxQuad[0], pxQuad[3]);
  const heightRight = dist(pxQuad[1], pxQuad[2]);

  let outW = Math.max(200, Math.round(Math.max(widthTop, widthBottom)));
  let outH = Math.max(200, Math.round(Math.max(heightLeft, heightRight)));

  const currentMax = Math.max(outW, outH);
  if (currentMax > maxEdge) {
    const scale = maxEdge / currentMax;
    outW = Math.max(200, Math.round(outW * scale));
    outH = Math.max(200, Math.round(outH * scale));
  }

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const oCtx = outCanvas.getContext('2d');
  if (!oCtx) return srcCanvas;

  const srcData = sCtx.getImageData(0, 0, srcW, srcH).data;
  const dstImg = oCtx.createImageData(outW, outH);
  const dstData = dstImg.data;

  const H = computeHomography(
    [
      { x: 0, y: 0 },
      { x: outW - 1, y: 0 },
      { x: outW - 1, y: outH - 1 },
      { x: 0, y: outH - 1 },
    ],
    pxQuad
  );

  const maxSrcX = srcW - 1;
  const maxSrcY = srcH - 1;

  for (let y = 0; y < outH; y++) {
    const h01y = H[1] * y + H[2];
    const h34y = H[4] * y + H[5];
    const h67y = H[7] * y + H[8];
    const dstRow = y * outW * 4;

    for (let x = 0; x < outW; x++) {
      const w = H[6] * x + h67y;
      const sx = (H[0] * x + h01y) / w;
      const sy = (H[3] * x + h34y) / w;

      const cx = sx < 0 ? 0 : sx > maxSrcX ? maxSrcX : sx;
      const cy = sy < 0 ? 0 : sy > maxSrcY ? maxSrcY : sy;

      const x0 = cx | 0;
      const y0 = cy | 0;
      const x1 = x0 < maxSrcX ? x0 + 1 : x0;
      const y1 = y0 < maxSrcY ? y0 + 1 : y0;
      const fx = cx - x0;
      const fy = cy - y0;
      const ifx = 1 - fx;
      const ify = 1 - fy;

      const w00 = ifx * ify;
      const w10 = fx * ify;
      const w01 = ifx * fy;
      const w11 = fx * fy;

      const i00 = (y0 * srcW + x0) * 4;
      const i10 = (y0 * srcW + x1) * 4;
      const i01 = (y1 * srcW + x0) * 4;
      const i11 = (y1 * srcW + x1) * 4;

      const outIdx = dstRow + x * 4;
      dstData[outIdx] =
        srcData[i00] * w00 + srcData[i10] * w10 + srcData[i01] * w01 + srcData[i11] * w11;
      dstData[outIdx + 1] =
        srcData[i00 + 1] * w00 +
        srcData[i10 + 1] * w10 +
        srcData[i01 + 1] * w01 +
        srcData[i11 + 1] * w11;
      dstData[outIdx + 2] =
        srcData[i00 + 2] * w00 +
        srcData[i10 + 2] * w10 +
        srcData[i01 + 2] * w01 +
        srcData[i11 + 2] * w11;
      dstData[outIdx + 3] = 255;
    }
  }

  oCtx.putImageData(dstImg, 0, 0);
  return outCanvas;
}

/**
 * Automatically adjusts document background & lighting:
 * - Estimates coarse spatial illumination map across the document to flatten shadows & warm color casts
 * - Preserves dark ink, stamps, seals, and embedded ID/admit card photos cleanly
 */
export function applyDocumentEnhancement(
  sourceCanvas: HTMLCanvasElement,
  mode: EnhancementMode
): HTMLCanvasElement {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const oCtx = out.getContext('2d');
  const sCtx = sourceCanvas.getContext('2d', { willReadFrequently: true });
  if (!oCtx || !sCtx) return sourceCanvas;

  if (mode === 'original') {
    oCtx.drawImage(sourceCanvas, 0, 0);
    return out;
  }

  const srcImg = sCtx.getImageData(0, 0, w, h);
  const src = srcImg.data;
  const dstImg = oCtx.createImageData(w, h);
  const dst = dstImg.data;

  // Coarse grid (8x8 pixel blocks) to estimate local paper background illumination
  const blockSize = 8;
  const gw = Math.max(2, Math.ceil(w / blockSize));
  const gh = Math.max(2, Math.ceil(h / blockSize));
  const gridR = new Float32Array(gw * gh);
  const gridG = new Float32Array(gw * gh);
  const gridB = new Float32Array(gw * gh);
  const gridL = new Float32Array(gw * gh);

  for (let gy = 0; gy < gh; gy++) {
    const y0 = gy * blockSize;
    const y1 = Math.min(h, y0 + blockSize);
    for (let gx = 0; gx < gw; gx++) {
      const x0 = gx * blockSize;
      const x1 = Math.min(w, x0 + blockSize);

      // Track brightest neutral/paper pixels inside this block (avoid dark text/ink bias)
      let bestL = -1;
      let secL = -1;
      let br = 220;
      let bg = 220;
      let bb = 220;
      let sr = 220;
      let sg = 220;
      let sb = 220;

      for (let y = y0; y < y1; y += 2) {
        const row = y * w * 4;
        for (let x = x0; x < x1; x += 2) {
          const idx = row + x * 4;
          const r = src[idx];
          const g = src[idx + 1];
          const b = src[idx + 2];
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          if (lum > bestL) {
            secL = bestL;
            sr = br;
            sg = bg;
            sb = bb;
            bestL = lum;
            br = r;
            bg = g;
            bb = b;
          } else if (lum > secL) {
            secL = lum;
            sr = r;
            sg = g;
            sb = b;
          }
        }
      }

      const gIdx = gy * gw + gx;
      if (secL > 0) {
        gridR[gIdx] = (br + sr) * 0.5;
        gridG[gIdx] = (bg + sg) * 0.5;
        gridB[gIdx] = (bb + sb) * 0.5;
        gridL[gIdx] = (bestL + secL) * 0.5;
      } else {
        gridR[gIdx] = br;
        gridG[gIdx] = bg;
        gridB[gIdx] = bb;
        gridL[gIdx] = Math.max(bestL, 120);
      }
    }
  }

  // Estimate global paper reference (85th percentile of block brightness)
  const sortedL = Float32Array.from(gridL).sort();
  const refL = Math.max(115, sortedL[Math.floor(sortedL.length * 0.85)] || 225);

  // Clamp unusually dark blocks (like embedded portrait photo areas) toward safe paper floor
  // so photos/stamps keep natural tone while paper shadows normalize cleanly
  const minPaperFloor = refL * 0.58;
  for (let i = 0; i < gw * gh; i++) {
    if (gridL[i] < minPaperFloor && gridL[i] > 1) {
      const lift = minPaperFloor / gridL[i];
      gridR[i] = Math.min(255, gridR[i] * lift);
      gridG[i] = Math.min(255, gridG[i] * lift);
      gridB[i] = Math.min(255, gridB[i] * lift);
    }
  }

  // Smooth illumination field (3 passes of 3x3 box blur on coarse grid)
  const tmpR = new Float32Array(gw * gh);
  const tmpG = new Float32Array(gw * gh);
  const tmpB = new Float32Array(gw * gh);

  for (let pass = 0; pass < 3; pass++) {
    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let cnt = 0;
        for (let oy = -2; oy <= 2; oy++) {
          const ny = gy + oy;
          if (ny < 0 || ny >= gh) continue;
          for (let ox = -2; ox <= 2; ox++) {
            const nx = gx + ox;
            if (nx < 0 || nx >= gw) continue;
            const k = ny * gw + nx;
            sumR += gridR[k];
            sumG += gridG[k];
            sumB += gridB[k];
            cnt++;
          }
        }
        const idx = gy * gw + gx;
        tmpR[idx] = sumR / cnt;
        tmpG[idx] = sumG / cnt;
        tmpB[idx] = sumB / cnt;
      }
    }
    gridR.set(tmpR);
    gridG.set(tmpG);
    gridB.set(tmpB);
  }

  const strength = mode === 'color' ? 0.62 : 1.0;

  for (let y = 0; y < h; y++) {
    const gyf = clamp(y / blockSize - 0.5, 0, gh - 1);
    const gy0 = gyf | 0;
    const gy1 = gy0 < gh - 1 ? gy0 + 1 : gy0;
    const fy = gyf - gy0;
    const ify = 1 - fy;

    const row = y * w * 4;
    for (let x = 0; x < w; x++) {
      const gxf = clamp(x / blockSize - 0.5, 0, gw - 1);
      const gx0 = gxf | 0;
      const gx1 = gx0 < gw - 1 ? gx0 + 1 : gx0;
      const fx = gxf - gx0;
      const ifx = 1 - fx;

      const w00 = ifx * ify;
      const w10 = fx * ify;
      const w01 = ifx * fy;
      const w11 = fx * fy;

      const i00 = gy0 * gw + gx0;
      const i10 = gy0 * gw + gx1;
      const i01 = gy1 * gw + gx0;
      const i11 = gy1 * gw + gx1;

      const bgR = Math.max(
        55,
        gridR[i00] * w00 + gridR[i10] * w10 + gridR[i01] * w01 + gridR[i11] * w11
      );
      const bgG = Math.max(
        55,
        gridG[i00] * w00 + gridG[i10] * w10 + gridG[i01] * w01 + gridG[i11] * w11
      );
      const bgB = Math.max(
        55,
        gridB[i00] * w00 + gridB[i10] * w10 + gridB[i01] * w01 + gridB[i11] * w11
      );

      const idx = row + x * 4;
      const r = src[idx];
      const g = src[idx + 1];
      const b = src[idx + 2];

      // Illumination normalization ratio capped to avoid blowing noise up
      const gainR = Math.min(2.15, 252 / bgR);
      const gainG = Math.min(2.15, 252 / bgG);
      const gainB = Math.min(2.15, 252 / bgB);

      let nr = r * (1 - strength + strength * gainR);
      let ng = g * (1 - strength + strength * gainG);
      let nb = b * (1 - strength + strength * gainB);

      if (mode === 'bw') {
        const lum = 0.299 * nr + 0.587 * ng + 0.114 * nb;
        // High-contrast clean paper snap for crisp monochrome scans
        let bwVal = lum;
        if (lum >= 205) bwVal = 255;
        else if (lum <= 95) bwVal = Math.max(0, lum * 0.68);
        else bwVal = ((lum - 95) / 110) * 185 + 65;
        nr = ng = nb = clamp(bwVal, 0, 255);
      } else if (mode === 'auto') {
        const maxC = Math.max(nr, ng, nb);
        const minC = Math.min(nr, ng, nb);
        const chroma = maxC - minC;

        // Softly whiten near-neutral bright paper regions so uneven shadows turn clean white
        if (minC > 205 && chroma < 28) {
          const whiteBlend = clamp((minC - 205) / 36, 0, 1);
          nr = nr + (255 - nr) * whiteBlend * 0.9;
          ng = ng + (255 - ng) * whiteBlend * 0.9;
          nb = nb + (255 - nb) * whiteBlend * 0.9;
        } else {
          // Subtle ink & text darkening curve below paper white
          const gammaLift = (c: number) => {
            const t = clamp(c / 255, 0, 1);
            return Math.pow(t, 1.14) * 255;
          };
          nr = gammaLift(nr);
          ng = gammaLift(ng);
          nb = gammaLift(nb);
        }
      } else {
        // 'color' mode: crisp vibrancy + mild bright highlight lift
        const avg = (nr + ng + nb) / 3;
        const satBoost = 1.12;
        nr = avg + (nr - avg) * satBoost;
        ng = avg + (ng - avg) * satBoost;
        nb = avg + (nb - avg) * satBoost;
        const minC = Math.min(nr, ng, nb);
        if (minC > 224 && Math.max(nr, ng, nb) - minC < 22) {
          const lift = (minC - 224) / 31;
          nr += (255 - nr) * lift * 0.65;
          ng += (255 - ng) * lift * 0.65;
          nb += (255 - nb) * lift * 0.65;
        }
      }

      dst[idx] = clamp(nr, 0, 255);
      dst[idx + 1] = clamp(ng, 0, 255);
      dst[idx + 2] = clamp(nb, 0, 255);
      dst[idx + 3] = 255;
    }
  }

  oCtx.putImageData(dstImg, 0, 0);
  return out;
}

export function rotateCanvas90(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = canvas.height;
  out.height = canvas.width;
  const ctx = out.getContext('2d');
  if (!ctx) return canvas;
  ctx.translate(out.width, 0);
  ctx.rotate(Math.PI / 2);
  ctx.drawImage(canvas, 0, 0);
  return out;
}
