import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Download } from 'lucide-react';
import { AlertBanner } from '../../components/ui/AlertBanner';
import { FileDropzone } from '../../components/ui/FileDropzone';
import { ProposalUploadPayload, UploadReceipt, usePortal } from '../../context/PortalContext';
import { AVAILABLE_TAGS } from '../../data/seedData';
import type { ThesisRecord, TopicRecommendation } from '../../types/portal';
import { downloadPdfPayload, formatDateTimeId, formatFileSize } from '../../utils/format';
import { advisorQuotaFull, getAdvisorQuotaError } from '../../utils/studentSubmission';
import { getTemplateDocument, proposalForm } from '../../utils/templateDocuments';

const FIELDS = [
  'Computer Vision & Embedded AI', 'Natural Language Processing', 'Rekayasa Perangkat Lunak',
  'Keamanan Jaringan & Cloud', 'Data Engineering & Distributed Systems', 'IoT & Jaringan Komputer',
];

function initialData(type: ProposalUploadPayload['submissionType'], thesis?: ThesisRecord, topic?: TopicRecommendation | null): ProposalUploadPayload {
  const prior = type === 'Perpanjangan' ? thesis : undefined;
  return {
    submissionType: type, title: topic?.title ?? prior?.title ?? '', field: topic?.field ?? prior?.field ?? '',
    tags: prior?.tags ?? [], abstract: topic?.description ?? prior?.abstract ?? '',
    proposedAdvisor1Id: topic?.lecturerId ?? prior?.advisor1Id ?? '', proposedAdvisor2Id: prior?.advisor2Id ?? '',
    summary: '',
  };
}

const labelClass = 'mb-2 block body-medium text-ink';
const panelClass = 'student-panel p-[var(--panel-inset)]';

function ProposalForm({ onSuccess }: { onSuccess: (receipt: UploadReceipt) => void }) {
  const { currentUser, studentThesis, lecturers, theses, period, maxQuotas, topics, preselectedTopic, clearPreselectedTopic, uploadProposal } = usePortal();
  const [data, setData] = useState(() => initialData(
    preselectedTopic ? 'Judul Baru' : studentThesis?.submissionType ?? 'Judul Baru', studentThesis, preselectedTopic,
  ));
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
  const extension = data.submissionType === 'Perpanjangan';
  const locked = extension && studentThesis?.submissionType === 'Perpanjangan';
  const fields = [...new Set([...FIELDS, ...topics.map((topic) => topic.field), data.field].filter(Boolean))];
  const advisors = lecturers.map((lecturer) => ({
    ...lecturer, full: advisorQuotaFull(lecturer, theses, student, period, maxQuotas),
  }));
  const advisorOptions = advisors.map(({ id, name, full }) =>
    <option key={id} value={id} disabled={full}>{name}{full ? ' (kuota penuh)' : ''}</option>);
  function update<K extends keyof ProposalUploadPayload>(key: K, value: ProposalUploadPayload[K]) {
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
    if (step === 1) {
      if (!data.title.trim() || !data.abstract.trim()) return fieldError('abstract', 'Isi judul dan abstrak proposal.');
      if (!data.tags.length) return fieldError('tags', 'Pilih minimal satu tag topik proposal.');
      const advisorError = getAdvisorQuotaError(data.proposedAdvisor1Id, data.proposedAdvisor2Id, lecturers, theses, student, period, maxQuotas);
      if (advisorError) return fieldError('advisors', advisorError);
      goTo(2);
      return;
    }
    if (!file) return fieldError('file', 'Pilih berkas proposal dalam format .PDF.');
    if (!confirmed) return fieldError('confirmation', 'Centang konfirmasi kebenaran berkas sebelum mengirim.');
    setSubmitting(true);
    setError('');
    try {
      const receipt = await uploadProposal({
        ...data, title: data.title.trim(), abstract: data.abstract.trim(),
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
            {['Data proposal', 'Berkas dan konfirmasi'].map((label, index) => {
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
            {step === 1 ? 'Data proposal' : 'Unggah dan konfirmasi berkas'}
          </h2>
        </div>
        {step === 1 ? <>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prop-type" className={labelClass}>Jenis Pengajuan</label>
              <select id="prop-type" className="input-field" value={data.submissionType}
                disabled={!!preselectedTopic} onChange={(event) => {
                  setData(initialData(event.target.value as ProposalUploadPayload['submissionType'], studentThesis));
                  setConfirmed(false); setFile(null); setError('');
                }}>
                <option>Judul Baru</option><option>Perpanjangan</option>
              </select>
            </div>
            <div>
              <label htmlFor="prop-field" className={labelClass}>Bidang Minat</label>
              <select id="prop-field" className="input-field" required value={data.field}
                disabled={!!preselectedTopic} onChange={(event) => update('field', event.target.value)}>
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
            <input id="prop-title" className="input-field" value={data.title} required aria-describedby={errorDescription('abstract')}
              readOnly={locked || !!preselectedTopic} onChange={(event) => update('title', event.target.value)} />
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
                disabled={locked || !!preselectedTopic} onChange={(event) => update('proposedAdvisor1Id', event.target.value)}>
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
          {advisors.some(advisor => advisor.full) && <p className="text-sm text-ink-secondary">
            Pembimbing bertanda “kuota penuh” tidak dapat dipilih. Pilih dosen lain untuk melanjutkan.
          </p>}
        </> : <>
          <div className="rounded-lg bg-canvas border border-border p-4 space-y-1 break-words">
            <p className="body-semibold text-ink">{data.title}</p>
            <p className="body-base text-ink-secondary">{student.name} · <span className="font-mono">{student.identifier}</span> · {data.submissionType}</p>
            <p className="body-base text-ink-secondary">Pembimbing: {[data.proposedAdvisor1Id, data.proposedAdvisor2Id].map((id) =>
              lecturers.find((lecturer) => lecturer.id === id)?.name).filter(Boolean).join(' dan ')}</p>
          </div>
          <div>
            <p className={labelClass}>Formulir dan naskah proposal</p>
            <FileDropzone file={file} onFileSelect={(value) => { setFile(value); setConfirmed(false); setError(''); }} />
            {errorField === 'file' && errorNotice}
          </div>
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
            onClick={() => goTo(1)}>Kembali ke data</button>}
          <button type="submit" className="btn-primary" disabled={submitting}>
            {step === 1 ? 'Lanjut ke unggah berkas' : submitting ? 'Menyimpan…' : 'Kirim proposal'}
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
    <div className="max-w-[1120px] space-y-6">
      <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="headline-lg text-ink">Upload Proposal</h1>
          <p className="body-base text-ink-secondary mt-1">{period.semesterLabel} · Batas akhir {formatDateTimeId(period.proposalDeadline)}</p>
        </div>
        {template && <button type="button" className="btn-secondary self-start sm:self-auto" onClick={downloadTemplate}>
          <Download aria-hidden="true" className="h-4 w-4" />Download Formulir Proposal TA
        </button>}
      </div>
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
  );
};
