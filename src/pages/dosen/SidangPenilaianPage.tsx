import React, { useEffect, useMemo, useState } from 'react';
import { ClipboardEdit, Download, Eye, PenLine, Plus, Sparkles } from 'lucide-react';
import { EmptyState } from '../../components/ui/EmptyState';
import { ProposalReviewModal } from '../../components/ui/ProposalReviewModal';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { usePortal } from '../../context/PortalContext';
import { EvaluationRecord, ProposalDecisionStatus, ThesisRecord } from '../../types/portal';
import {
  downloadPdfPayload,
  exportThesesToCsv,
  formatDateId,
  formatDateTimeId,
  submissionPdf,
} from '../../utils/format';
import {
  ExaminerRole,
  isDosenPenguji,
  isExaminerRole,
  isThesisAdvisor,
  isThesisExaminer,
} from '../../utils/lecturerScope';
import {
  isApprovedStatus,
  isMajorRevisionStatus,
  isMinorRevisionStatus,
  isRejectedStatus,
  toProposalDecision,
  toProposalDisplayLabel,
  toProposalDisplayStatus,
} from '../../utils/revision';

function buildDummyAdvisorSummary(thesis: ThesisRecord, decision: ProposalDecisionStatus): string {
  const activeTitle = thesis.newTitle ?? thesis.title;
  const decisionLabel = toProposalDisplayLabel(decision);
  const closing =
    decision === 'Approved'
      ? `Rekomendasi akhir (${decisionLabel}): naskah proposal dinyatakan layak dilanjutkan ke tahap penyelesaian tugas akhir.`
      : decision === 'Rejected'
        ? `Rekomendasi akhir (${decisionLabel}): mahasiswa perlu menyusun ulang topik dan metodologi bersama pembimbing sebelum mengajukan kembali.`
        : `Rekomendasi akhir (${decisionLabel}): mahasiswa wajib menindaklanjuti poin perbaikan di atas pada dokumen revisi sebelum pengesahan akhir.`;

  if (thesis.evaluations.length > 0) {
    const bulletPoints = thesis.evaluations
      .slice(0, 4)
      .map(
        (ev) =>
          `- ${ev.evaluatorRole} (${ev.evaluatorName}) [${toProposalDisplayLabel(ev.status)}]: ${ev.notes}`,
      )
      .join('\n');
    return [
      `Ringkasan Hasil Sidang Proposal "${activeTitle}" (${thesis.studentName} / ${thesis.studentNim}):`,
      '',
      bulletPoints,
      '',
      closing,
    ].join('\n');
  }

  return [
    `Ringkasan Hasil Sidang Proposal "${activeTitle}" (${thesis.studentName} / ${thesis.studentNim}):`,
    '',
    `- Perumusan masalah dan tujuan penelitian di bidang ${thesis.field} telah dipaparkan secara terstruktur.`,
    '- Perlu penyelarasan tinjauan pustaka mutakhir serta ketajaman batasan sistem pada dokumen proposal.',
    '- Metodologi evaluasi dan skenario pengujian perlu dipastikan terukur terhadap target penelitian.',
    '',
    closing,
  ].join('\n');
}

export const SidangPenilaianPage: React.FC = () => {
  const {
    currentUser,
    theses,
    lecturers,
    activeSubTab,
    focusedThesisId,
    clearFocus,
    openFilePreview,
    submitDefenseScore,
    addManualExaminerEvaluation,
    updateManualExaminerEvaluation,
    showToast,
  } = usePortal();

  const [tab, setTab] = useState<'input-hasil' | 'rekap-hasil'>('input-hasil');
  const [selected, setSelected] = useState<ThesisRecord | null>(null);
  const [decision, setDecision] = useState<ProposalDecisionStatus>('Minor');
  const [notes, setNotes] = useState('');
  const [correctionFile, setCorrectionFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  // Manual examiner defense note input / edit (for Dosen Pembimbing, max 4)
  const [showManualExaminerForm, setShowManualExaminerForm] = useState(false);
  const [editingExaminerEvalId, setEditingExaminerEvalId] = useState<string | null>(null);
  const [manualRole, setManualRole] = useState<ExaminerRole>('Penguji 1');
  const [manualLecturerId, setManualLecturerId] = useState('');
  const [manualCustomName, setManualCustomName] = useState('');
  const [manualStatus, setManualStatus] = useState<ProposalDecisionStatus>('Minor');
  const [manualNotes, setManualNotes] = useState('');

  // Recap filters
  const [recapPeriod, setRecapPeriod] = useState('Semua');
  const [recapMajor, setRecapMajor] = useState('Semua');

  useEffect(() => {
    if (activeSubTab === 'rekap-hasil') {
      setTab('rekap-hasil');
    } else if (activeSubTab === 'input-hasil') {
      setTab('input-hasil');
    }

    if (focusedThesisId) {
      const target = theses.find((t) => t.id === focusedThesisId);
      if (target) {
        openModal(target);
      }
      clearFocus();
    }
  }, [activeSubTab, focusedThesisId, theses, clearFocus]);

  const isPenguji = isDosenPenguji(currentUser);

  const scopedTheses = useMemo(() => {
    if (!currentUser) return [];
    return theses.filter((t) =>
      isPenguji ? isThesisExaminer(t, currentUser.id) : isThesisAdvisor(t, currentUser.id),
    );
  }, [theses, currentUser, isPenguji]);

  const assignedDefenses = useMemo(() => {
    if (!currentUser) return [];
    return scopedTheses.filter((t) => (isPenguji ? Boolean(t.defenseSchedule) : true));
  }, [scopedTheses, currentUser, isPenguji]);

  const recapPeriods = useMemo(
    () => ['Semua', ...Array.from(new Set(scopedTheses.map((t) => t.semester)))],
    [scopedTheses],
  );
  const recapMajors = useMemo(
    () => ['Semua', ...Array.from(new Set(scopedTheses.map((t) => t.programStudi)))],
    [scopedTheses],
  );

  const recapRecords = useMemo(
    () =>
      scopedTheses.filter((t) => {
        const hasDefense = Boolean(t.defenseSchedule) || t.stage !== 'Pengajuan Proposal';
        const okPeriod = recapPeriod === 'Semua' || t.semester === recapPeriod;
        const okMajor = recapMajor === 'Semua' || t.programStudi === recapMajor;
        return hasDefense && okPeriod && okMajor;
      }),
    [scopedTheses, recapPeriod, recapMajor],
  );

  const recapMatrixByMajor = useMemo(() => {
    const majors = Array.from(new Set(recapRecords.map((r) => r.programStudi)));
    return majors.map((major) => {
      const subset = recapRecords.filter((r) => r.programStudi === major);
      return {
        major,
        diterima: subset.filter((r) => isApprovedStatus(r.status)).length,
        diperbaiki: subset.filter((r) => isMinorRevisionStatus(r.status)).length,
        bersyarat: subset.filter((r) => isMajorRevisionStatus(r.status)).length,
        ditolak: subset.filter((r) => isRejectedStatus(r.status)).length,
        total: subset.length,
      };
    });
  }, [recapRecords]);

  const openModal = (record: ThesisRecord) => {
    setSelected(record);
    setDecision(toProposalDecision(record.status));
    setNotes('');
    setCorrectionFile(null);
    const defaultExaminer =
      record.defenseSchedule?.examiner1Id ??
      record.defenseSchedule?.examiner2Id ??
      lecturers.find((l) => l.id !== record.advisor1Id && l.id !== record.advisor2Id)?.id ??
      lecturers[0]?.id ??
      'custom';
    setShowManualExaminerForm(false);
    setEditingExaminerEvalId(null);
    setManualRole('Penguji 1');
    setManualLecturerId(defaultExaminer);
    setManualCustomName('');
    setManualStatus(toProposalDecision(record.status));
    setManualNotes('');
  };

  const activeSelected = useMemo(
    () => (selected ? theses.find((t) => t.id === selected.id) ?? selected : null),
    [theses, selected],
  );

  const examinerEvaluations = useMemo(
    () =>
      activeSelected
        ? activeSelected.evaluations.filter((ev) => isExaminerRole(ev.evaluatorRole))
        : [],
    [activeSelected],
  );
  const examinerLimitReached = examinerEvaluations.length >= 4;

  const openAddManualExaminerForm = () => {
    if (!activeSelected || examinerLimitReached) return;
    const firstUnusedRole =
      (['Penguji 1', 'Penguji 2', 'Penguji 3', 'Penguji 4'] as const).find(
        (role) => !examinerEvaluations.some((ev) => ev.evaluatorRole === role),
      ) ?? 'Penguji 1';
    const defaultExaminer =
      activeSelected.defenseSchedule?.examiner1Id ??
      activeSelected.defenseSchedule?.examiner2Id ??
      lecturers.find((l) => l.id !== activeSelected.advisor1Id && l.id !== activeSelected.advisor2Id)?.id ??
      lecturers[0]?.id ??
      'custom';
    setEditingExaminerEvalId(null);
    setManualRole(firstUnusedRole);
    setManualLecturerId(defaultExaminer);
    setManualCustomName('');
    setManualStatus(toProposalDecision(activeSelected.status));
    setManualNotes('');
    setShowManualExaminerForm(true);
  };

  const openEditManualExaminerForm = (ev: EvaluationRecord) => {
    const matchedLecturer = lecturers.some((l) => l.id === ev.evaluatorId);
    setEditingExaminerEvalId(ev.id);
    setManualRole(isExaminerRole(ev.evaluatorRole) ? ev.evaluatorRole : 'Penguji 1');
    setManualLecturerId(matchedLecturer ? ev.evaluatorId : 'custom');
    setManualCustomName(matchedLecturer ? '' : ev.evaluatorName);
    setManualStatus(toProposalDecision(ev.status));
    setManualNotes(ev.notes);
    setShowManualExaminerForm(true);
  };

  const handleSaveManualExaminerNote = () => {
    if (!activeSelected) return;
    const isCustom = manualLecturerId === 'custom';
    const pickedLecturer = lecturers.find((l) => l.id === manualLecturerId);
    const evaluatorName = isCustom ? manualCustomName.trim() : pickedLecturer?.name ?? '';
    const evaluatorId = isCustom ? `ext-${Date.now()}` : manualLecturerId;

    if (!evaluatorName) {
      showToast('Pilih dosen penguji atau isi nama penguji terlebih dahulu.', 'error');
      return;
    }
    if (!manualNotes.trim()) {
      showToast('Catatan penguji wajib diisi.', 'error');
      return;
    }

    if (editingExaminerEvalId) {
      updateManualExaminerEvaluation(activeSelected.id, editingExaminerEvalId, {
        evaluatorId,
        evaluatorName,
        evaluatorRole: manualRole,
        status: manualStatus,
        notes: manualNotes.trim(),
      });
      setEditingExaminerEvalId(null);
      setManualNotes('');
      setManualCustomName('');
      setShowManualExaminerForm(false);
      return;
    }

    const ok = addManualExaminerEvaluation(activeSelected.id, {
      evaluatorId,
      evaluatorName,
      evaluatorRole: manualRole,
      status: manualStatus,
      notes: manualNotes.trim(),
    });
    if (ok) {
      setEditingExaminerEvalId(null);
      setManualNotes('');
      setManualCustomName('');
      setShowManualExaminerForm(false);
    }
  };

  const handleDownloadProposal = (record: ThesisRecord) => {
    const latest = record.submissions[0];
    if (!latest) {
      showToast('Berkas proposal belum tersedia untuk diunduh.', 'error');
      return;
    }
    void downloadPdfPayload(submissionPdf(record, latest));
    showToast(`Mengunduh ${latest.fileName}`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSelected) return;
    if (!notes.trim()) {
      showToast('Catatan berita acara sidang wajib diisi.', 'error');
      return;
    }
    setSaving(true);
    try {
      await submitDefenseScore(activeSelected.id, decision, notes.trim(), correctionFile);
      setSelected(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="headline-lg text-ink">Sidang Proposal &amp; Rekapitulasi</h1>
          <p className="body-base text-ink-secondary mt-1">
            Penulisan hasil sidang proposal serta rekap status kelulusan per periode dan jurusan
          </p>
        </div>

        {tab === 'rekap-hasil' && (
          <button
            type="button"
            onClick={() => {
              exportThesesToCsv(recapRecords, lecturers, 'rekap-hasil-sidang-istts', false);
              showToast('Rekap hasil sidang berhasil diekspor ke CSV');
            }}
            className="btn-secondary shrink-0"
          >
            <Download className="w-4 h-4 stroke-[1.5]" />
            Ekspor Rekap CSV
          </button>
        )}
      </div>

      {/* Main Card with Tabs */}
      <section className="min-w-0 rounded-lg border border-border bg-surface overflow-hidden">
        <div className="flex items-stretch gap-5 overflow-x-auto border-b border-border px-[var(--panel-inset)]">
          <button
            type="button"
            onClick={() => setTab('input-hasil')}
            aria-pressed={tab === 'input-hasil'}
            className={`relative shrink-0 py-3.5 body-semibold cursor-pointer ${
              tab === 'input-hasil' ? 'text-navy' : 'text-ink-secondary hover:text-navy'
            }`}
          >
            Tulis Hasil Sidang ({assignedDefenses.length})
            {tab === 'input-hasil' && (
              <span className="absolute bottom-0 inset-x-0 h-0.5 bg-navy" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setTab('rekap-hasil')}
            aria-pressed={tab === 'rekap-hasil'}
            className={`relative shrink-0 py-3.5 body-semibold cursor-pointer ${
              tab === 'rekap-hasil' ? 'text-navy' : 'text-ink-secondary hover:text-navy'
            }`}
          >
            Rekap Hasil Sidang Proposal
            {tab === 'rekap-hasil' && (
              <span className="absolute bottom-0 inset-x-0 h-0.5 bg-navy" />
            )}
          </button>
        </div>

        {tab === 'input-hasil' ? (
          assignedDefenses.length === 0 ? (
            <EmptyState message="Belum ada jadwal Sidang Proposal yang ditugaskan." />
          ) : (
            <div className="max-w-full overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-subtle border-b border-border">
                    <th className="py-2.5 px-4 label-md text-ink-secondary">Mahasiswa</th>
                    <th className="py-2.5 px-4 label-md text-ink-secondary">Judul Proposal</th>
                    <th className="py-2.5 px-4 label-md text-ink-secondary">Waktu &amp; Ruang</th>
                    <th className="py-2.5 px-4 label-md text-ink-secondary">Status</th>
                    <th className="py-2.5 px-4 label-md text-ink-secondary text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {assignedDefenses.map((item, idx) => (
                    <tr key={item.id} className={idx % 2 === 1 ? 'bg-canvas' : 'bg-surface'}>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="body-semibold text-ink">{item.studentName}</p>
                        <p className="font-mono code-meta text-ink-secondary">{item.studentNim}</p>
                      </td>
                      <td className="py-3 px-4 max-w-sm">
                        <p className="body-medium text-ink">{item.title}</p>
                        <p className="code-meta text-ink-secondary mt-0.5">
                          {item.evaluations.length} catatan penilai tercatat
                        </p>
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        {item.defenseSchedule ? (
                          <>
                            <p className="body-base text-ink">
                              {formatDateId(item.defenseSchedule.date)}
                            </p>
                            <p className="code-meta text-ink-secondary">
                              {item.defenseSchedule.time} — {item.defenseSchedule.room}
                            </p>
                          </>
                        ) : (
                          <>
                            <p className="body-base text-ink-secondary">Belum dijadwalkan</p>
                            <p className="code-meta text-ink-muted">{item.stage}</p>
                          </>
                        )}
                      </td>
                      <td className="py-4 px-4">
                        <StatusBadge status={toProposalDisplayStatus(item.status)} />
                      </td>
                      <td className="py-4 px-6 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleDownloadProposal(item)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-3 py-1.5 label-md text-ink hover:bg-surface-subtle cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5 stroke-[1.5]" />
                            Unduh Proposal
                          </button>
                          <button
                            type="button"
                            onClick={() => openModal(item)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-3 py-1.5 label-md text-ink hover:bg-surface-subtle cursor-pointer"
                          >
                            <ClipboardEdit className="w-3.5 h-3.5 stroke-[1.5]" />
                            {isPenguji ? 'Tulis Review & Hasil' : 'Tulis Hasil'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : (
          /* Recap Tab */
          <div>
            <div className="grid gap-4 border-b border-border px-[var(--panel-inset)] py-4 sm:grid-cols-[repeat(2,minmax(0,16rem))]">
              <div>
                <label htmlFor="recap-period" className="block label-md text-ink mb-1.5">
                  Periode Akademik
                </label>
                <select
                  id="recap-period"
                  value={recapPeriod}
                  onChange={(e) => setRecapPeriod(e.target.value)}
                  className="input-field"
                >
                  {recapPeriods.map((p) => (
                    <option key={p} value={p}>
                      {p === 'Semua' ? 'Semua Periode' : p}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="recap-major" className="block label-md text-ink mb-1.5">
                  Jurusan / Program Studi
                </label>
                <select
                  id="recap-major"
                  value={recapMajor}
                  onChange={(e) => setRecapMajor(e.target.value)}
                  className="input-field"
                >
                  {recapMajors.map((m) => (
                    <option key={m} value={m}>
                      {m === 'Semua' ? 'Semua Jurusan' : m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Structured Summary Matrix */}
            <div className="p-6 border-b border-border">
              <h2 className="headline-sm text-ink mb-4">
                Matriks Rekapitulasi Status per Jurusan
              </h2>
              {recapMatrixByMajor.length === 0 ? (
                <p className="body-base text-ink-secondary">Tidak ada data pada filter ini.</p>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-border">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-surface-subtle border-b border-border">
                        <th className="py-2.5 px-4 label-md text-ink-secondary">Jurusan</th>
                        <th className="py-2.5 px-4 label-md text-success text-right">
                          Approved
                        </th>
                        <th className="py-2.5 px-4 label-md text-warning text-right">
                          Minor Revision
                        </th>
                        <th className="py-2.5 px-4 label-md text-warning text-right">
                          Major Revision
                        </th>
                        <th className="py-2.5 px-4 label-md text-danger text-right">
                          Rejected
                        </th>
                        <th className="py-2.5 px-4 label-md text-navy text-right">
                          Total
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {recapMatrixByMajor.map((row, idx) => (
                        <tr key={row.major} className={idx % 2 === 1 ? 'bg-canvas' : 'bg-surface'}>
                          <td className="py-3 px-4 body-semibold text-ink">{row.major}</td>
                          <td className="py-3 px-4 body-medium text-ink text-right">
                            {row.diterima}
                          </td>
                          <td className="py-3 px-4 body-medium text-ink text-right">
                            {row.diperbaiki}
                          </td>
                          <td className="py-3 px-4 body-medium text-ink text-right">
                            {row.bersyarat}
                          </td>
                          <td className="py-3 px-4 body-medium text-ink text-right">
                            {row.ditolak}
                          </td>
                          <td className="py-3 px-4 body-semibold text-navy text-right">
                            {row.total}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Detailed Recap Table */}
            <div className="max-w-full overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-subtle border-b border-border">
                    <th className="py-2.5 px-4 label-md text-ink-secondary">Mahasiswa</th>
                    <th className="py-2.5 px-4 label-md text-ink-secondary">Jurusan &amp; Periode</th>
                    <th className="py-2.5 px-4 label-md text-ink-secondary">Judul</th>
                    <th className="py-2.5 px-4 label-md text-ink-secondary">Keputusan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {recapRecords.map((item, idx) => (
                    <tr key={item.id} className={idx % 2 === 1 ? 'bg-canvas' : 'bg-surface'}>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="body-semibold text-ink">{item.studentName}</p>
                        <p className="font-mono code-meta text-ink-secondary">{item.studentNim}</p>
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        <p className="body-base text-ink">{item.programStudi}</p>
                        <p className="code-meta text-ink-secondary">{item.semester}</p>
                      </td>
                      <td className="py-3 px-4 max-w-md body-medium text-ink">
                        {item.title}
                      </td>
                      <td className="py-4 px-4">
                        <StatusBadge status={toProposalDisplayStatus(item.status)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Modal Review Proposal & Hasil Sidang */}
      {(() => {
        const selectedIndex = activeSelected
          ? assignedDefenses.findIndex((item) => item.id === activeSelected.id)
          : -1;
        const canStep = assignedDefenses.length > 1 && selectedIndex >= 0;
        const evaluationsSection = activeSelected ? (
          <details open={!isPenguji} className="rounded-lg border border-border bg-canvas px-4 py-3">
            <summary className="cursor-pointer label-md text-navy">
              Catatan Penguji &amp; Pembimbing Lain ({activeSelected.evaluations.length})
            </summary>

            {!isPenguji && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                <p className="code-meta text-ink-secondary">
                  Catatan penguji tercatat:{' '}
                  <span className="font-semibold text-ink">
                    {examinerEvaluations.length}/4
                  </span>{' '}
                  {examinerLimitReached
                    ? '— batas maksimal 4 catatan tercapai, silakan edit catatan yang ada.'
                    : '— tambahkan atau edit catatan penguji sidang.'}
                </p>
                <button
                  type="button"
                  disabled={examinerLimitReached && !showManualExaminerForm}
                  onClick={() => {
                    if (showManualExaminerForm) {
                      setShowManualExaminerForm(false);
                      setEditingExaminerEvalId(null);
                    } else {
                      openAddManualExaminerForm();
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 label-sm text-navy hover:bg-surface-subtle cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[1.75]" aria-hidden="true" />
                  {showManualExaminerForm ? 'Tutup Form Penguji' : 'Input Catatan Penguji'}
                </button>
              </div>
            )}

            {!isPenguji && showManualExaminerForm && (
              <div className="mt-3 rounded-lg border border-border bg-surface p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="label-md text-navy">
                    {editingExaminerEvalId ? 'Edit Catatan Penguji' : 'Tambah Catatan Penguji Baru'}
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="manual-examiner-role" className="block label-sm text-ink mb-1">
                      Peran Penguji
                    </label>
                    <select
                      id="manual-examiner-role"
                      value={manualRole}
                      onChange={(e) => setManualRole(e.target.value as ExaminerRole)}
                      className="input-field"
                    >
                      <option value="Penguji 1">Penguji 1</option>
                      <option value="Penguji 2">Penguji 2</option>
                      <option value="Penguji 3">Penguji 3</option>
                      <option value="Penguji 4">Penguji 4</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="manual-examiner-lecturer"
                      className="block label-sm text-ink mb-1"
                    >
                      Nama Penguji
                    </label>
                    <select
                      id="manual-examiner-lecturer"
                      value={manualLecturerId}
                      onChange={(e) => setManualLecturerId(e.target.value)}
                      className="input-field"
                    >
                      {lecturers.map((lec) => (
                        <option key={lec.id} value={lec.id}>
                          {lec.name}
                        </option>
                      ))}
                      <option value="custom">Penguji Eksternal / Ketik Manual</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="manual-examiner-status" className="block label-sm text-ink mb-1">
                      Keputusan Penguji
                    </label>
                    <select
                      id="manual-examiner-status"
                      value={manualStatus}
                      onChange={(e) => setManualStatus(e.target.value as ProposalDecisionStatus)}
                      className="input-field"
                    >
                      <option value="Approved">Approved</option>
                      <option value="Minor">Minor Revision</option>
                      <option value="Major">Major Revision</option>
                      <option value="Rejected">Rejected</option>
                    </select>
                  </div>
                </div>

                {manualLecturerId === 'custom' && (
                  <div>
                    <label
                      htmlFor="manual-examiner-custom-name"
                      className="block label-sm text-ink mb-1"
                    >
                      Nama Lengkap Penguji Eksternal
                    </label>
                    <input
                      id="manual-examiner-custom-name"
                      type="text"
                      value={manualCustomName}
                      onChange={(e) => setManualCustomName(e.target.value)}
                      placeholder="Contoh: Dr. Budi Santoso, M.T."
                      className="input-field"
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="manual-examiner-notes" className="block label-sm text-ink mb-1">
                    Catatan Penguji
                  </label>
                  <textarea
                    id="manual-examiner-notes"
                    rows={2}
                    value={manualNotes}
                    onChange={(e) => setManualNotes(e.target.value)}
                    placeholder="Tuliskan masukan atau revisi dari dosen penguji sidang."
                    className="textarea-field"
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowManualExaminerForm(false);
                      setEditingExaminerEvalId(null);
                    }}
                    className="btn-secondary"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveManualExaminerNote}
                    className="inline-flex items-center rounded-lg border border-navy bg-surface px-3.5 py-2 label-md text-navy hover:bg-surface-subtle cursor-pointer"
                  >
                    {editingExaminerEvalId ? 'Perbarui Catatan Penguji' : 'Simpan Catatan Penguji'}
                  </button>
                </div>
              </div>
            )}

            {activeSelected.evaluations.length === 0 ? (
              <p className="body-base text-ink-secondary pt-3">
                Belum ada catatan dari penguji atau pembimbing lain.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-border border-t border-border">
                {activeSelected.evaluations.map((ev) => (
                  <div key={ev.id} className="py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="body-semibold text-ink">
                        {ev.evaluatorRole} — {ev.evaluatorName}
                      </p>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={toProposalDisplayStatus(ev.status)} />
                        {!isPenguji && isExaminerRole(ev.evaluatorRole) && (
                          <button
                            type="button"
                            onClick={() => openEditManualExaminerForm(ev)}
                            className="inline-flex items-center gap-1 rounded-md border border-border-strong bg-surface px-2 py-1 label-sm text-navy hover:bg-surface-subtle cursor-pointer"
                          >
                            <PenLine className="w-3 h-3 stroke-[1.5]" aria-hidden="true" />
                            Edit
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="body-base text-ink mt-1">{ev.notes}</p>
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                      <p className="code-meta text-ink-muted">
                        {formatDateTimeId(ev.evaluatedAt)}
                      </p>
                      {ev.correctionFile && (
                        <button
                          type="button"
                          onClick={() =>
                            openFilePreview(submissionPdf(activeSelected, ev.correctionFile!))
                          }
                          className="inline-flex items-center gap-1 label-sm text-navy hover:underline cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 stroke-[1.5]" />
                          Lihat Koreksi
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </details>
        ) : undefined;

        return (
          <ProposalReviewModal
            thesis={activeSelected}
            lecturers={lecturers}
            onClose={() => setSelected(null)}
            title={
              isPenguji ? 'Tulis Review & Hasil Sidang Proposal' : 'Tulis Hasil Sidang Proposal'
            }
            decisionName="def-decision"
            decision={decision}
            onDecisionChange={setDecision}
            notesId="def-notes"
            notesLabel={isPenguji ? 'Catatan Evaluasi Penguji' : 'Summary Hasil Sidang'}
            notesPlaceholder={
              isPenguji
                ? 'Tuliskan catatan review, kekuatan metodologi, dan poin perbaikan yang diperlukan.'
                : 'Tuliskan summary hasil sidang secara manual atau gunakan Auto-fill Ringkasan AI.'
            }
            notes={notes}
            onNotesChange={setNotes}
            notesAction={
              !isPenguji && activeSelected ? (
                <button
                  type="button"
                  onClick={() => {
                    setNotes(buildDummyAdvisorSummary(activeSelected, decision));
                    showToast('Ringkasan hasil sidang diisi otomatis dari simulasi AI');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-2.5 py-1 label-sm text-navy hover:bg-surface-subtle cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 stroke-[1.5]" aria-hidden="true" />
                  Auto-fill Ringkasan AI
                </button>
              ) : undefined
            }
            correctionFile={correctionFile}
            onCorrectionFileSelect={setCorrectionFile}
            saving={saving}
            submitLabel="Simpan Hasil Sidang"
            onSubmit={handleSubmit}
            onOpenPreview={openFilePreview}
            showDefenseMeta
            positionLabel={
              canStep ? `${selectedIndex + 1} / ${assignedDefenses.length}` : undefined
            }
            hasPrev={selectedIndex > 0}
            hasNext={selectedIndex >= 0 && selectedIndex < assignedDefenses.length - 1}
            onPrev={
              canStep
                ? () => {
                    if (selectedIndex > 0) openModal(assignedDefenses[selectedIndex - 1]);
                  }
                : undefined
            }
            onNext={
              canStep
                ? () => {
                    if (selectedIndex < assignedDefenses.length - 1) {
                      openModal(assignedDefenses[selectedIndex + 1]);
                    }
                  }
                : undefined
            }
            topNotice={!isPenguji ? evaluationsSection : undefined}
            bottomSection={isPenguji ? evaluationsSection : undefined}
          />
        );
      })()}
    </div>
  );
};
