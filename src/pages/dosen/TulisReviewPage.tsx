import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Download,
  Eye,
  FileCheck2,
  ImageUp,
  PenLine,
  QrCode,
  Sparkles,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { AlertBanner } from '../../components/ui/AlertBanner';
import { EmptyState } from '../../components/ui/EmptyState';
import { ProposalReviewModal } from '../../components/ui/ProposalReviewModal';
import { QrCodeSvg } from '../../components/ui/QrCodeSvg';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { usePortal } from '../../context/PortalContext';
import {
  ProposalDecisionStatus,
  RevisionApprovalMethod,
  ThesisRecord,
} from '../../types/portal';
import { downloadPdfPayload, formatDateId, submissionPdf } from '../../utils/format';
import { isThesisAdvisor } from '../../utils/lecturerScope';
import { decodeQrFromImageFile, decodeQrFromVideo, findThesisByQrScan } from '../../utils/qrScanner';
import {
  isApprovedStatus,
  toProposalDecision,
  toProposalDisplayLabel,
  toProposalDisplayStatus,
} from '../../utils/revision';
import {
  loadLecturerSignaturePng,
  readAndValidatePngSignature,
  removeLecturerSignaturePng,
  saveLecturerSignaturePng,
  SavedSignaturePng,
} from '../../utils/signatureStorage';

export const TulisReviewPage: React.FC = () => {
  const {
    currentUser,
    theses,
    lecturers,
    activeSubTab,
    focusedThesisId,
    clearFocus,
    openFilePreview,
    submitDosenEvaluation,
    approveRevision,
    showToast,
  } = usePortal();

  const [tab, setTab] = useState<'review-list' | 'qr-approval'>('review-list');
  const [periodFilter, setPeriodFilter] = useState('Semua');
  const [statusFilter, setStatusFilter] = useState<
    'Semua' | ProposalDecisionStatus | 'Menunggu Verifikasi'
  >('Semua');
  const [selected, setSelected] = useState<ThesisRecord | null>(null);
  const [decision, setDecision] = useState<ProposalDecisionStatus>('Minor');
  const [notes, setNotes] = useState('');
  const [correctionFile, setCorrectionFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  // Revision Approval state (TTD Dosen or optional QR replacement)
  const [approvalMethod, setApprovalMethod] = useState<RevisionApprovalMethod>('ttd-dosen');
  const [selectedRevisionId, setSelectedRevisionId] = useState<string | null>(null);
  const [revisionNotes, setRevisionNotes] = useState(
    'Revisi telah sesuai dengan catatan perbaikan sidang proposal.',
  );
  const [approvingRevision, setApprovingRevision] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraMessage, setCameraMessage] = useState<string | null>(null);
  const [signaturePng, setSignaturePng] = useState<SavedSignaturePng | null>(() =>
    currentUser ? loadLecturerSignaturePng(currentUser.id) : null,
  );
  const [aiPlacementStatus, setAiPlacementStatus] = useState<string | null>(null);
  const [lastAiStampedId, setLastAiStampedId] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const qrFileInputRef = useRef<HTMLInputElement | null>(null);
  const signatureInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSignaturePng(currentUser ? loadLecturerSignaturePng(currentUser.id) : null);
  }, [currentUser?.id]);

  const revisionTarget = useMemo(
    () => theses.find((t) => t.id === selectedRevisionId) ?? null,
    [theses, selectedRevisionId],
  );

  const handleStopCamera = () => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (videoRef.current?.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (activeSubTab === 'qr-approval') {
      setTab('qr-approval');
    } else if (activeSubTab === 'review-list') {
      setTab('review-list');
      handleStopCamera();
    }

    if (focusedThesisId) {
      const target = theses.find((t) => t.id === focusedThesisId);
      if (target) {
        if (activeSubTab === 'qr-approval') {
          setSelectedRevisionId(target.id);
          setApprovalMethod('ttd-dosen');
        } else {
          setSelected(target);
          setDecision(toProposalDecision(target.status));
          setNotes('');
        }
      }
      clearFocus();
    }
  }, [activeSubTab, focusedThesisId, theses, clearFocus]);

  useEffect(() => {
    return () => {
      if (scanTimerRef.current !== null) {
        window.clearInterval(scanTimerRef.current);
      }
      if (videoRef.current?.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const periods = useMemo(
    () => ['Semua', ...Array.from(new Set(theses.map((t) => t.semester)))],
    [theses],
  );

  const supervised = useMemo(() => {
    if (!currentUser) return [];
    return theses.filter((item) => {
      const isRelated = isThesisAdvisor(item, currentUser.id);
      const matchesPeriod = periodFilter === 'Semua' || item.semester === periodFilter;
      const matchesStatus =
        statusFilter === 'Semua' || toProposalDisplayStatus(item.status) === statusFilter;
      return isRelated && matchesPeriod && matchesStatus;
    });
  }, [theses, currentUser, periodFilter, statusFilter]);

  const revisionCandidates = useMemo(
    () =>
      currentUser
        ? theses.filter(
            (t) =>
              (t.stage === 'Revisi Proposal' || Boolean(t.revisionQrToken)) &&
              isThesisAdvisor(t, currentUser.id),
          )
        : [],
    [theses, currentUser],
  );

  const openEvaluationModal = (record: ThesisRecord) => {
    setSelected(record);
    setDecision(toProposalDecision(record.status));
    setNotes('');
    setCorrectionFile(null);
  };

  const handleSaveEvaluation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    if (!notes.trim()) {
      showToast('Catatan evaluasi review wajib diisi.', 'error');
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

  const handleSelectMethod = (method: RevisionApprovalMethod) => {
    setApprovalMethod(method);
    if (method === 'ttd-dosen') {
      handleStopCamera();
      setCameraMessage(null);
    }
  };

  const handleSignaturePngSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !currentUser) return;
    try {
      const saved = await readAndValidatePngSignature(file);
      saveLecturerSignaturePng(currentUser.id, saved);
      setSignaturePng(saved);
      showToast('Gambar TTD PNG berhasil diunggah dan siap disematkan otomatis oleh AI');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gambar TTD PNG gagal diproses.',
        'error',
      );
    }
  };

  const handleRemoveSignaturePng = () => {
    if (!currentUser) return;
    removeLecturerSignaturePng(currentUser.id);
    setSignaturePng(null);
    showToast('Gambar TTD PNG dihapus');
  };

  const runQrApproveWithAiPlaceholder = async (targetId: string) => {
    setApprovingRevision(true);
    setAiPlacementStatus(
      signaturePng
        ? 'AI Auto-Placement (Simulasi): Memindai QR proposal dan menempelkan TTD PNG dosen ke PDF secara otomatis...'
        : 'AI Auto-Placement (Simulasi): Memindai QR proposal dan menempelkan TTD elektronik ke PDF secara otomatis...',
    );
    try {
      await new Promise((resolve) => window.setTimeout(resolve, 350));
      const approved = await approveRevision(
        targetId,
        'Diterima',
        revisionNotes.trim() ||
          'Revisi disetujui otomatis melalui pemindaian QR proposal dengan penempatan TTD AI (simulasi).',
        'qr-opsional',
        {
          signaturePngDataUrl: signaturePng?.dataUrl,
          useAiAutoPlacement: true,
        },
      );
      if (approved) {
        setLastAiStampedId(targetId);
      }
    } finally {
      setAiPlacementStatus(null);
      setApprovingRevision(false);
    }
  };

  const handleScannedQrValue = async (scannedValue: string, autoStamp = true) => {
    const found = findThesisByQrScan(revisionCandidates, scannedValue);
    if (!found) {
      showToast('Kode QR tidak cocok dengan proposal bimbingan Anda.', 'error');
      return;
    }
    setApprovalMethod('qr-opsional');
    setSelectedRevisionId(found.id);
    handleStopCamera();

    if (autoStamp) {
      await runQrApproveWithAiPlaceholder(found.id);
    }
  };

  const handleSimulateQrScan = async (explicitTarget?: ThesisRecord) => {
    const candidate =
      explicitTarget ??
      (revisionTarget?.revisionQrToken ? revisionTarget : null) ??
      revisionCandidates.find((c) => Boolean(c.revisionQrToken) && !isApprovedStatus(c.status)) ??
      revisionCandidates.find((c) => Boolean(c.revisionQrToken));
    if (!candidate) {
      showToast('Belum ada proposal revisi dengan QR untuk disimulasikan.', 'error');
      return;
    }
    setApprovalMethod('qr-opsional');
    setSelectedRevisionId(candidate.id);
    handleStopCamera();
    await runQrApproveWithAiPlaceholder(candidate.id);
  };

  const handleDownloadSignedPdf = (thesis: ThesisRecord) => {
    const latest = thesis.submissions[0];
    if (!latest) {
      showToast('Berkas proposal belum tersedia untuk diunduh.', 'error');
      return;
    }
    void downloadPdfPayload(submissionPdf(thesis, latest), false);
    showToast(`Mengunduh ${latest.fileName}`);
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
      await handleScannedQrValue(decoded, true);
    } catch {
      showToast('Gambar QR gagal dibaca.', 'error');
    }
  };

  const handleStartCamera = async () => {
    setCameraMessage(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraMessage(
        'Kamera tidak tersedia pada browser ini. Unggah gambar QR proposal atau pilih proposal dari daftar di samping.',
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      setCameraActive(true);
      window.setTimeout(() => {
        const videoEl = videoRef.current;
        if (!videoEl) return;
        videoEl.srcObject = stream;
        const canvas = document.createElement('canvas');
        scanTimerRef.current = window.setInterval(() => {
          const decoded = decodeQrFromVideo(videoEl, canvas);
          if (decoded) {
            void handleScannedQrValue(decoded, true);
          }
        }, 250);
      }, 60);
    } catch {
      setCameraMessage(
        'Izin kamera ditolak atau kamera tidak terdeteksi. Gunakan pindai gambar QR atau pilih proposal di samping.',
      );
    }
  };

  const handleRevisionDecision = async (choice: 'Diterima' | 'Ditolak') => {
    if (!revisionTarget) return;
    const defaultNote =
      choice === 'Diterima'
        ? approvalMethod === 'qr-opsional'
          ? 'Revisi disetujui melalui pemindaian QR Code (TTD digital otomatis pada PDF).'
          : 'Revisi disetujui langsung melalui TTD dosen pada PDF.'
        : approvalMethod === 'qr-opsional'
          ? 'Revisi ditolak melalui verifikasi QR Code.'
          : 'Revisi ditolak dan dikembalikan untuk perbaikan.';

    setApprovingRevision(true);
    try {
      const ok = await approveRevision(
        revisionTarget.id,
        choice,
        revisionNotes.trim() || defaultNote,
        approvalMethod,
        {
          signaturePngDataUrl: signaturePng?.dataUrl,
          useAiAutoPlacement: approvalMethod === 'qr-opsional',
        },
      );
      if (ok && choice === 'Diterima' && approvalMethod === 'qr-opsional') {
        setLastAiStampedId(revisionTarget.id);
      }
    } finally {
      setApprovingRevision(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="headline-lg text-ink">Tulis Review &amp; Verifikasi Revisi</h1>
        </div>
      </div>

      {/* Main Level 1 Tab Container */}
      <section className="min-w-0 rounded-lg border border-border bg-surface overflow-hidden">
        <div className="flex items-stretch gap-5 overflow-x-auto border-b border-border px-[var(--panel-inset)]">
          <button
            type="button"
            onClick={() => {
              setTab('review-list');
              handleStopCamera();
            }}
            aria-pressed={tab === 'review-list'}
            className={`relative shrink-0 py-3.5 body-semibold cursor-pointer ${
              tab === 'review-list' ? 'text-navy' : 'text-ink-secondary hover:text-navy'
            }`}
          >
            Review proposal
            {tab === 'review-list' && (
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
            Pengesahan revisi
            {tab === 'qr-approval' && (
              <span className="absolute bottom-0 inset-x-0 h-0.5 bg-navy" />
            )}
          </button>
        </div>

        {tab === 'review-list' ? (
          <div>
            {/* Filters inside card header */}
            <div className="grid gap-4 border-b border-border px-[var(--panel-inset)] py-4 sm:grid-cols-[repeat(2,minmax(0,16rem))]">
              <div>
                <label htmlFor="rev-period" className="block label-md text-ink mb-1.5">
                  Periode akademik
                </label>
                <select
                  id="rev-period"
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
                <label htmlFor="rev-status" className="block label-md text-ink mb-1.5">
                  Status evaluasi
                </label>
                <select
                  id="rev-status"
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(
                      e.target.value as 'Semua' | ProposalDecisionStatus | 'Menunggu Verifikasi',
                    )
                  }
                  className="input-field"
                >
                  <option value="Semua">Semua Status</option>
                  <option value="Approved">Approved</option>
                  <option value="Minor">Minor Revision</option>
                  <option value="Major">Major Revision</option>
                  <option value="Rejected">Rejected</option>
                  <option value="Menunggu Verifikasi">Menunggu Verifikasi</option>
                </select>
              </div>
            </div>

            {supervised.length === 0 ? (
              <EmptyState message="Tidak ada proposal mahasiswa pada periode dan status yang dipilih." />
            ) : (
              <div className="max-w-full overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-surface-subtle border-b border-border">
                      <th className="py-2.5 px-4 label-md text-ink-secondary">Mahasiswa</th>
                      <th className="py-2.5 px-4 label-md text-ink-secondary">
                        Proposal
                      </th>
                      <th className="py-2.5 px-4 label-md text-ink-secondary">Status</th>
                      <th className="py-2.5 px-4 label-md text-ink-secondary text-right">
                        Pembaruan
                      </th>
                      <th className="py-2.5 px-4 label-md text-ink-secondary text-right">
                        Aksi
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {supervised.map((item) => (
                      <tr key={item.id} className="align-top hover:bg-surface-subtle">
                        <td className="py-3 px-4 whitespace-nowrap">
                          <p className="body-semibold text-ink">{item.studentName}</p>
                          <p className="font-mono code-meta text-ink-secondary">{item.studentNim}</p>
                        </td>
                        <td className="py-3 px-4 max-w-md">
                          <p className="body-medium text-ink">{item.title}</p>
                          <p className="code-meta text-ink-secondary mt-0.5">
                            {item.semester} · {item.programStudi} · {item.stage}
                          </p>
                        </td>
                        <td className="py-4 px-4">
                          <StatusBadge status={toProposalDisplayStatus(item.status)} />
                        </td>
                        <td className="py-4 px-4 code-meta text-ink-secondary text-right whitespace-nowrap">
                          {formatDateId(item.updatedAt)}
                        </td>
                        <td className="py-4 px-6 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEvaluationModal(item)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-3 py-1.5 label-md text-ink hover:bg-surface-subtle cursor-pointer"
                          >
                            <FileCheck2 className="w-3.5 h-3.5 stroke-[1.5]" />
                            Tulis Review
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          /* Revision Approval Tab (TTD Dosen or optional QR) */
          <div className="p-6 sm:p-8 space-y-6">
            <AlertBanner
              variant="info"
              title="Persetujuan Revisi Proposal (QR Code Opsional — Pengganti TTD Dosen)"
              description="Approve revisi melalui QR Code bersifat opsional sebagai pengganti tanda tangan (TTD) dosen pada lembar revisi. Anda dapat menyetujui revisi secara langsung tanpa QR (TTD dosen), atau memilih mode QR Code untuk pengesahan digital."
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Revision Candidate List (5 cols - Left) */}
              <div className="lg:col-span-5">
                <div className="rounded-lg border border-border bg-surface overflow-hidden">
                  <div className="px-[var(--panel-inset)] py-4 border-b border-border bg-canvas">
                    <h3 className="headline-sm text-ink">Daftar QR Revisi per Proposal</h3>
                  </div>
                  {revisionCandidates.length === 0 ? (
                    <EmptyState message="Belum ada pengajuan revisi proposal mahasiswa." />
                  ) : (
                    <div className="divide-y divide-border">
                      {revisionCandidates.map((cand) => {
                        const proposalTitle = cand.newTitle ?? cand.title;
                        const latestRevLabel =
                          cand.submissions.find((s) => s.kind === 'revisi')?.versionLabel ??
                          'Revisi';
                        return (
                          <div key={cand.id} className="p-4 flex items-start gap-4">
                            {cand.revisionQrToken ? (
                              <QrCodeSvg
                                value={cand.revisionQrToken}
                                size={68}
                                label={`QR Pengesahan Proposal ${proposalTitle}`}
                              />
                            ) : (
                              <div className="w-[68px] h-[68px] shrink-0 rounded-lg border border-border bg-canvas flex items-center justify-center">
                                <PenLine className="w-5 h-5 text-ink-muted stroke-[1.5]" />
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="body-semibold text-ink line-clamp-2">
                                  {proposalTitle}
                                </p>
                                <StatusBadge status={toProposalDisplayStatus(cand.status)} />
                              </div>
                              <p className="code-meta text-ink-secondary mt-0.5">
                                {cand.studentName} ({cand.studentNim}) · {latestRevLabel}
                              </p>
                              {isApprovedStatus(cand.status) && cand.revisionApprovalMethod && (
                                <p className="code-meta text-success mt-0.5">
                                  Disahkan:{' '}
                                  {cand.revisionApprovalMethod === 'qr-opsional'
                                    ? 'QR Proposal (TTD PDF)'
                                    : 'TTD Dosen (TTD PDF)'}
                                </p>
                              )}
                              <div className="flex flex-wrap items-center gap-3 mt-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    handleSelectMethod('ttd-dosen');
                                    setSelectedRevisionId(cand.id);
                                  }}
                                  className="label-md text-navy hover:underline cursor-pointer"
                                >
                                  Pilih (TTD Dosen)
                                </button>
                                {cand.revisionQrToken && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        handleSelectMethod('qr-opsional');
                                        setSelectedRevisionId(cand.id);
                                      }}
                                      className="label-md text-navy hover:underline cursor-pointer"
                                    >
                                      Pilih untuk QR
                                    </button>
                                    <button
                                      type="button"
                                      disabled={approvingRevision}
                                      onClick={() => void handleSimulateQrScan(cand)}
                                      className="label-md text-navy hover:underline cursor-pointer disabled:opacity-50"
                                    >
                                      Simulasikan Scan QR
                                    </button>
                                  </>
                                )}
                                {cand.submissions[0]?.fileName.includes('_TTD_Disahkan') && (
                                  <button
                                    type="button"
                                    onClick={() => handleDownloadSignedPdf(cand)}
                                    className="inline-flex items-center gap-1 label-md text-success hover:underline cursor-pointer"
                                  >
                                    <Download className="w-3.5 h-3.5 stroke-[1.5]" />
                                    Unduh PDF TTD
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Method Selector, Verification Panel & Target Detail (7 cols - Right) */}
              <div className="lg:col-span-7 space-y-5">
                <div
                  role="radiogroup"
                  aria-label="Metode Persetujuan Revisi"
                  className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={approvalMethod === 'ttd-dosen'}
                    onClick={() => handleSelectMethod('ttd-dosen')}
                    className={`rounded-lg border p-4 text-left transition-colors cursor-pointer ${
                      approvalMethod === 'ttd-dosen'
                        ? 'border-navy bg-info-soft/60'
                        : 'border-border bg-surface hover:bg-canvas'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <PenLine className="w-4 h-4 text-navy stroke-[1.5]" />
                      <span className="body-semibold text-ink">
                        Persetujuan Langsung (TTD Dosen)
                      </span>
                    </div>
                    <p className="code-meta text-ink-secondary mt-1">
                      Sahkan revisi langsung dari daftar mahasiswa tanpa memindai QR (untuk
                      lembar revisi dengan TTD dosen).
                    </p>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={approvalMethod === 'qr-opsional'}
                    onClick={() => handleSelectMethod('qr-opsional')}
                    className={`rounded-lg border p-4 text-left transition-colors cursor-pointer ${
                      approvalMethod === 'qr-opsional'
                        ? 'border-navy bg-info-soft/60'
                        : 'border-border bg-surface hover:bg-canvas'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2">
                        <QrCode className="w-4 h-4 text-navy stroke-[1.5]" />
                        <span className="body-semibold text-ink">Approve by QR Code</span>
                      </span>
                      <span className="label-sm rounded-full border border-border-strong bg-surface px-2 py-0.5 text-ink-secondary">
                        Opsional
                      </span>
                    </div>
                    <p className="code-meta text-ink-secondary mt-1">
                      Pindai QR khusus proposal untuk menyetujui revisi dan membubuhkan TTD digital ke PDF secara otomatis.
                    </p>
                  </button>
                </div>

                {approvalMethod === 'ttd-dosen' ? (
                  <div className="rounded-lg border border-border bg-canvas p-5 space-y-3">
                    <div className="flex items-center gap-2">
                      <PenLine className="w-5 h-5 text-navy stroke-[1.5]" />
                      <h2 className="headline-sm text-ink">
                        Persetujuan Langsung Tanpa QR (TTD Dosen)
                      </h2>
                    </div>
                    <div>
                      <label htmlFor="select-rev-student" className="block label-md text-ink mb-1.5">
                        Pilih Proposal Revisi Mahasiswa
                      </label>
                      <select
                        id="select-rev-student"
                        value={selectedRevisionId ?? ''}
                        onChange={(e) => setSelectedRevisionId(e.target.value || null)}
                        className="input-field"
                      >
                        <option value="">Pilih proposal revisi dari daftar</option>
                        {revisionCandidates.map((cand) => (
                          <option key={cand.id} value={cand.id}>
                            {cand.studentName} — {(cand.newTitle ?? cand.title).slice(0, 60)} (
                            {toProposalDisplayLabel(cand.status)})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-lg border border-border bg-canvas p-5 space-y-4">
                    {/* Lecturer PNG Signature Upload Box */}
                    <div className="rounded-lg border border-border bg-surface p-4 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <ImageUp className="w-4 h-4 text-navy stroke-[1.5]" />
                            <h3 className="label-md text-ink">Tanda Tangan Dosen (.PNG)</h3>
                            <span className="label-sm rounded-full border border-border-strong bg-canvas px-2 py-0.5 text-ink-secondary">
                              AI Auto-Placement (Placeholder)
                            </span>
                          </div>
                          <p className="code-meta text-ink-secondary mt-1">
                            Unggah gambar tanda tangan berformat PNG. Saat QR disimulasikan atau dipindai, AI menempatkan gambar TTD ini otomatis pada dokumen proposal mahasiswa.
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <input
                            ref={signatureInputRef}
                            id="dosen-signature-png"
                            type="file"
                            accept="image/png"
                            onChange={(e) => void handleSignaturePngSelected(e)}
                            className="sr-only"
                          />
                          <button
                            type="button"
                            onClick={() => signatureInputRef.current?.click()}
                            disabled={approvingRevision}
                            className="btn-secondary"
                          >
                            <Upload className="w-4 h-4 stroke-[1.5]" />
                            {signaturePng ? 'Ganti PNG TTD' : 'Unggah PNG TTD'}
                          </button>
                          {signaturePng && (
                            <button
                              type="button"
                              onClick={handleRemoveSignaturePng}
                              disabled={approvingRevision}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-danger-border bg-surface px-3 py-2 label-md text-danger hover:bg-danger-soft cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5 stroke-[1.5]" />
                              Hapus TTD
                            </button>
                          )}
                        </div>
                      </div>

                      {signaturePng && (
                        <div className="flex flex-wrap items-center gap-4 rounded-lg border border-border bg-canvas p-3">
                          <div className="rounded-md border border-border bg-white px-3 py-2 shrink-0">
                            <img
                              src={signaturePng.dataUrl}
                              alt="Pratinjau TTD PNG dosen"
                              className="h-12 w-auto max-w-[180px] object-contain"
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="body-semibold text-ink truncate">{signaturePng.fileName}</p>
                            <p className="code-meta text-success mt-0.5">
                              TTD PNG siap ditempel otomatis ke PDF proposal saat scan QR disimulasikan.
                            </p>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <QrCode className="w-5 h-5 text-navy stroke-[1.5]" />
                        <h2 className="headline-sm text-ink">Pemindai QR Pengesahan Proposal</h2>
                        <span className="label-sm rounded-full border border-info-border bg-info-soft px-2.5 py-0.5 text-info">
                          TTD Otomatis ke PDF
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          ref={qrFileInputRef}
                          id="qr-image-scan"
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/svg+xml"
                          onChange={(e) => void handleQrImageSelected(e)}
                          className="sr-only"
                        />
                        <button
                          type="button"
                          onClick={() => qrFileInputRef.current?.click()}
                          disabled={approvingRevision}
                          className="btn-secondary"
                        >
                          <Upload className="w-4 h-4 stroke-[1.5]" />
                          Pindai Gambar QR
                        </button>
                        {!cameraActive ? (
                          <button
                            type="button"
                            onClick={() => void handleStartCamera()}
                            disabled={approvingRevision}
                            className="btn-secondary"
                          >
                            <Camera className="w-4 h-4 stroke-[1.5]" />
                            Aktifkan Kamera Scanner
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={handleStopCamera}
                            className="btn-secondary"
                          >
                            Matikan Kamera
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleSimulateQrScan()}
                          disabled={approvingRevision}
                          className="btn-primary"
                        >
                          <Sparkles className="w-4 h-4 stroke-[1.5]" />
                          {approvingRevision ? 'AI Memproses TTD...' : 'Simulasikan Scan QR'}
                        </button>
                      </div>
                    </div>

                    {aiPlacementStatus && (
                      <div
                        role="status"
                        className="rounded-lg border border-info-border bg-info-soft/70 px-4 py-3 text-sm text-navy font-medium"
                      >
                        {aiPlacementStatus}
                      </div>
                    )}

                    {cameraActive && (
                      <div className="rounded-lg border border-border-strong bg-black overflow-hidden">
                        <video
                          ref={videoRef}
                          autoPlay
                          playsInline
                          muted
                          className="w-full h-52 object-cover"
                        />
                      </div>
                    )}

                    {cameraMessage && (
                      <p className="body-base text-warning">{cameraMessage}</p>
                    )}

                    <p className="code-meta text-ink-secondary">
                      Pindai kode QR pada halaman revisi mahasiswa lewat kamera, unggah gambar QR, atau klik Simulasikan Scan QR. AI simulasi akan menempatkan TTD PNG dosen pada dokumen proposal sehingga berkas ber-TTD dapat langsung diunduh.
                    </p>
                  </div>
                )}

                {/* Selected Revision Detail Panel */}
                {revisionTarget ? (
                  <div className="rounded-lg border border-border bg-surface p-6 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-border">
                      <div>
                        <span className="code-meta text-navy font-semibold">
                          {approvalMethod === 'qr-opsional'
                            ? 'Metode: Pengesahan QR Proposal (TTD Otomatis ke PDF)'
                            : 'Metode: Persetujuan Langsung / TTD Dosen'}
                        </span>
                        <h3 className="headline-sm text-ink mt-1">
                          {revisionTarget.studentName} ({revisionTarget.studentNim})
                        </h3>
                        <p className="body-base text-ink-secondary mt-0.5">
                          {revisionTarget.newTitle ?? revisionTarget.title}
                        </p>
                        {isApprovedStatus(revisionTarget.status) &&
                          revisionTarget.revisionApprovalMethod && (
                            <p className="code-meta text-success font-semibold mt-1">
                              {revisionTarget.revisionApprovalMethod === 'qr-opsional'
                                ? 'Disahkan melalui QR Proposal — TTD elektronik terpasang di PDF'
                                : 'Disahkan melalui TTD Dosen — TTD elektronik terpasang di PDF'}
                            </p>
                          )}
                      </div>
                      <StatusBadge status={toProposalDisplayStatus(revisionTarget.status)} />
                    </div>

                    {revisionTarget.submissions[0] && (
                      <div className="space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-border bg-canvas p-4">
                          <div className="min-w-0">
                            <p className="body-semibold text-ink truncate">
                              {revisionTarget.submissions[0].fileName}
                            </p>
                            <p className="code-meta text-ink-secondary mt-0.5">
                              {revisionTarget.submissions[0].summary}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                const latest = revisionTarget.submissions[0];
                                openFilePreview({
                                  id: latest.id,
                                  fileName: latest.fileName,
                                  title: latest.pdfTitle ?? latest.versionLabel,
                                  subtitle: `${revisionTarget.studentName} (${revisionTarget.studentNim})`,
                                  lines: latest.pdfLines ?? [`Ringkasan: ${latest.summary}`],
                                  hasRealBlob: latest.hasRealBlob,
                                });
                              }}
                              className="btn-secondary"
                            >
                              <Eye className="w-4 h-4 stroke-[1.5]" />
                              Pratinjau Revisi
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownloadSignedPdf(revisionTarget)}
                              className="btn-secondary"
                            >
                              <Download className="w-4 h-4 stroke-[1.5]" />
                              {revisionTarget.submissions[0].fileName.includes('_TTD_Disahkan')
                                ? 'Unduh Proposal Ber-TTD'
                                : 'Unduh PDF'}
                            </button>
                          </div>
                        </div>

                        {(lastAiStampedId === revisionTarget.id ||
                          revisionTarget.submissions[0].fileName.includes('_TTD_Disahkan')) && (
                          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-success-border bg-success-soft/60 px-4 py-3">
                            <p className="code-meta text-success font-medium">
                              {signaturePng
                                ? 'AI Auto-Placement (Simulasi) telah menambahkan gambar TTD PNG dosen dan lembar pengesahan ke PDF proposal.'
                                : 'AI Auto-Placement (Simulasi) telah menambahkan TTD elektronik ke PDF proposal.'}
                            </p>
                            <button
                              type="button"
                              onClick={() => handleDownloadSignedPdf(revisionTarget)}
                              className="inline-flex items-center gap-1.5 rounded-md border border-success-border bg-surface px-3 py-1.5 label-md text-success hover:bg-success-soft cursor-pointer shrink-0"
                            >
                              <Download className="w-3.5 h-3.5 stroke-[1.5]" />
                              Download File Ber-TTD
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    <div>
                      <label htmlFor="qr-notes" className="block label-md text-ink mb-1.5">
                        Catatan Persetujuan / Penolakan Revisi
                      </label>
                      <textarea
                        id="qr-notes"
                        rows={3}
                        value={revisionNotes}
                        onChange={(e) => setRevisionNotes(e.target.value)}
                        className="textarea-field"
                      />
                    </div>

                    <div className="flex flex-wrap justify-end gap-3 pt-3 border-t border-border">
                      <button
                        type="button"
                        disabled={approvingRevision}
                        onClick={() => void handleRevisionDecision('Ditolak')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-danger-border bg-surface px-4 h-[42px] body-semibold text-danger hover:bg-danger-soft cursor-pointer disabled:opacity-50"
                      >
                        <XCircle className="w-4 h-4 stroke-[1.5]" />
                        Tolak Revisi
                      </button>
                      <button
                        type="button"
                        disabled={approvingRevision}
                        onClick={() => void handleRevisionDecision('Diterima')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-success-border bg-success-soft px-4 h-[42px] body-semibold text-success hover:bg-success-border cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-4 h-4 stroke-[1.5]" />
                        {approvingRevision
                          ? 'Memproses TTD PDF...'
                          : approvalMethod === 'qr-opsional'
                            ? 'Setujui & TTD PDF via QR'
                            : 'Setujui & TTD PDF (Dosen)'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <EmptyState
                    icon={approvalMethod === 'qr-opsional' ? QrCode : PenLine}
                    message={
                      approvalMethod === 'qr-opsional'
                        ? 'Aktifkan kamera scanner, unggah gambar QR, atau pilih QR proposal di sebelah kiri untuk mengesahkan revisi dan membubuhkan TTD ke PDF.'
                        : 'Pilih proposal revisi dari daftar untuk memberikan persetujuan langsung dan membubuhkan TTD dosen ke PDF.'
                    }
                  />
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Evaluation Modal */}
      {(() => {
        const selectedIndex = selected
          ? supervised.findIndex((item) => item.id === selected.id)
          : -1;
        const canStep = supervised.length > 1 && selectedIndex >= 0;
        return (
          <ProposalReviewModal
            thesis={selected}
            lecturers={lecturers}
            onClose={() => setSelected(null)}
            title="Tulis Review Proposal Mahasiswa"
            decisionName="eval-decision"
            decision={decision}
            onDecisionChange={setDecision}
            notesId="eval-notes"
            notesLabel="Catatan Evaluasi Proposal"
            notesPlaceholder="Tuliskan catatan review, kekuatan metodologi, dan poin perbaikan yang diperlukan."
            notes={notes}
            onNotesChange={setNotes}
            correctionFile={correctionFile}
            onCorrectionFileSelect={setCorrectionFile}
            saving={saving}
            submitLabel="Simpan Catatan Review"
            onSubmit={handleSaveEvaluation}
            onOpenPreview={openFilePreview}
            positionLabel={canStep ? `${selectedIndex + 1} / ${supervised.length}` : undefined}
            hasPrev={selectedIndex > 0}
            hasNext={selectedIndex >= 0 && selectedIndex < supervised.length - 1}
            onPrev={
              canStep
                ? () => {
                    if (selectedIndex > 0) openEvaluationModal(supervised[selectedIndex - 1]);
                  }
                : undefined
            }
            onNext={
              canStep
                ? () => {
                    if (selectedIndex < supervised.length - 1) {
                      openEvaluationModal(supervised[selectedIndex + 1]);
                    }
                  }
                : undefined
            }
            topNotice={
              selected?.stage === 'Revisi Proposal' ? (
                <AlertBanner
                  variant="info"
                  title="Persetujuan Langsung (TTD Dosen)"
                  description="Menyetujui naskah melalui formulir ini dicatat sebagai pengesahan langsung (TTD dosen). Persetujuan melalui QR Code pada tab Approve Revisi bersifat opsional sebagai pengganti TTD dosen."
                />
              ) : undefined
            }
          />
        );
      })()}
    </div>
  );
};
