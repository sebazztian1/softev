import React, { useMemo, useState } from 'react';
import { Download, FileCheck } from 'lucide-react';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { usePortal } from '../../context/PortalContext';
import { exportThesesToCsv, formatDateTimeId } from '../../utils/format';
import {
  isApprovedStatus,
  isMajorRevisionStatus,
  isMinorRevisionStatus,
  isRejectedStatus,
  toProposalDisplayStatus,
} from '../../utils/revision';

export const LaporanKaprodiPage: React.FC = () => {
  const { theses, lecturers, issueSkForThesis, showToast } = usePortal();
  const [tab, setTab] = useState<'bimbingan' | 'review' | 'upload'>('bimbingan');
  const [periodFilter, setPeriodFilter] = useState('Semua');

  const periods = useMemo(
    () => ['Semua', ...Array.from(new Set(theses.map((t) => t.semester)))],
    [theses],
  );

  const filteredTheses = useMemo(
    () => theses.filter((t) => periodFilter === 'Semua' || t.semester === periodFilter),
    [theses, periodFilter],
  );

  const advisingSummary = useMemo(
    () =>
      lecturers.map((lec) => {
        const asMain = filteredTheses.filter((t) => t.advisor1Id === lec.id).length;
        const asCo = filteredTheses.filter((t) => t.advisor2Id === lec.id).length;
        return {
          lecturer: lec,
          asMain,
          asCo,
          total: asMain + asCo,
        };
      }),
    [lecturers, filteredTheses],
  );

  const reviewRows = useMemo(
    () =>
      filteredTheses.flatMap((t) =>
        t.evaluations
          .filter((ev) => ev.evaluatorRole !== 'Kaprodi')
          .map((ev) => ({
            thesis: t,
            evaluation: ev,
          })),
      ),
    [filteredTheses],
  );

  const uploadStatsByPeriod = useMemo(() => {
    const distinctPeriods = Array.from(new Set(filteredTheses.map((t) => t.semester)));
    return distinctPeriods.map((sem) => {
      const subset = filteredTheses.filter((t) => t.semester === sem);
      return {
        semester: sem,
        totalProposal: subset.length,
        diterima: subset.filter((t) => isApprovedStatus(t.status)).length,
        diperbaiki: subset.filter((t) => isMinorRevisionStatus(t.status)).length,
        bersyarat: subset.filter((t) => isMajorRevisionStatus(t.status)).length,
        ditolak: subset.filter((t) => isRejectedStatus(t.status)).length,
        totalPdf: subset.reduce((acc, item) => acc + item.submissions.length, 0),
        totalSk: subset.filter((t) => Boolean(t.skIssued)).length,
      };
    });
  }, [filteredTheses]);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="headline-lg text-ink">Laporan Akademik Kaprodi</h1>
          <p className="body-base text-ink-secondary mt-1">
            Laporan akumulasi bimbingan dosen, catatan review proposal, serta statistik unggahan dan
            penerbitan SK
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            aria-label="Filter periode laporan"
            value={periodFilter}
            onChange={(e) => setPeriodFilter(e.target.value)}
            className="input-field w-48"
          >
            {periods.map((p) => (
              <option key={p} value={p}>
                {p === 'Semua' ? 'Semua Periode' : p}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => {
              exportThesesToCsv(filteredTheses, lecturers, 'laporan-kaprodi-istts');
              showToast('Laporan Kaprodi berhasil diekspor ke CSV');
            }}
            className="btn-secondary shrink-0"
          >
            <Download className="w-4 h-4 stroke-[1.5]" />
            Ekspor CSV
          </button>
        </div>
      </div>

      <section className="min-w-0 rounded-lg border border-border bg-surface overflow-hidden">
        <div className="flex items-stretch gap-5 overflow-x-auto border-b border-border px-[var(--panel-inset)]">
          <button
            type="button"
            onClick={() => setTab('bimbingan')}
            aria-pressed={tab === 'bimbingan'}
            className={`relative shrink-0 py-3.5 body-semibold cursor-pointer ${
              tab === 'bimbingan' ? 'text-navy' : 'text-ink-secondary hover:text-navy'
            }`}
          >
            Laporan Bimbingan
            {tab === 'bimbingan' && (
              <span className="absolute bottom-0 inset-x-0 h-0.5 bg-navy" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('review')}
            aria-pressed={tab === 'review'}
            className={`relative shrink-0 py-3.5 body-semibold cursor-pointer ${
              tab === 'review' ? 'text-navy' : 'text-ink-secondary hover:text-navy'
            }`}
          >
            Laporan Review
            {tab === 'review' && (
              <span className="absolute bottom-0 inset-x-0 h-0.5 bg-navy" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('upload')}
            aria-pressed={tab === 'upload'}
            className={`relative shrink-0 py-3.5 body-semibold cursor-pointer ${
              tab === 'upload' ? 'text-navy' : 'text-ink-secondary hover:text-navy'
            }`}
          >
            Laporan Upload &amp; SK
            {tab === 'upload' && (
              <span className="absolute bottom-0 inset-x-0 h-0.5 bg-navy" />
            )}
          </button>
        </div>

        {tab === 'bimbingan' && (
          <div className="max-w-full overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-subtle border-b border-border">
                  <th className="py-2.5 px-4 label-md text-ink-secondary">Nama Dosen</th>
                  <th className="py-2.5 px-4 label-md text-ink-secondary">NIDN</th>
                  <th className="py-2.5 px-4 label-md text-ink-secondary text-right">
                    Pembimbing Utama
                  </th>
                  <th className="py-2.5 px-4 label-md text-ink-secondary text-right">
                    Co-Pembimbing
                  </th>
                  <th className="py-2.5 px-4 label-md text-navy text-right">
                    Total Akumulasi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {advisingSummary.map((row, idx) => (
                  <tr
                    key={row.lecturer.id}
                    className={idx % 2 === 1 ? 'bg-canvas' : 'bg-surface'}
                  >
                    <td className="py-4 px-6 body-semibold text-ink">
                      {row.lecturer.name}
                    </td>
                    <td className="py-4 px-4 code-meta text-ink-secondary">{row.lecturer.nidn}</td>
                    <td className="py-4 px-4 body-medium text-ink text-right">
                      {row.asMain}
                    </td>
                    <td className="py-4 px-4 body-medium text-ink text-right">{row.asCo}</td>
                    <td className="py-4 px-6 body-semibold text-navy text-right">
                      {row.total} mahasiswa
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'review' && (
          <div className="max-w-full overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-subtle border-b border-border">
                  <th className="py-2.5 px-4 label-md text-ink-secondary">Mahasiswa</th>
                  <th className="py-2.5 px-4 label-md text-ink-secondary">Penilai</th>
                  <th className="py-2.5 px-4 label-md text-ink-secondary">Status</th>
                  <th className="py-2.5 px-4 label-md text-ink-secondary">Isi Review</th>
                  <th className="py-2.5 px-4 label-md text-ink-secondary text-right">
                    Tanggal
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {reviewRows.map(({ thesis, evaluation }, idx) => (
                  <tr
                    key={evaluation.id}
                    className={idx % 2 === 1 ? 'bg-canvas' : 'bg-surface'}
                  >
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="body-semibold text-ink">{thesis.studentName}</p>
                      <p className="code-meta text-ink-secondary">{thesis.semester}</p>
                    </td>
                    <td className="py-4 px-4 whitespace-nowrap">
                      <p className="body-medium text-ink">{evaluation.evaluatorName}</p>
                      <p className="code-meta text-ink-secondary">{evaluation.evaluatorRole}</p>
                    </td>
                    <td className="py-4 px-4">
                      <StatusBadge status={toProposalDisplayStatus(evaluation.status)} />
                    </td>
                    <td className="py-4 px-4 body-base text-ink max-w-md">
                      {evaluation.notes}
                    </td>
                    <td className="py-3 px-4 code-meta text-ink-secondary text-right whitespace-nowrap">
                      {formatDateTimeId(evaluation.evaluatedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'upload' && (
          <div className="space-y-6">
            <div className="max-w-full overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-subtle border-b border-border">
                    <th className="py-2.5 px-4 label-md text-ink-secondary">Periode</th>
                    <th className="py-2.5 px-4 label-md text-ink-secondary text-right">
                      Diunggah
                    </th>
                    <th className="py-2.5 px-4 label-md text-success text-right">
                      Approved
                    </th>
                    <th className="py-2.5 px-4 label-md text-warning text-right">
                      Minor Revision
                    </th>
                    <th className="py-2.5 px-4 label-md text-warning text-right">
                      Major Revision
                    </th>
                    <th className="py-2.5 px-4 label-md text-danger text-right">
                      Rejected
                    </th>
                    <th className="py-2.5 px-4 label-md text-ink-secondary text-right">
                      File PDF
                    </th>
                    <th className="py-2.5 px-4 label-md text-navy text-right">
                      SK Terbit
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {uploadStatsByPeriod.map((row, idx) => (
                    <tr
                      key={row.semester}
                      className={idx % 2 === 1 ? 'bg-canvas' : 'bg-surface'}
                    >
                      <td className="py-3.5 px-6 body-semibold text-ink">
                        {row.semester}
                      </td>
                      <td className="py-3.5 px-4 body-medium text-right">{row.totalProposal}</td>
                      <td className="py-3.5 px-4 body-medium text-right">{row.diterima}</td>
                      <td className="py-3.5 px-4 body-medium text-right">{row.diperbaiki}</td>
                      <td className="py-3.5 px-4 body-medium text-right">{row.bersyarat}</td>
                      <td className="py-3.5 px-4 body-medium text-right">{row.ditolak}</td>
                      <td className="py-3.5 px-4 body-medium text-right">{row.totalPdf}</td>
                      <td className="py-3.5 px-6 body-semibold text-navy text-right">
                        {row.totalSk}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="px-6 pb-6">
              <h3 className="headline-sm text-ink mb-3">
                Status Penerbitan SK per Mahasiswa
              </h3>
              <div className="rounded-lg border border-border overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-surface-subtle border-b border-border">
                      <th className="py-2.5 px-4 label-md text-ink-secondary">Mahasiswa</th>
                      <th className="py-2.5 px-4 label-md text-ink-secondary">Status</th>
                      <th className="py-2.5 px-4 label-md text-ink-secondary">Status SK</th>
                      <th className="py-2.5 px-4 label-md text-ink-secondary text-right">
                        Aksi
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredTheses.map((item, idx) => (
                      <tr key={item.id} className={idx % 2 === 1 ? 'bg-canvas' : 'bg-surface'}>
                        <td className="py-3 px-4">
                          <p className="body-semibold text-ink">{item.studentName}</p>
                          <p className="font-mono code-meta text-ink-secondary">{item.studentNim}</p>
                        </td>
                        <td className="py-3 px-4">
                          <StatusBadge status={toProposalDisplayStatus(item.status)} />
                        </td>
                        <td className="py-3 px-4 code-meta text-ink">
                          {item.skIssued ? 'SK Sudah Diterbitkan' : 'Belum Diterbitkan'}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {!item.skIssued && (
                            <button
                              type="button"
                              onClick={() => issueSkForThesis(item.id)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-3 py-1.5 label-md text-ink hover:bg-surface-subtle cursor-pointer"
                            >
                              <FileCheck className="w-3.5 h-3.5 stroke-[1.5]" />
                              Terbitkan SK
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
