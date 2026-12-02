import React from 'react';
import { Calendar, QrCode } from 'lucide-react';
import { EmptyState } from '../../components/ui/EmptyState';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { usePortal } from '../../context/PortalContext';
import { DosenStructuralRole } from '../../types/portal';
import { formatDateId, formatDateTimeId } from '../../utils/format';

const STRUCTURAL_ROLE_OPTIONS: Array<{
  key: DosenStructuralRole;
  label: string;
  description: string;
}> = [
  {
    key: 'reviewer-proposal',
    label: 'Reviewer & Penguji Proposal',
    description: 'Menulis catatan review proposal, sidang, serta pengesahan revisi (TTD dosen atau QR opsional).',
  },
  {
    key: 'promotor-s3',
    label: 'Promotor & Ko-Promotor (S3)',
    description: 'Membimbing kandidat doktoral melalui log book riset dan sidang bertingkat.',
  },
  {
    key: 'koordinator-jadwal',
    label: 'Koordinator Sinkronisasi Jadwal',
    description: 'Memindai slot sidang bebas bentrok terhadap jadwal mengajar dan bimbingan.',
  },
];

export const DosenDashboard: React.FC = () => {
  const {
    currentUser,
    theses,
    doctoralStudents,
    lecturerSchedules,
    period,
    navigateWithContext,
    toggleDosenStructuralRole,
  } = usePortal();

  if (!currentUser) return null;

  const activeStructuralRoles = currentUser.structuralRoles ?? [];
  const supervised = theses.filter(
    (t) =>
      t.advisor1Id === currentUser.id ||
      t.advisor2Id === currentUser.id ||
      t.proposedAdvisor1Id === currentUser.id,
  );
  const pendingReview = supervised.filter(
    (t) => t.status === 'Menunggu Verifikasi' || t.status === 'Perlu Revisi',
  );
  const pendingRevisions = theses.filter(
    (t) =>
      t.stage === 'Revisi Proposal' &&
      t.status !== 'Diterima' &&
      (t.advisor1Id === currentUser.id ||
        t.advisor2Id === currentUser.id ||
        t.defenseSchedule?.examiner1Id === currentUser.id),
  );
  const assignedDefenses = theses.filter(
    (t) =>
      t.defenseSchedule &&
      (t.defenseSchedule.examiner1Id === currentUser.id ||
        t.defenseSchedule.examiner2Id === currentUser.id ||
        t.advisor1Id === currentUser.id ||
        t.advisor2Id === currentUser.id),
  );
  const ungradedDefenses = assignedDefenses.filter(
    (t) => t.stage === 'Sidang Proposal' && !t.defenseScore,
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="headline-lg text-ink">Dashboard Dosen</h1>
          <p className="body-base text-ink-secondary mt-1">
            {currentUser.name} · <span className="font-mono">NIDN {currentUser.identifier}</span> · {period.semesterLabel}
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigateWithContext('tulis-review', 'review-list')}
          className="btn-primary shrink-0"
        >
          Tulis Review Proposal
        </button>
      </div>

      {(pendingReview.length > 0 || ungradedDefenses.length > 0 || pendingRevisions.length > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 border-y border-border py-4">
          <dl aria-label="Tugas dosen" className="flex flex-wrap gap-x-8 gap-y-3">
            {[
              ['Proposal perlu review', pendingReview.length],
              ['Revisi siap disahkan', pendingRevisions.length],
              ['Sidang perlu nilai', ungradedDefenses.length],
            ].map(([label, value]) => (
              <div key={label} className="flex flex-col-reverse">
                <dt className="label-md text-ink-secondary">{label}</dt>
                <dd className="headline-lg tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          {pendingRevisions.length > 0 && (
            <button type="button" className="btn-secondary" onClick={() => navigateWithContext('tulis-review', 'qr-approval', pendingRevisions[0].id)}>
              <QrCode size={16} aria-hidden="true" /> Sahkan revisi
            </button>
          )}
        </div>
      )}

      <div className="grid min-w-0 items-stretch gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div className="contents">
          <section className="min-w-0 overflow-hidden rounded-lg border border-border bg-surface lg:col-span-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border px-[var(--panel-inset)] py-4">
              <h2 className="headline-md">Antrean review dan bimbingan</h2>
              <span className="label-md text-ink-secondary">{supervised.length} mahasiswa</span>
            </div>

            {supervised.length === 0 ? (
              <EmptyState message="Belum ada mahasiswa bimbingan yang ditetapkan pada periode ini." />
            ) : (
              <div className="max-w-full overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-surface-subtle border-b border-border">
                      <th className="py-2.5 px-4 label-md text-ink-secondary">Mahasiswa</th>
                      <th className="py-2.5 px-4 label-md text-ink-secondary">Judul &amp; Periode</th>
                      <th className="py-2.5 px-4 label-md text-ink-secondary">Status</th>
                      <th className="py-2.5 px-4 label-md text-ink-secondary text-right">
                        Pembaruan
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {supervised.slice(0, 5).map((item) => (
                      <tr key={item.id} className="align-top hover:bg-surface-subtle">
                        <td className="py-3 px-4 whitespace-nowrap">
                          <p className="body-semibold text-ink">{item.studentName}</p>
                          <p className="font-mono code-meta text-ink-secondary">{item.studentNim}</p>
                        </td>
                        <td className="py-3 px-4 max-w-sm">
                          <button
                            type="button"
                            onClick={() =>
                              navigateWithContext('tulis-review', 'review-list', item.id)
                            }
                            className="body-medium text-ink hover:text-navy text-left cursor-pointer"
                          >
                            {item.title}
                          </button>
                          <p className="code-meta text-ink-secondary mt-0.5">
                            {item.semester} — {item.stage}
                          </p>
                        </td>
                        <td className="py-4 px-4">
                          <StatusBadge status={item.status} />
                        </td>
                        <td className="py-3 px-4 code-meta text-ink-secondary text-right whitespace-nowrap">
                          {formatDateId(item.updatedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Jadwal Sidang Terkait */}
          <section className="min-w-0 rounded-lg border border-border bg-surface overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-[var(--panel-inset)] py-4">
              <div><h2 className="headline-sm text-ink">Jadwal sidang proposal</h2>
                <p className="mt-1 text-sm text-ink-secondary">{period.defenseWindow}</p>
              </div>
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => navigateWithContext('sidang-proposal', 'rekap-hasil')}
                  className="body-semibold text-navy hover:underline cursor-pointer"
                >
                  Rekap Hasil
                </button>
                <button
                  type="button"
                  onClick={() => navigateWithContext('sidang-proposal', 'input-hasil')}
                  className="body-semibold text-navy hover:underline cursor-pointer"
                >
                  Tulis Hasil Sidang
                </button>
              </div>
            </div>

            {assignedDefenses.length === 0 ? (
              <EmptyState
                icon={Calendar}
                message="Belum ada jadwal sidang proposal yang ditugaskan kepada Anda."
              />
            ) : (
              <div className="max-w-full overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-surface-subtle border-b border-border">
                      <th className="py-2.5 px-4 label-md text-ink-secondary">Mahasiswa</th>
                      <th className="py-2.5 px-4 label-md text-ink-secondary">Jadwal &amp; Ruang</th>
                      <th className="py-2.5 px-4 label-md text-ink-secondary">Status</th>
                      <th className="py-2.5 px-4 label-md text-ink-secondary text-right">
                        Nilai
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {assignedDefenses.slice(0, 5).map((item) => (
                      <tr key={item.id} className="align-top hover:bg-surface-subtle">
                        <td className="py-3 px-4 whitespace-nowrap">
                          <p className="body-semibold text-ink">{item.studentName}</p>
                          <p className="font-mono code-meta text-ink-secondary">{item.studentNim}</p>
                        </td>
                        <td className="py-4 px-4">
                          <p className="body-medium text-ink">
                            {formatDateId(item.defenseSchedule!.date)}, {item.defenseSchedule!.time}
                          </p>
                          <p className="code-meta text-ink-secondary">{item.defenseSchedule!.room}</p>
                        </td>
                        <td className="py-4 px-4">
                          <StatusBadge status={item.status} />
                        </td>
                        <td className="py-4 px-6 body-semibold text-navy text-right whitespace-nowrap">
                          {item.defenseScore
                            ? `${item.defenseScore.totalScore.toFixed(1)} (${item.defenseScore.grade})`
                            : 'Menunggu nilai'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        {/* Right 4 Columns */}
        <aside className="contents">
          {/* Dynamic Structural Roles Panel */}
          <section className="min-w-0 rounded-lg border border-border bg-surface px-[var(--panel-inset)] py-4">
            <div className="flex items-center gap-2 pb-4 border-b border-border">
              <h2 className="headline-sm text-ink">Peran dosen</h2>
            </div>

            <div className="divide-y divide-border mt-2">
              {STRUCTURAL_ROLE_OPTIONS.map((roleOpt) => {
                const enabled = activeStructuralRoles.includes(roleOpt.key);
                const isMandatory = roleOpt.key === 'reviewer-proposal';
                return (
                  <label
                    key={roleOpt.key}
                    className={`py-3 flex items-start justify-between gap-3 ${
                      isMandatory ? 'cursor-default' : 'cursor-pointer'
                    }`}
                  >
                    <div>
                      <p className="body-semibold text-ink">{roleOpt.label}</p>
                      <p className="code-meta text-ink-secondary mt-0.5">{roleOpt.description}</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={enabled}
                      disabled={isMandatory}
                      onChange={() => toggleDosenStructuralRole(roleOpt.key)}
                      className="mt-1 h-4 w-4 rounded border-border-strong accent-navy"
                    />
                  </label>
                );
              })}
            </div>
          </section>

          <section className="min-w-0 rounded-lg border border-border bg-surface px-[var(--panel-inset)] py-4 lg:col-span-2">
            <div className="flex items-center gap-2 pb-4 border-b border-border">
              <h2 className="headline-sm text-ink">Aktivitas akademik</h2>
            </div>

            <dl className="divide-y divide-border mt-2">
              <div className="py-3 flex items-center justify-between">
                <dt className="body-base text-ink-secondary">Mahasiswa Bimbingan S1/S2</dt>
                <dd className="body-semibold text-ink">{supervised.length} mahasiswa</dd>
              </div>
              {activeStructuralRoles.includes('promotor-s3') && (
                <div className="py-3 flex items-center justify-between">
                  <dt className="body-base text-ink-secondary">Kandidat Doktor (S3)</dt>
                  <dd className="body-semibold text-ink">
                    {doctoralStudents.length} kandidat
                  </dd>
                </div>
              )}
              {activeStructuralRoles.includes('koordinator-jadwal') && (
                <div className="py-3 flex items-center justify-between">
                  <dt className="body-base text-ink-secondary">Agenda Kalender Terjadwal</dt>
                  <dd className="body-semibold text-ink">
                    {lecturerSchedules.length} agenda
                  </dd>
                </div>
              )}
              <div className="py-3 flex items-center justify-between">
                <dt className="body-base text-ink-secondary">Batas Revisi Periode</dt>
                <dd className="code-meta text-ink">
                  {formatDateTimeId(period.revisionDeadline)}
                </dd>
              </div>
            </dl>
          </section>
        </aside>
      </div>
    </div>
  );
};
