'use client';
import NotificationBell from '@/components/header/NotificationBell';
import { X, Home as HomeIcon, LayoutDashboard, ClipboardEdit, ShieldCheck, AlertCircle } from 'lucide-react';
import { PASSWORD_POLICY } from '@/app/api/auth/change-password-action';
import PasswordInput from '@/components/ui/password-input';
import QuestionnairePicker from '@/components/questionnaire/QuestionnairePicker';

import { useState, useEffect, useRef, useCallback } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useTheme } from 'next-themes';
import { useMCUStore, type PageTab, type DashSidebar, type AdminSidebar, type DataEntrySidebar, type HomeSidebar } from '@/lib/store';
import { useAuth } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';
import { clearDashboardDataCache, preloadDashboardData } from '@/lib/dashboard-data';
import { clearMCUDashboardData } from '@/components/dashboard/MCUDashboardShared';
import { usePopup, Popup } from '@/lib/popup';
import { useAppSettings } from '@/lib/use-app-settings';
import HomeView from '@/components/home/HomeView';

/* ──── Lazy imports: semua komponen dashboard berat di-load on-demand ──── */
import { lazy, Suspense } from 'react';
const DashboardView = lazy(() => import('@/components/dashboard/DashboardView'));
const MonitoringMCUTabs = lazy(() => import('@/components/dashboard/MonitoringMCUTabs'));
const ReviewMCU = lazy(() => import('@/components/review-mcu/ReviewMCU'));
const LaggingIndicatorPage = lazy(() => import('@/components/administrator/LaggingIndicatorPage'));
const KunjunganBerobatForm = lazy(() => import('@/components/administrator/KunjunganBerobatForm'));
const HealthCampaignForm = lazy(() => import('@/components/administrator/HealthCampaignForm'));
const AppSettingsPage = lazy(() => import('@/components/settings/AppSettingsPage'));
const PakRegister = lazy(() => import('@/components/pak/PakRegister'));
const AdminProKawan = lazy(() => import('@/components/administrator/AdminProKawan'));
const MonitoringKaryawanSakit = lazy(() => import('@/components/administrator/MonitoringKaryawanSakit'));
const InspeksiSanitasi = lazy(() => import('@/components/administrator/InspeksiSanitasi'));
const InspeksiSanitasiTable = lazy(() => import('@/components/administrator/InspeksiSanitasiTable'));
const InspeksiPencahayaan = lazy(() => import('@/components/administrator/InspeksiPencahayaan'));
const InspeksiPencahayaanTable = lazy(() => import('@/components/administrator/InspeksiPencahayaanTable'));
const InspeksiUdaraDebu = lazy(() => import('@/components/administrator/InspeksiUdaraDebu'));
const InspeksiUdaraDebuTable = lazy(() => import('@/components/administrator/InspeksiUdaraDebuTable'));
const InspeksiHigieneFisika = lazy(() => import('@/components/administrator/InspeksiHigieneFisika'));
const InspeksiHigieneFisikaTable = lazy(() => import('@/components/administrator/InspeksiHigieneFisikaTable'));
const GiziKerjaForm = lazy(() => import('@/components/administrator/GiziKerjaForm'));
const GiziKerjaTable = lazy(() => import('@/components/administrator/GiziKerjaTable'));
const GiziKerjaDashboard = lazy(() => import('@/components/dashboard/GiziKerjaDashboard'));
const ProgramInspeksiAdminTabs = lazy(() => import('@/components/administrator/ProgramInspeksiAdminTabs'));
const SaranaKlinikWithChecklist = lazy(() => import('@/components/administrator/SaranaKlinikWithChecklist'));
const InputJadwalMCU = lazy(() => import('@/components/administrator/InputJadwalMCUModern'));
const SuratPengantarPage = lazy(() => import('@/components/administrator/SuratPengantarPage'));
const GangguanTidurPage = lazy(() => import('@/components/administrator/GangguanTidurPage'));
const InputMentalHealthPage = lazy(() => import('@/components/administrator/InputMentalHealthPage'));
const InputPsikologiLingkunganPage = lazy(() => import('@/components/administrator/InputPsikologiLingkunganPage'));
const QuestionnaireTokenGate = lazy(() => import('@/components/questionnaire/QuestionnaireTokenGate'));
const InventoryAdmin = lazy(() => import('@/components/administrator/InventoryAdmin'));
const DataKesehatanTable = lazy(() => import('@/components/dashboard/DataKesehatanTable'));
const DataKunjunganTable = lazy(() => import('@/components/dashboard/DataKunjunganTable'));
const RecordMCUTable = lazy(() => import('@/components/dashboard/RecordMCUTableModern'));
const DataManPowerTable = lazy(() => import('@/components/dashboard/DataManPowerTable'));
const MentalHealthDashboard = lazy(() => import('@/components/dashboard/MentalHealthDashboard'));
const HigieneIndustriTabs = lazy(() => import('@/components/dashboard/HigieneIndustriTabs'));
const LayananKuratifTabs = lazy(() => import('@/components/dashboard/LayananKuratifTabs'));
const ProKawanDashboard = lazy(() => import('@/components/dashboard/ProKawanDashboard'));
const ProgramInspeksiTabs = lazy(() => import('@/components/dashboard/ProgramInspeksiTabs'));
const MedevacDashboard = lazy(() => import('@/components/dashboard/MedevacDashboard'));
const MedevacAdminTab = lazy(() => import('@/components/administrator/MedevacAdminTab'));
const FitToWorkDashboard = lazy(() => import('@/components/dashboard/FitToWorkDashboard'));
const FitToWorkPage = lazy(() => import('@/components/administrator/FitToWorkPage'));
const ErgoApproval = lazy(() => import('@/components/dashboard/ErgoApproval'));
const InspeksiApproval = lazy(() => import('@/components/dashboard/InspeksiApproval'));
const HcInputPage = lazy(() => import('@/components/administrator/HcInputPage'));
const HcAudiometriEval = lazy(() => import('@/components/administrator/HcAudiometriEval'));
const ErgoSurveyForm = lazy(() => import('@/components/administrator/ErgoSurveyForm'));
const ErgoSurveyTable = lazy(() => import('@/components/administrator/ErgoSurveyTable'));
const HraAdminTabs = lazy(() => import('@/components/administrator/HraAdminTabs'));
import CenteredTabs from '@/components/ui/centered-tabs';

/*   Admin sub-tab containers (Layanan Kuratif & Higiene Industri)   */

/**
 * Administrator → Layanan Kuratif: form input Kunjungan Berobat dan
 * Inventory dalam satu menu bertab (sama seperti sisi dashboard).
 * Tab tetap di TENGAH halaman agar simetris.
 */
function AdminLayananKuratif() {
  const { isAdmin } = useAuth();
  const [tab, setTab] = useState<'kunjungan' | 'inventory'>('kunjungan');
  return (
    <div className="tab-module-container">
      <CenteredTabs
        tabs={[
          { key: 'kunjungan', label: 'Kunjungan Berobat' },
          { key: 'inventory', label: 'Inventory' },
        ]}
        active={tab}
        onChange={setTab}
        ariaLabel="Layanan Kuratif: Input"
        compact
      />
      <div className="tab-module-content">
        {tab === 'kunjungan' ? (
          <AdminTogglePanel
            formContent={<KunjunganBerobatForm />}
            tableContents={[<div className="admin-form-container" key="kunjungan"><DataKunjunganTable canEdit={isAdmin} /></div>]}
            hasTable
            stepLabels={['Form Input', 'Data Kunjungan']}
          />
        ) : (
          <InventoryAdmin />
        )}
      </div>
    </div>
  );
}

/**
 * Administrator → Higiene Industri: input Hearing Conservation dan Ergonomi
 * dalam satu menu bertab (sama seperti sisi dashboard).
 */
function AdminHigieneIndustri({ initialTab = 'hearing' }: { initialTab?: 'hearing' | 'ergonomi' | 'sanitasi' | 'cahaya' | 'udara' | 'isbb' | 'getaran' | 'kimia' }) {
  const [tab, setTab] = useState<'hearing' | 'ergonomi' | 'sanitasi' | 'cahaya' | 'udara' | 'isbb' | 'getaran' | 'kimia'>(initialTab);
  return (
    <div className="tab-module-container">
      <CenteredTabs
        tabs={[
          { key: 'hearing', label: 'Hearing Conservation' },
          { key: 'ergonomi', label: 'Ergonomi' },
          // Higiene & Sanitasi (STD/005) — SOP/028 poin 5.7
          { key: 'sanitasi', label: 'Higiene & Sanitasi' },
          { key: 'cahaya', label: 'Pencahayaan' },
          { key: 'udara', label: 'Kualitas Udara & Debu' },
          // Faktor fisika & kimia — DIPISAH karena alat, ambang, dan
          // rekomendasi pengendaliannya berbeda (Permenaker 5/2018 Lamp. I & II).
          { key: 'isbb', label: 'ISBB / WBGT' },
          { key: 'getaran', label: 'Getaran' },
          { key: 'kimia', label: 'Bahan Kimia' },
        ]}
        active={tab}
        onChange={setTab}
        ariaLabel="Higiene Industri: Input"
        compact
      />
      <div className="tab-module-content">
        {tab === 'sanitasi' ? (
          <AdminTogglePanel
            formContent={<InspeksiSanitasi />}
            tableContents={[<InspeksiSanitasiTable key="sanitasi-table" />]}
            hasTable
            stepLabels={['Input Sanitasi', 'Riwayat Inspeksi']}
          />
        ) : tab === 'cahaya' ? (
          <AdminTogglePanel
            formContent={<InspeksiPencahayaan />}
            tableContents={[<InspeksiPencahayaanTable key="cahaya-table" />]}
            hasTable
            stepLabels={['Input Pencahayaan', 'Daftar Pengukuran']}
          />
        ) : tab === 'udara' ? (
          <AdminTogglePanel
            formContent={<InspeksiUdaraDebu />}
            tableContents={[<InspeksiUdaraDebuTable key="udara-table" />]}
            hasTable
            stepLabels={['Input Kualitas Udara', 'Daftar Pemantauan']}
          />
        ) : (tab === 'isbb' || tab === 'getaran' || tab === 'kimia') ? (
          <AdminTogglePanel
            key={`fisika-${tab}`}
            formContent={<InspeksiHigieneFisika key={`form-${tab}`} jenisAwal={tab === 'isbb' ? 'ISBB' : tab === 'getaran' ? 'GETARAN' : 'KIMIA'} />}
            tableContents={[<InspeksiHigieneFisikaTable key={`${tab}-table`} />]}
            hasTable
            stepLabels={['Input Pengukuran', 'Riwayat Pengukuran']}
          />
        ) : tab === 'hearing' ? (
          <AdminTogglePanel
            formContent={<HcInputPage />}
            tableContents={[<HcAudiometriEval key="hc-audio" />]}
            hasTable
            stepLabels={['Input HC', 'Evaluasi Audiometri & STS']}
          />
        ) : (
          <AdminTogglePanel
            formContent={<ErgoSurveyForm />}
            tableContents={[<ErgoSurveyTable key="ergo-table" />]}
            hasTable
            stepLabels={['Input Survei', 'Data Survei & PICA']}
          />
        )}
      </div>
    </div>
  );
}

/**
 * Administrator → Gizi Kerja (Modul Sendiri di Bawah Health Risk Assessment):
 * Form input Inspeksi Jasaboga/Katering dan Riwayat Database.
 */
function AdminGiziKerja() {
  return (
    <AdminTogglePanel
      formContent={<GiziKerjaForm />}
      tableContents={[<GiziKerjaTable key="gizi-table" />]}
      hasTable
      stepLabels={['Input Inspeksi Jasaboga', 'Riwayat Inspeksi']}
    />
  );
}

/*   Sidebar Icon Components */

function IconStatistik() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
    </svg>
  );
}
function IconMonitoring() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <path d="M8 21h8" />
      <path d="M12 17v4" />
      <path d="M7 9l2 2-2 2" />
      <path d="M13 13h2" />
      <path d="M17 9l-2 2 2 2" />
    </svg>
  );
}
function IconSemuaFeed() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" />
    </svg>
  );
}
function IconHealthCampaign() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2L2 7l10 5 10-5-10-5z" /><path d="M2 17l10 5 10-5" /><path d="M2 12l10 5 10-5" />
    </svg>
  );
}
function IconHealthTalk() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="5,3 19,12 5,21" />
    </svg>
  );
}
function IconNews() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2" />
      <line x1="10" y1="6" x2="18" y2="6" /><line x1="10" y1="10" x2="18" y2="10" /><line x1="10" y1="14" x2="14" y2="14" />
    </svg>
  );
}

function IconReviewMCU() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}
function IconInputLagging() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="20" x2="18" y2="10" /><line x1="12" y1="20" x2="12" y2="4" /><line x1="6" y1="20" x2="6" y2="14" />
    </svg>
  );
}
function IconCampaignAdmin() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h9" /><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
    </svg>
  );
}
/** Bulan & bintang — Gangguan Tidur. */
function IconTidur() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
      <path d="M18 3.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z" />
    </svg>
  );
}

/** Higiene Industri — menara pengukuran + gelombang (monitoring faktor lingkungan kerja). */
function IconHigiene() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 21h6" />
      <path d="M9 21V9" />
      <circle cx="9" cy="7" r="2" />
      <path d="M14 9c2 0 3 1.5 3 3s-1 3-3 3" />
      <path d="M17.5 5.5c3 1 4.5 3.8 4.5 6.5s-1.5 5.5-4.5 6.5" />
      <path d="M4 21V15" />
      <path d="M2 15h4" />
    </svg>
  );
}

/** Health Risk Assessment — perisai dengan tanda seru + ikon paparan. */
function IconHra() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2L4 6v6c0 5.5 3.5 10.7 8 12 4.5-1.3 8-6.5 8-12V6z" />
      <path d="M12 8v4" />
      <circle cx="12" cy="15" r="0.8" fill="currentColor" />
    </svg>
  );
}

/** Gizi Kerja — piring nutrisi dan sendok garpu */
function IconGizi() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 2v20" />
      <path d="M22 2v6a4 4 0 0 1-4 4" />
      <path d="M2 2v8a3 3 0 0 0 3 3v9" />
      <path d="M6 2v8" />
      <path d="M4 2v4" />
      <circle cx="12" cy="12" r="4" />
    </svg>
  );
}

/** Layanan Kuratif — stetoskop. */
function IconKuratif() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4.8 4v5a4.2 4.2 0 0 0 8.4 0V4" />
      <path d="M9 13.2V15a5 5 0 0 0 5 5 4 4 0 0 0 4-4v-2" />
      <circle cx="18" cy="7" r="2" />
      <path d="M3.4 4h2.8" />
      <path d="M11.8 4h2.8" />
    </svg>
  );
}

/*   Sidebar Configs */

const ALL_HEADER_NAV: { key: PageTab; label: string; adminOnly: boolean }[] = [
  { key: 'home', label: 'Home', adminOnly: false },
  { key: 'dashboard', label: 'Dashboard', adminOnly: false },
  { key: 'data-entry', label: 'Data Entry', adminOnly: true },
  { key: 'administrator', label: 'Administrator', adminOnly: true },
];

interface SidebarItem {
  key: string;
  label: string;
  icon: React.ReactNode;
  superuserOnly?: boolean;
  adminOnly?: boolean;
  approverOnly?: boolean;   // khusus Manager (dan superuser): persetujuan dokumen
}

function IconPodcast() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <line x1="12" y1="19" x2="12" y2="22" />
    </svg>
  );
}

const HOME_SIDEBAR: SidebarItem[] = [
  { key: 'semua-feed', label: 'Semua Feed', icon: <IconSemuaFeed /> },
  { key: 'health-campaign', label: 'Health Campaign', icon: <IconHealthCampaign /> },
  { key: 'health-talk', label: 'Health Talk', icon: <IconHealthTalk /> },
  { key: 'podcast', label: 'Podcast', icon: <IconPodcast /> },
  { key: 'news', label: 'News', icon: <IconNews /> },
];

/** Laporan Mingguan — kalender dengan tanda centang. */
const DASH_SIDEBAR: SidebarItem[] = [
  { key: 'statistik', label: 'Statistik Kesehatan', icon: <IconStatistik /> },
  { key: 'monitoring', label: 'Monitoring MCU', icon: <IconMonitoring /> },
  { key: 'prokawan-dashboard', label: 'ProKawan', icon: <IconProkawan /> },
  { key: 'layanan-kuratif', label: 'Layanan Kuratif', icon: <IconKuratif /> },
  // Program Inspeksi menggantikan menu SPIP: satu menu, dua tab —
  // "Eksekusi & PICA" (jadwal, PICA, petugas) dan "Kondisi Aset" (isi SPIP:
  // kelengkapan, kelayakan, item rusak/belum tersedia). Keduanya mengukur hal
  // berbeda sehingga tidak boleh saling menggantikan.
  { key: 'inspeksi-dashboard', label: 'Program Inspeksi', icon: <IconSarana /> },
  { key: 'medevac-dashboard', label: 'MEDEVAC', icon: <IconMedevac /> },
  { key: 'higiene-industri', label: 'Higiene Industri', icon: <IconHigiene /> },
  { key: 'gizi-kerja-dashboard', label: 'Gizi Kerja', icon: <IconGizi /> },
  { key: 'fit-to-work-dashboard', label: 'Fit-to-Work', icon: <IconChecklist /> },
  { key: 'mental-health-dashboard', label: 'Kesehatan Mental', icon: <IconBrain /> },
];

/** Ikut ProKawan — kelompok orang bertopeng satu sama lain. */
function IconProkawan() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="9" cy="7.5" r="2.6" /><circle cx="16.5" cy="8.5" r="2.2" />
      <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" />
      <path d="M14 20c0-2.4 1.9-4.4 4.3-4.4" />
    </svg>
  );
}

/** Kepala dengan otak — Kesehatan Mental (input). */
function IconBrain() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9.5 4.5A2.5 2.5 0 0 0 7 7v.2A2.8 2.8 0 0 0 5 10a2.8 2.8 0 0 0 1 2.1A2.8 2.8 0 0 0 5.6 15 2.8 2.8 0 0 0 8 17.7v.3a2.5 2.5 0 0 0 5 .2V4.8a2 2 0 0 0-3.5-1.3z" />
      <path d="M14.5 4.5A2.5 2.5 0 0 1 17 7v.2A2.8 2.8 0 0 1 19 10a2.8 2.8 0 0 1-1 2.1 2.8 2.8 0 0 1 .4 2.9A2.8 2.8 0 0 1 16 17.7v.3a2.5 2.5 0 0 1-5 .2" />
      <path d="M12 8.5h1.5M12 12h2M12 15.5h1.5M10.5 8.5H9M10 12H8" />
    </svg>
  );
}

/** Checklist — Input Jadwal MCU. */
function IconChecklist() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 4H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2" />
      <rect x="9" y="2" width="6" height="4" rx="1" />
      <path d="M8.5 11l1.6 1.6L13 9.8" />
      <path d="M8.5 16h8" />
      <path d="M13 13.6h3.5" />
    </svg>
  );
}

/** Pena di atas lembar — Approval Survey Ergonomi. */
function IconPena() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 3h5a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2h-5" />
      <path d="M3 21l1.2-4.6L15 5.6a1.7 1.7 0 0 1 2.4 0l1 1a1.7 1.7 0 0 1 0 2.4L7.6 19.8 3 21z" />
      <path d="M13.4 7.2l3.4 3.4" />
    </svg>
  );
}

/** Orang dalam lingkaran berpikir — Psikologi Lingkungan Kerja. */
function IconPsikologiLingkungan() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 17v-1.5" />
      <path d="M9.6 9.8a2.4 2.4 0 1 1 3.4 2.2c-.7.4-1 .9-1 1.5" />
      <path d="M3.5 8.5c1.6.6 3 .4 4-.5" />
    </svg>
  );
}

/** Roda gigi — Pengaturan aplikasi. */
function IconSetting() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.82-.33 1.7 1.7 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1-1.51 1.7 1.7 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .33-1.82 1.7 1.7 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.51-1 1.7 1.7 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.82.33h.01a1.7 1.7 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.51h.01a1.7 1.7 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.33 1.82v.01a1.7 1.7 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1z" />
    </svg>
  );
}

/** Register PAK — clipboard dengan checkmark. */
function IconPakRegister() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
      <rect x="8" y="2" width="8" height="4" rx="1" />
      <path d="M9 13l1.5 1.5L13.5 11.5" />
      <path d="M9 17h6" />
    </svg>
  );
}

/** ProKawan — hati dengan garis denyut (monitoring peserta). */
function IconProKawan() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l8.8 8.8 8.8-8.8a5.5 5.5 0 0 0 0-7.8z" />
      <path d="M3.5 12.5h3.2l1.6-3 2.4 6 1.8-3h5.5" />
    </svg>
  );
}

/** Monitoring Karyawan Sakit — tempat tidur dengan tanda denyut. */
function IconKaryawanSakit() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 20V9a2 2 0 0 1 2-2h9a4 4 0 0 1 4 4v9" />
      <path d="M3 16h18M3 20h18" />
      <circle cx="7.5" cy="10.5" r="1.5" />
      <path d="M17 11h4M19 9v4" />
    </svg>
  );
}

/** Sarana & Prasarana — kotak peralatan dengan centang. */
function IconSarana() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
      <path d="M9 14l1.5 1.5L15 12" />
    </svg>
  );
}

/** MEDEVAC — ambulans / evakuasi medis darurat. */
function IconMedevac() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 10H6" />
      <path d="M8 8v4" />
      <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" />
      <path d="M19 18h2a1 1 0 0 0 1-1v-3.6a1 1 0 0 0-.29-.7l-3.4-3.4A1 1 0 0 0 17.6 9H14" />
      <circle cx="7" cy="18" r="2" />
      <circle cx="17" cy="18" r="2" />
    </svg>
  );
}

const ADMIN_SIDEBAR: SidebarItem[] = [
  // Kunjungan Berobat + Inventory digabung menjadi satu menu "Layanan Kuratif"
  // (tab di dalamnya), konsisten dengan sisi dashboard.
  { key: 'layanan-kuratif-admin', label: 'Layanan Kuratif', icon: <IconKuratif /> },
  // Monitoring sakit menindaklanjuti episode karyawan; urutan menu mengikuti alur admin.
  { key: 'karyawan-sakit', label: 'Monitoring Karyawan Sakit', icon: <IconKaryawanSakit /> },
  { key: 'lagging-indicator', label: 'Lagging Indicator', icon: <IconInputLagging /> },
  { key: 'review-mcu', label: 'Review MCU', icon: <IconReviewMCU /> },
  { key: 'prokawan-admin', label: 'ProKawan', icon: <IconProKawan /> },
  // Hearing Conservation + Ergonomi masuk ke menu Higiene Industri.
  { key: 'higiene-industri-admin', label: 'Higiene Industri', icon: <IconHigiene /> },
  // Health Risk Assessment — modul tersendiri (HRA FORM/069 Rev.001)
  { key: 'hra-admin', label: 'Health Risk Assessment', icon: <IconHra /> },
  // Gizi Kerja — modul tersendiri (di bawah Health Risk Assessment)
  { key: 'gizi-kerja-admin', label: 'Gizi Kerja', icon: <IconGizi /> },
  { key: 'health-campaign', label: 'Health Campaign', icon: <IconCampaignAdmin /> },
  { key: 'pak-register', label: 'Register PAK', icon: <IconPakRegister /> },
  // Sarana & Prasarana = seluruh inspeksi digital & kelayakan aset kesehatan kerja:
  // Sarana Klinik, Kotak P3K, Ambulans, Sarana Ergonomi, Register PICA, dan Jadwal Realisasi.
  { key: 'sarana-klinik', label: 'Sarana & Prasarana', icon: <IconSarana /> },
  { key: 'medevac-admin', label: 'MEDEVAC', icon: <IconMedevac /> },
  // Kelola Pengguna kini jadi tab di menu Pengaturan. Halaman Pengaturan bisa dibuka
  // oleh semua role admin; penguncian ke superuser dilakukan di dalam AppSettingsPage
  // (tab Kelola Pengguna non-superuser hanya melihat akunnya sendiri + ubah password).
  { key: 'pengaturan', label: 'Pengaturan', icon: <IconSetting /> },
];
const DATA_ENTRY_SIDEBAR: SidebarItem[] = [
  { key: 'surat-pengantar', label: 'Surat Pengantar MCU', icon: <IconChecklist /> },
  { key: 'input-jadwal-mcu', label: 'Input Jadwal MCU', icon: <IconChecklist /> },
  { key: 'fit-to-work', label: 'Fit-to-Work (FTW)', icon: <IconChecklist /> },
  { key: 'gangguan-tidur', label: 'Gangguan Tidur', icon: <IconTidur /> },
  { key: 'kesehatan-mental', label: 'Kesehatan Mental', icon: <IconBrain /> },
  { key: 'psikologi-lingkungan', label: 'Psikologi Lingkungan Kerja', icon: <IconPsikologiLingkungan /> },
  { key: 'persetujuan-ergonomi', label: 'Approval Survey Ergonomi', icon: <IconPena />, approverOnly: true },
  { key: 'persetujuan-inspeksi', label: 'Approval Inspeksi Lapangan', icon: <IconPena />, approverOnly: true },
];

/*   Content Routers */

function HomeContent() {
  const activeHomeSidebar = useMCUStore((s) => s.activeHomeSidebar);
  return <HomeView activeTab={activeHomeSidebar} />;
}

function DataEntryContent() {
  const activeDataEntrySidebar = useMCUStore((s) => s.activeDataEntrySidebar);
  if (activeDataEntrySidebar === 'fit-to-work') {
    return <div className="admin-form-container"><FitToWorkPage /></div>;
  }
  if (activeDataEntrySidebar === 'gangguan-tidur') {
    return <div className="admin-form-container"><GangguanTidurPage /></div>;
  }
  if (activeDataEntrySidebar === 'kesehatan-mental') {
    return <div className="admin-form-container"><InputMentalHealthPage /></div>;
  }
  // SDS-30 = faktor psikologi lingkungan kerja → menu sendiri (bukan di Kesehatan Mental).
  if (activeDataEntrySidebar === 'psikologi-lingkungan') {
    return <div className="admin-form-container"><InputPsikologiLingkunganPage /></div>;
  }
  if (activeDataEntrySidebar === 'persetujuan-ergonomi') {
    return <div className="admin-form-container" style={{ overflow: 'hidden' }}><ErgoApproval /></div>;
  }
  if (activeDataEntrySidebar === 'persetujuan-inspeksi') {
    return <div className="admin-form-container" style={{ overflow: 'hidden' }}><InspeksiApproval /></div>;
  }
  if (activeDataEntrySidebar === 'surat-pengantar') {
    return <SuratPengantarPage />;
  }
  return activeDataEntrySidebar === 'input-jadwal-mcu'
    ? <div className="admin-form-container"><InputJadwalMCU /></div>
    : null;
}

/*   Fallback saat chunk halaman di-load (React.lazy) */

/**
 * Fallback Suspense — SENGAJA sangat ringan.
 *
 * Tidak meng-import Chart.js, framer-motion, atau komponen berat apa pun:
 * hanya CSS spinner yang sudah ada di globals.css. Jika fallback ini
 * meng-import hal berat, ia akan ikut masuk bundle halaman awal dan
 * menghapus manfaat lazy loading.
 */
function PageFallback() {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        flex: 1,
        minHeight: 0,
        width: '100%',
      }}
    >
      <div className="bm-loading is-card" role="status" aria-live="polite" aria-label="Memuat halaman">
        <div className="bm-loading-spinner">
          <div className="bm-loading-ring" aria-hidden="true" />
          { }
          <img src="/BM.png" alt="" width={48} height={48} className="bm-loading-logo" aria-hidden="true" />
        </div>
        <p className="bm-loading-label">Memuat halaman…</p>
      </div>
    </div>
  );
}

function DashContent() {
  const activeDashSidebar = useMCUStore((s) => s.activeDashSidebar);
  const { user, profile } = useAuth();
  const isLoggedIn = !!user && !!profile;

  useEffect(() => {
    if (!isLoggedIn) {
      clearDashboardDataCache();
      clearMCUDashboardData();
      return;
    }

    const role = profile?.role || '';
    void preloadDashboardData({
      canViewMCU: ['pic', 'administrator', 'superuser'].includes(role),
      canViewInventory: ['administrator', 'superuser'].includes(role),
    }).catch(error => {
      console.error('Gagal memuat data awal dashboard:', error);
    });

    /*
     * PREFETCH BACKGROUND: setelah halaman utama ter-render, download
     * semua chunk komponen dashboard di background. User yang pindah-pindah
     * tab tidak akan lagi mengalami jeda loading karena chunk sudah siap.
     *
     * Jalankan dengan jeda kecil agar tidak bersaing bandwidth dengan
     * fetch data preload.
     */
    const idle = () => {
      void Promise.allSettled([
        import('@/components/dashboard/DashboardView'),
        import('@/components/dashboard/MonitoringMCUTabs'),
        import('@/components/dashboard/LayananKuratifTabs'),
        import('@/components/dashboard/HigieneIndustriTabs'),
        import('@/components/dashboard/ProKawanDashboard'),
        import('@/components/dashboard/ProgramInspeksiTabs'),
        import('@/components/dashboard/MentalHealthDashboard'),
        import('@/components/dashboard/GiziKerjaDashboard'),
        import('@/components/administrator/LaggingIndicatorPage'),
        import('@/components/review-mcu/ReviewMCU'),
      ]);
    };
    // Tunda sampai setelah fetch preload dimulai agar tidak bersaing
    const timer = setTimeout(idle, 1500);
    return () => clearTimeout(timer);
  }, [isLoggedIn, profile?.role]);

  if (!isLoggedIn || profile?.role === 'employee') {
    return null;
  }

  switch (activeDashSidebar) {
    case 'statistik': return <DashboardView />;
    case 'monitoring': return <MonitoringMCUTabs />;
    case 'tindak-lanjut': return <MonitoringMCUTabs initialTab="tindak-lanjut" />;
    case 'layanan-kuratif': return <LayananKuratifTabs />;
    case 'kunjungan': return <LayananKuratifTabs initialTab="kunjungan" />;
    case 'inventory-dashboard': return <LayananKuratifTabs initialTab="inventory" />;
    case 'prokawan-dashboard': return <ProKawanDashboard />;
    // Menu lama "SPIP" dipertahankan sebagai rute agar tautan/bookmark lama
    // tidak rusak; sekarang SPIP tampil sebagai tab "Kondisi Aset".
    case 'spip': return <ProgramInspeksiTabs initialTab="kondisi-aset" />;
    case 'inspeksi-dashboard': return <ProgramInspeksiTabs />;
    case 'medevac-dashboard': return <MedevacDashboard />;
    case 'higiene-industri': return <HigieneIndustriTabs />;
    // ISBB, Getaran, dan Bahan Kimia sudah tampil sebagai tab di dashboard
    // Higiene Industri. Rute di bawah hanya deep-link langsung ke tab terkait
    // (pola yang sama dengan hearing/ergonomi/sanitasi), bukan menu baru,
    // supaya navigasi tidak menduplikasi tab yang sudah ada.
    case 'isbb-dashboard': return <HigieneIndustriTabs initialTab="isbb" />;
    case 'getaran-dashboard': return <HigieneIndustriTabs initialTab="getaran" />;
    case 'kimia-dashboard': return <HigieneIndustriTabs initialTab="kimia" />;
    case 'gizi-kerja-dashboard': return <GiziKerjaDashboard />;
    case 'fit-to-work-dashboard': return <FitToWorkDashboard />;
    case 'hearing-dashboard': return <HigieneIndustriTabs initialTab="hearing" />;
    case 'ergonomi-dashboard': return <HigieneIndustriTabs initialTab="ergonomi" />;
    case 'sanitasi-dashboard': return <HigieneIndustriTabs initialTab="sanitasi" />;
    // SDS-30 = faktor psikologi lingkungan kerja → bagian Higiene Industri.
    case 'mental-health-dashboard': return <MentalHealthDashboard />;
    case 'pemetaan-psikologis': return <HigieneIndustriTabs initialTab="psikologi" />;
    default: return <DashboardView />;
  }
}

/* Admin Toggle Panel: halaman bertumpuk dengan pager navigasi di tepi kanan. */

/**
 * Review MCU — input hasil pemeriksaan.
 *
 * Tab "Follow Up MCU" DIHAPUS: tindak lanjut sekarang dicatat di satu tempat,
 * yaitu menu ProKawan (tabel followups_prokawan), agar baseline MCU dan hasil
 * tindak lanjut tidak terpisah di dua sumber.
 */
function ReviewMCUWithTabs() {
  // Panel form adalah satu-satunya isi di sini; tabel Record MCU ada di panel
  // "DATABASE" milik AdminTogglePanel.
  return (
    <div
      className="admin-form-container"
      style={{ width: '100%', padding: '8px 12px', overflow: 'hidden', flex: 1, minHeight: 0 }}
    >
      <ReviewMCU />
    </div>
  );
}

function AdminTogglePanel({ formContent, tableContents, hasTable, stepLabels }: {
  formContent: React.ReactNode;
  tableContents: React.ReactNode[];
  hasTable: boolean;
  stepLabels?: string[];
}) {
  const [step, setStepState] = useState(0);
  const [arah, setArah] = useState(1);
  const mcuFocusRequest = useMCUStore(s => s.mcuFocusRequest);

  // Klik notifikasi MCU membawa target baris ke tabel "DATABASE". Tanpa ini,
  // panel tetap menampilkan form input dan baris yang diminta tidak terlihat
  // walaupun tabel sudah menyorotnya.
  //
  // Diturunkan (derived) saat render, bukan lewat effect + setState: effect
  // akan merender form lebih dulu baru berpindah panel, dan permintaan baru
  // langsung menimpa halaman yang sedang dilihat tanpa kedip.
  const isMcuNotif = !mcuFocusRequest?.sumber || ['mcu-expired', 'mcu-akan-expired'].includes(mcuFocusRequest.sumber);
  const adaTargetBaris = isMcuNotif && (!!mcuFocusRequest?.nikKaryawan || !!mcuFocusRequest?.nama);
  const [targetTerakhir, setTargetTerakhir] = useState<number | null>(null);
  if (hasTable && adaTargetBaris && targetTerakhir !== mcuFocusRequest!.requestId) {
    setTargetTerakhir(mcuFocusRequest!.requestId);
    setStepState(1);
    setArah(1);
  }

  if (!hasTable) {
    return <>{formContent}</>;
  }

  const panels = [formContent, ...tableContents];
  const total = panels.length;
  const idx = ((step % total) + total) % total;

  const labelHalaman = (i: number) => stepLabels?.[i] ?? `Halaman ${i + 1}`;

  // Satu panah, dua posisi. Di halaman form panah menghadap kanan; di halaman
  // tabel panah menghadap kiri. Varian dipilih dari `arah` sehingga menuju
  // tabel selalu berputar searah jarum jam (0 -> 180) dan kembali ke form
  // selalu berlawanan jarum jam (180 -> 0). Tanpa varian, framer-motion boleh
  // memilih arah putaran terpendek dan animasinya terlihat salah arah.
  // `key` SVG mengikuti halaman sehingga animasi berjalan dari awal setiap
  // perpindahan, termasuk lompatan dari notifikasi MCU.
  const putaran = arah > 0
    ? { initial: { rotate: 0 }, animate: { rotate: 180 } }
    : { initial: { rotate: 180 }, animate: { rotate: 0 } };
  const geser = (delta: 1 | -1) => {
    setArah(delta);
    setStepState((s) => s + delta);
  };

  return (
    <div className="admin-toggle-container">
      <div className="admin-toggle-viewport">
        <AnimatePresence mode="wait" initial={false} custom={arah}>
          <motion.div
            key={step}
            initial={{ opacity: 0, x: arah > 0 ? 40 : -40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: arah > 0 ? -40 : 40 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="admin-toggle-motion"
          >
            {panels[idx]}
          </motion.div>
        </AnimatePresence>
      </div>

      <button
        type="button"
        className="admin-toggle-arrow"
        onClick={() => geser(idx === 0 ? 1 : -1)}
        title={idx === 0 ? `Lihat ${labelHalaman(1)}` : `Kembali ke ${labelHalaman(0)}`}
        aria-label={idx === 0 ? `Lihat ${labelHalaman(1)}` : `Kembali ke ${labelHalaman(0)}`}
      >
        <motion.svg
          key={`${idx}-${arah}`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          initial={putaran.initial}
          animate={putaran.animate}
          transition={{ duration: 0.3, ease: 'easeInOut' }}
        >
          <polyline points="9 6 15 12 9 18" />
        </motion.svg>
      </button>
    </div>
  );
}

function AdminContent() {
  const activeAdminSidebar = useMCUStore((s) => s.activeAdminSidebar);
  const setActiveAdminSidebar = useMCUStore((s) => s.setActiveAdminSidebar);
  const { role, isAdmin, isSuperuser } = useAuth();

  if (!['administrator', 'superuser'].includes(role || '')) {
    return null;
  }

  // Kelola Pengguna kini menjadi tab di dalam menu Pengaturan. Semua role admin
  // (superuser/administrator) dapat membuka halaman ini; penguncian ke superuser
  // dilakukan di dalam AppSettingsPage (non-superuser hanya melihat akun sendiri
  // + ubah password di tab Kelola Pengguna).
  if (activeAdminSidebar === 'pengaturan' || activeAdminSidebar === 'kelola-pengguna') {
    return <div className="admin-form-container"><AppSettingsPage /></div>;
  }

  if (activeAdminSidebar === 'layanan-kuratif-admin') {
    return <AdminLayananKuratif />;
  }

  if (activeAdminSidebar === 'higiene-industri-admin') {
    return <AdminHigieneIndustri />;
  }

  if (activeAdminSidebar === 'hra-admin') {
    return <HraAdminTabs />;
  }

  if (activeAdminSidebar === 'gizi-kerja-admin') {
    return <AdminGiziKerja />;
  }

  if (activeAdminSidebar === 'pak-register') {
    return <PakRegister />;
  }

  if (activeAdminSidebar === 'prokawan-admin') {
    return <AdminProKawan />;
  }

  if (activeAdminSidebar === 'karyawan-sakit') {
    return <MonitoringKaryawanSakit />;
  }

  if (activeAdminSidebar === 'sarana-klinik') {
    return <SaranaKlinikWithChecklist initialTab="sarana-klinik" />;
  }

  if (activeAdminSidebar === 'medevac-admin') {
    return <MedevacAdminTab onBukaPica={() => setActiveAdminSidebar('pica')} />;
  }

  if (activeAdminSidebar === 'program-inspeksi') {
    return <SaranaKlinikWithChecklist initialTab="jadwal" />;
  }

  if (activeAdminSidebar === 'pica') {
    return <SaranaKlinikWithChecklist initialTab="pica" />;
  }

  if (activeAdminSidebar === 'checklist-fasilitas' || activeAdminSidebar === 'checklist-p3k') {
    return <SaranaKlinikWithChecklist initialTab="p3k" />;
  }

  if (activeAdminSidebar === 'checklist-ambulans') {
    return <SaranaKlinikWithChecklist initialTab="ambulans" />;
  }

  if (activeAdminSidebar === 'checklist-ergonomi') {
    return <SaranaKlinikWithChecklist initialTab="ergonomi" />;
  }

  const panels: Record<string, { form: React.ReactNode; tables: React.ReactNode[]; hasTable: boolean; labels?: string[] }> = {
    'lagging-indicator': {
      hasTable: true,
      labels: ['Lagging Indicator', 'Data Kesehatan', 'Σ Man Power'],
      form: <LaggingIndicatorPage />,
      tables: [
        <div className="admin-form-container" key="kesehatan"><DataKesehatanTable canEdit={isAdmin} /></div>,
        <div className="admin-form-container" key="manpower"><DataManPowerTable canEdit={isAdmin} /></div>,
      ],
    },
    'review-mcu': {
      hasTable: true,
      labels: ['Form Input', 'DATABASE'],
      form: <ReviewMCUWithTabs />,
      tables: [<div className="admin-form-container" key="mcu"><RecordMCUTable /></div>],
    },
    'health-campaign': {
      hasTable: false,
      form: <HealthCampaignForm />,
      tables: [],
    },
  };

  const panel = panels[activeAdminSidebar] || panels['review-mcu'];
  return (
    <AdminTogglePanel
      formContent={panel.form}
      tableContents={panel.tables}
      hasTable={panel.hasTable}
      stepLabels={panel.labels}
    />
  );
}

/*   Login Popup (Apple-style) */

/** Syarat password yang belum terpenuhi — ditampilkan sebagai tooltip di bawah kolom. */
function passwordIssues(password: string): string[] {
  const issues: string[] = [];
  if (password.length < PASSWORD_POLICY.minLength) issues.push(`minimal ${PASSWORD_POLICY.minLength} karakter`);
  if (!/[a-z]/.test(password)) issues.push('huruf kecil');
  if (!/[A-Z]/.test(password)) issues.push('huruf besar');
  if (!/\d/.test(password)) issues.push('angka');
  if (!PASSWORD_POLICY.specialCharRegex.test(password)) issues.push('karakter khusus');
  return issues;
}

function PasswordRulesTooltip({ id, password }: { id: string; password: string }) {
  const issues = password ? passwordIssues(password) : [];
  if (issues.length === 0) return null;
  return (
    <div id={id} role="alert" className="login-password-tip">
      <AlertCircle size={12} aria-hidden="true" />
      <span>Password belum memenuhi: {issues.join(', ')}.</span>
    </div>
  );
}

function LoginPopup({ onClose }: { onClose: () => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<"login"|"register">("login");
  const { popup, popupState, closePopup } = usePopup();
  const [regNik, setRegNik] = useState("");
  const [regNama, setRegNama] = useState("");
  const [regJabatan, setRegJabatan] = useState("");
  const [regDepartment, setRegDepartment] = useState("");
  const [regJobsite, setRegJobsite] = useState("");
  const [regEmployee, setRegEmployee] = useState<{
    nama: string;
    job_position: string;
    department?: string;
    site_name: string;
    lookupToken: string;
  } | null>(null);
  const [regCandidates, setRegCandidates] = useState<NonNullable<typeof regEmployee>[]>([]);
  const [regLookupStatus, setRegLookupStatus] = useState<'idle' | 'searching' | 'found' | 'select' | 'not_found' | 'error'>('idle');
  const [regLookupError, setRegLookupError] = useState('');
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [pulsing, setPulsing] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.querySelector<HTMLInputElement>('.login-input')?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }

      if (event.key !== 'Tab' || !dialogRef.current) return;

      const focusableElements = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )).filter((element) => element.getClientRects().length > 0);
      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];

      if (!firstElement || !lastElement) {
        event.preventDefault();
        dialogRef.current.focus();
      } else if (event.shiftKey && (document.activeElement === firstElement || !dialogRef.current.contains(document.activeElement))) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && (document.activeElement === lastElement || !dialogRef.current.contains(document.activeElement))) {
        event.preventDefault();
        firstElement.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      previousFocus?.focus();
    };
  }, [onClose]);

  useEffect(() => {
    const query = regNik.trim();
    const searchBy = /^\d{16}$/.test(query)
      ? 'national_id'
      : /^\d+$/.test(query)
        ? 'nik'
        : 'nama';
    const isSearchable = searchBy === 'national_id'
      || (searchBy === 'nik' && /^\d{4,15}$/.test(query))
      || (searchBy === 'nama' && query.length >= 3);

    setRegEmployee(null);
    setRegCandidates([]);
    if (!isSearchable) {
      setRegLookupStatus('idle');
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setRegLookupStatus('searching');
      setRegLookupError('');
      try {
        const response = await fetch('/api/employee/register-lookup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query, searchBy }),
          signal: controller.signal,
        });
        const payload = await response.json();
        if (response.status === 404) {
          setRegLookupStatus('not_found');
          setRegLookupError(payload.error || 'Karyawan tidak ditemukan.');
          return;
        }
        if (!response.ok || !payload.success || !Array.isArray(payload.data)) {
          throw new Error(payload.error || 'Karyawan tidak ditemukan.');
        }
        if (controller.signal.aborted) return;
        const employees = payload.data.filter((employee: NonNullable<typeof regEmployee>) =>
          employee.lookupToken && employee.nama,
        );
        if (employees.length === 0) {
          setRegLookupStatus('not_found');
          setRegLookupError('Data karyawan belum lengkap untuk pendaftaran.');
          return;
        }
        if (employees.length === 1) {
          const employee = employees[0];
          setRegEmployee(employee);
          setRegNama(employee.nama);
          setRegJabatan(employee.job_position || '');
          setRegDepartment(employee.department || '');
          setRegJobsite(employee.site_name || '');
          setRegLookupStatus('found');
        } else {
          setRegCandidates(employees);
          setRegLookupStatus('select');
        }
      } catch (lookupError) {
        if (controller.signal.aborted) return;
        setRegLookupStatus('error');
        setRegLookupError(lookupError instanceof Error ? lookupError.message : 'Lookup karyawan gagal.');
      }
    }, 350);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [regNik]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    // Login hanya memberi peringatan aturan password (tooltip), tidak memblokir:
    // akun lama bisa saja memiliki password yang dibuat sebelum aturan ini berlaku.
    setPasswordTouched(true);
    setLoading(true);

    try {
      const response = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'login', username, password }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.session) {
        setError(payload.error || 'Login gagal.');
        return;
      }
      const { error: sessionError } = await supabase.auth.setSession({
        access_token: payload.session.access_token,
        refresh_token: payload.session.refresh_token,
      });
      if (sessionError) {
        setError(sessionError.message);
        return;
      }
      const returnTo = new URLSearchParams(window.location.search).get('returnTo');
      if (returnTo?.startsWith('/kuesioner')) {
        window.location.assign(returnTo);
      } else {
        setUsername('');
        setPassword('');
        onClose();
      }
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : 'Terjadi kesalahan. Coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <motion.div
      className="login-overlay login-popup-overlay"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <motion.div
        className="login-card login-popup-card"
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="login-dialog-title"
        style={{ position: 'relative' }}
        initial={{ opacity: 0, scale: 0.95, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 16 }}
        transition={{ type: 'spring', stiffness: 450, damping: 32 }}
      >
        {/* macOS Window Title Bar */}
        <div className="login-card-header">
          <div style={{ width: 44 }} />
          <span
            id="login-dialog-title"
            style={{
              fontSize: 13.5,
              fontWeight: 700,
              color: 'var(--foreground)',
              letterSpacing: '-0.01em',
              textAlign: 'center',
            }}
          >
            {mode === 'login' ? 'Masuk' : 'Pendaftaran Baru'}
          </span>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            title="Tutup (Esc)"
            style={{
              width: 44,
              height: 44,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 6,
              border: 'none',
              background: 'transparent',
              color: 'var(--muted-foreground)',
              cursor: 'pointer',
              padding: 0,
              transition: 'background 0.15s ease, color 0.15s ease',
            }}
          >
            <X size={15} />
          </button>
        </div>

        <div className="login-card-body">
          <div className="login-brand-mark">
            <img
              src="/BM.png"
              alt="Logo BM"
              width={56}
              height={56}
              className="login-logo-rotating"
            />
          </div>

          {mode === 'login' ? (
          <>
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column' }}>
            <div className="login-input-group">
              <label className="login-input-label" htmlFor="login-username">NIK Karyawan atau Email</label>
              <input
                id="login-username"
                type="text"
                className="login-input"
                placeholder="NIK atau Email"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
              />
            </div>
            <div className="login-input-group">
              <label className="login-input-label" htmlFor="login-password">Kata Sandi</label>
              <PasswordInput
                id="login-password"
                className="login-input"
                placeholder="Kata sandi"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onBlur={() => setPasswordTouched(true)}
                aria-describedby={passwordTouched && password ? 'login-password-tip' : undefined}
                aria-invalid={passwordTouched && passwordIssues(password).length > 0 ? true : undefined}
                autoComplete="current-password"
              />
              {passwordTouched && <PasswordRulesTooltip id="login-password-tip" password={password} />}
            </div>
            {error && (
              <p className="login-error-msg" style={{ marginBottom: 12 }}>{error}</p>
            )}
            <button
              type="submit"
              className={`login-btn${pulsing ? ' is-pulsing' : ''}`}
              disabled={loading}
              onClick={() => {
                setPulsing(true);
                setTimeout(() => setPulsing(false), 500);
              }}
            >
              {loading ? 'Memproses...' : 'Sign In'}
            </button>
          </form>
          </>
          ) : (
          <>
          <form onSubmit={async (e) => {
            e.preventDefault();
            setError('');
            const registerIssues = passwordIssues(regPassword);
            if (registerIssues.length > 0) {
              setPasswordTouched(true);
              setError(`Password belum memenuhi syarat: ${registerIssues.join(', ')}.`);
              return;
            }
            setLoading(true);
            try {
              const res = await fetch('/api/notifications', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  /* register via notifications API */
                  email: regEmail,
                  password: regPassword,
                  full_name: regNama,
                  role: 'employee',
                  employee_lookup_token: regEmployee?.lookupToken,
                }),
              });
              const json = await res.json();
              if (!json.success) throw new Error(json.error || 'Gagal mendaftar');
              setMode('login');
              setError('');
              popup({ type: 'success', title: 'Pendaftaran berhasil', message: 'Silakan login dengan akun yang baru didaftarkan.' });
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Gagal mendaftar');
            } finally {
              setLoading(false);
            }
          }} style={{ display: 'flex', flexDirection: 'column' }}>
            <div className="login-input-group">
              <label className="login-input-label" htmlFor="register-employee-search">Cari NIK KTP, NIK Karyawan, atau Nama *</label>
              <input
                id="register-employee-search"
                type="text"
                className="login-input"
                placeholder="NIK KTP, NIK Karyawan, atau Nama"
                value={regNik}
                onChange={(e) => {
                  const val = e.target.value;
                  setRegNik(val);
                  setRegEmployee(null);
                  setRegCandidates([]);
                  setRegNama('');
                  setRegJabatan('');
                  setRegDepartment('');
                  setRegJobsite('');
                  setRegLookupStatus('idle');
                  setRegLookupError('');
                }}
              />
              {regLookupStatus === 'searching' && (
                <div style={{ marginTop: 6, fontSize: 11, color: 'var(--muted-foreground)' }}>Memeriksa data karyawan…</div>
              )}
              {regLookupStatus === 'select' && (
                <div style={{ display: 'grid', gap: 6, marginTop: 8 }}>
                  <span style={{ fontSize: 11, color: 'var(--muted-foreground)' }}>Beberapa karyawan cocok. Pilih yang sesuai:</span>
                  {regCandidates.map((employee) => (
                    <button
                      key={employee.lookupToken}
                      type="button"
                      onClick={() => {
                        setRegEmployee(employee);
                        setRegNama(employee.nama);
                        setRegJabatan(employee.job_position || '');
                        setRegDepartment(employee.department || '');
                        setRegJobsite(employee.site_name || '');
                        setRegLookupStatus('found');
                        setRegLookupError('');
                      }}
                      style={{
                        padding: '8px 10px',
                        border: '1px solid var(--border)',
                        borderRadius: 7,
                        background: 'var(--background)',
                        color: 'var(--foreground)',
                        textAlign: 'left',
                        cursor: 'pointer',
                      }}
                    >
                      <strong>{employee.nama}</strong>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4, fontSize: 10.5 }}>
                        <span style={{ padding: '1px 6px', borderRadius: 4, background: 'rgba(52,152,219,0.08)', color: '#2980b9', border: '1px solid rgba(52,152,219,0.2)' }}>
                          Jabatan: {employee.job_position || '-'}
                        </span>
                        <span style={{ padding: '1px 6px', borderRadius: 4, background: 'rgba(155,89,182,0.08)', color: '#8e44ad', border: '1px solid rgba(155,89,182,0.2)' }}>
                          Dept: {employee.department || '-'}
                        </span>
                        <span style={{ padding: '1px 6px', borderRadius: 4, background: 'rgba(46,204,113,0.08)', color: '#27ae60', border: '1px solid rgba(46,204,113,0.2)' }}>
                          Site: {employee.site_name || '-'}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
              {regNama && (
                <div style={{
                  marginTop: 8,
                  padding: '8px 10px',
                  borderRadius: 8,
                  background: 'var(--muted)',
                  border: '1px solid var(--border)',
                  fontSize: 11,
                }}>
                  <div style={{ fontWeight: 700, fontSize: 12, color: 'var(--foreground)', marginBottom: 4 }}>
                    ✓ {regNama}
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: 10.5 }}>
                    <span style={{ color: 'var(--muted-foreground)' }}>
                      <b>Jabatan:</b> {regJabatan || '-'}
                    </span>
                    <span style={{ color: 'var(--muted-foreground)' }}>
                      <b>Departemen:</b> {regDepartment || '-'}
                    </span>
                    <span style={{ color: 'var(--muted-foreground)' }}>
                      <b>Site:</b> {regJobsite || '-'}
                    </span>
                  </div>
                </div>
              )}
              {regLookupError && (
                <div role="status" style={{ marginTop: 6, fontSize: 11, color: '#dc2626' }}>{regLookupError}</div>
              )}
            </div>
            <div className="login-input-group">
              <label className="login-input-label" htmlFor="register-email">Email *</label>
              <input id="register-email" type="email" className="login-input" placeholder="Email" value={regEmail} onChange={(e) => setRegEmail(e.target.value)} required />
            </div>
            <div className="login-input-group">
              <label className="login-input-label" htmlFor="register-password">Password *</label>
              <PasswordInput
                id="register-password"
                className="login-input"
                placeholder="Password"
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                onBlur={() => setPasswordTouched(true)}
                aria-describedby={passwordTouched && regPassword ? 'register-password-tip' : undefined}
                aria-invalid={passwordTouched && passwordIssues(regPassword).length > 0 ? true : undefined}
                required
                minLength={8}
                autoComplete="new-password"
              />
              {passwordTouched && <PasswordRulesTooltip id="register-password-tip" password={regPassword} />}
            </div>
            {error && <p className="login-error-msg">{error}</p>}
            <button type="submit" className="login-btn" disabled={loading}>
              {loading ? 'Memproses...' : 'Daftarkan Akun'}
            </button>
          </form>
          </>
          )}

          {/* Tab Switcher persis model header-nav (Capsule Pill) */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginTop: 16,
              width: '100%',
            }}
          >
            <nav className="header-nav login-mode-tabs">
              <button
                type="button"
                onClick={() => { setMode('login'); setError(''); setPasswordTouched(false); }}
                className={`header-nav-item${mode === 'login' ? ' active' : ''}`}
                aria-pressed={mode === 'login'}
              >
                <span>Login</span>
              </button>
              <button
                type="button"
                onClick={() => { setMode('register'); setError(''); setPasswordTouched(false); }}
                className={`header-nav-item${mode === 'register' ? ' active' : ''}`}
                aria-pressed={mode === 'register'}
              >
                <span>Pendaftaran Baru</span>
              </button>
            </nav>
          </div>

          <p className="login-footer-text" style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--border)', fontSize: 10.5, color: 'var(--muted-foreground)', textAlign: 'center', lineHeight: 1.4 }}>
            System Management OHIH PT. Bagong Dekaka Makmur
          </p>
          <Popup state={popupState} closePopup={closePopup} />
        </div>
      </motion.div>
    </motion.div>
  );
}

/*   Main Page */

export default function Home() {
  const store = useMCUStore();
  // Selector terpisah: referensi setter stabil, sehingga dependensi useCallback di bawah
  // eksplisit (tidak bergantung pada objek store yang dibuat ulang tiap render).
  const setActiveHomeSidebar = useMCUStore((s) => s.setActiveHomeSidebar);
  const setActiveDashSidebar = useMCUStore((s) => s.setActiveDashSidebar);
  const setActiveDataEntrySidebar = useMCUStore((s) => s.setActiveDataEntrySidebar);
  const setActiveAdminSidebar = useMCUStore((s) => s.setActiveAdminSidebar);
  const { theme, setTheme } = useTheme();
  const { user, profile, loading: authLoading, isSuperuser, role } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [showLogin, setShowLogin] = useState(false);
  // Mode guest: pemilih instrumen kuesioner (3 pilihan) sebelum verifikasi token.
  const [showQuestionnairePicker, setShowQuestionnairePicker] = useState(false);

  const isLoggedIn = !!user && !!profile;
  const activePage = !isLoggedIn ? 'home' : store.activePage;

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('login') === '1') {
      const timer = setTimeout(() => setShowLogin(true), 0);
      return () => clearTimeout(timer);
    }
  }, []);

  // Arahkan otomatis ke Home bila halaman aktif tidak sesuai wewenang role / guest.
  useEffect(() => {
    if (authLoading) return;
    if (!isLoggedIn) {
      if (store.activePage !== 'home') store.setActivePage('home');
      return;
    }
    if (role === 'employee' && !['home', 'data-entry'].includes(store.activePage)) {
      store.setActivePage('home');
      return;
    }
    if (store.activePage === 'administrator' && !['administrator', 'superuser'].includes(role || '')) {
      store.setActivePage('home');
      return;
    }
    if (store.activePage === 'dashboard' && !['pic', 'hc', 'manager', 'administrator', 'superuser'].includes(role || '')) {
      store.setActivePage('home');
      return;
    }
    if (store.activePage === 'data-entry' && !['employee', 'pic', 'hc', 'manager', 'administrator', 'superuser'].includes(role || '')) {
      store.setActivePage('home');
    }
  }, [authLoading, isLoggedIn, role, store]);

  // Reset sub-sidebar to topmost when main page changes
  // Use ref to avoid infinite loop (don't depend on store object)
  const resetSidebar = useCallback((page: string) => {
    if (page === 'home') setActiveHomeSidebar('semua-feed');
    else if (page === 'dashboard') setActiveDashSidebar('statistik');
    else if (page === 'data-entry') setActiveDataEntrySidebar(role === 'employee' ? 'input-jadwal-mcu' : 'surat-pengantar');
    else if (page === 'administrator') setActiveAdminSidebar('layanan-kuratif-admin');
  }, [role, setActiveHomeSidebar, setActiveDashSidebar, setActiveDataEntrySidebar, setActiveAdminSidebar]);

  useEffect(() => {
    if (useMCUStore.getState().skipSidebarReset) {
      useMCUStore.setState({ skipSidebarReset: false });
      return;
    }
    resetSidebar(activePage);
  }, [activePage, resetSidebar]);

  // Role-based header nav: menu tanpa wewenang disembunyikan total. Mode tamu (belum login) header bersih tanpa menu button.
  const headerNav = ALL_HEADER_NAV.filter((item) => {
    if (!isLoggedIn) return false;
    if (role === 'employee') return item.key === 'home' || item.key === 'data-entry';
    if (item.key === 'administrator') return ['administrator', 'superuser'].includes(role || '');
    if (item.key === 'dashboard') return ['pic', 'hc', 'manager', 'administrator', 'superuser'].includes(role || '');
    if (item.key === 'data-entry') return ['employee', 'pic', 'hc', 'manager', 'administrator', 'superuser'].includes(role || '');
    return true;
  });

  // Role-based sidebar items
  const getSidebarItems = (): SidebarItem[] => {
    if (activePage === 'home') return HOME_SIDEBAR;
    if (activePage === 'dashboard') {
      return DASH_SIDEBAR;
    }
    if (activePage === 'data-entry') {
      return DATA_ENTRY_SIDEBAR.filter((item) => {
        if (item.approverOnly && !['manager', 'superuser'].includes(role || '')) return false;
        if (item.key === 'surat-pengantar' && role === 'employee') return false;
        return true;
      });
    }
    // Administrator sidebar — filter by role
    return ADMIN_SIDEBAR.filter((item) => {
      if (item.superuserOnly && !isSuperuser) return false;
      return true;
    });
  };

  const sidebarItems = getSidebarItems();

  const activeSidebarKey =
    activePage === 'home' ? store.activeHomeSidebar :
    activePage === 'dashboard' ? store.activeDashSidebar :
    activePage === 'data-entry' ? store.activeDataEntrySidebar :
    store.activeAdminSidebar;

  // Konten di-remount hanya saat halaman/menu sidebar berganti. Home mengatur tab-nya sendiri.
  const pageTransitionKey = activePage === 'home' ? 'home' : `${activePage}:${activeSidebarKey}`;

  const handleNav = (tab: PageTab) => {
    if (!isLoggedIn && tab !== 'home') return;
    if (role === 'employee' && !['home', 'data-entry'].includes(tab)) return;
    if (tab === 'administrator' && !['administrator', 'superuser'].includes(role || '')) return;
    if (tab === 'dashboard' && !['pic', 'hc', 'manager', 'administrator', 'superuser'].includes(role || '')) return;
    if (tab === 'data-entry' && !['employee', 'pic', 'hc', 'manager', 'administrator', 'superuser'].includes(role || '')) return;
    store.setActivePage(tab);
    setMobileOpen(false);
  };

  const handleSidebarClick = (key: string) => {
    if (activePage === 'home') store.setActiveHomeSidebar(key as HomeSidebar);
    else if (activePage === 'dashboard') store.setActiveDashSidebar(key as DashSidebar);
    else if (activePage === 'data-entry') store.setActiveDataEntrySidebar(key as DataEntrySidebar);
    else store.setActiveAdminSidebar(key as AdminSidebar);
    setMobileOpen(false);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setShowLogin(false);
    // If on admin page, redirect to home
    if (activePage === 'administrator' || activePage === 'data-entry') {
      store.setActivePage('home');
    }
  };

  const { settings } = useAppSettings();
  const branding = settings.branding;
  const appTitle = branding?.namaAplikasi || 'BG-Health v2';
  const logoPerusahaan = branding?.logoPerusahaanUrl || '/LogoBDM.png';
  const logoBus = branding?.logoBusUrl || '/Bus2023.png';
  const logoBestK3 = branding?.logoBestK3Url || '/BestK3.png';
  const logoTuwuh = branding?.logoTuwuhUrl || '/TuwuhLanNgrembaka_float.png';

  // Get user display name and initials
  const displayName = profile?.full_name || profile?.username || 'User';
  const roleLabel = profile?.role === 'superuser' ? 'Superuser'
    : profile?.role === 'administrator' ? 'QSHE Medic'
      : profile?.role === 'hc' ? 'HC (Human Capital)'
        : profile?.role === 'pic' ? 'PIC Site'
          : profile?.role === 'employee' ? 'Employee'
            : profile?.role === 'manager' ? 'Manager' : 'Akun dinonaktifkan';

  return (
    <div className="app-shell">
      <div className={"sidebar-overlay" + (mobileOpen ? ' show' : '')} onClick={() => setMobileOpen(false)} />
      <button className="hamburger" onClick={() => setMobileOpen(!mobileOpen)} aria-label="Buka menu navigasi">
        <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" /></svg>
      </button>

      <aside className={"sidebar" + (mobileOpen ? ' open' : '')}>
        <div className="sidebar-head">
          <div className="sidebar-logo-wrap">
            { }
            <img src={logoPerusahaan} alt="Logo Perusahaan" width={160} height={44} className="sidebar-logo-img" />
          </div>
        </div>

        {/* Bus image - full width, reduced height, 85% opacity */}
        <div style={{ padding: '0 12px', flexShrink: 0 }}>
          { }
          <img src={logoBus} alt="Armada Bus Bagong" width={216} height={80} style={{ width: '100%', height: 80, objectFit: 'cover', objectPosition: 'center', opacity: 0.85, borderRadius: 6, display: 'block' }} />
        </div>

        <div className="sidebar-label">{appTitle}</div>
        <nav className="sidebar-nav">
          {sidebarItems.map((item) => (
            <button
              key={item.key}
              className={`nav-btn${activeSidebarKey === item.key ? ' active' : ''}`}
              onClick={() => handleSidebarClick(item.key)}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        {/* Pintu masuk kuesioner tersedia di bagian atas konten Home. */}

        {/* Slogan / Tuwuh image : above login */}
        <div className="sidebar-tuwuh-wrap">
          { }
          <img src={logoTuwuh} alt="Logo Tuwuh" width={120} height={40} className="sidebar-tuwuh-img" />
        </div>

        <div className="sidebar-footer">
          {isLoggedIn ? (
            <div className="sidebar-account">
              <div className="sidebar-avatar">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
              </div>
              <div className="sidebar-account-info">
                <div className="sidebar-account-name">{displayName}</div>
                <div className="sidebar-account-role">{roleLabel}</div>
              </div>
              <button className="sidebar-logout-btn" onClick={handleLogout} aria-label="Keluar" title="Keluar">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
            </button>
            </div>
          ) : (
            <button className="sidebar-login-btn" onClick={() => setShowLogin(true)}>
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" /><polyline points="10 17 15 12 10 7" /><line x1="15" y1="12" x2="3" y2="12" />
              </svg>
              <span>Masuk</span>
            </button>
          )}
        </div>
      </aside>

      <div className="main">
        <div className="header">
          <div className="header-top">
            <div className="header-left-spacer" />
            <span className="mobile-header-title">
              {headerNav.find((n) => n.key === activePage)?.label ?? (isLoggedIn ? 'OHIH' : '')}
            </span>
            {headerNav.length > 0 && (
              <nav className="header-nav">
                {headerNav.map((item) => (
                  <button
                    key={item.key}
                    className={`header-nav-item${activePage === item.key ? ' active' : ''}`}
                    onClick={() => handleNav(item.key)}
                  >
                    <span>{item.label}</span>
                  </button>
                ))}
              </nav>
            )}
            <div className="header-right">
              { }
              <img src={logoBestK3} alt="BestK3" width={75} height={28} className="header-right-logo" />
              {isLoggedIn && (
                <NotificationBell
                  isSuperuser={isSuperuser}
                  // Notifikasi tindak lanjut untuk QSHE Medic, PIC, HC & Superuser.
                  canMedic={['superuser', 'administrator', 'pic', 'hc'].includes(role ?? '')}
                />
              )}
              <button
                className="theme-btn"
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                aria-label="Ganti Tema"
                title="Ganti Tema"
              >
                {theme === 'dark'
                  ? <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="#FDCB6E" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="5" /><line x1="12" y1="1" x2="12" y2="3" /><line x1="12" y1="21" x2="12" y2="23" /><line x1="4.22" y1="4.22" x2="5.64" y2="5.64" /><line x1="18.36" y1="18.36" x2="19.78" y2="19.78" /><line x1="1" y1="12" x2="3" y2="12" /><line x1="21" y1="12" x2="23" y2="12" /><line x1="4.22" y1="19.78" x2="5.64" y2="18.36" /><line x1="18.36" y1="5.64" x2="19.78" y2="4.22" /></svg>
                  : <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="#6366F1" strokeWidth="2" strokeLinecap="round"><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" /></svg>
                }
              </button>
            </div>
          </div>
        </div>

        <div className="page-content has-content" style={{ position: 'relative' }}>
          {/*
            Transisi halaman tanpa kedip: konten lama diganti langsung oleh konten baru
            (tidak ada fase "kosong" seperti AnimatePresence mode="wait"), lalu konten baru
            hanya melakukan fade/slide masuk yang sangat singkat lewat CSS.
          */}
          <div
            key={pageTransitionKey}
            className="page-transition"
            style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, width: '100%' }}
          >
            {activePage === 'home' && !isLoggedIn && (
              <section className="questionnaire-entry" aria-labelledby="questionnaire-entry-title">
                <div className="questionnaire-entry-copy">
                  <h2 id="questionnaire-entry-title">Kuesioner Mandiri</h2>
                  <p>Pilih kuesioner kesehatan untuk diisi tanpa login.</p>
                </div>
                <button
                  type="button"
                  className="questionnaire-entry-button"
                  onClick={() => { setMobileOpen(false); setShowQuestionnairePicker(true); }}
                  aria-haspopup="dialog"
                >
                  Isi Kuisioner Tanpa Login
                </button>
              </section>
            )}
            {/*
              Suspense: komponen halaman di-load on-demand (React.lazy).
              Fallback sengaja sangat ringan (spinner CSS, tanpa dependensi)
              agar tidak menambah bundle halaman awal.
            */}
            <Suspense fallback={<PageFallback />}>
              {activePage === 'home' ? <HomeContent />
                : activePage === 'dashboard' ? <DashContent />
                : activePage === 'data-entry' ? <DataEntryContent />
                : activePage === 'administrator' ? <AdminContent />
                : null}
            </Suspense>
          </div>
        </div>
      </div>

      {/* iOS-style Bottom Tab Bar (Mobile <=1023px) — hanya tampil saat login */}
      {isLoggedIn && headerNav.length > 0 && (
        <nav className="mobile-bottom-nav" aria-label="Navigasi Utama">
          {headerNav.map((item) => {
            const Icon =
              item.key === 'home' ? HomeIcon
              : item.key === 'dashboard' ? LayoutDashboard
              : item.key === 'data-entry' ? ClipboardEdit
              : ShieldCheck;
            const isActive = activePage === item.key;
            return (
              <button
                key={item.key}
                type="button"
                className={`mobile-bottom-nav-item${isActive ? ' active' : ''}`}
                onClick={() => handleNav(item.key)}
              >
                <Icon size={18} strokeWidth={isActive ? 2.4 : 1.9} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      <AnimatePresence>
        {showLogin && <LoginPopup onClose={() => setShowLogin(false)} />}
        {!isLoggedIn && (
          <QuestionnairePicker open={showQuestionnairePicker} onClose={() => setShowQuestionnairePicker(false)} />
        )}
      </AnimatePresence>
    </div>
  );
}
