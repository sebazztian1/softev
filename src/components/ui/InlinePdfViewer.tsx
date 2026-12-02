import React, { useEffect, useState } from 'react';
import type { PreviewFilePayload } from '../../types/portal';
import { resolvePdfPayload } from '../../utils/format';

/** Resolves a PDF payload into an object URL and revokes it cleanly on unmount/change. */
export function useResolvedPdfUrl(
  payload: PreviewFilePayload | null,
  requireOriginal = false,
): { objectUrl?: string; error?: string } {
  const [resolved, setResolved] = useState<{
    file: PreviewFilePayload;
    url?: string;
    error?: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    setResolved(null);
    if (!payload) return;

    resolvePdfPayload(payload, requireOriginal)
      .then((blob) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setResolved({ file: payload, url: createdUrl });
      })
      .catch((error: unknown) => {
        if (active) {
          setResolved({
            file: payload,
            error: error instanceof Error ? error.message : 'Dokumen gagal dimuat.',
          });
        }
      });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [payload, requireOriginal]);

  const current = resolved?.file === payload ? resolved : null;
  return { objectUrl: current?.url, error: current?.error };
}

interface InlinePdfFrameProps {
  objectUrl?: string;
  error?: string;
  title: string;
  heightClass?: string;
}

/** Shared PDF iframe container with loading skeleton and error feedback. */
export const InlinePdfFrame: React.FC<InlinePdfFrameProps> = ({
  objectUrl,
  error,
  title,
  heightClass = 'h-[min(58vh,520px)]',
}) => (
  <div className={`${heightClass} overflow-hidden rounded-lg border border-border bg-canvas`}>
    {!objectUrl ? (
      <div
        className={`flex h-full flex-col items-center justify-center gap-4 p-4 body-base ${
          error ? 'text-danger' : 'text-ink-secondary'
        }`}
        role="status"
        aria-live="polite"
      >
        {!error && (
          <div
            aria-hidden="true"
            className="w-36 space-y-2 rounded-md border border-border bg-surface p-4"
          >
            <div className="h-2 w-2/3 rounded bg-surface-subtle" />
            <div className="h-2 rounded bg-surface-subtle" />
            <div className="h-2 w-4/5 rounded bg-surface-subtle" />
          </div>
        )}
        {error ?? 'Memuat dokumen PDF…'}
      </div>
    ) : (
      <iframe src={objectUrl} title={title} className="w-full h-full border-0" />
    )}
  </div>
);
