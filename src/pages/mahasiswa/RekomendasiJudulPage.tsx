import React, { useState } from 'react';
import { BookOpen } from 'lucide-react';
import { EmptyState } from '../../components/ui/EmptyState';
import { Modal } from '../../components/ui/Modal';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { usePortal } from '../../context/PortalContext';
import type { TopicRecommendation } from '../../types/portal';
import { formatAdvisorQuota, getAdvisorQuota } from '../../utils/studentSubmission';

export const RekomendasiJudulPage: React.FC = () => {
  const { topics, lecturers, theses, currentUser, period, maxQuotas, preselectedTopic, claimTopicForProposal } = usePortal();
  const [field, setField] = useState('');
  const [status, setStatus] = useState('Semua');
  const [detail, setDetail] = useState<TopicRecommendation | null>(null);
  const fields = [...new Set(topics.map((topic) => topic.field))];
  const filtered = topics.filter((topic) => (!field || topic.field === field) && (status === 'Semua' || topic.status === status));
  const closed = Date.now() >= Date.parse(period.proposalDeadline);
  const advisorQuotas = new Map(currentUser ? lecturers.map(lecturer => [
    lecturer.id, getAdvisorQuota(lecturer, theses, currentUser, period, maxQuotas),
  ]) : []);
  const detailQuota = detail && advisorQuotas.get(detail.lecturerId);

  const claimButton = (topic: TopicRecommendation, inDialog = false) => {
    const draft = preselectedTopic?.id === topic.id;
    const claimed = !draft && topic.reservedByNim === currentUser?.identifier;
    const advisorQuota = advisorQuotas.get(topic.lecturerId);
    const unavailable = !draft && (claimed || topic.status !== 'Tersedia' || topic.takenCount >= topic.quota || !advisorQuota || advisorQuota.full);
    let label = inDialog ? 'Ajukan Topik Ini' : 'Ajukan Topik';
    if (draft) label = 'Lanjutkan pengajuan';
    else if (claimed) label = 'Sudah diajukan';
    else if (topic.status === 'Reserved') label = 'Sudah Reserved';
    else if (advisorQuota?.full) label = `Kuota pembimbing ${formatAdvisorQuota(advisorQuota)}`;
    else if (!advisorQuota) label = 'Pembimbing tidak tersedia';
    return <button type="button" disabled={closed || unavailable} className={inDialog ? 'btn-primary' : 'btn-secondary'}
      onClick={() => { setDetail(null); claimTopicForProposal(topic); }}>{label}</button>;
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-5">
        <h1 className="headline-lg text-ink">Rekomendasi Judul</h1>
        {closed && <p className="body-base text-warning mt-1">Batas waktu pengajuan proposal telah berakhir.</p>}
      </div>
      <section className="student-panel">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-[var(--panel-inset)] border-b border-border">
          <div>
            <label htmlFor="rec-field" className="block label-md text-ink mb-1.5">Bidang Minat</label>
            <select id="rec-field" className="input-field" value={field || 'Semua'}
              onChange={(event) => setField(event.target.value === 'Semua' ? '' : event.target.value)}>
              <option value="Semua">Semua bidang</option>{fields.map((name) => <option key={name}>{name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="rec-status" className="block label-md text-ink mb-1.5">Status Kuota</label>
            <select id="rec-status" className="input-field" value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="Semua">Semua status</option><option>Tersedia</option><option>Reserved</option><option>Penuh</option>
            </select>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 px-[var(--panel-inset)] pt-5">
          <h2 className="headline-sm text-ink">Penawaran Topik Dosen</h2>
          <p className="code-meta text-ink-secondary" aria-live="polite">{filtered.length} topik</p>
        </div>
        {filtered.length === 0 ? <EmptyState icon={BookOpen} message="Tidak ada topik yang sesuai dengan filter." /> :
          <ul className="divide-y divide-border px-[var(--panel-inset)]">
            {filtered.map((topic) => <li key={topic.id} className="grid gap-3 py-5 lg:grid-cols-[1fr_auto] lg:items-center">
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={topic.status} />
                  <span className="code-meta text-ink-secondary">{topic.field}</span>
                </div>
                <h3 className="body-semibold break-words text-ink">{topic.title}</h3>
                <p className="body-base text-ink-secondary">{topic.lecturerName} · {Math.max(0, topic.quota - topic.takenCount)} dari {topic.quota} tempat tersisa</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className="btn-secondary" onClick={() => setDetail(topic)}>Lihat Detail</button>
                {claimButton(topic)}
              </div>
            </li>)}
          </ul>}
      </section>
      <Modal open={!!detail} onClose={() => setDetail(null)} title="Detail Rekomendasi Judul">
        {detail && <div className="space-y-4">
          <div className="flex items-center gap-3"><StatusBadge status={detail.status} />
            <span className="code-meta text-ink-secondary">{detail.field}</span></div>
          <h3 className="headline-sm text-ink">{detail.title}</h3>
          <p className="body-base text-ink">{detail.description}</p>
          <dl className="space-y-3 border-y border-border py-3">
            <div><dt className="label-md text-ink-secondary">Dosen pengusul</dt><dd>{detail.lecturerName}</dd></div>
            <div><dt className="label-md text-ink-secondary">Sisa kuota topik</dt><dd>{Math.max(0, detail.quota - detail.takenCount)} dari {detail.quota} tempat</dd></div>
            {detailQuota && <div><dt className="label-md text-ink-secondary">Kuota bimbingan dosen</dt><dd className="font-mono">{formatAdvisorQuota(detailQuota)}</dd></div>}
            {detail.status === 'Reserved' && detail.reservedByName && <div>
              <dt className="label-md text-ink-secondary">Direservasi oleh</dt><dd>{detail.reservedByName}</dd>
            </div>}
            <div><dt className="label-md text-ink-secondary">Prasyarat teknis</dt><dd>{detail.prerequisites}</dd></div>
          </dl>
          <div className="flex justify-end gap-3">
            <button type="button" className="btn-secondary" onClick={() => setDetail(null)}>Tutup</button>
            {claimButton(detail, true)}
          </div>
        </div>}
      </Modal>
    </div>
  );
};
