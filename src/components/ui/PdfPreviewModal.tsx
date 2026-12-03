import React from 'react';
import { Download } from 'lucide-react';
import { usePortal } from '../../context/PortalContext';
import { InlinePdfFrame, useResolvedPdfUrl } from './InlinePdfViewer';
import { Modal } from './Modal';

export const PdfPreviewModal: React.FC = () => {
  const { previewFile, closeFilePreview, currentUser } = usePortal();
  const requireOriginal = currentUser?.role === 'mahasiswa';
  const { objectUrl, error } = useResolvedPdfUrl(previewFile, requireOriginal);

  const handleDownload = () => {
    if (!objectUrl || !previewFile) return;
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = previewFile.fileName;
    anchor.click();
  };

  return (
    <Modal
      open={Boolean(previewFile)}
      onClose={closeFilePreview}
      title={previewFile ? `Pratinjau Dokumen: ${previewFile.fileName}` : 'Pratinjau Dokumen'}
      maxWidthClass="max-w-4xl"
    >
      {previewFile && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border">
            <div>
              <p className="body-semibold text-ink">{previewFile.title}</p>
              <p className="code-meta text-ink-secondary">{previewFile.subtitle}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleDownload}
                disabled={!objectUrl}
                className="btn-secondary"
              >
                <Download className="w-4 h-4 stroke-[1.5]" />
                Unduh Berkas
              </button>
            </div>
          </div>

          <InlinePdfFrame objectUrl={objectUrl} error={error} title={previewFile.fileName} />
        </div>
      )}
    </Modal>
  );
};
