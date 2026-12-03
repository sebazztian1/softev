import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Download, FileText, Sparkles } from 'lucide-react';
import { AlertBanner } from '../../components/ui/AlertBanner';
import { FileDropzone } from '../../components/ui/FileDropzone';
import { ProposalUploadPayload, UploadReceipt, usePortal } from '../../context/PortalContext';
import { AVAILABLE_TAGS } from '../../data/seedData';
import { downloadPdfPayload, formatDateTimeId, formatFileSize } from '../../utils/format';
import { formatAdvisorQuota, getAdvisorQuota, getAdvisorQuotaError, validateStudentPdf } from '../../utils/studentSubmission';
import { getTemplateDocument, proposalForm } from '../../utils/templateDocuments';

const FIELDS = [
  'Computer Vision & Embedded AI', 'Natural Language Processing', 'Rekayasa Perangkat Lunak',
  'Keamanan Jaringan & Cloud', 'Data Engineering & Distributed Systems', 'IoT & Jaringan Komputer',
];

type ProposalDraft = Omit<ProposalUploadPayload, 'submissionType'> & {
  submissionType: '' | ProposalUploadPayload['submissionType'];
};

const labelClass = 'mb-2 block body-medium text-ink';
const panelClass = 'student-panel p-[var(--panel-inset)]';

function ProposalForm({ onSuccess }: { onSuccess: (receipt: UploadReceipt) => void }) {
  const { currentUser, studentThesis, lecturers, theses, period, maxQuotas, topics, preselectedTopic, clearPreselectedTopic, uploadProposal } = usePortal();
  const [draft, setData] = useState<ProposalDraft>({
    submissionType: '', title: '', field: '', proposedAdvisor1Id: '', proposedAdvisor2Id: '',
    tags: [], abstract: '', summary: '',
  });
  const [suggestionsApplied, setSuggestionsApplied] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  const [file, setFile] = useState<File | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [errorField, setErrorField] = useState<'abstract' | 'tags' | 'advisors' | 'file' | 'confirmation' | null>(null);
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const moveFocus = useRef(false);

  useEffect(() => {
    if (moveFocus.current) stepHeading.current?.focus();
  }, [step]);

  if (!currentUser) return null;
  const student = currentUser;
  const closed = Date.now() >= Date.parse(period.proposalDeadline);
  const extension = draft.submissionType === 'Perpanjangan';
  const locked = extension && studentThesis?.submissionType === 'Perpanjangan';
  const data = locked ? {
    ...draft, title: studentThesis.title, proposedAdvisor1Id: studentThesis.advisor1Id,
    proposedAdvisor2Id: studentThesis.advisor2Id,
  } : draft;
  const fields = [...new Set([...FIELDS, ...topics.map((topic) => topic.field), data.field].filter(Boolean))];
  const advisors = lecturers.map(lecturer => ({
    ...lecturer, quota: getAdvisorQuota(lecturer, theses, student, period, maxQuotas),
  }));
  const advisorOptions = advisors.map(({ id, name, quota }) => (
    <option key={id} value={id} disabled={quota.full}>{name} · {formatAdvisorQuota(quota)}</option>
  ));
  function update<K extends keyof ProposalDraft>(key: K, value: ProposalDraft[K]) {
    setData((previous) => ({ ...previous, [key]: value }));
    setError('');
  }
  function goTo(next: 1 | 2) {
    moveFocus.current = true;
    setError('');
    setStep(next);
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting) return;
    setErrorField(null);
    function fieldError(field: NonNullable<typeof errorField>, message: string) {
      setErrorField(field);
      setError(message);
    }
    if (Date.now() >= Date.parse(period.proposalDeadline)) {
      setError('Batas waktu pengajuan proposal telah berakhir.');
      return;
    }
    if (!file) return fieldError('file', 'Pilih berkas proposal dalam format .PDF.');
    if (step === 1) {
      setSubmitting(true);
      setError('');
      try {
        const fileError = await validateStudentPdf(file);
        if (fileError) return fieldError('file', fileError);
        if (!suggestionsApplied) {
          const available = advisors.filter(lecturer => !lecturer.quota.full);
          const reservedTopic = available.some(lecturer => lecturer.id === preselectedTopic?.lecturerId)
            ? preselectedTopic : null;
          const sample = reservedTopic ?? topics.find(topic => (
            topic.status === 'Tersedia' && available.some(lecturer => lecturer.id === topic.lecturerId)
          ));
          const advisorId = sample?.lecturerId ?? available[0]?.id ?? '';
          setData(previous => ({
            ...previous,
            title: sample?.title ?? studentThesis?.title ?? '',
            field: sample?.field ?? studentThesis?.field ?? '',
            proposedAdvisor1Id: advisorId,
            proposedAdvisor2Id: available.find(lecturer => lecturer.id !== advisorId)?.id ?? '',
          }));
          setSuggestionsApplied(true);
        }
        goTo(2);
      } catch {
        fieldError('file', 'Berkas gagal dibaca. Pilih ulang PDF untuk melanjutkan.');
      } finally {
        setSubmitting(false);
      }
      return;
    }
    if (!data.submissionType) return;
    if (!data.title.trim() || !data.abstract.trim()) return fieldError('abstract', 'Isi judul dan abstrak proposal.');
    if (!data.tags.length) return fieldError('tags', 'Pilih minimal satu tag topik proposal.');
    const retainedAdvisorIds = locked ? [studentThesis.advisor1Id, studentThesis.advisor2Id] : [];
    const advisorError = getAdvisorQuotaError(data.proposedAdvisor1Id, data.proposedAdvisor2Id,
      lecturers, theses, student, period, maxQuotas, retainedAdvisorIds);
    if (advisorError) return fieldError('advisors', advisorError);
    if (!confirmed) return fieldError('confirmation', 'Centang konfirmasi kebenaran berkas sebelum mengirim.');
    setSubmitting(true);
    setError('');
    try {
      const receipt = await uploadProposal({
        ...data, submissionType: data.submissionType, title: data.title.trim(), abstract: data.abstract.trim(),
        summary: data.summary.trim() || 'Pengajuan berkas proposal Tugas Akhir.',
      }, file);
      onSuccess(receipt);
    } catch (cause) {
      setError(cause instanceof Error && !(cause instanceof DOMException) ? cause.message :
        'Berkas gagal disimpan di perangkat ini. Periksa ruang penyimpanan lalu coba lagi.');
    } finally {
      setSubmitting(false);
    }
  }

  const errorNotice = error && <p id="prop-error" role="alert" className="mt-2 body-base text-danger">{error}</p>;
  const errorDescription = (field: typeof errorField) => error && errorField === field ? 'prop-error' : undefined;

  return (
    <div className="space-y-4">
      {closed && <AlertBanner variant="warning" title="Batas waktu telah berakhir"
        description={`Pengajuan proposal ditutup pada ${formatDateTimeId(period.proposalDeadline)}.`} />}
      {preselectedTopic && <AlertBanner variant="info" title="Topik rekomendasi terpilih"
        description={preselectedTopic.title} action={<button type="button" className="btn-secondary"
          disabled={submitting} onClick={clearPreselectedTopic}>Bersihkan Pilihan</button>} />}
      {!closed && <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_12rem] lg:gap-8">
        <aside className="md:sticky md:top-36 md:col-start-2 md:row-start-1 md:self-start" aria-label="Tahapan pengajuan">
          <p className="label-md text-ink-secondary">Langkah {step} dari 2</p>
          <ol className="mt-3 flex gap-x-4 gap-y-3 md:flex-col">
            {['Berkas proposal', 'Data dan konfirmasi'].map((label, index) => {
              const current = index + 1 === step;
              const complete = index + 1 < step;
              return <li key={label} aria-current={current ? 'step' : undefined}
                className={`flex items-center gap-2 text-sm ${current ? 'font-semibold text-ink' : 'text-ink-secondary'}`}>
                <span aria-hidden="true" className={`grid size-6 shrink-0 place-items-center rounded-md border font-mono text-xs ${current
                  ? 'border-navy bg-navy text-on-accent' : 'border-border-strong bg-surface'}`}>
                  {complete ? <Check size={14} /> : index + 1}
                </span>{label}
              </li>;
            })}
          </ol>
        </aside>
        <form onSubmit={submit} aria-busy={submitting} className={`${panelClass} space-y-5 md:col-start-1 md:row-start-1`}>
        <div className="border-b border-border pb-4">
          <h2 ref={stepHeading} tabIndex={-1} className="headline-md text-ink">
            {step === 1 ? 'Berkas proposal' : 'Data proposal'}
          </h2>
        </div>
        {step === 1 ? <>
          <fieldset disabled={submitting} className="min-w-0">
            <legend className={labelClass}>Formulir dan naskah dalam satu PDF</legend>
            <FileDropzone file={file} onFileSelect={value => { setFile(value); setConfirmed(false); setError(''); }} />
            {errorField === 'file' && errorNotice}
          </fieldset>
          <div className="flex items-start gap-3 rounded-lg border border-border bg-surface-subtle p-4">
            <Sparkles size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-navy" />
            <div>
              <p className="body-semibold">Isi otomatis · Simulasi AI</p>
              <p className="mt-1 body-base text-ink-secondary">Setelah memilih PDF, lihat contoh saran judul, bidang minat, dan pembimbing dari data demo. Anda dapat mengubah semuanya di langkah berikutnya.</p>
            </div>
          </div>
        </> : <>
          {file && <div className="flex items-center gap-2 body-base text-ink-secondary">
            <FileText size={16} aria-hidden="true" className="shrink-0" />
            <span className="min-w-0 wrap-anywhere">{file.name} · <span className="font-mono text-xs">{formatFileSize(file.size)}</span></span>
          </div>}
          <div className="flex items-start gap-3 rounded-lg border border-info-border bg-info-soft p-4">
            <Sparkles size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-navy" />
            <div>
              <p className="body-semibold">Saran isi otomatis · Data demo</p>
              <p className="mt-1 body-base text-ink-secondary">Cocokkan saran judul, bidang, pembimbing, dan co-pembimbing dengan PDF. Pilih jenis pengajuan, tulis abstrak, dan pilih tag sendiri.</p>
              {preselectedTopic && <p className="mt-1 body-base text-ink-secondary">Jika data topik rekomendasi diubah, pengajuan akan dicatat sebagai pengajuan biasa.</p>}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prop-type" className={labelClass}>Jenis Pengajuan</label>
              <select id="prop-type" className="input-field" required value={data.submissionType}
                onChange={event => update('submissionType', event.target.value as ProposalDraft['submissionType'])}>
                <option value="">Pilih jenis pengajuan</option>
                <option>Judul Baru</option><option>Perpanjangan</option>
              </select>
            </div>
            <div>
              <label htmlFor="prop-field" className={labelClass}>Bidang Minat</label>
              <select id="prop-field" className="input-field" required value={data.field}
                onChange={(event) => update('field', event.target.value)}>
                <option value="">Pilih bidang minat</option>
                {fields.map((field) => <option key={field}>{field}</option>)}
              </select>
            </div>
          </div>
          {extension && <AlertBanner variant="warning" title="Peringatan Pengajuan Perpanjangan"
            description={locked ? 'Judul dan dosen pembimbing terkunci sejak perpanjangan dikirim.' :
              'Periksa judul dan dosen pembimbing. Keduanya akan dikunci setelah perpanjangan dikirim.'} />}
          <div>
            <label htmlFor="prop-title" className={labelClass}>Judul Tugas Akhir</label>
            <textarea id="prop-title" className="textarea-field min-h-16 [field-sizing:content]" rows={2} value={data.title} required aria-describedby={errorDescription('abstract')}
              readOnly={locked} onChange={event => update('title', event.target.value.replace(/\n/g, ' '))} />
          </div>
          <div>
            <label htmlFor="prop-abstract" className={labelClass}>Abstrak Singkat</label>
            <textarea id="prop-abstract" className="textarea-field" rows={3} required value={data.abstract} aria-describedby={errorDescription('abstract')}
              onChange={(event) => update('abstract', event.target.value)} />
            {errorField === 'abstract' && errorNotice}
          </div>
          <fieldset className="min-w-0" aria-describedby={errorDescription('tags')}>
            <legend className={labelClass}>Tag topik proposal (pilih minimal satu)</legend>
            <div className="flex flex-wrap gap-2">
              {[...new Set([...AVAILABLE_TAGS, ...data.tags])].map((tag) => {
                const selected = data.tags.includes(tag);
                return <button type="button" key={tag} aria-pressed={selected} onClick={() =>
                  update('tags', selected ? data.tags.filter((item) => item !== tag) : [...data.tags, tag])}
                  className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 label-md cursor-pointer ${selected ?
                    'bg-surface-sky text-navy border-navy' : 'border-border-strong text-ink-secondary hover:bg-surface-subtle'}`}>
                  {selected && <Check size={13} aria-hidden="true" />}
                  {tag}
                </button>;
              })}
            </div>
            {errorField === 'tags' && errorNotice}
          </fieldset>
          <div className="grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
            <div>
              <label htmlFor="prop-adv1" className={labelClass}>Dosen Pembimbing</label>
              <select id="prop-adv1" required className="input-field" value={data.proposedAdvisor1Id} aria-describedby={errorDescription('advisors')}
                disabled={locked} onChange={(event) => update('proposedAdvisor1Id', event.target.value)}>
                <option value="">Pilih dosen pembimbing</option>{advisorOptions}
              </select>
            </div>
            <div>
              <label htmlFor="prop-adv2" className={labelClass}>Co-Pembimbing (opsional)</label>
              <select id="prop-adv2" className="input-field" value={data.proposedAdvisor2Id} disabled={locked} aria-describedby={errorDescription('advisors')}
                onChange={(event) => update('proposedAdvisor2Id', event.target.value)}>
                <option value="">Tanpa co-pembimbing</option>{advisorOptions}
              </select>
            </div>
          </div>
          {errorField === 'advisors' && errorNotice}
          <p className="text-sm text-ink-secondary">Kuota menunjukkan jumlah mahasiswa bimbingan aktif dibandingkan kapasitas dosen pada periode ini.</p>
          <div>
            <label htmlFor="prop-summary" className={labelClass}>Keterangan pengajuan (opsional)</label>
            <input id="prop-summary" className="input-field" value={data.summary}
              onChange={(event) => update('summary', event.target.value)} />
          </div>
          <label className="flex items-start gap-3 rounded-md border border-border p-3 body-base text-ink">
            <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-navy" checked={confirmed} aria-describedby={errorDescription('confirmation')}
              onChange={(event) => { setConfirmed(event.target.checked); setError(''); }} />
            Berkas yang saya unggah sudah benar dan telah disetujui dosen pembimbing.
          </label>
        </>}
        {(errorField === null || errorField === 'confirmation') && errorNotice}
        <div className="flex flex-wrap justify-end gap-3 border-t border-border pt-4">
          {step === 2 && <button type="button" className="btn-secondary" disabled={submitting}
            onClick={() => goTo(1)}>Kembali ke berkas</button>}
          <button type="submit" className="btn-primary" disabled={submitting}>
            {step === 1 ? submitting ? 'Memeriksa PDF…' : 'Lanjut ke data proposal' : submitting ? 'Menyimpan…' : 'Kirim proposal'}
            {step === 1 && <ArrowRight size={16} aria-hidden="true" />}
          </button>
        </div>
      </form></div>}
    </div>
  );
}

export const UploadProposalPage: React.FC = () => {
  const { currentUser, period, templates, preselectedTopic, navigateWithContext, showToast } = usePortal();
  const [receipt, setReceipt] = useState<UploadReceipt | null>(null);
  const template = templates.find((item) => item.id === proposalForm.id);
  async function downloadTemplate() {
    if (!template) return;
    try {
      await downloadPdfPayload(getTemplateDocument(template).payload);
    } catch {
      showToast('Formulir proposal gagal diunduh. Coba kembali.', 'error');
    }
  }
  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="headline-lg text-ink">Upload Proposal</h1>
          <p className="body-base text-ink-secondary mt-1">{period.semesterLabel} · Batas akhir {formatDateTimeId(period.proposalDeadline)}</p>
        </div>
        {template && <button type="button" className="btn-secondary self-end sm:self-auto" onClick={downloadTemplate}>
          <Download aria-hidden="true" className="h-4 w-4" />Download Formulir Proposal TA
        </button>}
      </header>
      <div className="mx-auto w-full max-w-[1120px]">
        {receipt ? <section className={`${panelClass} space-y-4`}>
          <h2 className="headline-md text-navy" tabIndex={-1} ref={(node) => node?.focus()}>Proposal berhasil diunggah</h2>
          <p className="body-base text-ink-secondary">Bukti pengajuan tersimpan di notifikasi portal pada perangkat ini.</p>
          <dl className="grid gap-2 body-base text-ink sm:grid-cols-[9rem_1fr] break-words">
            <dt>Mahasiswa</dt><dd>{currentUser?.name} · <span className="font-mono">{currentUser?.identifier}</span></dd>
            <dt>Judul</dt><dd className="body-semibold">{receipt.title}</dd>
            <dt>Pembimbing</dt><dd>{[receipt.advisor1Name, receipt.advisor2Name].filter(Boolean).join(' dan ')}</dd>
            <dt>Periode</dt><dd>{receipt.semester}</dd>
            <dt>Waktu unggah</dt><dd>{formatDateTimeId(receipt.uploadedAt)}</dd>
            <dt>Berkas</dt><dd>{receipt.fileName} <span className="font-mono">({formatFileSize(receipt.fileSize)})</span></dd>
          </dl>
          <button type="button" className="btn-primary" onClick={() => navigateWithContext('download-proposal')}>Lihat riwayat berkas</button>
        </section> : <ProposalForm key={preselectedTopic?.id ?? 'manual'} onSuccess={setReceipt} />}
      </div>
    </div>
  );
};
