import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AlertBanner } from '../../components/ui/AlertBanner';
import { EmptyState } from '../../components/ui/EmptyState';
import { FileDropzone } from '../../components/ui/FileDropzone';
import { QrCodeSvg } from '../../components/ui/QrCodeSvg';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { usePortal } from '../../context/PortalContext';
import type { ThesisRecord, UserAccount } from '../../types/portal';
import { formatCountdown, formatDateTimeId, getLecturerName } from '../../utils/format';
import { downloadQrSvgAsPng } from '../../utils/qrScanner';
import { getRevisionDetails, needsRevision } from '../../utils/revision';
import { formatAdvisorQuota, getAdvisorQuota } from '../../utils/studentSubmission';

function RevisionForm({ thesis, student }: { thesis: ThesisRecord; student: UserAccount }) {
  const { lecturers, theses, period, maxQuotas, uploadRevision, showToast } = usePortal();
  const [details, setDetails] = useState(() => getRevisionDetails(thesis));
  const [summary, setSummary] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const locked = thesis.submissionType === 'Perpanjangan';
  const advisors = lecturers.map((lecturer) => ({
    ...lecturer, quota: getAdvisorQuota(lecturer, theses, student, period, maxQuotas),
  }));

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (!file) {
      const message = 'Pilih berkas revisi dalam format PDF terlebih dahulu.';
      setError(message);
      showToast(message, 'error');
      return;
    }
    setSaving(true);
    try {
      await uploadRevision(thesis.id, summary, file, details);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Berkas revisi gagal disimpan.';
      setError(message);
      showToast(message, 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} onChange={() => setError('')} aria-busy={saving} className="student-panel space-y-5 p-[var(--panel-inset)]">
      <h2 className="headline-md text-ink">Berkas perbaikan</h2>
      <details className="student-disclosure">
        <summary>Jenis pengerjaan dan pembimbing · {details.submissionType}</summary>
        {locked ? (
          <div className="mt-3 space-y-1 body-base">
            <p>{details.title}</p>
            {[details.advisor1Id, details.advisor2Id].filter(Boolean).map((id) => {
              const advisor = advisors.find((item) => item.id === id);
              return <p key={id}>{getLecturerName(lecturers, id)}{advisor && ` · ${formatAdvisorQuota(advisor.quota)}`}</p>;
            })}
          </div>
        ) : (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="label-md" htmlFor="rev-type">Jenis pengerjaan
              <select id="rev-type" className="input-field mt-1" value={details.submissionType}
                onChange={(event) => setDetails({ ...details, submissionType: event.target.value as ThesisRecord['submissionType'] })}>
                <option>Judul Baru</option><option>Perpanjangan</option>
              </select>
            </label>
            <label className="label-md sm:col-span-2" htmlFor="rev-title">Judul tugas akhir
              <textarea required id="rev-title" className="textarea-field mt-1" rows={2} value={details.title}
                onChange={(event) => setDetails({ ...details, title: event.target.value })} />
            </label>
            {(['advisor1Id', 'advisor2Id'] as const).map((key) => {
              const primary = key === 'advisor1Id';
              return <label key={key} htmlFor={`rev-${key}`} className="label-md">
                {primary ? 'Dosen pembimbing utama' : 'Co-pembimbing (opsional)'}
                <select id={`rev-${key}`} className="input-field mt-1" required={primary} value={details[key]}
                  onChange={(event) => setDetails({ ...details, [key]: event.target.value })}>
                  <option value="">{primary ? 'Pilih pembimbing' : 'Tanpa co-pembimbing'}</option>
                  {advisors.map((lecturer) => {
                    const selectedOther = lecturer.id === details[primary ? 'advisor2Id' : 'advisor1Id'];
                    return <option key={lecturer.id} value={lecturer.id} disabled={lecturer.quota.full || selectedOther}>
                      {lecturer.name} · {formatAdvisorQuota(lecturer.quota)}
                    </option>;
                  })}
                </select>
              </label>;
            })}
            <p className="code-meta text-ink-secondary sm:col-span-2">Kuota menunjukkan jumlah mahasiswa bimbingan aktif dibandingkan kapasitas dosen pada periode ini.</p>
          </div>
        )}
      </details>
      {details.submissionType === 'Perpanjangan' && (
        <p className="rounded-lg border border-danger-border bg-danger-soft px-3 py-2 body-base text-danger">
          {locked ? 'Judul dan pembimbing terkunci untuk perpanjangan ini.'
            : 'Setelah perpanjangan dikirim, judul dan pembimbing akan terkunci.'}
        </p>
      )}
      <label className="block label-md" htmlFor="rev-summary">Ringkasan perubahan
        <textarea id="rev-summary" required rows={3} className="textarea-field mt-1" value={summary}
          onChange={(event) => setSummary(event.target.value)} />
      </label>
      <FileDropzone file={file} onFileSelect={chosen => { setFile(chosen); setError(''); }} headline="Tarik & lepaskan file revisi di sini, atau klik untuk memilih file"
        helperText="PDF · Maksimal 20 MB" />
      {error && <p className="text-sm text-danger" role="alert">{error}</p>}
      <div className="flex justify-end border-t border-border pt-4">
        <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Mengunggah…' : 'Unggah revisi'}</button>
      </div>
    </form>
  );
}

export function UploadRevisiPage() {
  const { currentUser, studentThesis: thesis, period, setActiveTab } = usePortal();
  const deadline = thesis?.revisionDeadline ?? period.revisionDeadline;
  const qrContainerRef = useRef<HTMLDivElement | null>(null);
  const [countdown, setCountdown] = useState(() => formatCountdown(deadline));
  useEffect(() => {
    let timer: number;
    const refresh = () => {
      setCountdown(formatCountdown(deadline));
      const remaining = Date.parse(deadline) - Date.now();
      if (remaining > 0) timer = window.setTimeout(refresh, Math.min(remaining, 60_000));
    };
    refresh();
    return () => window.clearTimeout(timer);
  }, [deadline]);

  if (!currentUser) return null;
  if (!thesis) return (
    <div className="space-y-5">
      <h1 className="headline-lg">Upload Revisi</h1>
      <div className="student-panel"><EmptyState message="Belum ada berkas proposal yang diajukan untuk direvisi."
        action={<button className="btn-primary" onClick={() => setActiveTab('upload-proposal')}>Unggah Proposal</button>} /></div>
    </div>
  );

  const requested = needsRevision(thesis.status);
  const revision = thesis.submissions.find((submission) => submission.kind === 'revisi');
  const qrToken = revision?.revisionQrToken ?? (revision ? thesis.revisionQrToken : undefined);
  const note = thesis.evaluations.find((evaluation) => needsRevision(evaluation.status));
  const waiting = thesis.stage === 'Revisi Proposal' && thesis.status === 'Menunggu Verifikasi';
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-5">
        <div><h1 className="headline-lg">Upload Revisi</h1>
          <p className="body-base text-ink-secondary mt-1">{currentUser.name} · {thesis.semester}</p>
        </div>
        <StatusBadge status={thesis.status} />
      </header>
      {requested && <AlertBanner variant="warning"
        title={countdown.isExpired ? 'Batas waktu telah berakhir' : `Batas akhir revisi · ${countdown.label}`}
        description={formatDateTimeId(deadline)} />}

      <div className="grid items-start gap-4 lg:grid-cols-3">
        <div className={`min-w-0 space-y-4 lg:col-span-2 ${requested && countdown.isExpired && !revision ? 'hidden' : ''}`}>
          {requested && !countdown.isExpired && <RevisionForm key={thesis.id} thesis={thesis} student={currentUser} />}
          {revision && (
            <section className="student-panel p-[var(--panel-inset)]">
              <h2 className="headline-sm text-navy">{waiting ? 'Revisi menunggu verifikasi' : 'Revisi terakhir'}</h2>
              <div className="mt-3 flex flex-wrap items-center gap-4">
                {qrToken && (
                  <div ref={qrContainerRef} className="shrink-0">
                    <QrCodeSvg value={qrToken} size={132} />
                  </div>
                )}
                <div className="min-w-0 flex-1 basis-44 space-y-1">
                  <p className="body-semibold break-all">{revision.fileName}</p>
                  <p className="code-meta text-ink-secondary">{revision.versionLabel} · {formatDateTimeId(revision.uploadedAt)}</p>
                  <p className="code-meta text-ink-secondary">Proposal · {thesis.newTitle ?? thesis.title}</p>
                  {waiting && qrToken && (
                    <p className="body-base text-ink-secondary">
                      QR ini khusus untuk pengesahan revisi proposal ini. Saat dipindai pembimbing, TTD pengesahan otomatis dibubuhkan pada PDF.
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-4 pt-1">
                    <button className="student-link" onClick={() => setActiveTab('download-proposal')}>Lihat berkas</button>
                    {qrToken && (
                      <button
                        type="button"
                        className="student-link"
                        onClick={() => {
                          const svg = qrContainerRef.current?.querySelector('svg');
                          if (svg) downloadQrSvgAsPng(svg, `QR_Pengesahan_${thesis.id}.png`);
                        }}
                      >
                        Unduh gambar QR
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </section>
          )}
          {!requested && !revision && <section className="student-panel p-[var(--panel-inset)] body-base">Belum ada permintaan revisi untuk proposal ini.</section>}
        </div>
        <aside className={`min-w-0 space-y-4 lg:sticky lg:top-36 ${requested && countdown.isExpired && !revision ? 'lg:col-span-3' : ''}`}>
          <section className="student-panel p-[var(--panel-inset)]">
            <h2 className="headline-sm text-navy">Catatan perbaikan</h2>
            {note ? <div className="mt-3 space-y-2">
              <p className="body-base">{note.notes}</p>
              <p className="code-meta text-ink-secondary">{note.evaluatorName} · {note.evaluatorRole}</p>
            </div> : <p className="mt-2 body-base text-ink-secondary">Belum ada catatan perbaikan.</p>}
            <button className="student-link mt-3" onClick={() => setActiveTab('hasil-sidang')}>Lihat hasil sidang</button>
          </section>
          <details className="border-t border-border pt-4">
            <summary className="body-semibold cursor-pointer text-navy">Profil mahasiswa</summary>
            <dl className="mt-3 space-y-2 body-base">
              {[
                ['NRP / Username', `${currentUser.identifier} (@${currentUser.username})`],
                ['Email', currentUser.email], ['Jurusan', currentUser.department],
                ['IPK', (currentUser.ipk ?? thesis.ipk).toFixed(2)],
              ].map(([label, value]) => <div key={label}><dt className="code-meta text-ink-secondary">{label}</dt><dd className={label === 'NRP / Username' ? 'font-mono break-words' : 'break-words'}>{value}</dd></div>)}
            </dl>
          </details>
        </aside>
      </div>
    </div>
  );
}
