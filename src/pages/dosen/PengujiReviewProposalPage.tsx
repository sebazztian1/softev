import React, { useEffect, useMemo, useState } from 'react';
import { ClipboardEdit, Download, Eye, FileCheck2, Search } from 'lucide-react';
import { EmptyState } from '../../components/ui/EmptyState';
import { ProposalReviewModal } from '../../components/ui/ProposalReviewModal';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { usePortal } from '../../context/PortalContext';
import {
  EvaluationRecord,
  ProposalDecisionStatus,
  ThesisRecord,
} from '../../types/portal';
import {
  downloadPdfPayload,
  formatDateId,
  formatDateTimeId,
  getLecturerName,
  submissionPdf,
} from '../../utils/format';
import {
  getProposalReviewerRole,
  isThesisProposalReviewer,
} from '../../utils/lecturerScope';
import {
  toProposalDecision,
  toProposalDisplayLabel,
  toProposalDisplayStatus,
} from '../../utils/revision';

function getMyProposalReview(
  thesis: ThesisRecord,
  lecturerId: string,
): EvaluationRecord | undefined {
  return thesis.evaluations.find(
    (ev) => ev.evaluatorId === lecturerId && ev.stage !== 'Revisi Proposal',
  );
}

/** Dedicated view for Dosen Penguji to inspect, review, and evaluate proposals assigned by Kaprodi. */
export const PengujiReviewProposalPage: React.FC = () => {
  const {
    currentUser,
    theses,
    lecturers,
    focusedThesisId,
    clearFocus,
    openFilePreview,
    submitDosenEvaluation,
    showToast,
  } = usePortal();

  const [query, setQuery] = useState('');
  const [periodFilter, setPeriodFilter] = useState('Semua');
  const [myStatusFilter, setMyStatusFilter] = useState<'Semua' | 'Belum Direview' | 'Sudah Direview'>('Semua');
  const [decisionFilter, setDecisionFilter] = useState<
    'Semua' | ProposalDecisionStatus | 'Menunggu Verifikasi'
  >('Semua');

  const [selected, setSelected] = useState<ThesisRecord | null>(null);
  const [decision, setDecision] = useState<ProposalDecisionStatus>('Minor');
  const [notes, setNotes] = useState('');
  const [correctionFile, setCorrectionFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const openReviewModal = (record: ThesisRecord, userId: string) => {
    const myReview = getMyProposalReview(record, userId);
    setSelected(record);
    setDecision(
      myReview ? toProposalDecision(myReview.status) : toProposalDecision(record.status),
    );
    setNotes(myReview?.notes ?? '');
    setCorrectionFile(null);
  };

  useEffect(() => {
    if (!focusedThesisId || !currentUser) return;
    const target = theses.find(
      (t) => t.id === focusedThesisId && isThesisProposalReviewer(t, currentUser.id),
    );
    if (target) {
      openReviewModal(target, currentUser.id);
    }
    clearFocus();
  }, [focusedThesisId, theses, currentUser, clearFocus]);

  const assignedProposals = useMemo(() => {
    if (!currentUser) return [];
    return theses.filter((t) => isThesisProposalReviewer(t, currentUser.id));
  }, [theses, currentUser]);

  const periods = useMemo(
    () => ['Semua', ...Array.from(new Set(assignedProposals.map((t) => t.semester)))],
    [assignedProposals],
  );

  const reviewedCount = useMemo(() => {
    if (!currentUser) return 0;
    return assignedProposals.filter((t) => Boolean(getMyProposalReview(t, currentUser.id))).length;
  }, [assignedProposals, currentUser]);

  const unreviewedCount = assignedProposals.length - reviewedCount;

  const filteredProposals = useMemo(() => {
    if (!currentUser) return [];
    const q = query.trim().toLowerCase();
    return assignedProposals.filter((item) => {
      const myReview = getMyProposalReview(item, currentUser.id);
      if (periodFilter !== 'Semua' && item.semester !== periodFilter) return false;
      if (myStatusFilter === 'Belum Direview' && myReview) return false;
      if (myStatusFilter === 'Sudah Direview' && !myReview) return false;
      if (
        decisionFilter !== 'Semua' &&
        toProposalDisplayStatus(item.status) !== decisionFilter
      ) {
        return false;
      }
      if (!q) return true;
      const activeTitle = (item.newTitle ?? item.title).toLowerCase();
      return (
        item.studentName.toLowerCase().includes(q) ||
        item.studentNim.toLowerCase().includes(q) ||
        activeTitle.includes(q) ||
        item.programStudi.toLowerCase().includes(q) ||
        item.tags.some((tag) => tag.toLowerCase().includes(q))
      );
    });
  }, [assignedProposals, currentUser, query, periodFilter, myStatusFilter, decisionFilter]);

  if (!currentUser) return null;

  const selectedMyReview = selected ? getMyProposalReview(selected, currentUser.id) : undefined;
  const selectedIndex = selected
    ? filteredProposals.findIndex((item) => item.id === selected.id)
    : -1;

  const handleDownloadProposal = (record: ThesisRecord) => {
    const latest = record.submissions[0];
    if (!latest) {
      showToast('Berkas proposal belum tersedia untuk diunduh.', 'error');
      return;
    }
    void downloadPdfPayload(submissionPdf(record, latest));
    showToast(`Mengunduh ${latest.fileName}`);
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    if (!notes.trim()) {
      showToast('Catatan review dan penilaian penguji wajib diisi.', 'error');
      return;
    }
    setSaving(true);
    try {
      await submitDosenEvaluation(selected.id, decision, notes.trim(), correctionFile);
      setSelected(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="headline-lg text-ink">Review &amp; Penilaian Proposal</h1>
        <p className="body-base text-ink-secondary mt-1">
          Daftar seluruh proposal tugas akhir dan tesis yang ditugaskan oleh Kaprodi kepada Anda
          untuk ditinjau serta dinilai kelayakannya.
        </p>
      </div>

      <dl
        aria-label="Ringkasan review proposal penguji"
        className="flex flex-wrap gap-x-10 gap-y-3 border-y border-border py-4"
      >
        {[
          ['Belum direview', unreviewedCount],
          ['Sudah direview', reviewedCount],
          ['Total ditugaskan Kaprodi', assignedProposals.length],
        ].map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse">
            <dt className="label-md text-ink-secondary">{label}</dt>
            <dd className="headline-lg tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      <section className="min-w-0 rounded-lg border border-border bg-surface overflow-hidden">
        <div className="grid gap-4 border-b border-border px-[var(--panel-inset)] py-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="penguji-rev-search" className="block label-md text-ink mb-1.5">
              Cari Proposal / Mahasiswa
            </label>
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-muted"
              />
              <input
                id="penguji-rev-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Nama, NRP, judul, tag..."
                className="input-field pl-9"
              />
            </div>
          </div>

          <div>
            <label htmlFor="penguji-rev-period" className="block label-md text-ink mb-1.5">
              Periode Akademik
            </label>
            <select
              id="penguji-rev-period"
              value={periodFilter}
              onChange={(e) => setPeriodFilter(e.target.value)}
              className="input-field"
            >
              {periods.map((p) => (
                <option key={p} value={p}>
                  {p === 'Semua' ? 'Semua Periode' : p}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="penguji-rev-my-status" className="block label-md text-ink mb-1.5">
              Status Penilaian Saya
            </label>
            <select
              id="penguji-rev-my-status"
              value={myStatusFilter}
              onChange={(e) =>
                setMyStatusFilter(e.target.value as 'Semua' | 'Belum Direview' | 'Sudah Direview')
              }
              className="input-field"
            >
              <option value="Semua">Semua ({assignedProposals.length})</option>
              <option value="Belum Direview">Belum Direview ({unreviewedCount})</option>
              <option value="Sudah Direview">Sudah Direview ({reviewedCount})</option>
            </select>
          </div>

          <div>
            <label htmlFor="penguji-rev-decision" className="block label-md text-ink mb-1.5">
              Status Keputusan Proposal
            </label>
            <select
              id="penguji-rev-decision"
              value={decisionFilter}
              onChange={(e) =>
                setDecisionFilter(
                  e.target.value as 'Semua' | ProposalDecisionStatus | 'Menunggu Verifikasi',
                )
              }
              className="input-field"
            >
              <option value="Semua">Semua Status</option>
              <option value="Menunggu Verifikasi">Menunggu Verifikasi</option>
              <option value="Approved">Approved</option>
              <option value="Minor">Minor Revision</option>
              <option value="Major">Major Revision</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>
        </div>

        {filteredProposals.length === 0 ? (
          <EmptyState
            icon={FileCheck2}
            message={
              assignedProposals.length === 0
                ? 'Belum ada proposal yang ditugaskan oleh Kaprodi kepada Anda.'
                : 'Tidak ada proposal yang sesuai dengan kriteria filter saat ini.'
            }
          />
        ) : (
          <div className="max-w-full overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-subtle border-b border-border">
                  <th className="py-2.5 px-4 label-md text-ink-secondary">Mahasiswa</th>
                  <th className="py-2.5 px-4 label-md text-ink-secondary">
                    Proposal &amp; Tim Reviewer
                  </th>
                  <th className="py-2.5 px-4 label-md text-ink-secondary">Penilaian Saya</th>
                  <th className="py-2.5 px-4 label-md text-ink-secondary">Status Proposal</th>
                  <th className="py-2.5 px-4 label-md text-ink-secondary text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredProposals.map((item, idx) => {
                  const myReview = getMyProposalReview(item, currentUser.id);
                  const latestFile = item.submissions[0];
                  const teamNames = item.proposalReviewers
                    .map((id) => getLecturerName(lecturers, id).split(',')[0])
                    .join(', ');

                  return (
                    <tr
                      key={item.id}
                      className={`align-top ${idx % 2 === 1 ? 'bg-canvas' : 'bg-surface'} hover:bg-surface-subtle`}
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="body-semibold text-ink">{item.studentName}</p>
                        <p className="font-mono code-meta text-ink-secondary">{item.studentNim}</p>
                        <p className="code-meta text-ink-muted mt-0.5">{item.programStudi}</p>
                      </td>

                      <td className="py-3 px-4 max-w-md">
                        <p className="body-medium text-ink">{item.newTitle ?? item.title}</p>
                        <p className="code-meta text-ink-secondary mt-0.5">
                          {item.semester} · {item.stage} · {item.field}
                        </p>
                        <p className="code-meta text-ink-muted mt-0.5">
                          Tim Reviewer: {teamNames || 'Belum ditetapkan'} · Tag: {item.tags.join(', ')}
                        </p>
                      </td>

                      <td className="py-3 px-4 max-w-xs">
                        {myReview ? (
                          <div className="space-y-1">
                            <StatusBadge status={toProposalDisplayStatus(myReview.status)} />
                            <p className="code-meta text-ink-muted">
                              {formatDateId(myReview.evaluatedAt)}
                            </p>
                            <p className="code-meta text-ink-secondary line-clamp-1">
                              {myReview.notes}
                            </p>
                          </div>
                        ) : (
                          <span className="inline-flex items-center rounded-full border border-border-strong bg-canvas px-2.5 py-0.5 label-sm text-ink-secondary whitespace-nowrap">
                            Belum Direview
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <StatusBadge status={toProposalDisplayStatus(item.status)} />
                        <p className="code-meta text-ink-secondary mt-1">
                          {item.evaluations.length} catatan penilai
                        </p>
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          {latestFile && (
                            <>
                              <button
                                type="button"
                                onClick={() => openFilePreview(submissionPdf(item, latestFile))}
                                className="inline-flex items-center gap-1 rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 label-md text-ink hover:bg-surface-subtle cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5 stroke-[1.5]" aria-hidden="true" />
                                Pratinjau
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownloadProposal(item)}
                                className="inline-flex items-center gap-1 rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 label-md text-ink hover:bg-surface-subtle cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5 stroke-[1.5]" aria-hidden="true" />
                                Unduh
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => openReviewModal(item, currentUser.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-3 py-1.5 label-md text-navy hover:bg-surface-subtle cursor-pointer"
                          >
                            <ClipboardEdit className="w-3.5 h-3.5 stroke-[1.5]" aria-hidden="true" />
                            {myReview ? 'Ubah Review' : 'Review & Nilai'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ProposalReviewModal
        thesis={selected}
        lecturers={lecturers}
        onClose={() => setSelected(null)}
        title="Review & Penilaian Proposal Ditugaskan"
        decisionName="penguji-review-decision"
        decisionLegend="Keputusan Penilaian Proposal"
        decision={decision}
        onDecisionChange={setDecision}
        notesId="penguji-review-notes"
        notesLabel="Catatan Review & Penilaian Penguji"
        notesPlaceholder="Tuliskan catatan review, analisis metodologi, kelayakan topik, dan poin perbaikan yang diperlukan."
        notes={notes}
        onNotesChange={setNotes}
        correctionFile={correctionFile}
        onCorrectionFileSelect={setCorrectionFile}
        saving={saving}
        submitLabel={selectedMyReview ? 'Perbarui Review & Penilaian' : 'Simpan Review & Penilaian'}
        onSubmit={handleSubmitReview}
        onOpenPreview={openFilePreview}
        showDefenseMeta
        positionLabel={
          filteredProposals.length > 1 && selectedIndex >= 0
            ? `${selectedIndex + 1} / ${filteredProposals.length}`
            : undefined
        }
        hasPrev={selectedIndex > 0}
        hasNext={selectedIndex >= 0 && selectedIndex < filteredProposals.length - 1}
        onPrev={
          filteredProposals.length > 1 && selectedIndex >= 0
            ? () => {
                if (selectedIndex > 0) {
                  openReviewModal(filteredProposals[selectedIndex - 1], currentUser.id);
                }
              }
            : undefined
        }
        onNext={
          filteredProposals.length > 1 && selectedIndex >= 0
            ? () => {
                if (selectedIndex < filteredProposals.length - 1) {
                  openReviewModal(filteredProposals[selectedIndex + 1], currentUser.id);
                }
              }
            : undefined
        }
        topNotice={
          selected ? (
            <div className="rounded-lg border border-info-border bg-info-soft/60 px-4 py-3 text-sm text-ink">
              <p className="body-semibold text-navy">
                Peran Anda ({getProposalReviewerRole(selected, currentUser.id)}) · Ditugaskan Kaprodi
              </p>
              <p className="code-meta text-ink-secondary mt-0.5">
                Tim Reviewer Proposal:{' '}
                {selected.proposalReviewers
                  .map((id) => getLecturerName(lecturers, id))
                  .join(' | ')}
              </p>
            </div>
          ) : undefined
        }
        bottomSection={
          selected ? (
            <details className="rounded-lg border border-border bg-canvas px-4 py-3">
              <summary className="cursor-pointer label-md text-navy">
                Catatan Reviewer &amp; Pembimbing Lain ({selected.evaluations.length})
              </summary>
              {selected.evaluations.length === 0 ? (
                <p className="body-base text-ink-secondary pt-3">
                  Belum ada catatan review dari dosen pembimbing atau anggota reviewer lain.
                </p>
              ) : (
                <div className="mt-3 divide-y divide-border border-t border-border">
                  {selected.evaluations.map((ev) => (
                    <div key={ev.id} className="py-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="body-semibold text-ink">
                          {ev.evaluatorRole} — {ev.evaluatorName}
                        </p>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={toProposalDisplayStatus(ev.status)} />
                          <span className="code-meta text-ink-muted">
                            {formatDateTimeId(ev.evaluatedAt)}
                          </span>
                        </div>
                      </div>
                      <p className="body-base text-ink-secondary mt-1">{ev.notes}</p>
                      {ev.correctionFile && (
                        <button
                          type="button"
                          onClick={() =>
                            openFilePreview({
                              id: ev.correctionFile!.id,
                              fileName: ev.correctionFile!.fileName,
                              title: `Lampiran Koreksi — ${ev.evaluatorName}`,
                              subtitle: `${selected.studentName} (${selected.studentNim})`,
                              lines: [
                                `Penilai: ${ev.evaluatorName} (${ev.evaluatorRole})`,
                                `Status: ${toProposalDisplayLabel(ev.status)}`,
                                `Catatan: ${ev.notes}`,
                              ],
                              hasRealBlob: ev.correctionFile!.hasRealBlob,
                            })
                          }
                          className="mt-2 inline-flex items-center gap-1 label-md text-navy hover:underline cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 stroke-[1.5]" aria-hidden="true" />
                          Lihat Koreksi ({ev.correctionFile.fileName})
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </details>
          ) : undefined
        }
      />
    </div>
  );
};
