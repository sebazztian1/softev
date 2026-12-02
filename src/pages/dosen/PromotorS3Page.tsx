import React, { useMemo, useState } from 'react';
import { BookMarked, Check, CheckCircle2, FileText, Plus } from 'lucide-react';
import { EmptyState } from '../../components/ui/EmptyState';
import { Modal } from '../../components/ui/Modal';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { usePortal } from '../../context/PortalContext';
import {
  DoctoralLogEntry,
  DoctoralPublication,
  DoctoralStage,
  DoctoralStudentRecord,
} from '../../types/portal';
import { formatDateId } from '../../utils/format';

const DOCTORAL_STAGES: DoctoralStage[] = [
  'Ujian Kualifikasi',
  'Proposal Disertasi',
  'Ujian Kelayakan',
  'Sidang Tertutup',
  'Promosi Terbuka',
];

export const PromotorS3Page: React.FC = () => {
  const {
    currentUser,
    doctoralStudents,
    reviewDoctoralLog,
    addDoctoralLogNote,
    addDoctoralPublication,
    advanceDoctoralStage,
    showToast,
  } = usePortal();

  const myDoctoralStudents = useMemo(
    () => doctoralStudents.filter((s) => !s.promoterId || s.promoterId === currentUser?.id),
    [doctoralStudents, currentUser],
  );

  const [selectedId, setSelectedId] = useState<string>(myDoctoralStudents[0]?.id ?? '');
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [logTopic, setLogTopic] = useState('');
  const [logSummary, setLogSummary] = useState('');

  const [pubModalOpen, setPubModalOpen] = useState(false);
  const [pubTitle, setPubTitle] = useState('');
  const [pubJournal, setPubJournal] = useState('');
  const [pubIndex, setPubIndex] = useState<DoctoralPublication['indexType']>('Scopus Q1');
  const [pubStatus, setPubStatus] = useState<DoctoralPublication['status']>('Under Review');

  const [reviewingLog, setReviewingLog] = useState<DoctoralLogEntry | null>(null);
  const [reviewDecision, setReviewDecision] = useState<'Disetujui' | 'Perlu Revisi'>('Disetujui');
  const [reviewNote, setReviewNote] = useState('');

  const [stageModalOpen, setStageModalOpen] = useState(false);
  const [stageNote, setStageNote] = useState('');

  const activeStudent: DoctoralStudentRecord | undefined = useMemo(
    () => myDoctoralStudents.find((s) => s.id === selectedId) ?? myDoctoralStudents[0],
    [myDoctoralStudents, selectedId],
  );

  if (!activeStudent) {
    return (
      <div className="space-y-6">
        <h1 className="headline-lg text-ink">Promotor &amp; Ko-Promotor (S3)</h1>
        <div className="min-w-0 rounded-lg border border-border bg-surface">
          <EmptyState message="Belum ada kandidat mahasiswa doktoral (S3) yang dibimbing." />
        </div>
      </div>
    );
  }

  const currentStageIndex = DOCTORAL_STAGES.indexOf(activeStudent.currentStage);
  const nextStage =
    currentStageIndex >= 0 && currentStageIndex < DOCTORAL_STAGES.length - 1
      ? DOCTORAL_STAGES[currentStageIndex + 1]
      : null;

  const handleAddLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!logTopic.trim() || !logSummary.trim()) {
      showToast('Topik riset dan ringkasan progres log book wajib diisi.', 'error');
      return;
    }
    addDoctoralLogNote(activeStudent.id, logTopic.trim(), logSummary.trim());
    setLogTopic('');
    setLogSummary('');
    setLogModalOpen(false);
  };

  const handleAddPub = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pubTitle.trim() || !pubJournal.trim()) {
      showToast('Judul artikel dan nama jurnal wajib diisi.', 'error');
      return;
    }
    addDoctoralPublication(activeStudent.id, {
      title: pubTitle.trim(),
      journal: pubJournal.trim(),
      indexType: pubIndex,
      status: pubStatus,
      year: new Date().getFullYear(),
    });
    setPubTitle('');
    setPubJournal('');
    setPubModalOpen(false);
  };

  const handleSubmitReviewLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewingLog) return;
    if (!reviewNote.trim()) {
      showToast('Catatan promotor wajib diisi.', 'error');
      return;
    }
    reviewDoctoralLog(activeStudent.id, reviewingLog.id, reviewDecision, reviewNote.trim());
    setReviewingLog(null);
    setReviewNote('');
  };

  const handleAdvanceStage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nextStage) return;
    advanceDoctoralStage(
      activeStudent.id,
      nextStage,
      stageNote.trim() || `Kandidat dinyatakan layak melanjutkan ke tahap ${nextStage}.`,
    );
    setStageNote('');
    setStageModalOpen(false);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="headline-lg text-ink">Promotor &amp; Ko-Promotor (S3)</h1>
          <p className="body-base text-ink-secondary mt-1">
            Administrasi riset program doktoral: sidang bertingkat, log book riset, penguji
            eksternal, dan pelacak publikasi Scopus/WoS
          </p>
        </div>

        <button
          type="button"
          onClick={() => setLogModalOpen(true)}
          className="btn-primary shrink-0"
        >
          <Plus className="w-4 h-4 stroke-[1.75]" />
          Tambah Catatan Log Book
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Candidate Selector Sidebar (4 cols) */}
        <aside className="lg:col-span-4 space-y-6">
          <section className="min-w-0 rounded-lg border border-border bg-surface overflow-hidden">
            <div className="px-[var(--panel-inset)] py-4 border-b border-border">
              <h2 className="headline-sm text-ink">Kandidat Doktor Bimbingan</h2>
            </div>
            <div className="divide-y divide-border">
              {myDoctoralStudents.map((student) => {
                const isSelected = student.id === activeStudent.id;
                return (
                  <button
                    key={student.id}
                    type="button"
                    onClick={() => setSelectedId(student.id)}
                    className={`w-full text-left p-5 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-info-soft border-l-4 border-l-navy'
                        : 'bg-surface hover:bg-canvas'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="label-md text-navy">{student.lecturerRole}</span>
                      <StatusBadge status={student.stageStatus} />
                    </div>
                    <p className="body-semibold text-ink mt-1.5">{student.name}</p>
                    <p className="code-meta text-ink-secondary">
                      NIM {student.nim} — {student.programStudi}
                    </p>
                    <p className="code-meta text-navy mt-1.5">
                      Tahap: {student.currentStage}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Pelacak Luaran Publikasi Ilmiah (Scopus/WoS) */}
          <section className="min-w-0 rounded-lg border border-border bg-surface overflow-hidden">
            <div className="px-[var(--panel-inset)] py-4 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-navy stroke-[1.5]" />
                <h2 className="headline-sm text-ink">Luaran Publikasi Scopus/WoS</h2>
              </div>
              <button
                type="button"
                onClick={() => setPubModalOpen(true)}
                className="label-md text-navy hover:underline cursor-pointer"
              >
                Tambah
              </button>
            </div>
            <div className="divide-y divide-border">
              {activeStudent.publications.map((pub) => (
                <div key={pub.id} className="p-4 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="label-sm px-2 py-0.5 rounded-full bg-info-soft text-info border border-info-border">
                      {pub.indexType}
                    </span>
                    <span className="code-meta text-ink-secondary">
                      {pub.status} ({pub.year})
                    </span>
                  </div>
                  <p className="body-semibold text-ink">{pub.title}</p>
                  <p className="code-meta text-ink-secondary">{pub.journal}</p>
                </div>
              ))}
            </div>
          </section>
        </aside>

        {/* Doctoral Progress & Log Book (8 cols) */}
        <div className="lg:col-span-8 space-y-6">
          <section className="min-w-0 rounded-lg border border-border bg-surface p-[var(--panel-inset)]">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-border">
              <div className="space-y-1">
                <span className="label-md text-ink-secondary">
                  {activeStudent.lecturerRole} — Mitra: {activeStudent.partnerName}
                </span>
                <h2 className="headline-sm text-ink">{activeStudent.dissertationTitle}</h2>
                <p className="code-meta text-navy">
                  {activeStudent.externalExaminer}
                </p>
              </div>
              {nextStage && (
                <button
                  type="button"
                  onClick={() => setStageModalOpen(true)}
                  className="btn-secondary shrink-0"
                >
                  <CheckCircle2 className="w-4 h-4 stroke-[1.5]" />
                  Sahkan ke {nextStage}
                </button>
              )}
            </div>

            <div className="pt-5">
              <span className="label-md text-ink-secondary">
                Tahapan Sidang Doktoral Bertingkat
              </span>
              <ol className="mt-4 grid grid-cols-1 sm:grid-cols-5 gap-3">
                {DOCTORAL_STAGES.map((stage, index) => {
                  const isDone = index < currentStageIndex;
                  const isCurrent = index === currentStageIndex;
                  return (
                    <li
                      key={stage}
                      className="flex sm:flex-col items-center sm:items-start gap-2.5"
                    >
                      <div
                        className={`w-7 h-7 rounded-full flex items-center justify-center label-md border shrink-0 ${
                          isDone
                            ? 'bg-success-soft border-success-border text-success'
                            : isCurrent
                              ? 'bg-navy border-navy text-on-accent'
                              : 'bg-surface-subtle border-border-strong text-ink-muted'
                        }`}
                      >
                        {isDone ? <Check className="w-4 h-4 stroke-[2]" /> : index + 1}
                      </div>
                      <span
                        className={`code-meta ${
                          isCurrent
                            ? 'font-semibold text-navy'
                            : isDone
                              ? 'text-ink'
                              : 'text-ink-muted'
                        }`}
                      >
                        {stage}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>
          </section>

          {/* Research Log Book Table */}
          <section className="min-w-0 rounded-lg border border-border bg-surface overflow-hidden">
            <div className="px-[var(--panel-inset)] py-5 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookMarked className="w-5 h-5 text-navy stroke-[1.5]" />
                <h2 className="headline-sm text-ink">Log Book Riset Doktoral</h2>
              </div>
              <span className="code-meta text-ink-secondary">
                {activeStudent.logBooks.length} catatan riset
              </span>
            </div>

            {activeStudent.logBooks.length === 0 ? (
              <EmptyState message="Belum ada entri log book riset untuk kandidat ini." />
            ) : (
              <div className="divide-y divide-border">
                {activeStudent.logBooks.map((log, idx) => (
                  <div
                    key={log.id}
                    className={`p-6 space-y-2 ${idx % 2 === 1 ? 'bg-canvas' : 'bg-surface'}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="code-meta text-ink-secondary">
                          {formatDateId(log.date)}
                        </span>
                        <h3 className="body-semibold text-ink mt-0.5">{log.topic}</h3>
                      </div>
                      <StatusBadge status={log.status} />
                    </div>
                    <p className="body-base text-ink">{log.progressSummary}</p>
                    {log.publicationNote && (
                      <p className="code-meta text-navy">
                        Target Publikasi: {log.publicationNote}
                      </p>
                    )}
                    {log.promoterNote && (
                      <p className="code-meta text-ink-secondary pt-1">
                        Catatan Promotor: {log.promoterNote}
                      </p>
                    )}
                    <div className="pt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setReviewingLog(log);
                          setReviewDecision(
                            log.status === 'Perlu Revisi' ? 'Perlu Revisi' : 'Disetujui',
                          );
                          setReviewNote(log.promoterNote ?? '');
                        }}
                        className="btn-secondary"
                      >
                        Verifikasi Log Book
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Add Log Note Modal */}
      <Modal
        open={logModalOpen}
        onClose={() => setLogModalOpen(false)}
        title="Tambah Catatan Log Book Riset S3"
      >
        <form onSubmit={handleAddLog} className="space-y-4">
          <div>
            <label htmlFor="s3-log-topic" className="block label-md text-ink mb-1.5">
              Topik Eksperimen / Pertemuan Bimbingan
            </label>
            <input
              id="s3-log-topic"
              type="text"
              value={logTopic}
              onChange={(e) => setLogTopic(e.target.value)}
              placeholder="Contoh: Evaluasi ablasi arsitektur pada dataset uji"
              className="input-field"
              required
            />
          </div>
          <div>
            <label htmlFor="s3-log-sum" className="block label-md text-ink mb-1.5">
              Ringkasan Hasil &amp; Arahan Riset
            </label>
            <textarea
              id="s3-log-sum"
              rows={4}
              value={logSummary}
              onChange={(e) => setLogSummary(e.target.value)}
              placeholder="Uraikan hasil diskusi, target publikasi Q1/Q2, serta rencana eksperimen berikutnya."
              className="textarea-field"
              required
            />
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t border-border">
            <button
              type="button"
              onClick={() => setLogModalOpen(false)}
              className="btn-secondary"
            >
              Batal
            </button>
            <button type="submit" className="btn-primary">
              Simpan Log Book
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Publication Modal */}
      <Modal
        open={pubModalOpen}
        onClose={() => setPubModalOpen(false)}
        title="Tambah Luaran Publikasi Ilmiah S3"
      >
        <form onSubmit={handleAddPub} className="space-y-4">
          <div>
            <label htmlFor="pub-title" className="block label-md text-ink mb-1.5">
              Judul Artikel Ilmiah
            </label>
            <input
              id="pub-title"
              type="text"
              value={pubTitle}
              onChange={(e) => setPubTitle(e.target.value)}
              className="input-field"
              required
            />
          </div>
          <div>
            <label htmlFor="pub-journal" className="block label-md text-ink mb-1.5">
              Nama Jurnal / Prosiding
            </label>
            <input
              id="pub-journal"
              type="text"
              value={pubJournal}
              onChange={(e) => setPubJournal(e.target.value)}
              className="input-field"
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="pub-index" className="block label-md text-ink mb-1.5">
                Indeksasi
              </label>
              <select
                id="pub-index"
                value={pubIndex}
                onChange={(e) =>
                  setPubIndex(e.target.value as DoctoralPublication['indexType'])
                }
                className="input-field"
              >
                <option value="Scopus Q1">Scopus Q1</option>
                <option value="Scopus Q2">Scopus Q2</option>
                <option value="WoS">WoS</option>
              </select>
            </div>
            <div>
              <label htmlFor="pub-status" className="block label-md text-ink mb-1.5">
                Status Publikasi
              </label>
              <select
                id="pub-status"
                value={pubStatus}
                onChange={(e) =>
                  setPubStatus(e.target.value as DoctoralPublication['status'])
                }
                className="input-field"
              >
                <option value="Under Review">Under Review</option>
                <option value="Accepted">Accepted</option>
                <option value="Published">Published</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t border-border">
            <button
              type="button"
              onClick={() => setPubModalOpen(false)}
              className="btn-secondary"
            >
              Batal
            </button>
            <button type="submit" className="btn-primary">
              Simpan Publikasi
            </button>
          </div>
        </form>
      </Modal>

      {/* Review Log Modal */}
      <Modal
        open={Boolean(reviewingLog)}
        onClose={() => setReviewingLog(null)}
        title="Verifikasi Log Book Riset"
      >
        {reviewingLog && (
          <form onSubmit={handleSubmitReviewLog} className="space-y-4">
            <div className="pb-3 border-b border-border">
              <p className="code-meta text-ink-secondary">{formatDateId(reviewingLog.date)}</p>
              <h3 className="headline-sm text-ink mt-1">{reviewingLog.topic}</h3>
              <p className="body-base text-ink-secondary mt-1">{reviewingLog.progressSummary}</p>
            </div>
            <div>
              <label htmlFor="s3-rev-status" className="block label-md text-ink mb-1.5">
                Status Verifikasi Log
              </label>
              <select
                id="s3-rev-status"
                value={reviewDecision}
                onChange={(e) =>
                  setReviewDecision(e.target.value as 'Disetujui' | 'Perlu Revisi')
                }
                className="input-field"
              >
                <option value="Disetujui">Disetujui</option>
                <option value="Perlu Revisi">Perlu Revisi</option>
              </select>
            </div>
            <div>
              <label htmlFor="s3-rev-note" className="block label-md text-ink mb-1.5">
                Catatan Promotor / Ko-Promotor
              </label>
              <textarea
                id="s3-rev-note"
                rows={3}
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder="Berikan arahan metodologi atau persetujuan kelanjutan eksperimen."
                className="textarea-field"
                required
              />
            </div>
            <div className="flex justify-end gap-3 pt-4 border-t border-border">
              <button
                type="button"
                onClick={() => setReviewingLog(null)}
                className="btn-secondary"
              >
                Batal
              </button>
              <button type="submit" className="btn-primary">
                Simpan Verifikasi
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Advance Doctoral Stage Modal */}
      <Modal
        open={stageModalOpen}
        onClose={() => setStageModalOpen(false)}
        title={`Pengesahan Tahap Menuju ${nextStage ?? ''}`}
      >
        <form onSubmit={handleAdvanceStage} className="space-y-4">
          <p className="body-base text-ink">
            Sahkan penyelesaian tahap <strong>{activeStudent.currentStage}</strong> untuk{' '}
            <strong>{activeStudent.name}</strong> dan lanjutkan ke tahap{' '}
            <strong>{nextStage}</strong>.
          </p>
          <div>
            <label htmlFor="s3-stage-note" className="block label-md text-ink mb-1.5">
              Berita Acara Kelayakan Tahap
            </label>
            <textarea
              id="s3-stage-note"
              rows={3}
              value={stageNote}
              onChange={(e) => setStageNote(e.target.value)}
              placeholder="Contoh: Seluruh luaran publikasi dan naskah tahap saat ini telah memenuhi syarat."
              className="textarea-field"
            />
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t border-border">
            <button
              type="button"
              onClick={() => setStageModalOpen(false)}
              className="btn-secondary"
            >
              Batal
            </button>
            <button type="submit" className="btn-primary">
              Sahkan Tahap
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
