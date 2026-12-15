import React, { useMemo, useState } from 'react';
import { Calendar, ClipboardEdit, Eye, QrCode, Search, Users } from 'lucide-react';
import { EmptyState } from '../../components/ui/EmptyState';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { usePortal } from '../../context/PortalContext';
import {
  formatDateId,
  formatDateTimeId,
  getLecturerName,
  submissionPdf,
} from '../../utils/format';
import {
  getDosenRoleLabel,
  isDosenPenguji,
  isThesisAdvisor,
  isThesisExaminer,
  isThesisProposalReviewer,
} from '../../utils/lecturerScope';
import {
  isApprovedStatus,
  isRejectedStatus,
  needsRevision,
  toProposalDisplayStatus,
} from '../../utils/revision';

export const DosenDashboard: React.FC = () => {
  const {
    currentUser,
    theses,
    lecturers,
    doctoralStudents,
    lecturerSchedules,
    period,
    navigateWithContext,
    openFilePreview,
  } = usePortal();

  const [adviseeQuery, setAdviseeQuery] = useState('');
  const [adviseeRoleFilter, setAdviseeRoleFilter] = useState<'all' | 'adv1' | 'adv2'>('all');

  const isPenguji = isDosenPenguji(currentUser);

  const supervised = useMemo(
    () =>
      !currentUser || isPenguji
        ? []
        : theses.filter((t) => isThesisAdvisor(t, currentUser.id)),
    [theses, currentUser, isPenguji],
  );

  const activelyAdvised = useMemo(
    () => supervised.filter((t) => !isRejectedStatus(t.status)),
    [supervised],
  );

  const adv1Count = useMemo(
    () =>
      activelyAdvised.filter(
        (t) =>
          t.advisor1Id === currentUser?.id ||
          (!t.advisor1Id && t.proposedAdvisor1Id === currentUser?.id),
      ).length,
    [activelyAdvised, currentUser],
  );
  const adv2Count = activelyAdvised.length - adv1Count;

  const filteredAdvisees = useMemo(() => {
    const q = adviseeQuery.trim().toLowerCase();
    return activelyAdvised.filter((item) => {
      const isMain =
        item.advisor1Id === currentUser?.id ||
        (!item.advisor1Id && item.proposedAdvisor1Id === currentUser?.id);
      if (adviseeRoleFilter === 'adv1' && !isMain) return false;
      if (adviseeRoleFilter === 'adv2' && isMain) return false;
      if (!q) return true;
      const activeTitle = (item.newTitle ?? item.title).toLowerCase();
      return (
        item.studentName.toLowerCase().includes(q) ||
        item.studentNim.toLowerCase().includes(q) ||
        activeTitle.includes(q) ||
        item.programStudi.toLowerCase().includes(q)
      );
    });
  }, [activelyAdvised, adviseeQuery, adviseeRoleFilter, currentUser]);

  if (!currentUser) return null;

  const roleLabel = getDosenRoleLabel(currentUser);
  const activeStructuralRoles = currentUser.structuralRoles ?? [];
  const pendingReview = supervised.filter(
    (t) => t.status === 'Menunggu Verifikasi' || needsRevision(t.status),
  );
  const pendingRevisions = isPenguji
    ? []
    : theses.filter(
        (t) =>
          (t.stage === 'Revisi Proposal' || Boolean(t.revisionQrToken)) &&
          !isApprovedStatus(t.status) &&
          isThesisAdvisor(t, currentUser.id),
      );
  const assignedDefenses = isPenguji
    ? theses.filter((t) => Boolean(t.defenseSchedule) && isThesisExaminer(t, currentUser.id))
    : [];
  const pendingDefenseResults = assignedDefenses.filter(
    (t) => t.stage === 'Sidang Proposal',
  );
  const assignedReviewProposals = isPenguji
    ? theses.filter((t) => isThesisProposalReviewer(t, currentUser.id))
    : [];
  const pendingProposalReviews = assignedReviewProposals.filter(
    (t) =>
      !t.evaluations.some(
        (ev) => ev.evaluatorId === currentUser.id && ev.stage !== 'Revisi Proposal',
      ),
  );
  const sortedReviewProposals = [...assignedReviewProposals].sort((a, b) => {
    const aDone = a.evaluations.some(
      (ev) => ev.evaluatorId === currentUser.id && ev.stage !== 'Revisi Proposal',
    );
    const bDone = b.evaluations.some(
      (ev) => ev.evaluatorId === currentUser.id && ev.stage !== 'Revisi Proposal',
    );
    if (aDone !== bDone) return aDone ? 1 : -1;
    return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
  });
  const myDoctoralStudents = isPenguji
    ? []
    : doctoralStudents.filter((s) => !s.promoterId || s.promoterId === currentUser.id);
  const mySchedules = lecturerSchedules.filter(
    (s) => !s.lecturerId || s.lecturerId === currentUser.id,
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="headline-lg text-ink">Dashboard {roleLabel}</h1>
          <p className="body-base text-ink-secondary mt-1">
            {currentUser.name} · <span className="font-mono">NIDN {currentUser.identifier}</span> · {period.semesterLabel}
          </p>
        </div>
        {isPenguji ? (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigateWithContext('review-proposal-penguji', 'assigned-proposals')}
              className="btn-secondary"
            >
              Review Proposal
            </button>
            <button
              type="button"
              onClick={() => navigateWithContext('sidang-proposal', 'input-hasil')}
              className="btn-primary"
            >
              Tulis Hasil Sidang
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => navigateWithContext('tulis-review', 'review-list')}
            className="btn-primary shrink-0"
          >
            Tulis Review Proposal
          </button>
        )}
      </div>

      {(isPenguji
        ? pendingProposalReviews.length > 0 ||
          assignedReviewProposals.length > 0 ||
          pendingDefenseResults.length > 0 ||
          assignedDefenses.length > 0
        : pendingReview.length > 0 || pendingRevisions.length > 0 || supervised.length > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 border-y border-border py-4">
          <dl aria-label="Tugas dosen" className="flex flex-wrap gap-x-8 gap-y-3">
            {(isPenguji
              ? [
                  ['Proposal belum direview', pendingProposalReviews.length],
                  ['Proposal ditugaskan Kaprodi', assignedReviewProposals.length],
                  ['Sidang perlu hasil', pendingDefenseResults.length],
                  ['Total sidang ditugaskan', assignedDefenses.length],
                ]
              : [
                  ['Proposal perlu review', pendingReview.length],
                  ['Revisi siap disahkan', pendingRevisions.length],
                  ['Sedang dibimbing', activelyAdvised.length],
                ]
            ).map(([label, value]) => (
              <div key={label} className="flex flex-col-reverse">
                <dt className="label-md text-ink-secondary">{label}</dt>
                <dd className="headline-lg tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          {!isPenguji && pendingRevisions.length > 0 && (
            <button type="button" className="btn-secondary" onClick={() => navigateWithContext('tulis-review', 'qr-approval', pendingRevisions[0].id)}>
              <QrCode size={16} aria-hidden="true" /> Sahkan revisi
            </button>
          )}
        </div>
      )}

      <div className="grid min-w-0 items-stretch gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div className="contents">
          {!isPenguji && (
            <>
              <section
                aria-labelledby="heading-semua-bimbingan"
                className="min-w-0 overflow-hidden rounded-lg border border-border bg-surface lg:col-span-2"
              >
                <div className="flex flex-col gap-3 border-b border-border px-[var(--panel-inset)] py-4 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Users className="w-4 h-4 text-navy stroke-[1.75]" aria-hidden="true" />
                      <h2 id="heading-semua-bimbingan" className="headline-md text-ink">
                        Mahasiswa yang Sedang Dibimbing
                      </h2>
                    </div>
                    <p className="code-meta text-ink-secondary mt-1">
                      {activelyAdvised.length} mahasiswa aktif ({adv1Count} Pembimbing 1 ·{' '}
                      {adv2Count} Pembimbing 2)
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center">
                    <div className="relative">
                      <label htmlFor="advisee-search" className="sr-only">
                        Cari mahasiswa bimbingan
                      </label>
                      <Search
                        aria-hidden="true"
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-muted"
                      />
                      <input
                        id="advisee-search"
                        type="search"
                        value={adviseeQuery}
                        onChange={(e) => setAdviseeQuery(e.target.value)}
                        placeholder="Cari nama, NRP, atau judul..."
                        className="input-field pl-9 sm:w-64"
                      />
                    </div>
                    <div>
                      <label htmlFor="advisee-role-filter" className="sr-only">
                        Filter peran pembimbing
                      </label>
                      <select
                        id="advisee-role-filter"
                        value={adviseeRoleFilter}
                        onChange={(e) =>
                          setAdviseeRoleFilter(e.target.value as 'all' | 'adv1' | 'adv2')
                        }
                        className="input-field sm:w-44"
                      >
                        <option value="all">Semua Peran ({activelyAdvised.length})</option>
                        <option value="adv1">Pembimbing 1 ({adv1Count})</option>
                        <option value="adv2">Pembimbing 2 ({adv2Count})</option>
                      </select>
                    </div>
                  </div>
                </div>

                {filteredAdvisees.length === 0 ? (
                  <EmptyState
                    icon={Users}
                    message={
                      activelyAdvised.length === 0
                        ? 'Belum ada mahasiswa yang sedang dibimbing saat ini.'
                        : 'Tidak ada mahasiswa bimbingan yang cocok dengan pencarian atau filter peran.'
                    }
                  />
                ) : (
                  <div className="max-w-full overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-surface-subtle border-b border-border">
                          <th className="py-2.5 px-4 label-md text-ink-secondary">Mahasiswa</th>
                          <th className="py-2.5 px-4 label-md text-ink-secondary">
                            Peran &amp; Pendamping
                          </th>
                          <th className="py-2.5 px-4 label-md text-ink-secondary">
                            Judul &amp; Periode
                          </th>
                          <th className="py-2.5 px-4 label-md text-ink-secondary">
                            Tahap &amp; Status
                          </th>
                          <th className="py-2.5 px-4 label-md text-ink-secondary text-right">
                            Aksi
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {filteredAdvisees.map((item, idx) => {
                          const isMain =
                            item.advisor1Id === currentUser.id ||
                            (!item.advisor1Id && item.proposedAdvisor1Id === currentUser.id);
                          const partnerId = isMain
                            ? item.advisor2Id || item.proposedAdvisor2Id
                            : item.advisor1Id || item.proposedAdvisor1Id;
                          const partnerName = partnerId
                            ? getLecturerName(lecturers, partnerId)
                            : 'Tanpa co-pembimbing';
                          const latestFile = item.submissions[0];

                          return (
                            <tr
                              key={item.id}
                              className={`align-top ${idx % 2 === 1 ? 'bg-canvas' : 'bg-surface'} hover:bg-surface-subtle`}
                            >
                              <td className="py-3 px-4 whitespace-nowrap">
                                <p className="body-semibold text-ink">{item.studentName}</p>
                                <p className="font-mono code-meta text-ink-secondary">
                                  {item.studentNim} · IPK {item.ipk.toFixed(2)}
                                </p>
                                <p className="code-meta text-ink-muted mt-0.5">
                                  {item.programStudi}
                                </p>
                              </td>
                              <td className="py-3 px-4">
                                <span className="inline-flex items-center rounded-md border border-border-strong bg-canvas px-2 py-0.5 label-sm text-ink">
                                  {isMain ? 'Pembimbing 1' : 'Pembimbing 2'}
                                </span>
                                <p className="code-meta text-ink-secondary mt-1">
                                  {isMain ? 'Pendamping' : 'Pembimbing 1'}: {partnerName}
                                </p>
                              </td>
                              <td className="py-3 px-4 max-w-md">
                                <p className="body-medium text-ink">
                                  {item.newTitle ?? item.title}
                                </p>
                                <p className="code-meta text-ink-secondary mt-0.5">
                                  {item.semester} · {item.submissionType} · {item.field}
                                </p>
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                <p className="code-meta text-ink-secondary mb-1">{item.stage}</p>
                                <StatusBadge status={toProposalDisplayStatus(item.status)} />
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex flex-wrap items-center justify-end gap-2">
                                  {latestFile && (
                                    <button
                                      type="button"
                                      onClick={() => openFilePreview(submissionPdf(item, latestFile))}
                                      className="inline-flex items-center gap-1 rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 label-sm text-ink hover:bg-surface-subtle cursor-pointer"
                                    >
                                      <Eye className="w-3.5 h-3.5 stroke-[1.5]" aria-hidden="true" />
                                      PDF
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      navigateWithContext('tulis-review', 'review-list', item.id)
                                    }
                                    className="inline-flex items-center rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 label-sm text-navy hover:bg-surface-subtle cursor-pointer"
                                  >
                                    Review
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      navigateWithContext('sidang-proposal', 'input-hasil', item.id)
                                    }
                                    className="inline-flex items-center rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 label-sm text-ink hover:bg-surface-subtle cursor-pointer"
                                  >
                                    Hasil Sidang
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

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
            </>
          )}

          {isPenguji && (
            <section
              aria-labelledby="heading-proposal-kaprodi"
              className="min-w-0 overflow-hidden rounded-lg border border-border bg-surface lg:col-span-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-[var(--panel-inset)] py-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <ClipboardEdit
                      className="w-4 h-4 text-navy stroke-[1.75]"
                      aria-hidden="true"
                    />
                    <h2 id="heading-proposal-kaprodi" className="headline-md text-ink">
                      Proposal Ditugaskan oleh Kaprodi
                    </h2>
                  </div>
                  <p className="code-meta text-ink-secondary mt-1">
                    {assignedReviewProposals.length} proposal ({pendingProposalReviews.length} belum
                    direview)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigateWithContext('review-proposal-penguji', 'assigned-proposals')}
                  className="body-semibold text-navy hover:underline cursor-pointer"
                >
                  Lihat Semua Review
                </button>
              </div>

              {sortedReviewProposals.length === 0 ? (
                <EmptyState
                  icon={ClipboardEdit}
                  message="Belum ada proposal yang ditugaskan oleh Kaprodi kepada Anda."
                />
              ) : (
                <div className="max-w-full overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-surface-subtle border-b border-border">
                        <th className="py-2.5 px-4 label-md text-ink-secondary">Mahasiswa</th>
                        <th className="py-2.5 px-4 label-md text-ink-secondary">
                          Proposal &amp; Tahap
                        </th>
                        <th className="py-2.5 px-4 label-md text-ink-secondary">
                          Penilaian Saya
                        </th>
                        <th className="py-2.5 px-4 label-md text-ink-secondary text-right">
                          Aksi
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {sortedReviewProposals.slice(0, 5).map((item, idx) => {
                        const myReview = item.evaluations.find(
                          (ev) =>
                            ev.evaluatorId === currentUser.id && ev.stage !== 'Revisi Proposal',
                        );
                        const latestFile = item.submissions[0];

                        return (
                          <tr
                            key={item.id}
                            className={`align-top ${idx % 2 === 1 ? 'bg-canvas' : 'bg-surface'} hover:bg-surface-subtle`}
                          >
                            <td className="py-3 px-4 whitespace-nowrap">
                              <p className="body-semibold text-ink">{item.studentName}</p>
                              <p className="font-mono code-meta text-ink-secondary">
                                {item.studentNim}
                              </p>
                            </td>
                            <td className="py-3 px-4 max-w-md">
                              <p className="body-medium text-ink">
                                {item.newTitle ?? item.title}
                              </p>
                              <p className="code-meta text-ink-secondary mt-0.5">
                                {item.semester} · {item.programStudi} · {item.stage}
                              </p>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              {myReview ? (
                                <StatusBadge status={toProposalDisplayStatus(myReview.status)} />
                              ) : (
                                <span className="inline-flex items-center rounded-full border border-border-strong bg-canvas px-2.5 py-0.5 label-sm text-ink-secondary">
                                  Belum Direview
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex flex-wrap items-center justify-end gap-2">
                                {latestFile && (
                                  <button
                                    type="button"
                                    onClick={() => openFilePreview(submissionPdf(item, latestFile))}
                                    className="inline-flex items-center gap-1 rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 label-sm text-ink hover:bg-surface-subtle cursor-pointer"
                                  >
                                    <Eye className="w-3.5 h-3.5 stroke-[1.5]" aria-hidden="true" />
                                    PDF
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    navigateWithContext(
                                      'review-proposal-penguji',
                                      'assigned-proposals',
                                      item.id,
                                    )
                                  }
                                  className="inline-flex items-center rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 label-sm text-navy hover:bg-surface-subtle cursor-pointer"
                                >
                                  {myReview ? 'Ubah Review' : 'Review & Nilai'}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {(() => {
            const defenseRows = isPenguji ? assignedDefenses : supervised;
            const sectionTitle = isPenguji
              ? 'Jadwal sidang proposal'
              : 'Input hasil sidang mahasiswa bimbingan';
            const emptyMsg = isPenguji
              ? 'Belum ada jadwal sidang proposal yang ditugaskan kepada Anda.'
              : 'Belum ada mahasiswa bimbingan untuk pengisian hasil sidang.';
            return (
              <section className="min-w-0 overflow-hidden rounded-lg border border-border bg-surface lg:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-[var(--panel-inset)] py-4">
                  <div>
                    <h2 className="headline-sm text-ink">{sectionTitle}</h2>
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

                {defenseRows.length === 0 ? (
                  <EmptyState icon={Calendar} message={emptyMsg} />
                ) : (
                  <div className="max-w-full overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-surface-subtle border-b border-border">
                          <th className="py-2.5 px-4 label-md text-ink-secondary">Mahasiswa</th>
                          <th className="py-2.5 px-4 label-md text-ink-secondary">Proposal</th>
                          <th className="py-2.5 px-4 label-md text-ink-secondary">Jadwal &amp; Ruang</th>
                          <th className="py-2.5 px-4 label-md text-ink-secondary">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {defenseRows.slice(0, 5).map((item) => (
                          <tr key={item.id} className="align-top hover:bg-surface-subtle">
                            <td className="py-3 px-4 whitespace-nowrap">
                              <p className="body-semibold text-ink">{item.studentName}</p>
                              <p className="font-mono code-meta text-ink-secondary">{item.studentNim}</p>
                            </td>
                            <td className="py-3 px-4 max-w-sm">
                              <button
                                type="button"
                                onClick={() =>
                                  navigateWithContext('sidang-proposal', 'input-hasil', item.id)
                                }
                                className="body-medium text-ink hover:text-navy text-left cursor-pointer"
                              >
                                {item.title}
                              </button>
                              <p className="code-meta text-ink-secondary mt-0.5">
                                {item.semester} · {item.programStudi}
                              </p>
                            </td>
                            <td className="py-4 px-4 whitespace-nowrap">
                              {item.defenseSchedule ? (
                                <>
                                  <p className="body-medium text-ink">
                                    {formatDateId(item.defenseSchedule.date)}, {item.defenseSchedule.time}
                                  </p>
                                  <p className="code-meta text-ink-secondary">{item.defenseSchedule.room}</p>
                                </>
                              ) : (
                                <p className="code-meta text-ink-secondary">Belum dijadwalkan</p>
                              )}
                            </td>
                            <td className="py-4 px-4">
                              <StatusBadge status={toProposalDisplayStatus(item.status)} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            );
          })()}
        </div>

        {/* Aktivitas Akademik */}
        <aside className="contents">
          <section className="min-w-0 rounded-lg border border-border bg-surface px-[var(--panel-inset)] py-4 lg:col-span-2">
            <div className="flex items-center gap-2 pb-4 border-b border-border">
              <h2 className="headline-sm text-ink">Aktivitas akademik</h2>
            </div>

            <dl className="divide-y divide-border mt-2">
              <div className="py-3 flex items-center justify-between">
                <dt className="body-base text-ink-secondary">
                  {isPenguji ? 'Proposal Sidang Diuji' : 'Mahasiswa Bimbingan S1/S2'}
                </dt>
                <dd className="body-semibold text-ink">
                  {isPenguji
                    ? `${assignedDefenses.length} proposal`
                    : `${activelyAdvised.length} aktif (${supervised.length} total)`}
                </dd>
              </div>
              {isPenguji && (
                <div className="py-3 flex items-center justify-between">
                  <dt className="body-base text-ink-secondary">Proposal Ditugaskan Kaprodi</dt>
                  <dd className="body-semibold text-ink">
                    {assignedReviewProposals.length} proposal ({pendingProposalReviews.length} belum direview)
                  </dd>
                </div>
              )}
              {!isPenguji && activeStructuralRoles.includes('promotor-s3') && (
                <div className="py-3 flex items-center justify-between">
                  <dt className="body-base text-ink-secondary">Kandidat Doktor (S3)</dt>
                  <dd className="body-semibold text-ink">
                    {myDoctoralStudents.length} kandidat
                  </dd>
                </div>
              )}
              {activeStructuralRoles.includes('koordinator-jadwal') && (
                <div className="py-3 flex items-center justify-between">
                  <dt className="body-base text-ink-secondary">Agenda Kalender Terjadwal</dt>
                  <dd className="body-semibold text-ink">
                    {mySchedules.length} agenda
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
