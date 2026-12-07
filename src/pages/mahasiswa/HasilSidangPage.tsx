import React, { useState } from 'react';
import { Bell, Download, Eye } from 'lucide-react';
import { EmptyState } from '../../components/ui/EmptyState';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { usePortal } from '../../context/PortalContext';
import { downloadPdfBlob, formatDateId, formatDateTimeId, getLecturerName, resolvePdfPayload, submissionPdf } from '../../utils/format';
import { createProposalResultPdf } from '../../utils/pdfSignature';
import { getPublishedProposalResult, needsRevision } from '../../utils/revision';

export const HasilSidangPage: React.FC = () => {
  const { studentThesis: activeThesis, theses, currentUser, focusedThesisId, lecturers,
    hasRequestedProposalSignatures, requestProposalSignatures, setActiveTab, openFilePreview, showToast } = usePortal();
  const [selectedId, setSelectedId] = useState(focusedThesisId ?? '');
  const [downloading, setDownloading] = useState(false);
  const records = theses.filter(item => item.studentId === currentUser?.id);
  const studentThesis = records.find(item => item.id === selectedId) ?? activeThesis;

  if (!studentThesis) {
    return (
      <div className="space-y-6">
        <h1 className="headline-lg text-ink">Hasil Sidang Proposal</h1>
        <div className="rounded-lg border border-border bg-surface">
          <EmptyState
            message="Belum ada data sidang proposal karena berkas proposal belum diajukan."
            action={
              <button
                type="button"
                onClick={() => setActiveTab('upload-proposal')}
                className="btn-primary"
              >
                Unggah Proposal
              </button>
            }
          />
        </div>
      </div>
    );
  }

  const reviewerEvaluations = studentThesis.evaluations
    .filter(ev => ev.evaluatorRole !== 'Kaprodi' && ev.stage !== 'Revisi Proposal')
    .filter((ev, index, list) => list.findIndex(other => other.evaluatorId === ev.evaluatorId) === index)
    .slice(0, 4);
  const requirements = [...new Set(reviewerEvaluations.flatMap(ev => ev.requirements ?? []))];
  const canRevise = studentThesis.id === activeThesis?.id && needsRevision(studentThesis.status);
  const schedule = studentThesis.defenseSchedule;
  const publishedResult = getPublishedProposalResult(studentThesis);
  const signatureRequested = publishedResult && hasRequestedProposalSignatures(publishedResult.proposal.id);

  const downloadProposal = async () => {
    if (!publishedResult || downloading) return;
    const { proposal, evaluation } = publishedResult;
    setDownloading(true);
    try {
      const source = await resolvePdfPayload(submissionPdf(studentThesis, proposal));
      const pdf = await createProposalResultPdf(source, studentThesis, evaluation);
      downloadPdfBlob(pdf, proposal.fileName.replace(/\.pdf$/i, '') + '_Hasil_Sidang.pdf');
    } catch {
      showToast('PDF proposal dan hasil sidang gagal disiapkan. Coba unduh lagi.', 'error');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-5">
        <div>
          <h1 className="headline-lg">Hasil Sidang Proposal</h1>
          <p className="body-base mt-1 text-ink-secondary">{studentThesis.studentName} · <span className="font-mono">NRP {studentThesis.studentNim}</span> · {studentThesis.semester}</p>
        </div>
        {records.length > 1 && <label className="body-medium max-w-full">Riwayat pengajuan
          <select className="input-field mt-1 max-w-96" id="hasil-pengajuan" value={studentThesis.id} onChange={e => setSelectedId(e.target.value)}>
            {records.map(thesis => <option key={thesis.id} value={thesis.id}>{thesis.id === activeThesis?.id ? 'Aktif' : 'Riwayat'} · {thesis.title}</option>)}
          </select>
        </label>}
      </div>
      <section className="student-panel">
        <div className="min-w-0 p-[var(--panel-inset)]">
          <StatusBadge status={studentThesis.status} />
        <h2 className="headline-md text-ink mt-3 [overflow-wrap:anywhere]">{studentThesis.newTitle || studentThesis.title}</h2>
        {studentThesis.newTitle && <details className="mt-2 text-sm text-ink-secondary"><summary className="cursor-pointer">Judul sebelum penyesuaian</summary><p className="mt-1">{studentThesis.title}</p></details>}
        <p className="body-base mt-3">Pembimbing · {[studentThesis.advisor1Id, studentThesis.advisor2Id].filter(Boolean).map(id => getLecturerName(lecturers, id)).join(' / ')}</p>
        {schedule && <p className="body-base text-ink-secondary mt-1">{formatDateId(schedule.date)} · {schedule.time} · {schedule.room}</p>}
        {requirements.length > 0 && <details className="student-disclosure mt-4">
          <summary>Syarat perbaikan ({requirements.length})</summary>
          <ul className="list-disc pl-5 mt-2 space-y-1">{requirements.map(req => <li key={req}>{req}</li>)}</ul>
        </details>}
        {(canRevise || publishedResult) && (
          <div className="mt-4 flex flex-wrap gap-2">
            {canRevise && <button type="button" className="btn-primary" onClick={() => setActiveTab('upload-revisi')}>
              Unggah Revisi Sidang
            </button>}
            {publishedResult && <button type="button" className={canRevise || signatureRequested ? 'btn-secondary' : 'btn-primary'}
              disabled={Boolean(signatureRequested)}
              onClick={() => requestProposalSignatures(studentThesis.id)}>
              <Bell aria-hidden="true" className="size-4" />
              {signatureRequested ? 'Permintaan TTD terkirim' : 'Minta TTD'}
            </button>}
            {publishedResult && <button type="button" className="btn-secondary" onClick={downloadProposal} disabled={downloading}>
              <Download aria-hidden="true" className="size-4" />
              {downloading ? 'Menyiapkan PDF…' : 'Unduh Proposal dan Hasil Sidang'}
            </button>}
          </div>
        )}
        {publishedResult && <p role="status" className={signatureRequested ? 'mt-2 body-base text-ink-secondary' : 'sr-only'}>
          {signatureRequested && 'Notifikasi dikirim ke dosen, Kaprodi, dan Dekan.'}
        </p>}
        </div>
      </section>

      {/* Evaluation Detail Table (Max 4 Penguji, No Penguji ke-5, No Revisi Kaprodi) */}
      {reviewerEvaluations.length > 0 && <section className="student-panel overflow-hidden">
        <div className="px-[var(--panel-inset)] py-4 border-b border-border flex items-center justify-between">
          <h2 className="headline-sm text-ink">
            Catatan penguji
          </h2>
          <span className="code-meta text-ink-secondary">{reviewerEvaluations.length} penguji</span>
        </div>

            <table className="block w-full text-left sm:table">
              <thead className="sr-only sm:not-sr-only sm:table-header-group">
                <tr className="bg-surface-subtle text-ink-secondary">
                  <th scope="col" className="py-2 px-6 label-md">Penguji</th>
                  <th scope="col" className="py-2 px-4 label-md">Catatan &amp; Saran Perbaikan</th>
                  <th scope="col" className="py-2 px-6 label-md text-right">Berkas koreksi</th>
                </tr>
              </thead>
              <tbody className="block divide-y divide-border sm:table-row-group">
                {reviewerEvaluations.map((ev) => (
                  <tr key={ev.id} className="block space-y-2 p-4 sm:table-row sm:space-y-0">
                    <td className="block align-top sm:table-cell sm:px-6 sm:py-4 sm:w-1/4">
                      <p className="body-semibold text-ink">{ev.evaluatorName}</p>
                      <p className="code-meta text-ink-secondary">{ev.evaluatorRole}</p>
                      <p className="mt-2"><StatusBadge status={ev.status} /></p>
                    </td>
                    <td className="block align-top sm:table-cell sm:px-4 sm:py-4">
                      <p className="body-base text-ink [overflow-wrap:anywhere]">{ev.notes}</p>
                      <time dateTime={ev.evaluatedAt} className="mt-1 block text-xs text-ink-secondary">{formatDateTimeId(ev.evaluatedAt)}</time>
                    </td>
                    <td className="block align-top sm:table-cell sm:py-4 sm:px-6 sm:text-right sm:whitespace-nowrap">
                      {ev.correctionFile ? (
                        <button
                          type="button"
                          onClick={() =>
                            openFilePreview({
                              id: ev.correctionFile!.id,
                              fileName: ev.correctionFile!.fileName,
                              title: `Catatan Koreksi — ${ev.evaluatorName}`,
                              subtitle: `${studentThesis.studentName} (${studentThesis.studentNim})`,
                              lines: [
                                `Penilai: ${ev.evaluatorName} (${ev.evaluatorRole})`,
                                `Status: ${ev.status}`,
                                `Catatan: ${ev.notes}`,
                              ],
                              hasRealBlob: ev.correctionFile!.hasRealBlob,
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-3 py-1.5 label-md text-ink hover:bg-surface-subtle cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 stroke-[1.5]" />
                          Lihat Koreksi
                        </button>
                      ) : (
                        <span className="code-meta text-ink-muted">Tidak ada lampiran</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
      </section>}
    </div>
  );
};
