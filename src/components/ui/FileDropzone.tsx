import React, { useId, useRef, useState } from 'react';
import { Upload, FileText, Trash2 } from 'lucide-react';
import { formatFileSize } from '../../utils/format';

interface FileDropzoneProps {
  file: File | null;
  onFileSelect: (file: File | null) => void;
  headline?: string;
  helperText?: string;
  maxSizeMb?: number;
}

export const FileDropzone: React.FC<FileDropzoneProps> = ({
  file,
  onFileSelect,
  headline = 'Pilih atau letakkan berkas proposal di sini',
  maxSizeMb = 20,
  helperText = `PDF · Maksimal ${maxSizeMb} MB`,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const zoneRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const errorId = useId();
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<number>(0);

  const validateAndSelect = (selected: File | undefined) => {
    if (!selected) return;
    setError(null);

    const isPdf =
      selected.type === 'application/pdf' || selected.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      setError('Hanya berkas berformat .PDF yang diperbolehkan.');
      return;
    }

    const maxBytes = maxSizeMb * 1024 * 1024;
    if (selected.size > maxBytes) {
      setError(`Ukuran berkas melebihi batas maksimal ${maxSizeMb} MB.`);
      return;
    }

    setProgress(35);
    window.setTimeout(() => setProgress(75), 120);
    window.setTimeout(() => setProgress(100), 240);
    onFileSelect(selected);
  };

  const handleDrop = (e: React.DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setIsDragging(false);
    validateAndSelect(e.dataTransfer.files?.[0]);
  };

  const handleRemove = () => {
    dialogRef.current?.close();
    setError(null);
    setProgress(0);
    onFileSelect(null);
    if (inputRef.current) inputRef.current.value = '';
    requestAnimationFrame(() => zoneRef.current?.focus());
  };

  return (
    <div>
      {!file ? (
        <>
        <button
          type="button"
          ref={zoneRef}
          aria-describedby={error ? errorId : undefined}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`w-full rounded-lg border border-dashed px-4 py-8 sm:py-10 text-center transition-colors cursor-pointer ${
            isDragging ? 'border-navy bg-surface-sky'
              : 'border-border-strong bg-canvas hover:bg-surface-subtle hover:border-navy'
          }`}
        >
          <Upload aria-hidden="true" className="mx-auto mb-3 size-5 text-navy" />
          <span className="block body-semibold text-ink">{headline}</span>
          <span className="mt-1 block font-mono text-xs text-ink-secondary">{helperText}</span>
        </button>
          <input
            ref={inputRef}
            type="file"
            aria-label={headline}
            accept=".pdf,application/pdf"
            className="hidden"
            onChange={(e) => validateAndSelect(e.target.files?.[0])}
          />
        </>
      ) : (
        <div className="rounded-lg border border-border bg-canvas p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex items-center justify-center w-10 h-10 rounded-md bg-surface border border-border text-ink-secondary shrink-0">
                <FileText className="w-5 h-5 stroke-[1.5]" />
              </div>
              <div className="min-w-0">
                <p className="body-semibold text-ink [overflow-wrap:anywhere]">{file.name}</p>
                <p aria-live="polite" className="text-xs text-ink-secondary mt-1">
                  <span className="font-mono">{formatFileSize(file.size)}</span> · {progress < 100 ? 'Memverifikasi berkas…' : 'Siap diunggah'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => dialogRef.current?.showModal()}
              className="inline-flex items-center gap-2 rounded-md px-2 py-2 label-md text-danger hover:bg-danger-soft shrink-0 cursor-pointer"
            >
              <Trash2 className="w-4 h-4 stroke-[1.5]" />
              Hapus File
            </button>
          </div>
          <div role="progressbar" aria-label="Pemeriksaan berkas" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} className="mt-3 h-1 w-full rounded-full bg-border overflow-hidden">
            <div
              className="h-full bg-navy transition-[width] duration-150"
              style={{ width: `${progress}%` }}
            />
          </div>
          <dialog ref={dialogRef} aria-labelledby={titleId}
            className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-lg border border-border bg-surface p-6 text-ink backdrop:bg-black/45">
            <h3 id={titleId} className="headline-sm">Hapus berkas pilihan?</h3>
            <p className="mt-2 body-base text-ink-secondary [overflow-wrap:anywhere]">{file.name} akan dilepas dari formulir ini.</p>
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" autoFocus className="btn-secondary" onClick={() => dialogRef.current?.close()}>Batal</button>
              <button type="button" className="rounded-md bg-danger px-4 font-semibold text-surface cursor-pointer" onClick={handleRemove}>Hapus berkas</button>
            </div>
          </dialog>
        </div>
      )}

      {error && (
        <p id={errorId} className="body-base text-danger mt-2" role="alert">
          {error}
        </p>
      )}
    </div>
  );
};
