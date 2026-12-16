import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, ChevronsUpDown, Download, Eye, Search } from 'lucide-react';
import { EmptyState } from '../../components/ui/EmptyState';
import { Modal } from '../../components/ui/Modal';
import { usePortal } from '../../context/PortalContext';
import { AVAILABLE_TAGS } from '../../data/seedData';
import { ArchiveEntry } from '../../types/portal';
import { downloadPdfPayload } from '../../utils/format';

interface CariProposalPageProps {
  pageTitle?: string;
}

const unknownProgram = 'Belum tercatat';
const sortableColumns = [
  { key: 'studentNim', label: 'NRP' },
  { key: 'studentName', label: 'Nama' },
  { key: 'title', label: 'Judul' },
  { key: 'advisor1Name', label: 'Pembimbing' },
  { key: 'advisor2Name', label: 'Co-Pembimbing' },
  { key: 'semester', label: 'Periode' },
] as const;
const archiveCollator = new Intl.Collator('id-ID', { numeric: true, sensitivity: 'base' });
type ArchiveSortKey = (typeof sortableColumns)[number]['key'];
type ArchiveSort = { key: ArchiveSortKey; direction: 'ascending' | 'descending' };

function getSemesterOrder(entry: ArchiveEntry): number {
  const academicYear = Number(entry.semester.match(/\b\d{4}\b/)?.[0] ?? entry.year);
  const term = /\bGenap\b/i.test(entry.semester) ? 1 : /\bPendek\b/i.test(entry.semester) ? 2 : 0;
  return academicYear * 3 + term;
}

export const CariProposalPage: React.FC<CariProposalPageProps> = ({
  pageTitle = 'Cari Proposal & TA',
}) => {
  const { archive, lecturers, theses, doctoralStudents, maxQuotas, currentUser, openFilePreview, showToast } = usePortal();
  const isStudent = currentUser?.role === 'mahasiswa';
  const [query, setQuery] = useState('');
  const [advisorFilter, setAdvisorFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [semesterFilter, setSemesterFilter] = useState('');
  const [programFilter, setProgramFilter] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [showEntries, setShowEntries] = useState(5);
  const [pageInput, setPageInput] = useState(1);
  const [selectedEntry, setSelectedEntry] = useState<ArchiveEntry | null>(null);
  const [sort, setSort] = useState<ArchiveSort | null>(null);

  const programs = useMemo(() => {
    const result = new Map<string, string>();
    for (const record of theses) result.set(record.studentNim, record.programStudi);
    for (const record of doctoralStudents) result.set(record.nim, record.programStudi);
    return result;
  }, [theses, doctoralStudents]);
  const programFor = (entry: ArchiveEntry) => entry.programStudi?.trim() || programs.get(entry.studentNim) || unknownProgram;
  const programOptions = Array.from(new Set([
    ...maxQuotas.map((quota) => quota.department),
    ...doctoralStudents.map((item) => item.programStudi),
    ...archive.map(programFor).filter((program) => program !== unknownProgram),
  ])).sort();
  if (archive.some((entry) => programFor(entry) === unknownProgram)) programOptions.push(unknownProgram);
  const semesters = Array.from(new Set(archive.map((entry) => entry.semester)));
  const advancedCount = [semesterFilter, programFilter].filter(Boolean).length + selectedTags.length;

  const toggleTag = (tag: string) => {
    setPageInput(1);
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('id-ID');
    return archive.filter((item) => {
      const program = item.programStudi?.trim() || programs.get(item.studentNim) || unknownProgram;
      const searchable = [item.title, item.studentName, item.studentNim, ...item.keywords];
      if (isStudent) searchable.push(item.abstract, item.field, item.semester, item.type, program,
        item.advisor1Name, item.advisor2Name, ...item.tags);
      const okQuery = !q || searchable.some((value) => value.toLocaleLowerCase('id-ID').includes(q));
      const okAdvisor =
        !advisorFilter ||
        item.advisor1Name === advisorFilter ||
        item.advisor2Name === advisorFilter;
      const okType = !typeFilter || item.type === typeFilter;
      const okTags =
        selectedTags.length === 0 ||
        selectedTags.every((tag) => item.tags.includes(tag));
      return okQuery && okAdvisor && okType && okTags &&
        (!semesterFilter || item.semester === semesterFilter) &&
        (!programFilter || program === programFilter);
    });
  }, [archive, query, advisorFilter, typeFilter, selectedTags, programs, isStudent, semesterFilter, programFilter]);

  const ordered = useMemo(() => {
    if (!sort) return filtered;
    const { key, direction } = sort;
    const multiplier = direction === 'ascending' ? 1 : -1;
    return [...filtered].sort((a, b) => multiplier * (key === 'semester'
      ? getSemesterOrder(a) - getSemesterOrder(b)
      : archiveCollator.compare(a[key], b[key])));
  }, [filtered, sort]);

  const sortBy = (key: ArchiveSortKey) => {
    setSort(previous => ({
      key,
      direction: previous?.key === key && previous.direction === 'ascending' ? 'descending' : 'ascending',
    }));
    setPageInput(1);
  };

  const totalPages = Math.max(1, Math.ceil(filtered.length / showEntries));
  const currentPage = Math.min(Math.max(1, Math.trunc(pageInput)), totalPages);
  const pagedItems = ordered.slice(
    (currentPage - 1) * showEntries,
    currentPage * showEntries,
  );

  const toPdfPayload = (entry: ArchiveEntry) => ({
    id: entry.id,
    fileName: `${entry.studentNim}_${entry.type.replace(/\s+/g, '_')}_${entry.year}.pdf`,
    title: entry.title,
    subtitle: `${entry.studentName} (${entry.studentNim}) — ${entry.type}`,
    lines: [
      `Judul: ${entry.title}`,
      `Penulis: ${entry.studentName} (${entry.studentNim})`,
      ...(isStudent ? [`Program studi: ${programFor(entry)}`, `Bidang: ${entry.field}`, `Kata kunci: ${entry.keywords.join(', ')}`] : []),
      `Periode: ${entry.semester}${isStudent ? '' : ` | Perpanjangan: ${entry.isExtension ? 'Ya' : 'Tidak'}`}`,
      `Pembimbing: ${entry.advisor1Name}`,
      `Co-Pembimbing: ${entry.advisor2Name}`,
      `Tag: ${entry.tags.join(', ')}`,
      `Abstrak: ${entry.abstract}`,
    ],
    hasRealBlob: false,
  });

  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-5">
        <h1 className="headline-lg text-ink">{pageTitle}</h1>
        {!isStudent && <p className="body-base text-ink-secondary mt-1">
          Pencarian repositori dokumen Proposal, Tugas Akhir, Tesis S2, dan Disertasi S3 ISTTS
        </p>}
      </div>

      <section className="student-panel space-y-4 p-[var(--panel-inset)]">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-5">
            <label htmlFor="archive-search" className="block label-md text-ink mb-1.5">
              {isStudent ? 'Cari dalam arsip' : 'Kata Kunci Judul, NRP, atau Nama'}
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 stroke-[1.5]" />
              <input
                id="archive-search"
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPageInput(1);
                }}
                placeholder={isStudent ? 'Judul, NRP, nama, atau isi abstrak' : 'Kosongkan untuk menampilkan seluruh data...'}
                className="input-field pl-9"
              />
            </div>
          </div>

          <div className="md:col-span-4">
            <label htmlFor="archive-adv" className="block label-md text-ink mb-1.5">
              Dosen Pembimbing
            </label>
            <select
              id="archive-adv"
              value={advisorFilter}
              onChange={(e) => {
                setAdvisorFilter(e.target.value);
                setPageInput(1);
              }}
              className="input-field"
            >
              <option value="">Semua Dosen</option>
              {lecturers.map((l) => (
                <option key={l.id} value={l.name}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <label htmlFor="archive-type" className="block label-md text-ink mb-1.5">
              Jenis Dokumen
            </label>
            <select
              id="archive-type"
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPageInput(1);
              }}
              className="input-field"
            >
              <option value="">Semua Jenis</option>
              <option value="Proposal TA">Proposal TA</option>
              <option value="Laporan TA">Laporan TA</option>
              <option value="Tesis S2">Tesis S2</option>
              <option value="Disertasi S3">Disertasi S3</option>
            </select>
          </div>
        </div>

        {isStudent && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button type="button" aria-expanded={showAdvanced} aria-controls="archive-advanced"
              onClick={() => setShowAdvanced((visible) => !visible)} className="btn-secondary">
              Filter lanjutan{advancedCount ? ` (${advancedCount})` : ''}
              <ChevronDown aria-hidden="true" className={`size-4 ${showAdvanced ? 'rotate-180' : ''}`} />
            </button>
            {(query || advisorFilter || typeFilter || advancedCount > 0) && (
              <button type="button" className="label-md text-navy underline cursor-pointer" onClick={() => {
                setQuery(''); setAdvisorFilter(''); setTypeFilter(''); setSemesterFilter('');
                setProgramFilter(''); setSelectedTags([]); setPageInput(1);
              }}>Hapus semua filter</button>
            )}
          </div>
        )}
        <div id="archive-advanced" hidden={isStudent && !showAdvanced}>
          {isStudent && (
            <div className="mb-4 grid gap-3 border-t border-border pt-4 md:grid-cols-2">
              <div>
                <label htmlFor="archive-semester" className="block label-md mb-1.5">Periode semester</label>
                <select id="archive-semester" className="input-field" value={semesterFilter}
                  onChange={(event) => { setSemesterFilter(event.target.value); setPageInput(1); }}>
                  <option value="">Semua periode</option>
                  {semesters.map((semester) => <option key={semester}>{semester}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="archive-program" className="block label-md mb-1.5">Jurusan / program studi</label>
                <select id="archive-program" className="input-field" value={programFilter}
                  onChange={(event) => { setProgramFilter(event.target.value); setPageInput(1); }}>
                  <option value="">Semua program studi</option>
                  {programOptions.map((program) => <option key={program}>{program}</option>)}
                </select>
              </div>
            </div>
          )}
          <span className="block label-md text-ink mb-2">
            {isStudent ? 'Topik (semua pilihan harus cocok)' : 'Tag Topik (Menampilkan dokumen yang memuat seluruh tag terpilih)'}
          </span>
          <div className="flex flex-wrap gap-2">
            {AVAILABLE_TAGS.map((tag) => {
              const active = selectedTags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleTag(tag)}
                  className={`rounded-full px-3 py-1 label-md border transition-colors cursor-pointer ${
                    active
                      ? 'bg-navy text-on-accent border-navy'
                      : 'bg-surface text-ink-secondary border-border-strong hover:bg-surface-subtle'
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section className="student-panel overflow-hidden">
        <div className="px-[var(--panel-inset)] py-4 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className={`flex items-center gap-3 ${isStudent ? 'flex-wrap' : ''}`}>
            <label htmlFor="show-entries" className="body-medium text-ink-secondary">
              Baris per halaman
            </label>
            <select
              id="show-entries"
              value={showEntries}
              onChange={(e) => {
                setShowEntries(Number(e.target.value));
                setPageInput(1);
              }}
              className="input-field w-24 h-9"
            >
              <option value={5}>5</option>
              <option value={10}>10</option>
              <option value={25}>25</option>
            </select>
            <span className="code-meta text-ink-secondary" aria-live="polite">{filtered.length} dokumen ditemukan</span>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="jump-page" className="body-medium text-ink-secondary">
              Halaman
            </label>
            <input
              id="jump-page"
              type="number"
              min={1}
              max={totalPages}
              value={currentPage}
              onChange={(e) => setPageInput(Number(e.target.value) || 1)}
              className="input-field w-20 h-9 text-center"
            />
            <span className="code-meta text-ink-secondary">dari {totalPages}</span>
          </div>
        </div>

        {pagedItems.length === 0 ? (
          <EmptyState
            icon={Search}
            message="Tidak ditemukan dokumen Tugas Akhir atau Tesis yang sesuai dengan filter pencarian."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-subtle border-b border-border">
                  {sortableColumns.map(({ key, label }) => {
                    const direction = sort?.key === key ? sort.direction : undefined;
                    const SortIcon = direction === 'ascending' ? ArrowUp : direction === 'descending' ? ArrowDown : ChevronsUpDown;
                    return (
                      <th key={key} scope="col" aria-sort={direction} className="px-4 py-3 label-md uppercase text-ink-secondary">
                        {isStudent ? (
                          <button type="button" onClick={() => sortBy(key)}
                            className={`-m-1.5 inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md p-1.5 uppercase transition-colors hover:bg-surface hover:text-navy ${direction ? 'text-navy' : ''}`}>
                            {label}
                            <SortIcon size={13} aria-hidden="true" />
                          </button>
                        ) : label}
                      </th>
                    );
                  })}
                  {!isStudent && <th className="py-3 px-3 label-md uppercase text-ink-secondary">Perpanjangan</th>}
                  <th className="py-3 px-4 label-md uppercase text-ink-secondary text-right">
                    Download
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {pagedItems.map((item, idx) => (
                  <tr key={item.id} className={idx % 2 === 1 ? 'bg-canvas' : 'bg-surface'}>
                    <td className="py-3.5 px-4 code-meta text-ink whitespace-nowrap">
                      <span className="font-mono">{item.studentNim}</span>
                    </td>
                    <td className="py-3.5 px-4 body-semibold text-ink whitespace-nowrap">
                      {item.studentName}
                    </td>
                    <td className="py-3.5 px-4 max-w-xs">
                      <button
                        type="button"
                        onClick={() => setSelectedEntry(item)}
                        className="body-medium text-ink hover:text-navy text-left cursor-pointer"
                      >
                        {item.title}
                      </button>
                      <p className="code-meta text-ink-secondary mt-0.5">
                        {item.type} — {item.tags.join(', ')}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 code-meta text-ink max-w-[160px]">
                      {item.advisor1Name}
                    </td>
                    <td className="py-3.5 px-4 code-meta text-ink-secondary max-w-[160px]">
                      {item.advisor2Name}
                    </td>
                    <td className="py-3.5 px-4 code-meta text-ink-secondary whitespace-nowrap">
                      {item.semester}
                    </td>
                    {!isStudent && (
                      <td className="py-3.5 px-3 code-meta text-ink whitespace-nowrap">
                        {item.isExtension ? 'Ya' : 'Tidak'}
                      </td>
                    )}
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedEntry(item)}
                          className="inline-flex items-center gap-1 rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 label-md text-ink hover:bg-surface-subtle cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 stroke-[1.5]" />
                          Detail
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const payload = toPdfPayload(item);
                            void downloadPdfPayload(payload);
                            showToast(`Mengunduh ${payload.fileName}`);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 label-md text-ink hover:bg-surface-subtle cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 stroke-[1.5]" />
                          Unduh
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal
        open={Boolean(selectedEntry)}
        onClose={() => setSelectedEntry(null)}
        title="Detail Dokumen Arsip"
      >
        {selectedEntry && (
          <div className="space-y-4">
            <div>
              <span className="label-md uppercase text-ink-secondary">{selectedEntry.type}</span>
              <h3 className="headline-sm text-ink mt-1">{selectedEntry.title}</h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-3 border-y border-border">
              <div>
                <span className="label-md uppercase text-ink-secondary">Penulis</span>
                <p className="body-medium text-ink mt-0.5">
                  {selectedEntry.studentName} (<span className="font-mono">{selectedEntry.studentNim}</span>)
                </p>
              </div>
              <div>
                <span className="label-md uppercase text-ink-secondary">{isStudent ? 'Periode' : 'Periode & Perpanjangan'}</span>
                <p className="body-medium text-ink mt-0.5">
                  {selectedEntry.semester}
                  {!isStudent && (selectedEntry.isExtension ? ' — Perpanjangan' : ' — Reguler')}
                </p>
              </div>
              {isStudent && (
                <div>
                  <span className="label-md uppercase text-ink-secondary">Program studi</span>
                  <p className="body-medium text-ink mt-0.5">{programFor(selectedEntry)}</p>
                </div>
              )}
              <div>
                <span className="label-md uppercase text-ink-secondary">Pembimbing</span>
                <p className="body-base text-ink mt-0.5">{selectedEntry.advisor1Name}</p>
              </div>
              <div>
                <span className="label-md uppercase text-ink-secondary">Co-Pembimbing</span>
                <p className="body-base text-ink mt-0.5">{selectedEntry.advisor2Name}</p>
              </div>
            </div>

            <div>
              <span className="label-md uppercase text-ink-secondary">Abstrak</span>
              <p className="body-base text-ink mt-1">{selectedEntry.abstract}</p>
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-border">
              <button
                type="button"
                onClick={() => setSelectedEntry(null)}
                className="btn-secondary"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = selectedEntry;
                  setSelectedEntry(null);
                  openFilePreview(toPdfPayload(target));
                }}
                className="btn-primary"
              >
                Pratinjau Dokumen PDF
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
