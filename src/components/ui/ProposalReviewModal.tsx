import React, { useMemo } from 'react';
import { Download, Eye } from 'lucide-react';
import {
  LecturerProfile,
  PreviewFilePayload,
  ProposalDecisionStatus,
  ThesisRecord,
} from '../../types/portal';
import {
  downloadPdfPayload,
  formatDateId,
  getLecturerName,
  submissionPdf,
} from '../../utils/format';
import { EmptyState } from './EmptyState';
import { FileDropzone } from './FileDropzone';
import { InlinePdfFrame, useResolvedPdfUrl } from './InlinePdfViewer';
import { Modal } from './Modal';
import { ProposalDecisionRadioGroup } from './ProposalDecisionRadioGroup';

interface ProposalReviewModalProps {
  thesis: ThesisRecord | null;
  lecturers: LecturerProfile[];
  onClose: () => void;
  title: string;
  decisionName: string;
  decisionLegend?: string;
  decision: ProposalDecisionStatus;
  onDecisionChange: (value: ProposalDecisionStatus) => void;
  notesId: string;
  notesLabel: string;
  notesPlaceholder: string;
  notes: string;
  onNotesChange: (value: string) => void;
  notesAction?: React.ReactNode;
  correctionFile: File | null;
  onCorrectionFileSelect: (file: File | null) => void;
  saving?: boolean;
  submitLabel: string;
  onSubmit: (e: React.FormEvent) => void;
  onOpenPreview: (payload: PreviewFilePayload) => void;
  topNotice?: React.ReactNode;
  bottomSection?: React.ReactNode;
  showDefenseMeta?: boolean;
  positionLabel?: string;
  onPrev?: () => void;
  onNext?: () => void;
  hasPrev?: boolean;
  hasNext?: boolean;
}

/** Wide 2-column proposal review modal shared by Dosen Pembimbing and Dosen Penguji. */
export const ProposalReviewModal: React.FC<ProposalReviewModalProps> = ({
  thesis,
  lecturers,
  onClose,
  title,
  decisionName,
  decisionLegend = 'Keputusan',
  decision,
  onDecisionChange,
  notesId,
  notesLabel,
  notesPlaceholder,
  notes,
  onNotesChange,
  notesAction,
  correctionFile,
  onCorrectionFileSelect,
  saving = false,
  submitLabel,
  onSubmit,
  onOpenPreview,
  topNotice,
  bottomSection,
  showDefenseMeta = false,
  positionLabel,
  onPrev,
  onNext,
  hasPrev = false,
  hasNext = false,
}) => {
  const latestSubmission = thesis?.submissions[0] ?? null;
  const pdfPayload = useMemo(
    () => (thesis && latestSubmission ? submissionPdf(thesis, latestSubmission) : null),
    [thesis, latestSubmission],
  );
  const { objectUrl: pdfUrl, error: pdfError } = useResolvedPdfUrl(pdfPayload, false);

  return (
    <Modal
      open={Boolean(thesis)}
      onClose={onClose}
      title={title}
      maxWidthClass={
        onPrev && onNext ? 'max-w-[min(calc(96vw-7rem),1320px)]' : 'max-w-[min(96vw,1380px)]'
      }
      sideControls={
        onPrev && onNext
          ? {
              onPrev,
              onNext,
              hasPrev,
              hasNext,
              prevLabel: 'Proposal sebelumnya',
              nextLabel: 'Proposal berikutnya',
            }
          : undefined
      }
    >
      {thesis && (
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="pb-3 border-b border-border">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="code-meta text-ink-secondary">
                {thesis.studentName} ({thesis.studentNim}) — {thesis.programStudi} — {thesis.semester}{' '}
                — {thesis.stage}
              </p>
              {positionLabel && (
                <span className="code-meta font-semibold text-navy rounded-full border border-border-strong bg-canvas px-2.5 py-0.5 whitespace-nowrap">
                  {positionLabel}
                </span>
              )}
            </div>
            <h3 className="headline-sm text-ink mt-1">{thesis.title}</h3>
            <p className="code-meta text-ink-secondary mt-1">
              Pembimbing 1: {getLecturerName(lecturers, thesis.advisor1Id)} | Pembimbing 2:{' '}
              {getLecturerName(lecturers, thesis.advisor2Id)}
            </p>
            {showDefenseMeta && thesis.defenseSchedule && (
              <p className="code-meta text-ink-secondary mt-0.5">
                Sidang: {formatDateId(thesis.defenseSchedule.date)}, {thesis.defenseSchedule.time} (
                {thesis.defenseSchedule.room}) · Penguji 1:{' '}
                {getLecturerName(lecturers, thesis.defenseSchedule.examiner1Id)} | Penguji 2:{' '}
                {getLecturerName(lecturers, thesis.defenseSchedule.examiner2Id)}
              </p>
            )}
          </div>

          {topNotice}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Kolom 1 (Kiri): Pratinjau PDF Mahasiswa */}
            <div className="lg:col-span-7 min-w-0 space-y-3 rounded-lg border border-border bg-canvas p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <span className="block label-md text-ink">PDF Proposal Mahasiswa</span>
                  {latestSubmission ? (
                    <>
                      <p className="body-semibold text-ink truncate mt-1">
                        {latestSubmission.fileName}
                      </p>
                      <p className="code-meta text-ink-secondary mt-0.5">
                        {latestSubmission.versionLabel} — {latestSubmission.summary}
                      </p>
                    </>
                  ) : (
                    <p className="code-meta text-ink-secondary mt-1">
                      Belum ada berkas PDF yang diunggah.
                    </p>
                  )}
                </div>
                {pdfPayload && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenPreview(pdfPayload)}
                      className="btn-secondary"
                      title="Buka pratinjau layar penuh"
                    >
                      <Eye className="w-4 h-4 stroke-[1.5]" />
                      Perbesar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void downloadPdfPayload(pdfPayload);
                      }}
                      className="btn-secondary"
                    >
                      <Download className="w-4 h-4 stroke-[1.5]" />
                      Unduh
                    </button>
                  </div>
                )}
              </div>

              {pdfPayload ? (
                <InlinePdfFrame
                  objectUrl={pdfUrl}
                  error={pdfError}
                  title={pdfPayload.fileName}
                  heightClass="h-[460px] lg:h-[600px]"
                />
              ) : (
                <EmptyState message="Berkas PDF proposal mahasiswa belum tersedia." />
              )}
            </div>

            {/* Kolom 2 (Kanan): Keputusan, Catatan Evaluasi & Upload PDF Koreksi */}
            <div className="lg:col-span-5 min-w-0 space-y-5 rounded-lg border border-border bg-canvas p-4">
              <ProposalDecisionRadioGroup
                name={decisionName}
                legend={decisionLegend}
                value={decision}
                onChange={onDecisionChange}
                columns={2}
              />

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label htmlFor={notesId} className="block label-md text-ink">
                    {notesLabel}
                  </label>
                  {notesAction}
                </div>
                <textarea
                  id={notesId}
                  rows={5}
                  value={notes}
                  onChange={(e) => onNotesChange(e.target.value)}
                  placeholder={notesPlaceholder}
                  className="textarea-field"
                  required
                />
              </div>

              <div>
                <span className="block label-md text-ink mb-1.5">
                  Upload PDF Koreksi Opsional (.PDF)
                </span>
                <FileDropzone
                  file={correctionFile}
                  onFileSelect={onCorrectionFileSelect}
                  headline="Tarik & lepaskan file koreksi bertanda di sini, atau klik untuk memilih"
                  helperText="Format yang didukung: .PDF (Maksimal 20 MB)"
                />
              </div>
            </div>
          </div>

          {bottomSection}

          <div className="flex justify-end gap-3 pt-4 border-t border-border">
            <button type="button" onClick={onClose} className="btn-secondary">
              Batal
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Menyimpan...' : submitLabel}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
};
