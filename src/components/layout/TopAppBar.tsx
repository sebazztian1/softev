import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, ChevronDown, LogOut, Menu, User, Users, X } from 'lucide-react';
import { usePortal } from '../../context/PortalContext';
import { UserRole } from '../../types/portal';
import { formatDateTimeId } from '../../utils/format';
import { getDosenRoleLabel, isDosenPenguji } from '../../utils/lecturerScope';
import { IsttsLogo } from '../ui/IsttsLogo';

interface NavItem {
  id: string;
  label: string;
}

const MAHASISWA_NAV: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'upload-proposal', label: 'Upload Proposal' },
  { id: 'upload-revisi', label: 'Upload Revisi' },
  { id: 'hasil-sidang', label: 'Hasil Sidang Proposal' },
  { id: 'download-proposal', label: 'Download Proposal' },
  { id: 'cari-proposal', label: 'Cari Proposal & TA' },
  { id: 'rekomendasi-judul', label: 'Rekomendasi Judul' },
];

const KAPRODI_NAV: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'plotting-reviewer', label: 'Plotting Reviewer' },
  { id: 'penjadwalan-sidang', label: 'Penjadwalan Sidang' },
  { id: 'setting-maksimum', label: 'Setting Maksimum' },
  { id: 'laporan', label: 'Laporan' },
  { id: 'tulis-review', label: 'Tulis Review' },
  { id: 'sidang-proposal', label: 'Sidang Proposal' },
  { id: 'rekomendasi-judul', label: 'Rekomendasi Judul' },
  { id: 'sinkronisasi-jadwal', label: 'Kalender Jadwal' },
  { id: 'cari-dokumen', label: 'Cari Dokumen' },
];

const DEKAN_NAV: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard Fakultas' },
  { id: 'proposal', label: 'Daftar Proposal TA/Tesis' },
  { id: 'approve', label: 'Approve Revisi (QR)' },
  { id: 'monitoring', label: 'Monitoring' },
];

const ROLE_LABEL: Record<UserRole, string> = {
  mahasiswa: 'Mahasiswa',
  dosen: 'Dosen',
  kaprodi: 'Kaprodi',
  dekan: 'Dekan',
};

interface TopAppBarProps {
  onOpenProfile: () => void;
}

export const TopAppBar: React.FC<TopAppBarProps> = ({ onOpenProfile }) => {
  const {
    currentUser,
    activeTab,
    setActiveTab,
    navigateWithContext,
    notifications,
    unreadCount,
    markNotificationRead,
    markAllNotificationsRead,
    loginAsRole,
    switchRole,
    logout,
  } = usePortal();

  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const notifRef = useRef<HTMLDivElement | null>(null);
  const profileRef = useRef<HTMLDivElement | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
      if (!menuRef.current?.contains(e.target as Node) && !navRef.current?.contains(e.target as Node)) {
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const navItems = useMemo<NavItem[]>(() => {
    if (!currentUser) return [];
    if (currentUser.role === 'mahasiswa') return MAHASISWA_NAV;
    if (currentUser.role === 'kaprodi') return KAPRODI_NAV;
    if (currentUser.role === 'dekan') return DEKAN_NAV;

    const roles = currentUser.structuralRoles ?? [];
    if (isDosenPenguji(currentUser)) {
      const pengujiItems: NavItem[] = [
        { id: 'dashboard', label: 'Dashboard' },
        { id: 'review-proposal-penguji', label: 'Review Proposal' },
        { id: 'sidang-proposal', label: 'Sidang Proposal' },
        { id: 'cari-dokumen', label: 'Cari Dokumen' },
      ];
      if (roles.includes('koordinator-jadwal')) {
        pengujiItems.push({ id: 'sinkronisasi-jadwal', label: 'Kalender Jadwal' });
      }
      return pengujiItems;
    }

    const items: NavItem[] = [
      { id: 'dashboard', label: 'Dashboard' },
      { id: 'tulis-review', label: 'Tulis Review' },
      { id: 'sidang-proposal', label: 'Sidang Proposal' },
      { id: 'rekomendasi-judul', label: 'Rekomendasi Judul' },
      { id: 'cari-dokumen', label: 'Cari Dokumen' },
    ];
    if (roles.includes('promotor-s3')) {
      items.push({ id: 'promotor-s3', label: 'Promotor S3' });
    }
    if (roles.includes('koordinator-jadwal')) {
      items.push({ id: 'sinkronisasi-jadwal', label: 'Kalender Jadwal' });
    }
    return items;
  }, [currentUser]);

  if (!currentUser) return null;

  const handleSelectNav = (tabId: string) => {
    setActiveTab(tabId);
    if (mobileMenuOpen) menuRef.current?.focus();
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-surface" onKeyDown={event => {
      if (event.key !== 'Escape') return;
      if (notifOpen) notifRef.current?.querySelector('button')?.focus();
      if (profileOpen) profileRef.current?.querySelector('button')?.focus();
      if (mobileMenuOpen) menuRef.current?.focus();
      setNotifOpen(false);
      setProfileOpen(false);
      setMobileMenuOpen(false);
    }}>
      <div className="flex h-16 items-center justify-between gap-2 workspace-gutter">
        {/* Left: ISTTS Crest + Portal Title */}
        <button
          type="button"
          onClick={() => handleSelectNav('dashboard')}
          aria-label={`Portal Upload Tugas Akhir ISTTS — Dashboard ${(currentUser.role === 'dosen' ? getDosenRoleLabel(currentUser) : ROLE_LABEL[currentUser.role]).toLowerCase()}`}
          className="flex items-center gap-3 shrink-0 text-left cursor-pointer"
        >
          <IsttsLogo className="w-9 h-9 shrink-0" />
          <div className="leading-tight">
            <span className="block text-sm font-semibold text-ink sm:text-base">
              <span className="sm:hidden">Portal TA ISTTS</span><span className="hidden sm:inline">Portal Tugas Akhir</span>
            </span>
            <span className="block text-xs text-ink-secondary">
              {currentUser.role === 'dosen' ? getDosenRoleLabel(currentUser) : ROLE_LABEL[currentUser.role]}
            </span>
          </div>
        </button>

        {/* Right: Notification Bell + User Profile Dropdown */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Notification Bell */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => {
                setNotifOpen((prev) => !prev);
                setProfileOpen(false);
                setMobileMenuOpen(false);
              }}
              className="relative p-2 rounded-lg text-ink-secondary hover:bg-surface-subtle hover:text-navy cursor-pointer"
              aria-label="Notifikasi"
              aria-pressed={notifOpen}
              aria-controls={notifOpen ? 'portal-notifications' : undefined}
            >
              <Bell className="w-5 h-5 stroke-[1.5]" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-navy text-on-accent text-[11px] font-semibold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div id="portal-notifications" className="fixed inset-x-3 top-14 z-50 mt-2 overflow-hidden rounded-lg border border-border bg-surface sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:w-96">
                <div className="flex items-center justify-between px-4 py-3 border-b border-border">
                  <span className="body-semibold text-ink">Notifikasi</span>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="label-md text-navy hover:underline cursor-pointer"
                    >
                      Tandai semua dibaca
                    </button>
                  )}
                </div>
                <div className="max-h-80 overflow-y-auto divide-y divide-border">
                  {notifications.length === 0 ? (
                    <p className="body-base text-ink-secondary px-4 py-6 text-center">
                      Belum ada notifikasi terbaru.
                    </p>
                  ) : (
                    notifications.slice(0, 8).map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          markNotificationRead(n.id);
                          if (n.targetTab) {
                            navigateWithContext(n.targetTab, n.targetSubTab, n.targetThesisId);
                          }
                          setNotifOpen(false);
                        }}
                        className={`w-full text-left px-4 py-3 hover:bg-canvas transition-colors cursor-pointer ${
                          n.read ? 'bg-surface' : 'bg-surface-sky'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="body-semibold text-ink">{n.title}</p>
                          {!n.read && (
                            <span className="w-2 h-2 rounded-full bg-navy shrink-0 mt-1.5" />
                          )}
                        </div>
                        <p className="body-base text-ink-secondary mt-0.5">{n.message}</p>
                        <div className="flex items-center justify-between mt-1">
                          <p className="code-meta text-ink-muted">
                            {formatDateTimeId(n.createdAt)}
                          </p>
                          {n.targetTab && (
                            <span className="label-sm text-navy">Buka halaman terkait</span>
                          )}
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Profile Dropdown */}
          <div className="relative" ref={profileRef}>
            <button
              type="button"
              aria-label={`Menu profil ${currentUser.name} (@${currentUser.username})`}
              aria-expanded={profileOpen}
              aria-controls={profileOpen ? 'portal-profile' : undefined}
              onClick={() => {
                setProfileOpen((prev) => !prev);
                setNotifOpen(false);
                setMobileMenuOpen(false);
              }}
              className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-surface-subtle cursor-pointer"
            >
              <div className="w-8 h-8 rounded-full bg-navy text-on-accent flex items-center justify-center label-md shrink-0">
                {currentUser.initials}
              </div>
              <div className="hidden max-w-64 text-left sm:block">
                <p className="body-semibold text-ink truncate">{currentUser.name}</p>
                <p className="code-meta text-ink-secondary truncate">@{currentUser.username}</p>
              </div>
              <ChevronDown className="w-4 h-4 text-ink-secondary stroke-[1.5]" />
            </button>

            {profileOpen && (
              <div id="portal-profile" className="absolute right-0 z-50 mt-2 max-h-[75dvh] w-64 overflow-auto rounded-lg border border-border bg-surface">
                <div className="px-4 py-3 border-b border-border bg-canvas">
                  <p className="body-semibold text-ink truncate">{currentUser.name}</p>
                  <p className="code-meta text-ink-secondary truncate">
                    @{currentUser.username} — {currentUser.identifier}
                  </p>
                </div>

                <div className="py-1.5 border-b border-border">
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      onOpenProfile();
                    }}
                    className="w-full flex items-center gap-2.5 px-4 py-2 body-medium text-ink hover:bg-surface-subtle cursor-pointer"
                  >
                    <User className="w-4 h-4 text-ink-secondary stroke-[1.5]" />
                    Ubah Profil
                  </button>
                </div>

                <div className="py-1.5 border-b border-border">
                  <p className="px-4 py-1 label-sm uppercase text-ink-muted">
                    Simulasi Ganti Peran
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      switchRole('mahasiswa');
                      setProfileOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-4 py-2 body-medium hover:bg-surface-subtle cursor-pointer ${
                      currentUser.role === 'mahasiswa' ? 'text-navy font-semibold' : 'text-ink'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Users className="w-4 h-4 text-ink-secondary stroke-[1.5]" />
                      Mahasiswa
                    </span>
                    {currentUser.role === 'mahasiswa' && (
                      <span className="label-sm text-navy">Aktif</span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      loginAsRole('dosen', 'lec-01');
                      setProfileOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-4 py-2 body-medium hover:bg-surface-subtle cursor-pointer ${
                      currentUser.role === 'dosen' && !isDosenPenguji(currentUser)
                        ? 'text-navy font-semibold'
                        : 'text-ink'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Users className="w-4 h-4 text-ink-secondary stroke-[1.5]" />
                      Dosen Pembimbing
                    </span>
                    {currentUser.role === 'dosen' && !isDosenPenguji(currentUser) && (
                      <span className="label-sm text-navy">Aktif</span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      loginAsRole('dosen', 'lec-05');
                      setProfileOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-4 py-2 body-medium hover:bg-surface-subtle cursor-pointer ${
                      currentUser.role === 'dosen' && isDosenPenguji(currentUser)
                        ? 'text-navy font-semibold'
                        : 'text-ink'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Users className="w-4 h-4 text-ink-secondary stroke-[1.5]" />
                      Dosen Penguji
                    </span>
                    {currentUser.role === 'dosen' && isDosenPenguji(currentUser) && (
                      <span className="label-sm text-navy">Aktif</span>
                    )}
                  </button>
                  {(['kaprodi', 'dekan'] as UserRole[]).map((role) => (
                    <button
                      key={role}
                      type="button"
                      onClick={() => {
                        switchRole(role);
                        setProfileOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-4 py-2 body-medium hover:bg-surface-subtle cursor-pointer ${
                        currentUser.role === role ? 'text-navy font-semibold' : 'text-ink'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Users className="w-4 h-4 text-ink-secondary stroke-[1.5]" />
                        {ROLE_LABEL[role]}
                      </span>
                      {currentUser.role === role && (
                        <span className="label-sm text-navy">Aktif</span>
                      )}
                    </button>
                  ))}
                </div>

                <div className="py-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      logout();
                    }}
                    className="w-full flex items-center gap-2.5 px-4 py-2 body-medium text-danger hover:bg-danger-soft cursor-pointer"
                  >
                    <LogOut className="w-4 h-4 stroke-[1.5]" />
                    Keluar
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Mobile Menu Trigger */}
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen((prev) => !prev);
              setProfileOpen(false);
              setNotifOpen(false);
            }}
            ref={menuRef} aria-controls="portal-navigation" className="inline-flex size-10 cursor-pointer items-center justify-center rounded-md text-ink-secondary hover:bg-surface-subtle lg:hidden"
            aria-label="Menu navigasi"
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? (
              <X className="w-5 h-5 stroke-[1.5]" />
            ) : (
              <Menu className="w-5 h-5 stroke-[1.5]" />
            )}
          </button>
        </div>
      </div>

      <nav
        ref={navRef}
        id="portal-navigation"
        aria-label="Navigasi utama"
        className={`border-t border-border bg-surface ${mobileMenuOpen ? 'absolute inset-x-0 max-h-[70dvh] overflow-auto border-b lg:static lg:border-b-0' : 'hidden lg:block'}`}
      >
        <div className="flex flex-col gap-1 workspace-gutter py-2 lg:flex-row lg:flex-wrap lg:gap-x-4 lg:gap-y-0 lg:py-0">
          {navItems.map(item => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => handleSelectNav(item.id)}
                className={`relative cursor-pointer rounded-md px-3 py-2.5 text-left text-sm transition-colors lg:rounded-none lg:px-1 lg:py-3 ${isActive
                  ? 'bg-surface-sky font-semibold text-navy lg:bg-transparent lg:after:absolute lg:after:inset-x-0 lg:after:bottom-0 lg:after:h-0.5 lg:after:bg-navy'
                  : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink'}`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </nav>
    </header>
  );
};
