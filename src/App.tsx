import React, { useState } from 'react';
import { Footer } from './components/layout/Footer';
import { ProfileModal } from './components/layout/ProfileModal';
import { TopAppBar } from './components/layout/TopAppBar';
import { PdfPreviewModal } from './components/ui/PdfPreviewModal';
import { Toast } from './components/ui/Toast';
import { PortalProvider, usePortal } from './context/PortalContext';
import { isDosenPenguji } from './utils/lecturerScope';
import { LoginPage } from './pages/LoginPage';
import { DosenDashboard } from './pages/dosen/DosenDashboard';
import { DosenRekomendasiPage } from './pages/dosen/DosenRekomendasiPage';
import { PengujiReviewProposalPage } from './pages/dosen/PengujiReviewProposalPage';
import { PromotorS3Page } from './pages/dosen/PromotorS3Page';
import { SidangPenilaianPage } from './pages/dosen/SidangPenilaianPage';
import { SinkronisasiJadwalPage } from './pages/dosen/SinkronisasiJadwalPage';
import { TulisReviewPage } from './pages/dosen/TulisReviewPage';
import { KaprodiDashboard } from './pages/kaprodi/KaprodiDashboard';
import { LaporanKaprodiPage } from './pages/kaprodi/LaporanKaprodiPage';
import { PenjadwalanSidangPage } from './pages/kaprodi/PenjadwalanSidangPage';
import { PlottingReviewerPage } from './pages/kaprodi/PlottingReviewerPage';
import { SettingMaksimumPage } from './pages/kaprodi/SettingMaksimumPage';
import { CariProposalPage } from './pages/mahasiswa/CariProposalPage';
import { DownloadProposalPage } from './pages/mahasiswa/DownloadProposalPage';
import { HasilSidangPage } from './pages/mahasiswa/HasilSidangPage';
import { MahasiswaDashboard } from './pages/mahasiswa/MahasiswaDashboard';
import { RekomendasiJudulPage } from './pages/mahasiswa/RekomendasiJudulPage';
import { DekanApproveRevisiPage } from './pages/dekan/DekanApproveRevisiPage';
import { DekanDashboard } from './pages/dekan/DekanDashboard';
import { DekanMonitoringPage } from './pages/dekan/DekanMonitoringPage';
import { DekanProposalPage } from './pages/dekan/DekanProposalPage';

const UploadProposalPage = React.lazy(() => import('./pages/mahasiswa/UploadProposalPage').then(module => ({ default: module.UploadProposalPage })));
const UploadRevisiPage = React.lazy(() => import('./pages/mahasiswa/UploadRevisiPage').then(module => ({ default: module.UploadRevisiPage })));

const LoadingForm = ({ label }: { label: string }) => (
  <div role="status" className="max-w-4xl">
    <span className="sr-only">{label}</span>
    <div aria-hidden="true" className="space-y-6">
      <div className="h-7 w-56 rounded bg-border" />
      <div className="space-y-6 rounded-lg border border-border bg-surface p-6">
        <div className="h-4 w-1/4 rounded bg-border" />
        <div className="h-11 w-full rounded-md bg-surface-subtle" />
        <div className="h-24 w-full rounded-md bg-surface-subtle" />
      </div>
    </div>
  </div>
);

const PortalShell: React.FC = () => {
  const { currentUser, activeTab, focusedThesisId } = usePortal();
  const [profileOpen, setProfileOpen] = useState(false);

  if (!currentUser) {
    return (
      <>
        <LoginPage />
        <Toast />
      </>
    );
  }

  const renderPage = () => {
    if (currentUser.role === 'mahasiswa') {
      switch (activeTab) {
        case 'upload-proposal':
          return <React.Suspense fallback={<LoadingForm label="Memuat formulir proposal…" />}><UploadProposalPage /></React.Suspense>;
        case 'upload-revisi':
          return <React.Suspense fallback={<LoadingForm label="Memuat halaman revisi…" />}><UploadRevisiPage /></React.Suspense>;
        case 'hasil-sidang':
          return <HasilSidangPage key={focusedThesisId} />;
        case 'download-proposal':
          return <DownloadProposalPage key={focusedThesisId} />;
        case 'cari-proposal':
          return <CariProposalPage />;
        case 'rekomendasi-judul':
          return <RekomendasiJudulPage />;
        default:
          return <MahasiswaDashboard />;
      }
    }

    if (currentUser.role === 'dosen') {
      const penguji = isDosenPenguji(currentUser);
      switch (activeTab) {
        case 'tulis-review':
          return penguji ? <DosenDashboard /> : <TulisReviewPage />;
        case 'review-proposal-penguji':
          return penguji ? <PengujiReviewProposalPage /> : <DosenDashboard />;
        case 'sidang-proposal':
          return <SidangPenilaianPage />;
        case 'rekomendasi-judul':
          return penguji ? <DosenDashboard /> : <DosenRekomendasiPage />;
        case 'cari-dokumen':
          return <CariProposalPage pageTitle="Cari Dokumen TA & Tesis" />;
        case 'promotor-s3':
          return penguji ? <DosenDashboard /> : <PromotorS3Page />;
        case 'sinkronisasi-jadwal':
          return <SinkronisasiJadwalPage />;
        default:
          return <DosenDashboard />;
      }
    }

    if (currentUser.role === 'dekan') {
      switch (activeTab) {
        case 'proposal':
          return <DekanProposalPage />;
        case 'approve':
          return <DekanApproveRevisiPage />;
        case 'monitoring':
          return <DekanMonitoringPage />;
        default:
          return <DekanDashboard />;
      }
    }

    switch (activeTab) {
      case 'plotting-reviewer':
        return <PlottingReviewerPage />;
      case 'penjadwalan-sidang':
        return <PenjadwalanSidangPage />;
      case 'setting-maksimum':
        return <SettingMaksimumPage />;
      case 'laporan':
        return <LaporanKaprodiPage />;
      case 'tulis-review':
        return <TulisReviewPage />;
      case 'sidang-proposal':
        return <SidangPenilaianPage />;
      case 'rekomendasi-judul':
        return <DosenRekomendasiPage />;
      case 'sinkronisasi-jadwal':
        return <SinkronisasiJadwalPage />;
      case 'promotor-s3':
        return <PromotorS3Page />;
      case 'cari-dokumen':
        return <CariProposalPage pageTitle="Cari Dokumen TA & Tesis" />;
      default:
        return <KaprodiDashboard />;
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <a href="#portal-main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-surface focus:p-3">Langsung ke konten</a>
      <TopAppBar onOpenProfile={() => setProfileOpen(true)} />
      <main id="portal-main" tabIndex={-1} className="w-full min-w-0 flex-1 workspace-gutter pt-6 pb-10 sm:pt-8 sm:pb-12">
        {renderPage()}
      </main>
      <Footer />
      <ProfileModal open={profileOpen} onClose={() => setProfileOpen(false)} />
      <PdfPreviewModal />
      <Toast />
    </div>
  );
};

export const App: React.FC = () => (
  <PortalProvider>
    <PortalShell />
  </PortalProvider>
);

export default App;
