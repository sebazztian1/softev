import React, { useMemo, useState } from 'react';
import { AdminProposal, getLecturer } from '../../types/adminPortal';
import { DekanEmpty, DekanError, DekanPanel } from './DekanPageParts';
import { loadDekanProposals, PERIODS, PROGRAMS } from './dekanData';

function downloadProposal(proposal: AdminProposal): void {
  const blob = new Blob(
    [`Proposal Tugas Akhir\n${proposal.studentName}\n${proposal.nrp}\n${proposal.title}`],
    { type: 'application/pdf' },
  );
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${proposal.nrp}_Proposal.pdf`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export const DekanProposalPage: React.FC = () => {
  const [proposals] = useState<AdminProposal[]>(loadDekanProposals);
  const [program, setProgram] = useState('');
  const [period, setPeriod] = useState('');
  const [appliedFilter, setAppliedFilter] = useState<{ program: string; period: string } | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [error, setError] = useState(() =>
    new URLSearchParams(window.location.search).get('simulate') === 'load:daftar-proposal'
      ? 'E-NET-003 — Daftar proposal gagal dimuat. Periksa koneksi, lalu coba lagi.'
      : '',
  );
  const [downloadError, setDownloadError] = useState('');
  const filtered = useMemo(
    () => appliedFilter
      ? proposals.filter((proposal) =>
          proposal.program === appliedFilter.program && proposal.period === appliedFilter.period,
        )
      : [],
    [appliedFilter, proposals],
  );
  const rows = filtered.slice((page - 1) * pageSize, page * pageSize);
  const firstItem = filtered.length === 0 ? 0 : (page - 1) * pageSize + 1;
  const lastItem = Math.min(page * pageSize, filtered.length);
  const selectedPeriod = PERIODS.find((item) => item.code === appliedFilter?.period)?.label;

  const showResults = () => {
    if (!program || !period) return;
    setPage(1);
    setDownloadError('');
    setAppliedFilter({ program, period });
  };

  return (
    <div className="space-y-6">
      <h1 className="headline-lg text-ink">Daftar Proposal TA/Tesis</h1>
      <DekanPanel title={appliedFilter ? `${appliedFilter.program} · ${selectedPeriod}` : 'Daftar Proposal'}>
        <div className="grid items-end gap-4 border-b border-border px-[var(--panel-inset)] py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
          <div>
            <label htmlFor="dekan-proposal-program" className="mb-1.5 block label-md">Program Studi</label>
            <select id="dekan-proposal-program" className="input-field" value={program} onChange={(event) => setProgram(event.target.value)}>
              <option value="">Pilih Program Studi</option>
              {PROGRAMS.map((item) => <option key={item.code} value={item.name}>{item.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="dekan-proposal-period" className="mb-1.5 block label-md">Periode</label>
            <select id="dekan-proposal-period" className="input-field" value={period} onChange={(event) => setPeriod(event.target.value)}>
              <option value="">Pilih Periode</option>
              {PERIODS.map((item) => <option key={item.code} value={item.code}>{item.label}</option>)}
            </select>
          </div>
          <button type="button" className="btn-primary" disabled={!program || !period} onClick={showResults}>Tampilkan</button>
        </div>
        {error ? (
          <DekanError message={error} onRetry={() => setError('')} />
        ) : !appliedFilter ? (
          <DekanEmpty message="Pilih program studi dan periode untuk menampilkan daftar proposal." />
        ) : filtered.length === 0 ? (
          <DekanEmpty message="Tidak ada proposal yang sesuai dengan program studi dan periode yang dipilih." />
        ) : (
          <>
            <div className="max-w-full overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="bg-surface-subtle">
                    {['Mahasiswa', 'IPK', 'Proposal', 'Pembimbing', 'Berkas'].map((heading) => (
                      <th key={heading} scope="col" className="px-4 py-3 label-md text-ink-secondary">{heading}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((proposal) => {
                    return (
                      <tr key={proposal.id} className="align-top hover:bg-surface-subtle">
                        <th scope="row" className="min-w-44 px-4 py-3 text-left">
                          <span className="block body-semibold">{proposal.studentName}</span>
                          <span className="code-meta text-ink-secondary">{proposal.nrp}</span>
                        </th>
                        <td className="px-4 py-3 code-meta">{proposal.ipk.toFixed(2)}</td>
                        <td className="min-w-60 px-4 py-3">
                          <p className="body-medium">{proposal.title}</p>
                          <p className="mt-1 text-xs text-ink-secondary">{PERIODS.find((item) => item.code === proposal.period)?.label} · {proposal.type}</p>
                        </td>
                        <td className="min-w-52 px-4 py-3 body-base">
                          <p>{getLecturer(proposal.advisorId)?.name ?? '—'}</p>
                          <p className="mt-1 text-xs text-ink-secondary">Pendamping · {getLecturer(proposal.coAdvisorId)?.name ?? '—'}</p>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            className="body-semibold text-navy"
                            onClick={() => {
                              if (proposal.damaged) {
                                setDownloadError(`E-DL-002 — Berkas proposal ${proposal.nrp} rusak dan tidak dapat diunduh.`);
                                return;
                              }
                              setDownloadError('');
                              downloadProposal(proposal);
                            }}
                          >
                            Unduh
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {downloadError && <DekanError message={downloadError} onRetry={() => setDownloadError('')} />}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-[var(--panel-inset)] py-3">
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="dekan-page-size" className="label-sm text-ink-secondary">Jumlah entri</label>
                <select id="dekan-page-size" className="input-field h-9 w-20" value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }}>
                  {[10, 25, 50, 100].map((size) => <option key={size} value={size}>{size}</option>)}
                </select>
                <span className="code-meta text-ink-secondary">Menampilkan {firstItem} sampai {lastItem} dari {filtered.length} data</span>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" className="btn-secondary h-9 px-3" disabled={page === 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>Sebelumnya</button>
                <span className="code-meta text-ink-secondary">{page} / {Math.max(1, Math.ceil(filtered.length / pageSize))}</span>
                <button type="button" className="btn-secondary h-9 px-3" disabled={page >= Math.ceil(filtered.length / pageSize)} onClick={() => setPage((current) => Math.min(Math.ceil(filtered.length / pageSize), current + 1))}>Berikutnya</button>
              </div>
            </div>
          </>
        )}
      </DekanPanel>
    </div>
  );
};
