import React, { useState } from 'react';
import { ArrowRight, Eye, EyeOff, RotateCcw } from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import { IsttsLogo } from '../components/ui/IsttsLogo';
import { Footer } from '../components/layout/Footer';
import { Modal } from '../components/ui/Modal';
import { UserRole } from '../types/portal';
import { SEED_REVISION_STUDENT } from '../data/seedData';

const SIMULATION_ROLES: Array<{
  role: UserRole;
  title: string;
  name: string;
  identifier: string;
  username: string;
  accountId?: string;
}> = [
  {
    role: 'mahasiswa',
    title: 'Mahasiswa',
    name: 'Kevin Hartanto',
    identifier: 'NRP 221116942 — S1 Informatika',
    username: 'kevin.hartanto',
  },
  {
    role: 'mahasiswa',
    title: 'Mahasiswa — Belum Upload Proposal',
    name: 'Budi Santoso',
    identifier: 'NRP 221116950 — S1 Informatika',
    username: 'budi.santoso',
    accountId: 'usr-mhs-new-01',
  },
  {
    role: 'mahasiswa',
    title: 'Mahasiswa — Kuota Pembimbing Penuh',
    name: 'Raka Pratama',
    identifier: 'NRP 221116951 — S1 Informatika',
    username: 'raka.pratama',
    accountId: 'usr-mhs-quota-01',
  },
  {
    role: 'mahasiswa',
    title: 'Mahasiswa — Terlambat Upload Proposal',
    name: 'Dina Putri',
    identifier: 'NRP 221116952 — S1 Informatika',
    username: 'dina.putri',
    accountId: 'usr-mhs-late-01',
  },
  {
    role: 'mahasiswa',
    title: 'Mahasiswa — Terlambat Upload Revisi',
    name: 'Fira Anindya',
    identifier: 'NRP 221116953 — S1 Informatika',
    username: 'fira.anindya',
    accountId: 'usr-mhs-late-revision-01',
  },
  {
    role: 'mahasiswa',
    title: 'Mahasiswa — Siap Unggah Revisi',
    name: SEED_REVISION_STUDENT.name,
    identifier: `NRP ${SEED_REVISION_STUDENT.identifier} — ${SEED_REVISION_STUDENT.department}`,
    username: SEED_REVISION_STUDENT.username,
    accountId: SEED_REVISION_STUDENT.id,
  },
  {
    role: 'dosen',
    title: 'Dosen Pembimbing',
    name: 'Ir. Hendra Wijaya, S.Kom., M.Kom.',
    identifier: 'NIDN 0722058501 — S1 Informatika',
    username: 'hendra.wijaya',
    accountId: 'lec-01',
  },
  {
    role: 'dosen',
    title: 'Dosen Penguji',
    name: 'Dr. Rina Kusuma, S.Kom., M.T.',
    identifier: 'NIDN 0715048604 — S1 Sistem Informasi Bisnis',
    username: 'rina.kusuma',
    accountId: 'lec-05',
  },
  {
    role: 'kaprodi',
    title: 'Ketua Program Studi (Kaprodi)',
    name: 'Dr. Andi Wijaya, S.Kom., M.Kom.',
    identifier: 'Kaprodi S1-INFORMATIKA',
    username: 'andi.wijaya',
  },
  {
    role: 'dekan',
    title: 'Dekan',
    name: 'Prof. Budi Santoso, Ph.D.',
    identifier: 'Dekan dan Kaprodi S1-ELEKTRO',
    username: 'budi.santoso',
  },
];

export const LoginPage: React.FC = () => {
  const { login, loginAsRole, resetDemoData } = usePortal();
  const [identifier, setIdentifier] = useState('hendra.wijaya');
  const [password, setPassword] = useState('istts2026');
  const [showPassword, setShowPassword] = useState(false);
  const [showIdentifiers, setShowIdentifiers] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockedUntil, setLockedUntil] = useState(0);

  const handleSimulationLogin = (item: (typeof SIMULATION_ROLES)[number]) => {
    localStorage.removeItem('tuntas-proto-v2:persona');
    localStorage.removeItem('tuntas-proto-v2:role');
    loginAsRole(item.role, item.accountId);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!identifier.trim() || !password.trim()) {
      setError('Masukkan username, NRP/NIDN, atau surel dan kata sandi terlebih dahulu.');
      return;
    }
    const username = identifier.trim().toLowerCase();
    // The merged demos share Budi's username and use distinct student/admin passwords.
    if (username === 'andi.wijaya' || (username === 'budi.santoso' && password !== 'istts2026')) {
      if (Date.now() < lockedUntil) {
        const remainingMinutes = Math.ceil((lockedUntil - Date.now()) / 60000);
        setError(`E-AUTH-002 — Akun terkunci setelah 5 kali percobaan masuk yang gagal. Coba lagi dalam ${remainingMinutes} menit atau hubungi Departemen IT.`);
        return;
      }
      if (password !== 'Demo#2026') {
        const attempts = failedAttempts + 1;
        setFailedAttempts(attempts);
        if (attempts >= 5) {
          setLockedUntil(Date.now() + 5 * 60 * 1000);
          setFailedAttempts(0);
          setError('E-AUTH-002 — Akun terkunci setelah 5 kali percobaan masuk yang gagal. Coba lagi dalam 5 menit atau hubungi Departemen IT.');
        } else {
          const remaining = 5 - attempts;
          setError(`E-AUTH-001 — Username/NRP atau kata sandi tidak sesuai. Periksa kembali data yang dimasukkan.${attempts >= 3 ? ` Sisa percobaan: ${remaining}.` : ''}`);
        }
        return;
      }
      setFailedAttempts(0);
      setLockedUntil(0);
      localStorage.removeItem('tuntas-proto-v2:persona');
      localStorage.removeItem('tuntas-proto-v2:role');
      loginAsRole(username === 'andi.wijaya' ? 'kaprodi' : 'dekan');
      return;
    }
    if (username === 'dosen.nonaktif') {
      setError('Akun tidak aktif. Hubungi Departemen IT untuk mengaktifkan kembali akun Anda.');
      return;
    }
    localStorage.removeItem('tuntas-proto-v2:persona');
    localStorage.removeItem('tuntas-proto-v2:role');
    const ok = login(identifier, password);
    if (!ok) {
      setError('Identitas atau kata sandi tidak sesuai.');
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex min-h-16 max-w-5xl items-center gap-3 px-4 py-3 sm:px-6">
          <IsttsLogo className="size-9 shrink-0" />
          <div>
            <p className="body-semibold">Portal Tugas Akhir</p>
            <p className="text-xs text-ink-secondary">Institut Sains dan Teknologi Terpadu Surabaya</p>
          </div>
        </div>
      </header>
      <main className="mx-auto grid w-full max-w-md flex-1 content-start items-start gap-8 px-4 py-6 sm:px-6 sm:py-8 lg:max-w-5xl lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:content-center lg:items-center lg:gap-12">
        <section className="rounded-lg border border-border bg-surface p-[var(--panel-inset)]" aria-labelledby="login-heading">
          <h1 id="login-heading" className="headline-lg">Masuk ke portal</h1>
          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            <div>
              <label htmlFor="login-id" className="mb-2 block body-medium">
                Username, NRP, NIDN, atau surel institusi
              </label>
              <input
                id="login-id"
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? 'login-error' : undefined}
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="login-pw" className="mb-2 block body-medium">
                Kata sandi
              </label>
              <div className="relative">
                <input
                  id="login-pw"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? 'login-error' : undefined}
                  className="input-field pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center rounded-md text-ink-secondary hover:text-navy"
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  title={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4 stroke-[1.5]" /> : <Eye className="w-4 h-4 stroke-[1.5]" />}
                </button>
              </div>
            </div>

            {error && (
              <p id="login-error" className="rounded-md border border-danger-border bg-danger-soft p-3 body-base text-danger" role="alert">
                {error}
              </p>
            )}

            <button type="submit" className="btn-primary w-full">
              Masuk
            </button>
            <p className="border-t border-border pt-4 text-sm text-ink-secondary">
              Lupa kata sandi? Hubungi Departemen IT.
            </p>
          </form>

        </section>
        <section className="min-w-0 overflow-hidden rounded-lg border border-border bg-surface" aria-labelledby="simulation-heading">
            <div className="flex items-center justify-between gap-4 border-b border-border px-[var(--panel-inset)] py-2">
              <h2 id="simulation-heading" className="headline-md">Akun simulasi</h2>
              <button
                type="button"
                onClick={() => setResetOpen(true)}
                className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-md px-2 text-sm font-medium text-ink-secondary hover:bg-surface-subtle hover:text-ink"
              >
                <RotateCcw className="w-3.5 h-3.5 stroke-[1.5]" />
                Reset Data
              </button>
            </div>

            <div className="divide-y divide-border">
              {SIMULATION_ROLES.map((item) => (
                <button
                  key={item.accountId ?? item.username}
                  type="button"
                  onClick={() => handleSimulationLogin(item)}
                  aria-label={`${item.title} ${item.name} — @${item.username} (${item.identifier})`}
                  className="group flex min-h-16 w-full cursor-pointer items-center gap-4 px-[var(--panel-inset)] py-3 text-left transition-colors hover:bg-surface-subtle focus-visible:-outline-offset-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="body-semibold">{item.name}</p>
                    <p className="mt-0.5 text-sm text-ink-secondary">{item.title}</p>
                    {showIdentifiers && <p className="mt-1 break-words font-mono text-xs text-ink-secondary">@{item.username} · {item.identifier}</p>}
                  </div>
                  <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-ink-muted group-hover:text-navy" />
                </button>
              ))}
            </div>
            <label className="flex min-h-11 cursor-pointer items-center gap-2 border-t border-border px-[var(--panel-inset)] text-sm text-ink-secondary">
              <input type="checkbox" checked={showIdentifiers} onChange={e => setShowIdentifiers(e.target.checked)} className="size-4 accent-navy" />
              Tampilkan identitas akun
            </label>
        </section>
      </main>
      <Footer />
      <Modal open={resetOpen} onClose={() => setResetOpen(false)} title="Kembalikan data simulasi?" maxWidthClass="max-w-md">
        <p className="body-base text-ink-secondary">Semua perubahan pada akun simulasi di browser ini akan diganti dengan data awal.</p>
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={() => setResetOpen(false)}>Batal</button>
          <button type="button" className="btn-primary" onClick={() => { setResetOpen(false); resetDemoData(); }}>Reset Data</button>
        </div>
      </Modal>
    </div>
  );
};
