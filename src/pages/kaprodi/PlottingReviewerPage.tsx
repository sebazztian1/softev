import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Eye, QrCode, Sparkles, Upload, UserCheck, XCircle } from 'lucide-react';
import { AlertBanner } from '../../components/ui/AlertBanner';
import { EmptyState } from '../../components/ui/EmptyState';
import { Modal } from '../../components/ui/Modal';
import { QrCodeSvg } from '../../components/ui/QrCodeSvg';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { usePortal } from '../../context/PortalContext';
import { ThesisRecord } from '../../types/portal';
import { getLecturerName } from '../../utils/format';
import { decodeQrFromImageFile, findThesisByQrScan } from '../../utils/qrScanner';

export const PlottingReviewerPage: React.FC = () => {
  const {
    theses,
    lecturers,
    activeSubTab,
    focusedThesisId,
    clearFocus,
    openFilePreview,
    saveProposalReviewers,
    saveTaExaminers,
    approveRevisionByQr,
    showToast,
  } = usePortal();

  const [tab, setTab] = useState<'proposal' | 'penguji-ta' | 'qr-approval'>('proposal');
  const [periodFilter, setPeriodFilter] = useState('Semua');

  // Proposal Reviewer Modal
  const [plottingThesis, setPlottingThesis] = useState<ThesisRecord | null>(null);
  const [selectedReviewers, setSelectedReviewers] = useState<string[]>([]);

  // TA Examiner Modal
  const [taThesis, setTaThesis] = useState<ThesisRecord | null>(null);
  const [selectedExaminers, setSelectedExaminers] = useState<string[]>([]);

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
        } else {
          openProposalPlotModal(target);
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

  const getRecommendedReviewers = (thesis: ThesisRecord, targetCount: number) => {
    return [...lecturers]
      .sort((a, b) => {
        const matchB = computeTagMatches(thesis, b.tags).length;
        const matchA = computeTagMatches(thesis, a.tags).length;
        return matchB - matchA;
      })
      .slice(0, Math.min(4, targetCount))
      .map((l) => l.id);
  };

  const openProposalPlotModal = (thesis: ThesisRecord) => {
    setPlottingThesis(thesis);
    if (thesis.proposalReviewers.length > 0) {
      setSelectedReviewers(thesis.proposalReviewers);
    } else {
      const desired = thesis.sksWeight >= 6 ? 4 : 3;
      setSelectedReviewers(getRecommendedReviewers(thesis, desired));
    }
  };

  const openTaPlotModal = (thesis: ThesisRecord) => {
    setTaThesis(thesis);
    if (thesis.taExaminers.length > 0) {
      setSelectedExaminers(thesis.taExaminers);
    } else {
      // Automatically recommend at least 2 from proposalReviewers + tag match
      const fromProposal = thesis.proposalReviewers.slice(0, 2);
      const others = lecturers
        .filter((l) => !fromProposal.includes(l.id))
        .sort(
          (a, b) =>
            computeTagMatches(thesis, b.tags).length -
            computeTagMatches(thesis, a.tags).length,
        )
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
          <p className="body-base text-ink-secondary mt-1">
            Rekomendasi otomatis berbasis tag topik proposal, plotting penguji (maksimal 4 dosen),
            serta verifikasi revisi QR
          </p>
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
                  <th className="py-2.5 px-4 label-md text-ink-secondary">Bobot SKS</th>
                  <th className="py-2.5 px-4 label-md text-ink-secondary">
                    Reviewer Terplot
                  </th>
                  <th className="py-2.5 px-4 label-md text-ink-secondary text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredTheses.map((item, idx) => (
                  <tr key={item.id} className={idx % 2 === 1 ? 'bg-canvas' : 'bg-surface'}>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="body-semibold text-ink">{item.studentName}</p>
                      <p className="font-mono code-meta text-ink-secondary">{item.studentNim}</p>
                    </td>
                    <td className="py-3 px-4 max-w-md">
                      <p className="body-medium text-ink">{item.title}</p>
                      <p className="code-meta text-navy mt-0.5">
                        Tag: {item.tags.join(', ')}
                      </p>
                    </td>
                    <td className="py-4 px-4 body-medium text-ink whitespace-nowrap">
                      {item.sksWeight} SKS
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
                    <td className="py-4 px-6 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openProposalPlotModal(item)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-3 py-1.5 label-md text-ink hover:bg-surface-subtle cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-navy stroke-[1.5]" />
                        Plot Reviewer
                      </button>
                    </td>
                  </tr>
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
                  <th className="py-2.5 px-4 label-md text-ink-secondary text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredTheses.map((item, idx) => (
                  <tr key={item.id} className={idx % 2 === 1 ? 'bg-canvas' : 'bg-surface'}>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="body-semibold text-ink">{item.studentName}</p>
                      <p className="font-mono code-meta text-ink-secondary">{item.studentNim}</p>
                    </td>
                    <td className="py-3 px-4 max-w-sm body-medium text-ink">
                      {item.title}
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
                    <td className="py-4 px-6 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openTaPlotModal(item)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-3 py-1.5 label-md text-ink hover:bg-surface-subtle cursor-pointer"
                      >
                        <UserCheck className="w-3.5 h-3.5 stroke-[1.5]" />
                        Plot Penguji TA
                      </button>
                    </td>
                  </tr>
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
                      <StatusBadge status={qrTarget.status} />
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

      {/* Modal Plotting Reviewer Proposal */}
      <Modal
        open={Boolean(plottingThesis)}
        onClose={() => setPlottingThesis(null)}
        title="Rekomendasi & Plotting Reviewer Proposal"
      >
        {plottingThesis && (
          <form onSubmit={handleSaveProposalPlot} className="space-y-5">
            <div className="pb-3 border-b border-border">
              <p className="code-meta text-ink-secondary">
                {plottingThesis.studentName} ({plottingThesis.studentNim}) — Bobot{' '}
                {plottingThesis.sksWeight} SKS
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
                {lecturers.map((lec) => {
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
        )}
      </Modal>

      {/* Modal Plotting Penguji TA */}
      <Modal
        open={Boolean(taThesis)}
        onClose={() => setTaThesis(null)}
        title="Rekomendasi & Plotting Penguji Tugas Akhir"
      >
        {taThesis && (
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
              description="Minimal 2 dosen penguji TA wajib berasal dari tim reviewer proposal mahasiswa yang bersangkutan (maksimal 4 penguji)."
            />

            <div className="rounded-lg border border-border divide-y divide-border">
              {lecturers.map((lec) => {
                const checked = selectedExaminers.includes(lec.id);
                const wasProposalReviewer = taThesis.proposalReviewers.includes(lec.id);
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
                          toggleSelection(lec.id, selectedExaminers, setSelectedExaminers)
                        }
                        className="mt-1 h-4 w-4 accent-navy"
                      />
                      <div>
                        <p className="body-semibold text-ink">{lec.name}</p>
                        <p className="code-meta text-ink-secondary">{lec.expertise}</p>
                      </div>
                    </div>
                    {wasProposalReviewer && (
                      <span className="label-sm px-2.5 py-1 rounded-full bg-info-soft text-info border border-info-border whitespace-nowrap">
                        Reviewer Proposal
                      </span>
                    )}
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
        )}
      </Modal>
    </div>
  );
};
