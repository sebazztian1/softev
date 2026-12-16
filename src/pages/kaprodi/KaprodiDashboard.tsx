import React from 'react';
import { EmptyState } from '../../components/ui/EmptyState';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { usePortal } from '../../context/PortalContext';
import { formatDateId } from '../../utils/format';
import { isThesisAdvisor, isThesisExaminer } from '../../utils/lecturerScope';
import { isRejectedStatus, needsRevision, toProposalDisplayStatus } from '../../utils/revision';
import { getAdvisorActiveCount, getAdvisorQuotaLimit } from '../../utils/studentSubmission';

export const KaprodiDashboard: React.FC = () => {
  const { currentUser, theses, lecturers, period, maxQuotas, navigateWithContext, setActiveTab } =
    usePortal();
  if (!currentUser) return null;

  const department =
    maxQuotas.find(
      (quota) =>
        currentUser.department === quota.department ||
        currentUser.department === `Ketua Program Studi ${quota.department}`,
    )?.department ?? currentUser.department;

  const awaitingPlotting = theses.filter((t) => t.proposalReviewers.length === 0);
  const readyForSchedule = theses.filter(
    (t) => t.proposalReviewers.length > 0 && !t.defenseSchedule && !isRejectedStatus(t.status),
  );
  const myPendingReviews = theses.filter(
    (t) =>
      isThesisAdvisor(t, currentUser.id) &&
      (t.status === 'Menunggu Verifikasi' || needsRevision(t.status)),
  );
  const myAssignedDefenses = theses.filter(
    (t) =>
      (isThesisAdvisor(t, currentUser.id) || isThesisExaminer(t, currentUser.id)) &&
      (Boolean(t.defenseSchedule) || t.stage !== 'Pengajuan Proposal'),
  );

  const stageCounts = [
    {
      label: 'Verifikasi Kaprodi / Plotting',
      count: theses.filter((t) => t.stage === 'Verifikasi Kaprodi').length,
    },
    {
      label: 'Sidang Proposal',
      count: theses.filter((t) => t.stage === 'Sidang Proposal').length,
    },
    {
      label: 'Revisi Proposal',
      count: theses.filter((t) => t.stage === 'Revisi Proposal').length,
    },
    {
      label: 'Pengesahan Akhir',
      count: theses.filter((t) => t.stage === 'Pengesahan Akhir').length,
    },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="headline-lg text-ink">Dashboard Kaprodi</h1>
          <p className="body-base text-ink-secondary mt-1">
            {currentUser.name} — {currentUser.department} — {period.semesterLabel}
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigateWithContext('plotting-reviewer', 'proposal')}
          className="btn-primary shrink-0"
        >
          Plotting Reviewer Proposal
        </button>
      </div>

      {(awaitingPlotting.length > 0 || readyForSchedule.length > 0 || myPendingReviews.length > 0 || myAssignedDefenses.length > 0) && (
        <dl aria-label="Antrean kaprodi dan dosen" className="flex flex-wrap gap-x-10 gap-y-3 border-y border-border py-4">
          <div className="flex flex-col-reverse"><dt className="label-md text-ink-secondary">Menunggu reviewer</dt><dd className="headline-lg tabular-nums">{awaitingPlotting.length}</dd></div>
          <div className="flex flex-col-reverse"><dt className="label-md text-ink-secondary">Siap dijadwalkan</dt><dd className="headline-lg tabular-nums">{readyForSchedule.length}</dd></div>
          <div className="flex flex-col-reverse">
            <dt className="label-md text-ink-secondary">
              <button type="button" onClick={() => setActiveTab('tulis-review')} className="hover:text-navy hover:underline cursor-pointer">
                Perlu review dosen
              </button>
            </dt>
            <dd className="headline-lg tabular-nums">{myPendingReviews.length}</dd>
          </div>
          <div className="flex flex-col-reverse">
            <dt className="label-md text-ink-secondary">
              <button type="button" onClick={() => setActiveTab('sidang-proposal')} className="hover:text-navy hover:underline cursor-pointer">
                Sidang ditugaskan
              </button>
            </dt>
            <dd className="headline-lg tabular-nums">{myAssignedDefenses.length}</dd>
          </div>
        </dl>
      )}

      <div className="grid min-w-0 items-stretch gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="contents">
          <section className="min-w-0 overflow-hidden rounded-lg border border-border bg-surface lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-[var(--panel-inset)] py-4">
              <h2 className="headline-md">Proposal menunggu reviewer</h2>
            </div>

            {awaitingPlotting.length === 0 ? (
              <EmptyState
                message="Seluruh proposal masuk telah memiliki tim reviewer yang ditetapkan."
              />
            ) : (
              <div className="max-w-full overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-surface-subtle border-b border-border">
                      <th className="py-2.5 px-4 label-md text-ink-secondary">Mahasiswa</th>
                      <th className="py-2.5 px-4 label-md text-ink-secondary">
                        Judul &amp; Tag
                      </th>
                      <th className="py-2.5 px-4 label-md text-ink-secondary">Status</th>
                      <th className="py-2.5 px-4 label-md text-ink-secondary text-right">
                        Tanggal
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {awaitingPlotting.map((item) => (
                      <tr key={item.id} className="align-top hover:bg-surface-subtle">
                        <td className="py-3 px-4 whitespace-nowrap">
                          <p className="body-semibold text-ink">{item.studentName}</p>
                          <p className="font-mono code-meta text-ink-secondary">{item.studentNim}</p>
                        </td>
                        <td className="py-3 px-4 max-w-md">
                          <button
                            type="button"
                            onClick={() =>
                              navigateWithContext('plotting-reviewer', 'proposal', item.id)
                            }
                            className="body-medium text-ink hover:text-navy text-left cursor-pointer"
                          >
                            {item.title}
                          </button>
                          <p className="mt-1 text-sm text-ink-secondary">
                            {item.tags.join(' · ')}
                          </p>
                        </td>
                        <td className="py-4 px-4">
                          <StatusBadge status={toProposalDisplayStatus(item.status)} />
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

          {/* Rekapitulasi Tahap Tugas Akhir */}
          <section className="min-w-0 rounded-lg border border-border bg-surface overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-[var(--panel-inset)] py-4">
              <h2 className="headline-sm text-ink">Rekapitulasi Tahap Tugas Akhir</h2>
              <button
                type="button"
                onClick={() => setActiveTab('laporan')}
                className="body-semibold text-navy hover:underline cursor-pointer"
              >
                Buka Laporan Kaprodi
              </button>
            </div>

            <div className="max-w-full overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-subtle border-b border-border">
                    <th className="py-2.5 px-4 label-md text-ink-secondary">Tahap Akademik</th>
                    <th className="py-2.5 px-4 label-md text-ink-secondary text-right">
                      Jumlah Mahasiswa
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {stageCounts.map((row) => (
                    <tr key={row.label} className="align-top hover:bg-surface-subtle">
                      <td className="py-3.5 px-6 body-medium text-ink">{row.label}</td>
                      <td className="py-3.5 px-6 body-semibold text-navy text-right">
                        {row.count} mahasiswa
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* Right 4 Columns */}
        <aside className="contents">
          {/* Read-only BAA Period Card (Master Periode removed from Kaprodi) */}
          <section className="min-w-0 rounded-lg border border-border bg-surface px-[var(--panel-inset)] py-4">
            <div className="flex items-center gap-2 pb-4 border-b border-border">
              <h2 className="headline-sm text-ink">Periode Aktif ({period.managedBy})</h2>
            </div>

            <dl className="divide-y divide-border mt-2">
              <div className="py-3">
                <dt className="label-md text-ink-secondary">Semester</dt>
                <dd className="body-medium text-ink mt-0.5">{period.semesterLabel}</dd>
              </div>
              <div className="py-3">
                <dt className="label-md text-ink-secondary">Batas Pengajuan Proposal</dt>
                <dd className="body-medium text-ink mt-0.5">
                  {formatDateId(period.proposalDeadline)}
                </dd>
              </div>
              <div className="py-3">
                <dt className="label-md text-ink-secondary">Periode Sidang Serentak</dt>
                <dd className="body-medium text-ink mt-0.5">{period.defenseWindow}</dd>
              </div>
            </dl>
          </section>

          <section className="min-w-0 rounded-lg border border-border bg-surface px-[var(--panel-inset)] py-4 lg:col-span-2">
            <div className="flex items-center justify-between pb-4 border-b border-border">
              <h2 className="headline-sm text-ink">Distribusi Beban Pembimbing</h2>
              <button
                type="button"
                onClick={() => setActiveTab('setting-maksimum')}
                className="label-md text-navy hover:underline cursor-pointer"
              >
                Atur Batas
              </button>
            </div>
            <div className="divide-y divide-border">
              {lecturers.map((lec) => {
                const activeCount = getAdvisorActiveCount(
                  lec.id, theses, department, period.semesterLabel,
                );
                const maxCount = getAdvisorQuotaLimit(
                  lec, department, period, maxQuotas,
                );
                return (
                  <div key={lec.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="body-medium text-ink truncate">{lec.name}</p>
                      <p className="code-meta text-ink-secondary truncate">{lec.expertise}</p>
                    </div>
                    <span className="body-semibold text-navy whitespace-nowrap">
                      {activeCount}/{maxCount}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
};
