import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Eye, QrCode, Upload, XCircle } from 'lucide-react';
import { AlertBanner } from '../../components/ui/AlertBanner';
import { EmptyState } from '../../components/ui/EmptyState';
import { QrCodeSvg } from '../../components/ui/QrCodeSvg';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { usePortal } from '../../context/PortalContext';
import { ThesisRecord } from '../../types/portal';
import { getLecturerName } from '../../utils/format';
import { decodeQrFromImageFile, findThesisByQrScan } from '../../utils/qrScanner';
import {
  getAdvisorActiveCount,
  getAdvisorQuotaLimit,
  getExaminerActiveCount,
} from '../../utils/studentSubmission';
import { isRejectedStatus, toProposalDisplayStatus } from '../../utils/revision';

export const PlottingReviewerPage: React.FC = () => {
  const {
    theses,
    lecturers,
    period,
    maxQuotas,
    activeSubTab,
    focusedThesisId,
    clearFocus,
    openFilePreview,
    saveProposalReviewers,
    saveTaExaminers,
    assignThesisAdvisors,
    approveRevisionByQr,
    showToast,
  } = usePortal();

  const [tab, setTab] = useState<'proposal' | 'penguji-ta' | 'qr-approval'>('proposal');
  const [periodFilter, setPeriodFilter] = useState('Semua');

  // Inline reviewer and examiner details
  const [plottingThesis, setPlottingThesis] = useState<ThesisRecord | null>(null);
  const [proposalDetailCell, setProposalDetailCell] = useState<HTMLTableCellElement | null>(null);
  const [selectedReviewers, setSelectedReviewers] = useState<string[]>([]);
  const [taThesis, setTaThesis] = useState<ThesisRecord | null>(null);
  const [taDetailCell, setTaDetailCell] = useState<HTMLTableCellElement | null>(null);
  const [selectedExaminers, setSelectedExaminers] = useState<string[]>([]);
  const [selectedAdvisor1, setSelectedAdvisor1] = useState('');
  const [selectedAdvisor2, setSelectedAdvisor2] = useState('');

  // QR Approval State
  const [qrTarget, setQrTarget] = useState<ThesisRecord | null>(null);
  const [qrNotes, setQrNotes] = useState('Revisi telah memenuhi syarat Program Studi.');
  const qrFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (activeSubTab === 'penguji-ta') setTab('penguji-ta');
    else if (activeSubTab === 'qr-approval') setTab('qr-approval');
    else if (activeSubTab === 'proposal') setTab('proposal');

    if (focusedThesisId) {
      const target = theses.find((t) => t.id === focusedThesisId);
      if (target) {
        if (activeSubTab === 'qr-approval') {
          setQrTarget(target);
        } else if (activeSubTab === 'penguji-ta') {
          openTaPlot(target);
        } else {
          openProposalPlot(target);
        }
      }
      clearFocus();
    }
  }, [activeSubTab, focusedThesisId, theses, clearFocus]);

  const periods = useMemo(
    () => ['Semua', ...Array.from(new Set(theses.map((t) => t.semester)))],
    [theses],
  );

  const filteredTheses = useMemo(
    () => theses.filter((t) => periodFilter === 'Semua' || t.semester === periodFilter),
    [theses, periodFilter],
  );

  const qrCandidates = useMemo(
    () => theses.filter((t) => Boolean(t.revisionQrToken)),
    [theses],
  );

  const computeTagMatches = (thesis: ThesisRecord, lecturerTags: string[]) =>
    thesis.tags.filter((tag) => lecturerTags.includes(tag));

  const getProposalReviewerActiveCount = (lecturerId: string, thesis: ThesisRecord) =>
    theses.filter(
      (item) =>
        item.id !== thesis.id &&
        !item.isArchived &&
        !isRejectedStatus(item.status) &&
        item.programStudi === thesis.programStudi &&
        item.semester === thesis.semester &&
        item.proposalReviewers.includes(lecturerId),
    ).length;

  const getRecommendedReviewers = (thesis: ThesisRecord, targetCount: number) => {
    return [...lecturers]
      .sort(
        (a, b) =>
          computeTagMatches(thesis, b.tags).length - computeTagMatches(thesis, a.tags).length ||
          getExaminerActiveCount(a.id, theses, thesis.programStudi, thesis.semester, thesis.id) -
            getExaminerActiveCount(b.id, theses, thesis.programStudi, thesis.semester, thesis.id) ||
          getProposalReviewerActiveCount(a.id, thesis) - getProposalReviewerActiveCount(b.id, thesis) ||
          a.name.localeCompare(b.name),
      )
      .slice(0, Math.min(4, targetCount))
      .map((l) => l.id);
  };

  const getLecturersByExpertise = (thesis: ThesisRecord) =>
    [...lecturers].sort(
      (a, b) =>
        computeTagMatches(thesis, b.tags).length - computeTagMatches(thesis, a.tags).length ||
        getExaminerActiveCount(a.id, theses, thesis.programStudi, thesis.semester, thesis.id) -
          getExaminerActiveCount(b.id, theses, thesis.programStudi, thesis.semester, thesis.id) ||
        getProposalReviewerActiveCount(a.id, thesis) - getProposalReviewerActiveCount(b.id, thesis) ||
        a.name.localeCompare(b.name),
    );

  const getExaminerCandidates = (thesis: ThesisRecord) =>
    [...lecturers].sort((a, b) => {
      const matchDifference =
        computeTagMatches(thesis, b.tags).length - computeTagMatches(thesis, a.tags).length;
      if (matchDifference !== 0) return matchDifference;
      const loadA = getExaminerActiveCount(a.id, theses, thesis.programStudi, thesis.semester, thesis.id);
      const loadB = getExaminerActiveCount(b.id, theses, thesis.programStudi, thesis.semester, thesis.id);
      return loadA - loadB || a.name.localeCompare(b.name);
    });

  const openProposalPlot = (thesis: ThesisRecord) => {
    setPlottingThesis(thesis);
    setTaThesis(null);
    setSelectedAdvisor1(thesis.advisor1Id);
    setSelectedAdvisor2(thesis.advisor2Id);
    if (thesis.proposalReviewers.length > 0) {
      setSelectedReviewers(thesis.proposalReviewers);
    } else {
      const desired = thesis.sksWeight >= 6 ? 4 : 3;
      setSelectedReviewers(getRecommendedReviewers(thesis, desired));
    }
  };

  const openTaPlot = (thesis: ThesisRecord) => {
    setTaThesis(thesis);
    setPlottingThesis(null);
    if (thesis.taExaminers.length > 0) {
      setSelectedExaminers(thesis.taExaminers);
    } else {
      const availableLecturers = lecturers.filter(
        (lecturer) =>
          getExaminerActiveCount(
            lecturer.id,
            theses,
            thesis.programStudi,
            thesis.semester,
            thesis.id,
          ) < lecturer.maxExaminerQuota,
      );
      const availableIds = new Set(availableLecturers.map((lecturer) => lecturer.id));
      const fromProposal = thesis.proposalReviewers
        .filter((id) => availableIds.has(id))
        .slice(0, 2);
      const others = getLecturersByExpertise(thesis)
        .filter((lecturer) => availableIds.has(lecturer.id) && !fromProposal.includes(lecturer.id))
        .map((l) => l.id);
      setSelectedExaminers([...fromProposal, ...others].slice(0, 3));
    }
  };

  const toggleSelection = (
    id: string,
    current: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>,
  ) => {
    if (current.includes(id)) {
      setter(current.filter((item) => item !== id));
    } else {
      if (current.length >= 4) {
        showToast('Maksimal 4 dosen penguji/reviewer sesuai ketentuan.', 'error');
        return;
      }
      setter([...current, id]);
    }
  };

  const handleSaveProposalPlot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!plottingThesis) return;
    if (selectedReviewers.length < 2) {
      showToast('Pilih minimal 2 dosen reviewer proposal.', 'error');
      return;
    }
    saveProposalReviewers(plottingThesis.id, selectedReviewers);
    setPlottingThesis(null);
  };

  const handleSaveTaPlot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taThesis) return;
    const ok = saveTaExaminers(taThesis.id, selectedExaminers);
    if (ok) setTaThesis(null);
  };

  const handleSaveAdvisors = () => {
    if (!plottingThesis) return;
    assignThesisAdvisors(plottingThesis.id, selectedAdvisor1, selectedAdvisor2);
  };

  const handleLookupQr = (scannedValue: string) => {
    const found = findThesisByQrScan(theses, scannedValue);
    if (!found) {
      showToast('Kode QR revisi proposal tidak ditemukan.', 'error');
      setQrTarget(null);
      return;
    }
    setQrTarget(found);
  };

  const handleQrImageSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const decoded = await decodeQrFromImageFile(file);
      if (!decoded) {
        showToast('Kode QR tidak terdeteksi pada gambar yang dipilih.', 'error');
        return;
      }
      const found = findThesisByQrScan(theses, decoded);
      if (!found) {
        showToast('Kode QR tidak cocok dengan proposal revisi di sistem.', 'error');
        return;
      }
      setQrTarget(found);
      await approveRevisionByQr(
        found.id,
        'Diterima',
        qrNotes.trim() || 'Verifikasi revisi dan pembubuhan TTD PDF oleh Kaprodi melalui pemindaian QR.',
      );
      setQrTarget((prev) => theses.find((t) => t.id === (prev?.id ?? found.id)) ?? found);
    } catch {
      showToast('Gambar QR gagal dibaca.', 'error');
    }
  };

  const handleQrDecision = async (decision: 'Diterima' | 'Ditolak') => {
    if (!qrTarget) return;
    const ok = await approveRevisionByQr(
      qrTarget.id,
      decision,
      qrNotes.trim() || 'Verifikasi revisi oleh Kaprodi melalui QR Code.',
    );
    if (ok) {
      setQrTarget(theses.find((t) => t.id === qrTarget.id) ?? null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="headline-lg text-ink">
            Plotting Reviewer Proposal &amp; Penguji TA
          </h1>
        </div>

        <div className="w-full sm:w-56">
          <select
            aria-label="Filter periode"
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
      </div>

      {/* Tabs Container */}
      <section className="min-w-0 rounded-lg border border-border bg-surface overflow-hidden">
        <div className="flex items-stretch gap-5 overflow-x-auto border-b border-border px-[var(--panel-inset)]">
          <button
            type="button"
            onClick={() => setTab('proposal')}
            aria-pressed={tab === 'proposal'}
            className={`relative shrink-0 py-3.5 body-semibold cursor-pointer ${
              tab === 'proposal' ? 'text-navy' : 'text-ink-secondary hover:text-navy'
            }`}
          >
            Plotting Reviewer Proposal
            {tab === 'proposal' && (
              <span className="absolute bottom-0 inset-x-0 h-0.5 bg-navy" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setTab('penguji-ta')}
            aria-pressed={tab === 'penguji-ta'}
            className={`relative shrink-0 py-3.5 body-semibold cursor-pointer ${
              tab === 'penguji-ta' ? 'text-navy' : 'text-ink-secondary hover:text-navy'
            }`}
          >
            Plotting Penguji TA
            {tab === 'penguji-ta' && (
              <span className="absolute bottom-0 inset-x-0 h-0.5 bg-navy" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setTab('qr-approval')}
            aria-pressed={tab === 'qr-approval'}
            className={`relative shrink-0 py-3.5 body-semibold cursor-pointer ${
              tab === 'qr-approval' ? 'text-navy' : 'text-ink-secondary hover:text-navy'
            }`}
          >
            Approve Revisi by QR
            {tab === 'qr-approval' && (
              <span className="absolute bottom-0 inset-x-0 h-0.5 bg-navy" />
            )}
          </button>
        </div>

        {tab === 'proposal' && (
          <div className="max-w-full overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-subtle border-b border-border">
                  <th className="py-2.5 px-4 label-md text-ink-secondary">Mahasiswa</th>
                  <th className="py-2.5 px-4 label-md text-ink-secondary">
                    Judul &amp; Tag Proposal
                  </th>
                  <th className="py-2.5 px-4 label-md text-ink-secondary">
                    Reviewer Terplot
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredTheses.map((item, idx) => (
                  <React.Fragment key={item.id}>
                    <tr className={idx % 2 === 1 ? 'bg-canvas' : 'bg-surface'}>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="body-semibold text-ink">{item.studentName}</p>
                        <p className="font-mono code-meta text-ink-secondary">{item.studentNim}</p>
                      </td>
                      <td className="py-3 px-4 max-w-md">
                        <button
                          type="button"
                          onClick={() => openProposalPlot(item)}
                          className="body-medium text-ink text-left hover:text-navy hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy cursor-pointer"
                          aria-label={`Plot reviewer untuk proposal ${item.title}`}
                        >
                          {item.title}
                        </button>
                        <p className="code-meta text-navy mt-0.5">
                          Tag: {item.tags.join(', ')}
                        </p>
                      </td>
                      <td className="py-4 px-4">
                        {item.proposalReviewers.length === 0 ? (
                          <StatusBadge status="Menunggu Verifikasi" />
                        ) : (
                          <p className="code-meta text-ink">
                            {item.proposalReviewers.length} dosen (
                            {item.proposalReviewers
                              .map((id) => getLecturerName(lecturers, id).split(',')[0])
                              .join(', ')}
                            )
                          </p>
                        )}
                      </td>
                    </tr>
                    {plottingThesis?.id === item.id && (
                      <tr>
                        <td
                          ref={setProposalDetailCell}
                          colSpan={3}
                          className="border-t border-border bg-canvas p-4"
                        />
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'penguji-ta' && (
          <div className="max-w-full overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-subtle border-b border-border">
                  <th className="py-2.5 px-4 label-md text-ink-secondary">Mahasiswa</th>
                  <th className="py-2.5 px-4 label-md text-ink-secondary">Judul Tugas Akhir</th>
                  <th className="py-2.5 px-4 label-md text-ink-secondary">
                    Reviewer Proposal Sebelumnya
                  </th>
                  <th className="py-2.5 px-4 label-md text-ink-secondary">Penguji TA</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredTheses.map((item, idx) => (
                  <React.Fragment key={item.id}>
                    <tr className={idx % 2 === 1 ? 'bg-canvas' : 'bg-surface'}>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="body-semibold text-ink">{item.studentName}</p>
                        <p className="font-mono code-meta text-ink-secondary">{item.studentNim}</p>
                      </td>
                      <td className="py-3 px-4 max-w-sm">
                        <button
                          type="button"
                          onClick={() => openTaPlot(item)}
                          className="body-medium text-ink text-left hover:text-navy hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy cursor-pointer"
                          aria-label={`Plot penguji TA untuk ${item.title}`}
                        >
                          {item.title}
                        </button>
                      </td>
                      <td className="py-4 px-4 code-meta text-ink-secondary max-w-xs">
                        {item.proposalReviewers.length > 0
                          ? item.proposalReviewers
                              .map((id) => getLecturerName(lecturers, id).split(',')[0])
                              .join(', ')
                          : 'Belum di-plot'}
                      </td>
                      <td className="py-4 px-4">
                        {item.taExaminers.length === 0 ? (
                          <StatusBadge status="Menunggu Verifikasi" />
                        ) : (
                          <p className="code-meta text-navy font-semibold">
                            {item.taExaminers.length} penguji (
                            {item.taExaminers
                              .map((id) => getLecturerName(lecturers, id).split(',')[0])
                              .join(', ')}
                            )
                          </p>
                        )}
                      </td>
                    </tr>
                    {taThesis?.id === item.id && (
                      <tr>
                        <td
                          ref={setTaDetailCell}
                          colSpan={4}
                          className="border-t border-border bg-canvas p-4"
                        />
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'qr-approval' && (
          <div className="p-6 sm:p-8 space-y-6">
            <AlertBanner
              variant="info"
              title="Persetujuan Revisi Proposal melalui Pemindaian QR Code"
              description="Kaprodi dapat memindai gambar QR atau memilih QR per proposal di sebelah kanan untuk menyetujui revisi dan membubuhkan pengesahan ke PDF tanpa menampilkan token QR."
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-canvas p-4">
                  <p className="body-base text-ink-secondary">
                    Unggah gambar QR pengesahan proposal untuk memverifikasi dan menandatangani PDF secara otomatis.
                  </p>
                  <input
                    ref={qrFileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={(e) => void handleQrImageSelected(e)}
                    className="sr-only"
                  />
                  <button
                    type="button"
                    onClick={() => qrFileInputRef.current?.click()}
                    className="btn-primary shrink-0"
                  >
                    <Upload className="w-4 h-4 stroke-[1.5]" />
                    Pindai Gambar QR
                  </button>
                </div>

                {qrTarget ? (
                  <div className="rounded-lg border border-border bg-surface p-6 space-y-4">
                    <div className="flex items-start justify-between gap-3 pb-3 border-b border-border">
                      <div>
                        <p className="code-meta text-navy font-semibold">
                          QR Terverifikasi untuk Proposal
                        </p>
                        <h3 className="headline-sm text-ink mt-1">
                          {qrTarget.newTitle ?? qrTarget.title}
                        </h3>
                        <p className="body-base text-ink-secondary mt-0.5">
                          {qrTarget.studentName} ({qrTarget.studentNim})
                        </p>
                      </div>
                      <StatusBadge status={toProposalDisplayStatus(qrTarget.status)} />
                    </div>

                    <div>
                      <label htmlFor="kap-qr-note" className="block label-md text-ink mb-1.5">
                        Catatan Pengesahan QR
                      </label>
                      <textarea
                        id="kap-qr-note"
                        rows={3}
                        value={qrNotes}
                        onChange={(e) => setQrNotes(e.target.value)}
                        className="textarea-field"
                      />
                    </div>

                    <div className="flex justify-end gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => void handleQrDecision('Ditolak')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-danger-border bg-surface px-4 h-[42px] body-semibold text-danger hover:bg-danger-soft cursor-pointer"
                      >
                        <XCircle className="w-4 h-4 stroke-[1.5]" />
                        Tolak Revisi
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleQrDecision('Diterima')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-success-border bg-success-soft px-4 h-[42px] body-semibold text-success hover:bg-success-border cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4 stroke-[1.5]" />
                        Setujui Revisi
                      </button>
                    </div>
                  </div>
                ) : (
                  <EmptyState
                    icon={QrCode}
                    message="Pindai gambar QR proposal atau pilih salah satu kode QR proposal di sebelah kanan."
                  />
                )}
              </div>

              <div className="lg:col-span-5 rounded-lg border border-border divide-y divide-border">
                {qrCandidates.map((cand) => {
                  const proposalTitle = cand.newTitle ?? cand.title;
                  return (
                    <div key={cand.id} className="p-4 flex items-center gap-4">
                      <QrCodeSvg
                        value={cand.revisionQrToken ?? cand.id}
                        size={72}
                        label={`QR Pengesahan Proposal ${proposalTitle}`}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="body-semibold text-ink line-clamp-2">{proposalTitle}</p>
                        <p className="code-meta text-ink-secondary mt-0.5">
                          {cand.studentName} ({cand.studentNim})
                        </p>
                        <button
                          type="button"
                          onClick={() => handleLookupQr(cand.id)}
                          className="label-md text-navy hover:underline mt-1 cursor-pointer"
                        >
                          Pilih QR Proposal ini
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </section>

      {plottingThesis && proposalDetailCell && createPortal(
      <section className="rounded-lg border border-border bg-surface p-4 sm:p-6 space-y-5">
        <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
          <div>
            <h2 className="headline-sm text-ink">Rekomendasi &amp; Plotting Reviewer Proposal</h2>
            <p className="code-meta text-ink-secondary mt-1">Detail tampil langsung di halaman ini; rekomendasi mempertimbangkan kecocokan topik dan beban dosen.</p>
          </div>
          <button type="button" onClick={() => setPlottingThesis(null)} className="btn-secondary shrink-0">Tutup detail</button>
        </div>
        <form onSubmit={handleSaveProposalPlot} className="space-y-5">
            <div className="pb-3 border-b border-border">
              <p className="code-meta text-ink-secondary">
                {plottingThesis.studentName} ({plottingThesis.studentNim})
              </p>
              <h3 className="headline-sm text-ink mt-1">{plottingThesis.title}</h3>
              <p className="code-meta text-navy mt-1">
                Tag Proposal: {plottingThesis.tags.join(', ')}
              </p>
            </div>

            {plottingThesis.submissions[0] && (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-canvas p-3">
                <span className="code-meta text-ink truncate">
                  {plottingThesis.submissions[0].fileName}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const latest = plottingThesis.submissions[0];
                    openFilePreview({
                      id: latest.id,
                      fileName: latest.fileName,
                      title: latest.pdfTitle ?? latest.versionLabel,
                      subtitle: `${plottingThesis.studentName} (${plottingThesis.studentNim})`,
                      lines: latest.pdfLines ?? [`Judul: ${plottingThesis.title}`],
                      hasRealBlob: latest.hasRealBlob,
                    });
                  }}
                  className="btn-secondary shrink-0"
                >
                  <Eye className="w-4 h-4 stroke-[1.5]" />
                  Pratinjau PDF
                </button>
              </div>
            )}

            <details className="rounded-lg border border-border bg-canvas px-4 py-3">
              <summary className="cursor-pointer label-md text-navy">
                Pilih pembimbing dan co-pembimbing Kaprodi
              </summary>
              <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                <div>
                  <label htmlFor="kap-advisor-primary" className="block label-md text-ink mb-1.5">Pembimbing utama</label>
                  <select id="kap-advisor-primary" value={selectedAdvisor1} onChange={(e) => {
                    const advisorId = e.target.value;
                    setSelectedAdvisor1(advisorId);
                    if (advisorId === selectedAdvisor2) setSelectedAdvisor2('');
                  }} className="input-field" required>
                    <option value="">Pilih dosen</option>
                    {lecturers.map((lecturer) => {
                      const used = getAdvisorActiveCount(lecturer.id, theses, plottingThesis.programStudi, plottingThesis.semester);
                      const limit = getAdvisorQuotaLimit(lecturer, plottingThesis.programStudi, period, maxQuotas);
                      return <option key={lecturer.id} value={lecturer.id}>{lecturer.name} · beban {used}/{limit}</option>;
                    })}
                  </select>
                </div>
                <div>
                  <label htmlFor="kap-advisor-co" className="block label-md text-ink mb-1.5">Co-pembimbing (opsional)</label>
                  <select id="kap-advisor-co" value={selectedAdvisor2} onChange={(e) => setSelectedAdvisor2(e.target.value)} className="input-field">
                    <option value="">Tanpa co-pembimbing</option>
                    {lecturers.filter((lecturer) => lecturer.id !== selectedAdvisor1).map((lecturer) => {
                      const used = getAdvisorActiveCount(lecturer.id, theses, plottingThesis.programStudi, plottingThesis.semester);
                      const limit = getAdvisorQuotaLimit(lecturer, plottingThesis.programStudi, period, maxQuotas);
                      return <option key={lecturer.id} value={lecturer.id}>{lecturer.name} · beban {used}/{limit}</option>;
                    })}
                  </select>
                </div>
                <button type="button" onClick={handleSaveAdvisors} className="btn-secondary">Simpan pembimbing</button>
              </div>
            </details>

            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="label-md text-ink">
                  Rekomendasi Sistem Berbasis Tag (Maksimal 4 Reviewer)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedReviewers(
                      getRecommendedReviewers(
                        plottingThesis,
                        plottingThesis.sksWeight >= 6 ? 4 : 3,
                      ),
                    )
                  }
                  className="label-md text-navy hover:underline cursor-pointer"
                >
                  Terapkan Rekomendasi Otomatis
                </button>
              </div>

              <div className="rounded-lg border border-border divide-y divide-border">
                {getLecturersByExpertise(plottingThesis).map((lec) => {
                  const checked = selectedReviewers.includes(lec.id);
                  const matchedTags = computeTagMatches(plottingThesis, lec.tags);
                  return (
                    <label
                      key={lec.id}
                      className="p-3.5 flex items-start justify-between gap-3 cursor-pointer hover:bg-canvas"
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            toggleSelection(lec.id, selectedReviewers, setSelectedReviewers)
                          }
                          className="mt-1 h-4 w-4 accent-navy"
                        />
                        <div>
                          <p className="body-semibold text-ink">{lec.name}</p>
                          <p className="code-meta text-ink-secondary">{lec.expertise}</p>
                          <p className="code-meta text-ink-secondary mt-1">
                            Keahlian: {lec.tags.join(', ')}
                          </p>
                          <p className="code-meta text-ink-secondary mt-1">
                            Beban penguji {getExaminerActiveCount(lec.id, theses, plottingThesis.programStudi, plottingThesis.semester, plottingThesis.id)}/{lec.maxExaminerQuota}
                            {' · '}Reviewer proposal {getProposalReviewerActiveCount(lec.id, plottingThesis)}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`label-sm px-2.5 py-1 rounded-full border whitespace-nowrap ${
                          matchedTags.length > 0
                            ? 'bg-success-soft text-success border-success-border'
                            : 'bg-surface-subtle text-ink-secondary border-border-strong'
                        }`}
                      >
                        {matchedTags.length > 0
                          ? `Cocok ${matchedTags.length} Tag (${matchedTags.join(', ')})`
                          : 'Lintas Bidang'}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-border">
              <button
                type="button"
                onClick={() => setPlottingThesis(null)}
                className="btn-secondary"
              >
                Batal
              </button>
              <button type="submit" className="btn-primary">
                Konfirmasi Reviewer ({selectedReviewers.length})
              </button>
            </div>
        </form>
      </section>
      , proposalDetailCell)}

      {taThesis && taDetailCell && createPortal(
      <section className="rounded-lg border border-border bg-surface p-4 sm:p-6 space-y-5">
        <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
          <div>
            <h2 className="headline-sm text-ink">Rekomendasi &amp; Plotting Penguji Tugas Akhir</h2>
            <p className="code-meta text-ink-secondary mt-1">Urutan rekomendasi mengutamakan kecocokan bidang dan beban penguji aktif.</p>
          </div>
          <button type="button" onClick={() => setTaThesis(null)} className="btn-secondary shrink-0">Tutup detail</button>
        </div>
        <form onSubmit={handleSaveTaPlot} className="space-y-5">
            <div className="pb-3 border-b border-border">
              <p className="code-meta text-ink-secondary">
                {taThesis.studentName} ({taThesis.studentNim})
              </p>
              <h3 className="headline-sm text-ink mt-1">{taThesis.title}</h3>
            </div>

            <AlertBanner
              variant="info"
              title="Aturan Recommender System Penguji TA"
              description="Minimal 2 dosen penguji TA wajib berasal dari tim reviewer proposal mahasiswa yang bersangkutan (maksimal 4 penguji). Beban kuota dihitung per program studi dan semester."
            />

            <div className="rounded-lg border border-border divide-y divide-border">
              {getExaminerCandidates(taThesis).map((lec) => {
                const checked = selectedExaminers.includes(lec.id);
                const wasProposalReviewer = taThesis.proposalReviewers.includes(lec.id);
                const matchedTags = computeTagMatches(taThesis, lec.tags);
                const usedQuota = getExaminerActiveCount(
                  lec.id,
                  theses,
                  taThesis.programStudi,
                  taThesis.semester,
                  taThesis.id,
                );
                const proposedLoad = usedQuota + (checked ? 1 : 0);
                const quotaFull = usedQuota >= lec.maxExaminerQuota;
                const selectionDisabled = !checked && quotaFull;
                return (
                  <label
                    key={lec.id}
                    className={`p-3.5 flex items-start justify-between gap-3 ${
                      selectionDisabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer hover:bg-canvas'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={selectionDisabled}
                        title={selectionDisabled ? 'Kuota penguji periode ini sudah penuh.' : undefined}
                        onChange={() =>
                          toggleSelection(lec.id, selectedExaminers, setSelectedExaminers)
                        }
                        className="mt-1 h-4 w-4 accent-navy"
                      />
                      <div>
                        <p className="body-semibold text-ink">{lec.name}</p>
                        <p className="code-meta text-ink-secondary">{lec.expertise}</p>
                        <p className="code-meta text-ink-secondary mt-1">
                          Keahlian: {lec.tags.join(', ')}
                        </p>
                        {matchedTags.length > 0 && (
                          <p className="code-meta text-success mt-1">
                            Sesuai bidang proposal: {matchedTags.join(', ')}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <span
                        className={`label-sm px-2.5 py-1 rounded-full border whitespace-nowrap ${
                          matchedTags.length > 0
                            ? 'bg-success-soft text-success border-success-border'
                            : 'bg-surface-subtle text-ink-secondary border-border-strong'
                        }`}
                      >
                        {matchedTags.length > 0
                          ? `Cocok ${matchedTags.length} Tag`
                          : 'Lintas Bidang'}
                      </span>
                      <span
                        className={`label-sm px-2.5 py-1 rounded-full border whitespace-nowrap ${
                          quotaFull
                            ? 'bg-danger-soft text-danger border-danger-border'
                            : 'bg-surface-subtle text-ink-secondary border-border-strong'
                        }`}
                      >
                        Penguji {proposedLoad}/{lec.maxExaminerQuota}
                        {quotaFull && !checked ? ' · Penuh' : ''}
                      </span>
                      {wasProposalReviewer && (
                        <span className="label-sm px-2.5 py-1 rounded-full bg-info-soft text-info border border-info-border whitespace-nowrap">
                          Reviewer Proposal
                        </span>
                      )}
                    </div>
                  </label>
                );
              })}
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-border">
              <button
                type="button"
                onClick={() => setTaThesis(null)}
                className="btn-secondary"
              >
                Batal
              </button>
              <button type="submit" className="btn-primary">
                Konfirmasi Penguji TA ({selectedExaminers.length})
              </button>
            </div>
        </form>
      </section>
      , taDetailCell)}
    </div>
  );
};
