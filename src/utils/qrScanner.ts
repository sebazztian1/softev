import jsQR from 'jsqr';
import type { ThesisRecord } from '../types/portal';

/** Decodes a QR code payload from an uploaded PNG/JPG/WebP image file in-browser. */
export async function decodeQrFromImageFile(file: File): Promise<string | null> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Gambar QR tidak dapat dibaca.'));
      image.src = objectUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const decoded = jsQR(imageData.data, imageData.width, imageData.height);
    return decoded?.data ?? null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/** Decodes a QR code frame from a live video stream element. */
export function decodeQrFromVideo(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
): string | null {
  if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
    return null;
  }
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const decoded = jsQR(imageData.data, imageData.width, imageData.height);
  return decoded?.data ?? null;
}

/** Finds the active (non-archived) proposal bound to a scanned QR payload or thesis ID. */
export function findThesisByQrScan(
  theses: ThesisRecord[],
  scannedValue: string,
): ThesisRecord | undefined {
  const raw = scannedValue.trim();
  if (!raw) return undefined;

  let candidate = raw;
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { thesisId?: string; token?: string };
      candidate = parsed.token ?? parsed.thesisId ?? raw;
    } catch {
      candidate = raw;
    }
  }

  const clean = candidate.toLowerCase();
  return theses.find(
    (t) =>
      !t.isArchived &&
      (t.id.toLowerCase() === clean ||
        (t.revisionQrToken && t.revisionQrToken.toLowerCase() === clean)),
  );
}

/** Exports a rendered QrCodeSvg element to a downloadable PNG image (for scanning tests/print). */
export function downloadQrSvgAsPng(svgEl: SVGSVGElement, fileName = 'QR_Pengesahan_Proposal.png'): void {
  const xml = new XMLSerializer().serializeToString(svgEl);
  const svgBlob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  const img = new Image();
  img.onload = () => {
    const size = Math.max(svgEl.clientWidth || 256, 256);
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, size, size);
      ctx.drawImage(img, 0, 0, size, size);
      canvas.toBlob((pngBlob) => {
        if (!pngBlob) return;
        const pngUrl = URL.createObjectURL(pngBlob);
        const anchor = document.createElement('a');
        anchor.href = pngUrl;
        anchor.download = fileName;
        anchor.click();
        window.setTimeout(() => URL.revokeObjectURL(pngUrl), 1000);
      }, 'image/png');
    }
    URL.revokeObjectURL(url);
  };
  img.src = url;
}
