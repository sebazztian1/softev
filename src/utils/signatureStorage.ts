export interface SavedSignaturePng {
  dataUrl: string;
  fileName: string;
  uploadedAt: string;
}

const SIGNATURE_STORAGE_KEY = 'istts-ta-dosen-signatures-v1';

function readSignatureMap(): Record<string, SavedSignaturePng> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(SIGNATURE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, SavedSignaturePng>) : {};
  } catch {
    return {};
  }
}

function writeSignatureMap(map: Record<string, SavedSignaturePng>): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(SIGNATURE_STORAGE_KEY, JSON.stringify(map));
}

export function loadLecturerSignaturePng(lecturerId: string): SavedSignaturePng | null {
  if (!lecturerId) return null;
  const map = readSignatureMap();
  return map[lecturerId] ?? null;
}

export function saveLecturerSignaturePng(lecturerId: string, entry: SavedSignaturePng): void {
  if (!lecturerId) return;
  const map = readSignatureMap();
  map[lecturerId] = entry;
  writeSignatureMap(map);
}

export function removeLecturerSignaturePng(lecturerId: string): void {
  if (!lecturerId) return;
  const map = readSignatureMap();
  delete map[lecturerId];
  writeSignatureMap(map);
}

/** Validates an uploaded PNG file via extension/MIME, size limit, and PNG magic bytes, returning a base64 data URL. */
export async function readAndValidatePngSignature(file: File): Promise<SavedSignaturePng> {
  const isPngExt = file.name.toLowerCase().endsWith('.png');
  const isPngMime = file.type === 'image/png';
  if (!isPngExt && !isPngMime) {
    throw new Error('Hanya berkas gambar berformat .PNG yang diperbolehkan untuk TTD.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Ukuran gambar TTD PNG melebihi batas maksimal 5 MB.');
  }

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const hasPngMagic =
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47;
  if (!hasPngMagic) {
    throw new Error('Isi berkas tidak dikenali sebagai gambar PNG yang valid.');
  }

  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }

  return {
    dataUrl: `data:image/png;base64,${btoa(binary)}`,
    fileName: file.name,
    uploadedAt: new Date().toISOString(),
  };
}
