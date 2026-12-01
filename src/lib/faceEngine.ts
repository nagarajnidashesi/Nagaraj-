export interface FaceDetectionResult {
  detected: boolean;
  box: { x: number; y: number; w: number; h: number };
  lumaVariance: number;
  skinRatio: number;
  detectorSource: 'native_facedetector' | 'skin_luma_cv';
  reason?: string;
}

interface NativeFaceDetectorInstance {
  detect: (input: HTMLCanvasElement) => Promise<Array<{ boundingBox: DOMRectReadOnly }>>;
}

declare global {
  interface Window {
    FaceDetector?: new (options?: { fastMode?: boolean; maxDetectedFaces?: number }) => NativeFaceDetectorInstance;
  }
}

function isSkinPixel(r: number, g: number, b: number): boolean {
  // YCbCr + RGB illumination-robust skin chromaticity bounds
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  const maxVal = Math.max(r, g, b);
  const minVal = Math.min(r, g, b);
  return (
    r > 55 &&
    g > 30 &&
    b > 20 &&
    maxVal - minVal > 10 &&
    cb >= 77 &&
    cb <= 129 &&
    cr >= 133 &&
    cr <= 176
  );
}

export async function detectFaceBox(canvas: HTMLCanvasElement): Promise<FaceDetectionResult> {
  const width = canvas.width;
  const height = canvas.height;
  if (width < 40 || height < 40) {
    return {
      detected: false,
      box: { x: 0, y: 0, w: 0, h: 0 },
      lumaVariance: 0,
      skinRatio: 0,
      detectorSource: 'skin_luma_cv',
      reason: 'Camera frame not ready yet.',
    };
  }

  // Try native browser FaceDetector API when available
  if (typeof window !== 'undefined' && typeof window.FaceDetector === 'function') {
    try {
      const detector = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 1 });
      const faces = await detector.detect(canvas);
      if (faces.length > 0) {
        const bb = faces[0].boundingBox;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        let variance = 25;
        if (ctx) {
          const sample = ctx.getImageData(
            Math.max(0, Math.floor(bb.x)),
            Math.max(0, Math.floor(bb.y)),
            Math.max(8, Math.min(width - Math.floor(bb.x), Math.floor(bb.width))),
            Math.max(8, Math.min(height - Math.floor(bb.y), Math.floor(bb.height)))
          ).data;
          let sum = 0;
          let sumSq = 0;
          let count = 0;
          for (let i = 0; i < sample.length; i += 16) {
            const y = 0.299 * sample[i] + 0.587 * sample[i + 1] + 0.114 * sample[i + 2];
            sum += y;
            sumSq += y * y;
            count++;
          }
          const mean = sum / Math.max(1, count);
          variance = Math.sqrt(Math.max(0, sumSq / Math.max(1, count) - mean * mean));
        }
        return {
          detected: true,
          box: {
            x: Math.max(0, Math.round(bb.x)),
            y: Math.max(0, Math.round(bb.y)),
            w: Math.round(bb.width),
            h: Math.round(bb.height),
          },
          lumaVariance: Number(variance.toFixed(2)),
          skinRatio: 0.45,
          detectorSource: 'native_facedetector',
        };
      }
    } catch {
      // Fallback gracefully to pixel-based detector
    }
  }

  // Fallback real pixel-level CV detector (skin chromaticity + luminance variance)
  const probeW = 96;
  const probeH = 72;
  const off = document.createElement('canvas');
  off.width = probeW;
  off.height = probeH;
  const octx = off.getContext('2d', { willReadFrequently: true });
  if (!octx) {
    return {
      detected: false,
      box: { x: 0, y: 0, w: 0, h: 0 },
      lumaVariance: 0,
      skinRatio: 0,
      detectorSource: 'skin_luma_cv',
      reason: 'Canvas 2D context unavailable.',
    };
  }
  octx.drawImage(canvas, 0, 0, probeW, probeH);
  const { data } = octx.getImageData(0, 0, probeW, probeH);

  let minX = probeW;
  let minY = probeH;
  let maxX = 0;
  let maxY = 0;
  let skinCount = 0;
  let sumLuma = 0;
  let sumLumaSq = 0;
  const totalPixels = probeW * probeH;

  for (let y = 4; y < probeH - 4; y++) {
    for (let x = 8; x < probeW - 8; x++) {
      const idx = (y * probeW + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      sumLuma += luma;
      sumLumaSq += luma * luma;

      if (isSkinPixel(r, g, b)) {
        skinCount++;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  const skinRatio = skinCount / totalPixels;
  const meanLuma = sumLuma / totalPixels;
  const lumaVariance = Math.sqrt(Math.max(0, sumLumaSq / totalPixels - meanLuma * meanLuma));

  const bw = maxX - minX;
  const bh = maxY - minY;

  if (skinRatio < 0.04 || bw < 14 || bh < 16) {
    return {
      detected: false,
      box: { x: 0, y: 0, w: 0, h: 0 },
      lumaVariance: Number(lumaVariance.toFixed(2)),
      skinRatio: Number(skinRatio.toFixed(3)),
      detectorSource: 'skin_luma_cv',
      reason:
        lumaVariance < 8
          ? 'Camera view appears occluded or too dark. Ensure proper lighting.'
          : 'No face detected inside the frame. Center your face clearly in good light.',
    };
  }

  if (lumaVariance < 12) {
    return {
      detected: false,
      box: { x: 0, y: 0, w: 0, h: 0 },
      lumaVariance: Number(lumaVariance.toFixed(2)),
      skinRatio: Number(skinRatio.toFixed(3)),
      detectorSource: 'skin_luma_cv',
      reason: 'Low facial contrast detected. Improve lighting before capturing.',
    };
  }

  const scaleX = width / probeW;
  const scaleY = height / probeH;
  const padX = Math.round(bw * 0.12 * scaleX);
  const padY = Math.round(bh * 0.12 * scaleY);

  const bx = Math.max(0, Math.round(minX * scaleX) - padX);
  const by = Math.max(0, Math.round(minY * scaleY) - padY);
  const bWidth = Math.min(width - bx, Math.round(bw * scaleX) + padX * 2);
  const bHeight = Math.min(height - by, Math.round(bh * scaleY) + padY * 2);

  return {
    detected: true,
    box: { x: bx, y: by, w: bWidth, h: bHeight },
    lumaVariance: Number(lumaVariance.toFixed(2)),
    skinRatio: Number(skinRatio.toFixed(3)),
    detectorSource: 'skin_luma_cv',
  };
}

/**
 * Extracts a 64-dimensional L2-normalized spatial luminance + gradient descriptor
 * from the detected face bounding box (32x32 crop -> 8x8 blocks).
 */
export function extractFaceDescriptor(
  canvas: HTMLCanvasElement,
  box: { x: number; y: number; w: number; h: number }
): number[] {
  const size = 32;
  const crop = document.createElement('canvas');
  crop.width = size;
  crop.height = size;
  const ctx = crop.getContext('2d', { willReadFrequently: true });
  if (!ctx) return new Array(64).fill(0);

  ctx.drawImage(canvas, box.x, box.y, box.w, box.h, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);

  const gray = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    const p = i * 4;
    gray[i] = (0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]) / 255;
  }

  // 8x8 grid: 4x4 pixels per cell -> 64 cells combining normalized intensity & local edge energy
  const raw: number[] = [];
  for (let gy = 0; gy < 8; gy++) {
    for (let gx = 0; gx < 8; gx++) {
      let sum = 0;
      let edgeSum = 0;
      for (let py = 0; py < 4; py++) {
        for (let px = 0; px < 4; px++) {
          const y = gy * 4 + py;
          const x = gx * 4 + px;
          const val = gray[y * size + x];
          sum += val;
          const right = gray[y * size + Math.min(size - 1, x + 1)];
          const down = gray[Math.min(size - 1, y + 1) * size + x];
          edgeSum += Math.abs(val - right) + Math.abs(val - down);
        }
      }
      // Combine spatial illumination structure + local gradient energy
      raw.push(sum / 16 + 0.65 * (edgeSum / 16));
    }
  }

  // Zero-mean center and L2-normalize so global brightness shifts don't distort identity distance
  const mean = raw.reduce((a, b) => a + b, 0) / raw.length;
  const centered = raw.map((v) => v - mean);
  const norm = Math.sqrt(centered.reduce((s, v) => s + v * v, 0)) || 1;
  return centered.map((v) => Number((v / norm).toFixed(5)));
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0) return 0;
  // Clamp to [0, 1] similarity score
  return Math.max(0, Math.min(1, dot / denom));
}

export function captureFrameSignature(canvas: HTMLCanvasElement): Uint8ClampedArray | null {
  const thumb = document.createElement('canvas');
  thumb.width = 48;
  thumb.height = 36;
  const ctx = thumb.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(canvas, 0, 0, 48, 36);
  return ctx.getImageData(0, 0, 48, 36).data;
}

export function computeFrameMotionDelta(
  prev: Uint8ClampedArray | null,
  curr: Uint8ClampedArray | null
): number {
  if (!prev || !curr || prev.length !== curr.length) return 0;
  let diffSum = 0;
  let count = 0;
  for (let i = 0; i < curr.length; i += 4) {
    const l1 = 0.299 * prev[i] + 0.587 * prev[i + 1] + 0.114 * prev[i + 2];
    const l2 = 0.299 * curr[i] + 0.587 * curr[i + 1] + 0.114 * curr[i + 2];
    diffSum += Math.abs(l1 - l2);
    count++;
  }
  return count > 0 ? Number((diffSum / (count * 255)).toFixed(4)) : 0;
}
