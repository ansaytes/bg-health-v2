'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Copy,
  Edit2,
  Layers,
  Loader2,
  MessageCircle,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Send,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import CenteredTabs, { type CenteredTabItem } from '@/components/ui/centered-tabs';
import EmployeeLookupInput, { type EmployeeData } from '@/components/administrator/EmployeeLookupInput';
import ParameterChecklistModal from '@/components/settings/ParameterChecklistModal';
import { authFetch } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-context';
import { useMCUStore } from '@/lib/store';
import {
  buildWaLink,
  formatDokterRujukan,
  hitungKebutuhanDanSelisihPaket,
  isWaitingStatus,
  STATUS_PENGANTAR_META,
  type MasterDokterRujukan,
  type MasterFaskesMcu,
  type MasterKategoriMcu,
  type MasterMatrixMcu,
  type MasterParameterMcu,
  type ModePemeriksaan,
  type StatusSuratPengantar,
  type SuratPengantarBatchItem,
  type SuratPengantarConfig,
  type SuratPengantarItem,
  type VendorPaketMcu,
} from '@/lib/surat-pengantar';
import { buildBatchPrintHtml, buildSinglePrintHtml } from '@/lib/surat-pengantar-print';

type ActiveTab = 'daftar' | 'ajukan' | 'batch';
type TimePeriod = 'today' | 'week' | 'month' | 'all';

interface LookupEmployee {
  id: string;
  nik_karyawan: string;
  nik_ktp: string;
  nama: string;
  jenis_kelamin: string;
  jabatan: string;
  departemen: string;
  site: string;
  client: string;
  area: string;
  usia: number | null;
  employment_status: string;
}

interface RecentSubmission {
  id: string;
  no_surat: string | null;
  jenis_pengantar: string;
  faskes_tujuan: string;
  paket_nama: string | null;
  tanggal_rencana: string;
  status: string;
  created_by_name: string | null;
  created_at: string;
  nama: string;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function fmtTanggal(v: string | null | undefined): string {
  if (!v) return '-';
  const d = new Date(`${String(v).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return String(v);
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function SuratPengantarPage() {
  const { role, profile, user } = useAuth();
  const draftFromReview = useMCUStore((s) => s.suratPengantarDraft);
  const setDraftFromReview = useMCUStore((s) => s.setSuratPengantarDraft);
  const mcuFocusRequest = useMCUStore((s) => s.mcuFocusRequest);

  const isMedic = role === 'superuser' || role === 'administrator';
  const canCreate = role === 'superuser' || role === 'administrator' || role === 'hc' || role === 'pic';

  const [tab, setTab] = useState<ActiveTab>('daftar');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toastMsg, setToastMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Master Data dari DB (Zero Hardcode)
  const [faskesList, setFaskesList] = useState<MasterFaskesMcu[]>([]);
  const [paketList, setPaketList] = useState<VendorPaketMcu[]>([]);
  const [kategoriList, setKategoriList] = useState<MasterKategoriMcu[]>([]);
  const [matrixList, setMatrixList] = useState<MasterMatrixMcu[]>([]);
  const [paramList, setParamList] = useState<MasterParameterMcu[]>([]);
  const [dokterList, setDokterList] = useState<MasterDokterRujukan[]>([]);
  const [siteList, setSiteList] = useState<string[]>([]);
  const [config, setConfig] = useState<SuratPengantarConfig>({
    nomor_prefix: 'MC',
    nomor_kode_perusahaan: 'QSHE-BDM',
    nomor_kode_lokasi: 'HO',
    riwayat_hari: 30,
    metode_pembayaran: ['Perusahaan', 'Mandiri', 'BPJS'],
    template_wa: '',
  });

  // Transaksi Data
  const [items, setItems] = useState<SuratPengantarItem[]>([]);
  const [batches, setBatches] = useState<SuratPengantarBatchItem[]>([]);
  const [tabelSiap, setTabelSiap] = useState(true);

  // Filter Daftar
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [jenisFilter, setJenisFilter] = useState<string>('ALL');
  const [period, setPeriod] = useState<TimePeriod>('all');

  // Form Pengajuan / Edit
  const [editingId, setEditingId] = useState<string | null>(null);
  const [lookupQ, setLookupQ] = useState('');
  const [recentHistory, setRecentHistory] = useState<RecentSubmission[]>([]);
  const [identityUnlocked, setIdentityUnlocked] = useState(false);
  const [empStatus, setEmpStatus] = useState<string>('Aktif');

  const [jenisKode, setJenisKode] = useState('');
  const [isCalon, setIsCalon] = useState(false);
  const [nikKaryawan, setNikKaryawan] = useState('');
  const [nikKtp, setNikKtp] = useState('');
  const [nama, setNama] = useState('');
  const [jenisKelamin, setJenisKelamin] = useState('');
  const [usia, setUsia] = useState('');
  const [jabatan, setJabatan] = useState('');
  const [departemen, setDepartemen] = useState('');
  const [site, setSite] = useState('');
  const [client, setClient] = useState('');
  const [area, setArea] = useState('');
  const [mcuRecordId, setMcuRecordId] = useState<string | null>(null);
  const [tglMcu, setTglMcu] = useState('');

  const [isMutasi, setIsMutasi] = useState(false);
  const [siteAsal, setSiteAsal] = useState('');
  const [siteTujuan, setSiteTujuan] = useState('');

  const [faskesId, setFaskesId] = useState('');
  const [faskesNama, setFaskesNama] = useState('');
  const [isFaskesLain, setIsFaskesLain] = useState(false);
  const [alamatFaskes, setAlamatFaskes] = useState('');
  const [metodePembayaran, setMetodePembayaran] = useState('');
  const [tanggalRencana, setTanggalRencana] = useState(todayIso());

  const [modePemeriksaan, setModePemeriksaan] = useState<ModePemeriksaan>('PAKET');
  const [paketVendorId, setPaketVendorId] = useState('');
  const [paketNama, setPaketNama] = useState('');
  const [paketText, setPaketText] = useState('');
  const [parameterTambahan, setParameterTambahan] = useState('');
  const [parameterAbnormal, setParameterAbnormal] = useState('');
  const [dokterSelected, setDokterSelected] = useState<string[]>([]);
  const [checklistIds, setChecklistIds] = useState<string[]>([]);
  const [writeInValues, setWriteInValues] = useState<Record<string, string>>({});
  const [clModalOpen, setClModalOpen] = useState(false);
  const [paragraf, setParagraf] = useState('');
  const [catatanPic, setCatatanPic] = useState('');

  // Soft-block duplicate override
  const [dupConflictMsg, setDupConflictMsg] = useState('');
  const [canOverrideDup, setCanOverrideDup] = useState(false);
  const [alasanOverride, setAlasanOverride] = useState('');
  const [saving, setSaving] = useState(false);

  // Medic Approval / Lengkapi Modal
  const [approvalItem, setApprovalItem] = useState<SuratPengantarItem | null>(null);
  const [approvalNote, setApprovalNote] = useState('');
  const [approving, setApproving] = useState(false);

  // Batch Modal
  const [batchModalGroup, setBatchModalGroup] = useState<{
    site: string;
    faskes: string;
    tanggal: string;
    items: SuratPengantarItem[];
  } | null>(null);
  const [batchSelectedIds, setBatchSelectedIds] = useState<Set<string>>(new Set());
  const [batchGenerating, setBatchGenerating] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [masterRes, listRes] = await Promise.all([
        authFetch('/api/surat-pengantar/master'),
        authFetch('/api/surat-pengantar'),
      ]);

      const kats = (masterRes.kategoris ?? []) as MasterKategoriMcu[];
      const fasks = (masterRes.faskes ?? []) as MasterFaskesMcu[];
      const sites = (masterRes.sites ?? []) as string[];
      const cfg = (masterRes.config ?? {}) as SuratPengantarConfig;

      setFaskesList(fasks);
      setPaketList((masterRes.pakets ?? []) as VendorPaketMcu[]);
      setKategoriList(kats);
      setMatrixList((masterRes.matrices ?? []) as MasterMatrixMcu[]);
      setParamList((masterRes.parameters ?? []) as MasterParameterMcu[]);
      setDokterList((masterRes.dokters ?? []) as MasterDokterRujukan[]);
      setSiteList(sites);
      setConfig(cfg);

      setItems(Array.isArray(listRes.data) ? (listRes.data as SuratPengantarItem[]) : []);
      setBatches(Array.isArray(listRes.batches) ? (listRes.batches as SuratPengantarBatchItem[]) : []);
      setTabelSiap(listRes.tabelSiap !== false);

      setMetodePembayaran((prev) => prev || cfg.metode_pembayaran?.[0] || 'Perusahaan');
      setSite((prev) => prev || (role === 'pic' && profile?.site ? profile.site : sites[0] || 'HEAD OFFICE'));
      setJenisKode((prev) => prev || kats[0]?.kode || '');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat data modul Surat Pengantar.');
    } finally {
      setLoading(false);
    }
  }, [profile?.site, role]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setApprovalItem(null);
        setBatchModalGroup(null);
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, []);

  useEffect(() => {
    if (!mcuFocusRequest || mcuFocusRequest.sumber !== 'surat-pengantar') return;
    const q = (mcuFocusRequest.nama || mcuFocusRequest.nikKaryawan || '').trim();
    if (q) {
      setTab('daftar');
      setSearch(q);
      setStatusFilter('ALL');
    }
  }, [mcuFocusRequest]);

  // Terima draft dari ReviewMCU (Follow Up)
  useEffect(() => {
    if (!draftFromReview) return;
    setTab('ajukan');
    setEditingId(null);
    setJenisKode(draftFromReview.jenis_pengantar);
    setIsCalon(draftFromReview.is_calon_karyawan);
    setNikKaryawan(draftFromReview.nik_karyawan || '');
    setNikKtp(draftFromReview.nik_ktp || '');
    setNama(draftFromReview.nama || '');
    setJenisKelamin(draftFromReview.jenis_kelamin || '');
    setUsia(draftFromReview.usia || '');
    setJabatan(draftFromReview.jabatan || '');
    setDepartemen(draftFromReview.departemen || '');
    setSite(draftFromReview.site || siteList[0] || 'HEAD OFFICE');
    setClient(draftFromReview.client || '');
    setArea(draftFromReview.area || '');
    setMcuRecordId(draftFromReview.mcu_record_id || null);
    setTglMcu(draftFromReview.tgl_mcu || '');
    setParameterAbnormal(draftFromReview.parameter_abnormal || '');
    setIdentityUnlocked(false);
    const matchedKat = kategoriList.find((k) => k.kode === draftFromReview.jenis_pengantar);
    if (matchedKat?.template_paragraf) setParagraf(matchedKat.template_paragraf);
    setDraftFromReview(null);
  }, [draftFromReview, kategoriList, setDraftFromReview, siteList]);

  const kategoriMap = useMemo(() => {
    const m = new Map<string, MasterKategoriMcu>();
    for (const k of kategoriList) m.set(k.kode, k);
    return m;
  }, [kategoriList]);

  const faskesMap = useMemo(() => {
    const m = new Map<string, MasterFaskesMcu>();
    for (const f of faskesList) m.set(f.id, f);
    return m;
  }, [faskesList]);

  const selectedKategori = kategoriMap.get(jenisKode) || null;
  const selectedFaskesObj = faskesId ? faskesMap.get(faskesId) || null : null;

  const isFollowUpMode =
    Boolean(selectedKategori?.butuh_dokter_rujukan) &&
    !Boolean(selectedFaskesObj?.pakai_template_paket_untuk_followup);

  const vendorPaketsForSelected = useMemo(
    () => paketList.filter((p) => p.faskes_id === faskesId && p.aktif),
    [paketList, faskesId],
  );

  // Set-Difference Engine otomatis saat Kategori / Vendor / Paket / Site / Client / Jabatan berubah
  const selisihEngine = useMemo(() => {
    return hitungKebutuhanDanSelisihPaket({
      kategori: selectedKategori,
      matrices: matrixList,
      allParams: paramList,
      vendorPakets: vendorPaketsForSelected,
      selectedPaketId: paketVendorId || null,
      site,
      client,
      jabatan,
    });
  }, [selectedKategori, matrixList, paramList, vendorPaketsForSelected, paketVendorId, site, client, jabatan]);

  // Sinkronkan rekomendasi paket & selisih otomatis ketika belum mode manual edit
  useEffect(() => {
    if (editingId || modePemeriksaan !== 'PAKET' || isFollowUpMode) return;
    if (selisihEngine.selectedPaket) {
      if (!paketVendorId) setPaketVendorId(selisihEngine.selectedPaket.id);
      setPaketNama(selisihEngine.selectedPaket.nama_paket);
      setPaketText(selisihEngine.coveredParamNames.join('\n'));
      setParameterTambahan(selisihEngine.selisihTambahanNames.join(', '));
    } else if (selisihEngine.requiredParamNames.length > 0) {
      setPaketNama('');
      setPaketText(selisihEngine.requiredParamNames.join('\n'));
      setParameterTambahan('');
    }
  }, [
    editingId,
    isFollowUpMode,
    modePemeriksaan,
    paketVendorId,
    selisihEngine.coveredParamNames,
    selisihEngine.requiredParamNames,
    selisihEngine.selisihTambahanNames,
    selisihEngine.selectedPaket,
  ]);

  const availableKategoris = useMemo(() => {
    const isNonAktif = isCalon || (empStatus && empStatus !== 'Aktif');
    return kategoriList.filter((k) => {
      if (k.target_status_karyawan === 'SEMUA') return true;
      return isNonAktif
        ? k.target_status_karyawan === 'NON_AKTIF_CALON'
        : k.target_status_karyawan === 'AKTIF';
    });
  }, [kategoriList, isCalon, empStatus]);

  async function handleEmployeeSelected(emp: EmployeeData) {
    setNikKaryawan(emp.nik || '');
    setNikKtp(emp.national_id || '');
    setNama(emp.nama || '');
    setJenisKelamin(
      emp.gender === 'L' ? 'Laki - Laki' : emp.gender === 'P' ? 'Perempuan' : emp.gender || '',
    );
    setJabatan(emp.job_position || '');
    setDepartemen(emp.department || '');
    if (emp.site_name) setSite(emp.site_name);
    setIdentityUnlocked(false);
    setIsCalon(false);
    if (isMutasi && emp.site_name) setSiteAsal(emp.site_name);

    const q = (emp.nik || emp.national_id || emp.nama || '').trim();
    if (!q) return;
    try {
      const res = await authFetch(`/api/surat-pengantar/lookup?q=${encodeURIComponent(q)}`);
      setRecentHistory((res.recent_submissions ?? []) as RecentSubmission[]);
      const detail = (res.employees ?? [])[0] as LookupEmployee | undefined;
      if (detail) {
        if (detail.usia != null) setUsia(String(detail.usia));
        if (detail.client) setClient(detail.client);
        if (detail.area) setArea(detail.area);
        setEmpStatus(detail.employment_status || 'Aktif');
        const nonAktif = detail.employment_status !== 'Aktif';
        setIsCalon(nonAktif);
        setIdentityUnlocked(nonAktif);
      }
    } catch {
      // Abaikan kegagalan riwayat agar tidak memblokir form pengajuan
    }
  }

  function handleSelectFaskes(id: string) {
    if (id === '__LAIN__') {
      setFaskesId('');
      setIsFaskesLain(true);
      setFaskesNama('');
      setAlamatFaskes('');
      setPaketVendorId('');
      return;
    }
    setIsFaskesLain(false);
    setFaskesId(id);
    const f = faskesMap.get(id);
    if (f) {
      setFaskesNama(f.nama);
      setAlamatFaskes(f.alamat || '');
    }
    setPaketVendorId('');
  }

  function handleSelectKategori(kode: string) {
    setJenisKode(kode);
    setDupConflictMsg('');
    setCanOverrideDup(false);
    const k = kategoriMap.get(kode);
    if (k?.template_paragraf) setParagraf(k.template_paragraf);
    setPaketVendorId('');
  }

  function resetForm() {
    setEditingId(null);
    setLookupQ('');
    setRecentHistory([]);
    setIdentityUnlocked(false);
    setEmpStatus('Aktif');
    setIsCalon(false);
    setNikKaryawan('');
    setNikKtp('');
    setNama('');
    setJenisKelamin('');
    setUsia('');
    setJabatan('');
    setDepartemen('');
    setClient('');
    setArea('');
    setMcuRecordId(null);
    setTglMcu('');
    setIsMutasi(false);
    setSiteAsal('');
    setSiteTujuan('');
    setPaketVendorId('');
    setPaketNama('');
    setPaketText('');
    setParameterTambahan('');
    setParameterAbnormal('');
    setDokterSelected([]);
    setChecklistIds([]);
    setWriteInValues({});
    setCatatanPic('');
    setDupConflictMsg('');
    setCanOverrideDup(false);
    setAlasanOverride('');
  }

  async function handleSubmit(withOverride = false) {
    setSaving(true);
    setToastMsg(null);
    try {
      const paketArr = paketText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);

      const payload = {
        id: editingId,
        jenis_pengantar: jenisKode,
        is_calon_karyawan: isCalon,
        nik_karyawan: nikKaryawan,
        nik_ktp: nikKtp,
        nama,
        jenis_kelamin: jenisKelamin,
        usia: usia ? Number(usia) : null,
        jabatan,
        departemen,
        site,
        client,
        area,
        mcu_record_id: mcuRecordId,
        tgl_mcu: tglMcu || null,
        faskes_id: faskesId || null,
        faskes_tujuan: faskesNama,
        alamat_faskes: alamatFaskes,
        metode_pembayaran: metodePembayaran,
        tanggal_rencana: tanggalRencana,
        is_mutasi: isMutasi,
        site_asal: isMutasi ? siteAsal || site : null,
        site_tujuan: isMutasi ? siteTujuan : null,
        mode_pemeriksaan: modePemeriksaan,
        paket_vendor_id: paketVendorId || null,
        paket_nama: paketNama,
        paket_pemeriksaan: paketArr,
        parameter_tambahan: parameterTambahan,
        parameter_abnormal: parameterAbnormal,
        dokter_rujukan: dokterSelected,
        checklist_parameter_ids: checklistIds,
        paragraf_pendukung: paragraf,
        catatan_pic: catatanPic,
        override_duplikat: withOverride,
        alasan_override: withOverride ? alasanOverride : null,
      };

      if (editingId) {
        await authFetch('/api/surat-pengantar', {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setToastMsg({ ok: true, text: 'Perubahan pengajuan berhasil disimpan.' });
      } else {
        await authFetch('/api/surat-pengantar', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setToastMsg({ ok: true, text: 'Pengajuan Surat Pengantar berhasil dikirim ke antrian Medic.' });
      }
      resetForm();
      setTab('daftar');
      await loadAll();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Gagal menyimpan pengajuan.';
      if (/sudah pernah dibuat/i.test(msg)) {
        setDupConflictMsg(msg);
        setCanOverrideDup(isMedic);
      } else {
        setToastMsg({ ok: false, text: msg });
      }
    } finally {
      setSaving(false);
    }
  }

  function startEdit(item: SuratPengantarItem) {
    setEditingId(item.id);
    setJenisKode(item.jenis_pengantar);
    setIsCalon(item.is_calon_karyawan);
    setNikKaryawan(item.nik_karyawan);
    setNikKtp(item.nik_ktp);
    setNama(item.nama);
    setJenisKelamin(item.jenis_kelamin);
    setUsia(item.usia != null ? String(item.usia) : '');
    setJabatan(item.jabatan);
    setDepartemen(item.departemen);
    setSite(item.site);
    setClient(item.client);
    setArea(item.area);
    setIsMutasi(item.is_mutasi);
    setSiteAsal(item.site_asal);
    setSiteTujuan(item.site_tujuan);
    setFaskesId(item.faskes_id || '');
    setFaskesNama(item.faskes_tujuan);
    setIsFaskesLain(!item.faskes_id);
    setAlamatFaskes(item.alamat_faskes);
    setMetodePembayaran(item.metode_pembayaran);
    setTanggalRencana(item.tanggal_rencana);
    setModePemeriksaan(item.mode_pemeriksaan);
    setPaketVendorId(item.paket_vendor_id || '');
    setPaketNama(item.paket_nama);
    setPaketText((item.paket_pemeriksaan || []).join('\n'));
    setParameterTambahan(item.parameter_tambahan);
    setParameterAbnormal(item.parameter_abnormal);
    setDokterSelected(item.dokter_rujukan || []);
    setChecklistIds(item.checklist_parameter_ids || []);
    setParagraf(item.paragraf_pendukung);
    setCatatanPic(item.catatan_pic);
    setIdentityUnlocked(true);
    setTab('ajukan');
  }

  async function handleDelete(item: SuratPengantarItem) {
    if (!window.confirm(`Hapus pengajuan atas nama "${item.nama}"?`)) return;
    try {
      await authFetch(`/api/surat-pengantar?id=${encodeURIComponent(item.id)}`, {
        method: 'DELETE',
      });
      setToastMsg({ ok: true, text: 'Pengajuan berhasil dihapus.' });
      await loadAll();
    } catch (e) {
      setToastMsg({ ok: false, text: e instanceof Error ? e.message : 'Gagal menghapus pengajuan.' });
    }
  }

  async function handleApproveReject(action: 'medic_approve' | 'medic_reject') {
    if (!approvalItem) return;
    if (action === 'medic_reject' && !approvalNote.trim()) {
      setToastMsg({ ok: false, text: 'Catatan alasan penolakan wajib diisi.' });
      return;
    }
    setApproving(true);
    try {
      await authFetch('/api/surat-pengantar', {
        method: 'PATCH',
        body: JSON.stringify({
          id: approvalItem.id,
          action,
          catatan: approvalNote.trim(),
        }),
      });
      setApprovalItem(null);
      setApprovalNote('');
      setToastMsg({
        ok: true,
        text:
          action === 'medic_approve'
            ? 'Surat Pengantar disetujui dan nomor surat diterbitkan.'
            : 'Pengajuan ditolak.',
      });
      await loadAll();
    } catch (e) {
      setToastMsg({ ok: false, text: e instanceof Error ? e.message : 'Gagal memproses.' });
    } finally {
      setApproving(false);
    }
  }

  async function printSingle(item: SuratPengantarItem) {
    let qrDataUrl = '';
    if (item.status === 'DISETUJUI' && item.verify_sig) {
      const url = `${window.location.origin}/verifikasi-surat?id=${encodeURIComponent(item.id)}&sig=${encodeURIComponent(item.verify_sig)}`;
      qrDataUrl = await QRCode.toDataURL(url, { width: 160, margin: 1 });
    }
    const html = buildSinglePrintHtml(
      item,
      qrDataUrl,
      kategoriMap.get(item.jenis_pengantar) || null,
      item.faskes_id ? faskesMap.get(item.faskes_id) || null : null,
    );
    const win = window.open('', '_blank', 'width=960,height=720');
    if (win) {
      win.document.write(html);
      win.document.close();
      setTimeout(() => win.print(), 300);
    }
  }

  async function printBatch(batch: SuratPengantarBatchItem) {
    const members = items.filter((i) => i.batch_id === batch.id);
    let qrDataUrl = '';
    if (batch.status === 'DISETUJUI' && batch.verify_sig) {
      const url = `${window.location.origin}/verifikasi-surat?id=${encodeURIComponent(batch.id)}&sig=${encodeURIComponent(batch.verify_sig)}`;
      qrDataUrl = await QRCode.toDataURL(url, { width: 160, margin: 1 });
    }
    const html = buildBatchPrintHtml(batch, members, qrDataUrl, kategoriMap);
    const win = window.open('', '_blank', 'width=1024,height=720');
    if (win) {
      win.document.write(html);
      win.document.close();
      setTimeout(() => win.print(), 300);
    }
  }

  function handleShareWa(item: SuratPengantarItem) {
    const verifyUrl =
      item.status === 'DISETUJUI' && item.verify_sig
        ? `${window.location.origin}/verifikasi-surat?id=${encodeURIComponent(item.id)}&sig=${encodeURIComponent(item.verify_sig)}`
        : '';
    const link = buildWaLink(item.pemohon_phone, config.template_wa, {
      pemohon: item.created_by_name,
      nama: item.nama,
      nik: item.nik_karyawan || item.nik_ktp,
      kategori: kategoriMap.get(item.jenis_pengantar)?.nama_label || item.jenis_pengantar,
      faskes: item.faskes_tujuan,
      no_surat: item.no_surat || '-',
      link: verifyUrl,
    });
    if (!link) {
      setToastMsg({
        ok: false,
        text: 'Nomor WhatsApp pemohon belum terdaftar di data karyawan.',
      });
      return;
    }
    window.open(link, '_blank', 'noopener,noreferrer');
  }

  // Filter berdasarkan waktu
  const periodFiltered = useMemo(() => {
    if (period === 'all') return items;
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return items.filter((i) => {
      const dt = new Date(i.created_at);
      if (Number.isNaN(dt.getTime())) return false;
      if (period === 'today') return dt >= startOfToday;
      if (period === 'week') {
        const wAgo = new Date(startOfToday.getTime() - 7 * 86400000);
        return dt >= wAgo;
      }
      if (period === 'month') {
        return dt.getMonth() === now.getMonth() && dt.getFullYear() === now.getFullYear();
      }
      return true;
    });
  }, [items, period]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return periodFiltered.filter((i) => {
      if (statusFilter === 'WAITING' && !isWaitingStatus(i.status)) return false;
      if (statusFilter !== 'ALL' && statusFilter !== 'WAITING' && i.status !== statusFilter) {
        return false;
      }
      if (jenisFilter !== 'ALL' && i.jenis_pengantar !== jenisFilter) return false;
      if (!q) return true;
      return (
        i.nama.toLowerCase().includes(q) ||
        i.nik_karyawan.toLowerCase().includes(q) ||
        i.nik_ktp.toLowerCase().includes(q) ||
        (i.no_surat || '').toLowerCase().includes(q) ||
        i.faskes_tujuan.toLowerCase().includes(q)
      );
    });
  }, [periodFiltered, statusFilter, jenisFilter, search]);

  // Statistik Mini Dashboard
  const stats = useMemo(() => {
    const total = periodFiltered.length;
    const waiting = periodFiltered.filter((i) => isWaitingStatus(i.status)).length;
    const done = periodFiltered.filter((i) => i.status === 'DISETUJUI').length;
    const vendorCounts = new Map<string, number>();
    for (const i of periodFiltered) {
      vendorCounts.set(i.faskes_tujuan, (vendorCounts.get(i.faskes_tujuan) || 0) + 1);
    }
    const topVendor = Array.from(vendorCounts.entries()).sort((a, b) => b[1] - a[1])[0];
    return { total, waiting, done, topVendor };
  }, [periodFiltered]);

  // Deteksi Grup Batch Tersedia (Site + Vendor + Tanggal sama, minimal 2 waiting)
  const batchGroups = useMemo(() => {
    const map = new Map<
      string,
      { site: string; faskes: string; tanggal: string; items: SuratPengantarItem[] }
    >();
    for (const it of items) {
      if (!isWaitingStatus(it.status)) continue;
      const kat = kategoriMap.get(it.jenis_pengantar);
      const fk = it.faskes_id ? faskesMap.get(it.faskes_id) : null;
      if (kat && !kat.izinkan_batch && !fk?.pakai_template_paket_untuk_followup) continue;
      const key = `${it.site}||${it.faskes_tujuan}||${it.tanggal_rencana}`;
      if (!map.has(key)) {
        map.set(key, {
          site: it.site,
          faskes: it.faskes_tujuan,
          tanggal: it.tanggal_rencana,
          items: [],
        });
      }
      map.get(key)!.items.push(it);
    }
    return Array.from(map.values()).filter((g) => g.items.length >= 2);
  }, [items, kategoriMap, faskesMap]);

  async function handleGenerateBatch() {
    if (batchSelectedIds.size < 2) return;
    setBatchGenerating(true);
    try {
      await authFetch('/api/surat-pengantar/batch', {
        method: 'POST',
        body: JSON.stringify({ ids: Array.from(batchSelectedIds) }),
      });
      setBatchModalGroup(null);
      setBatchSelectedIds(new Set());
      setToastMsg({ ok: true, text: 'Surat Pengantar Batch berhasil diterbitkan.' });
      await loadAll();
    } catch (e) {
      setToastMsg({ ok: false, text: e instanceof Error ? e.message : 'Gagal menerbitkan batch.' });
    } finally {
      setBatchGenerating(false);
    }
  }

  if (!tabelSiap) {
    return (
      <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-6 text-xs text-foreground">
        Tabel modul Surat Pengantar belum tersedia. Jalankan Schema.sql dan Seed_SuratPengantar.sql di database.
      </div>
    );
  }

  return (
    <div
      className="relative review-mcu-page app-settings-page space-y-4"
      style={{ overflowY: 'auto', maxHeight: '100%' }}
    >
      {/* Header & Navigasi Tab */}
      <CenteredTabs
        tabs={[
          { key: 'daftar', label: 'Daftar Surat', count: items.length },
          ...(canCreate ? [{ key: 'ajukan' as ActiveTab, label: editingId ? 'Edit Pengajuan' : 'Ajukan Surat' }] : []),
          { key: 'batch', label: 'Arsip Batch', count: batches.length },
        ] satisfies CenteredTabItem<ActiveTab>[]}
        active={tab}
        onChange={(next) => {
          if (next === 'ajukan' && tab !== 'ajukan') resetForm();
          setTab(next);
        }}
        ariaLabel="Navigasi Surat Pengantar MCU"
        compact
      />

      <div className="app-settings-heading">
        <div>
          <h1 className="m-0 text-[15px] font-bold text-foreground">Surat Pengantar MCU &amp; Follow Up</h1>
          <p className="m-0 text-[11px] text-muted-foreground">
            Pengajuan dinamis berbasis MoU vendor, matrix standar, dan validasi digital QR.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          aria-label="Muat ulang data"
          className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground"
        >
          <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
        </button>
      </div>

      {toastMsg && (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs ${
            toastMsg.ok
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-red-500/40 bg-red-500/10 text-red-600'
          }`}
        >
          <span>{toastMsg.text}</span>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            aria-label="Tutup notifikasi"
            className="cursor-pointer p-1"
          >
            <X className="size-4" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-xl border border-border bg-card py-16 text-xs text-muted-foreground">
          <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
          Memuat data Surat Pengantar MCU...
        </div>
      ) : error ? (
        <div role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 p-6 text-xs text-red-600">
          {error}
        </div>
      ) : null}

      {/* TAB DAFTAR & ANALITIK */}
      {!loading && !error && tab === 'daftar' && (
        <div className="space-y-4">
          {/* Mini Dashboard */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border border-border bg-card p-3.5">
              <div className="text-[11px] font-semibold text-muted-foreground">Total Pengajuan</div>
              <div className="mt-1 text-2xl font-bold text-foreground">{stats.total}</div>
            </div>
            <div className="rounded-xl border border-border bg-card p-3.5">
              <div className="text-[11px] font-semibold text-muted-foreground">Menunggu Medic</div>
              <div className="mt-1 text-2xl font-bold text-amber-600">{stats.waiting}</div>
            </div>
            <div className="rounded-xl border border-border bg-card p-3.5">
              <div className="text-[11px] font-semibold text-muted-foreground">Disetujui &amp; Terbit</div>
              <div className="mt-1 text-2xl font-bold text-emerald-600">{stats.done}</div>
            </div>
            <div className="rounded-xl border border-border bg-card p-3.5">
              <div className="text-[11px] font-semibold text-muted-foreground">Vendor Terbanyak</div>
              <div className="mt-1 truncate text-sm font-bold text-foreground">
                {stats.topVendor ? `${stats.topVendor[0]} (${stats.topVendor[1]})` : '-'}
              </div>
            </div>
          </div>

          {/* Notifikasi Batch Tersedia untuk Medic */}
          {isMedic && batchGroups.length > 0 && (
            <div className="rounded-xl border border-primary/40 bg-primary/5 p-3.5">
              <div className="mb-2 flex items-center gap-2 text-xs font-bold text-primary">
                <Layers className="size-4" aria-hidden="true" />
                {batchGroups.length} Grup Batch Tersedia (Site + Vendor + Tanggal Sama)
              </div>
              <div className="flex flex-wrap gap-2">
                {batchGroups.map((g) => (
                  <button
                    key={`${g.site}-${g.faskes}-${g.tanggal}`}
                    type="button"
                    onClick={() => {
                      setBatchModalGroup(g);
                      setBatchSelectedIds(new Set(g.items.map((x) => x.id)));
                    }}
                    className="min-h-[40px] cursor-pointer rounded-lg border border-primary/40 bg-card px-3 text-left text-xs hover:bg-primary/10"
                  >
                    <span className="font-bold text-foreground">{g.site}</span> | {g.faskes} ({fmtTanggal(g.tanggal)}){' '}
                    <span className="ml-1 rounded bg-primary px-1.5 py-0.5 text-[10px] font-bold text-primary-foreground">
                      {g.items.length} orang
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Filter Bar */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari Nama, NIK, No. Surat, atau Vendor..."
                aria-label="Cari pengajuan"
                className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-xs text-foreground"
              />
            </div>
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value as TimePeriod)}
              aria-label="Filter periode"
              className="h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground"
            >
              <option value="all">Semua Waktu</option>
              <option value="today">Hari Ini</option>
              <option value="week">7 Hari Terakhir</option>
              <option value="month">Bulan Ini</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter status"
              className="h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground"
            >
              <option value="ALL">Semua Status</option>
              <option value="WAITING">Menunggu Persetujuan</option>
              <option value="DISETUJUI">Disetujui</option>
              <option value="DITOLAK">Ditolak</option>
            </select>
            <select
              value={jenisFilter}
              onChange={(e) => setJenisFilter(e.target.value)}
              aria-label="Filter kategori"
              className="h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground"
            >
              <option value="ALL">Semua Kategori</option>
              {kategoriList.map((k) => (
                <option key={k.kode} value={k.kode}>
                  {k.nama_label}
                </option>
              ))}
            </select>
          </div>

          {/* List Pengajuan */}
          {filteredItems.length === 0 ? (
            <div className="rounded-xl border border-border bg-card p-10 text-center text-xs text-muted-foreground">
              Tidak ada pengajuan surat pengantar yang sesuai filter.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredItems.map((item) => {
                const stMeta =
                  STATUS_PENGANTAR_META[item.status as StatusSuratPengantar] ||
                  STATUS_PENGANTAR_META.MENUNGGU_MEDIC;
                const katObj = kategoriMap.get(item.jenis_pengantar);
                const waiting = isWaitingStatus(item.status);
                const isOwnerWaiting = item.created_by === user?.id && waiting;
                const canEditItem = isMedic || isOwnerWaiting;
                const canDeleteItem = isMedic || isOwnerWaiting;

                return (
                  <article
                    key={item.id}
                    className="rounded-xl border border-border bg-card p-4 transition-colors"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (item.no_surat) {
                              void navigator.clipboard.writeText(item.no_surat);
                              setToastMsg({ ok: true, text: `Nomor surat ${item.no_surat} disalin.` });
                            }
                          }}
                          className="cursor-pointer font-mono text-xs font-bold text-primary hover:underline"
                          title="Salin nomor surat"
                        >
                          {item.no_surat || 'DRAFT (BELUM TERBIT)'}
                        </button>
                        <span
                          className="rounded px-2 py-0.5 text-[10px] font-bold"
                          style={{ color: stMeta.color, backgroundColor: stMeta.bg }}
                        >
                          {stMeta.label}
                        </span>
                        <span className="rounded border border-border bg-muted/40 px-2 py-0.5 text-[10px] font-semibold text-foreground">
                          {katObj?.short_label || item.jenis_pengantar}
                        </span>
                        {item.is_mutasi && (
                          <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                            MUTASI: {item.site_asal} -&gt; {item.site_tujuan}
                          </span>
                        )}
                        {item.override_duplikat && (
                          <span className="rounded bg-red-500/15 px-2 py-0.5 text-[10px] font-bold text-red-600">
                            Override Duplikat
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          const n = item.nik_karyawan || item.nik_ktp;
                          if (n) {
                            void navigator.clipboard.writeText(n);
                            setToastMsg({ ok: true, text: `NIK ${n} disalin.` });
                          }
                        }}
                        className="inline-flex cursor-pointer items-center gap-1 rounded border border-border bg-background px-2 py-1 text-[11px] font-mono text-muted-foreground hover:text-foreground"
                      >
                        <Copy className="size-3" aria-hidden="true" />
                        {item.nik_karyawan || item.nik_ktp || '-'}
                      </button>
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
                      <div>
                        <h3 className="text-sm font-bold text-foreground">
                          {item.nama}{' '}
                          {item.usia ? (
                            <span className="text-xs font-normal text-muted-foreground">({item.usia} Th)</span>
                          ) : null}
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          {item.jabatan || '-'} | {item.site} {item.client ? `(${item.client})` : ''}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Vendor: <strong className="text-foreground">{item.faskes_tujuan}</strong> | Rencana:{' '}
                          <strong className="text-foreground">{fmtTanggal(item.tanggal_rencana)}</strong> |{' '}
                          {item.metode_pembayaran}
                        </p>
                      </div>

                      <div className="text-xs text-muted-foreground space-y-1">
                        {item.paket_nama && (
                          <div>
                            Paket: <strong className="text-foreground">{item.paket_nama}</strong>
                          </div>
                        )}
                        {item.parameter_tambahan && (
                          <div>
                            Pemeriksaan Tambahan:{' '}
                            <strong className="text-foreground">{item.parameter_tambahan}</strong>
                          </div>
                        )}
                        {item.parameter_abnormal && (
                          <div>
                            Temuan Abnormal: <strong className="text-foreground">{item.parameter_abnormal}</strong>
                          </div>
                        )}
                        {item.dokter_rujukan && item.dokter_rujukan.length > 0 && (
                          <div>
                            Dokter Rujukan:{' '}
                            <strong className="text-foreground">{formatDokterRujukan(item.dokter_rujukan)}</strong>
                          </div>
                        )}
                        <div>Pemohon: {item.created_by_name || '-'}</div>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {isMedic && waiting && (
                          <Button
                            type="button"
                            onClick={() => {
                              setApprovalItem(item);
                              setApprovalNote('');
                            }}
                            className="min-h-[40px] text-xs"
                          >
                            <CheckCircle2 className="mr-1.5 size-4" aria-hidden="true" />
                            Proses Persetujuan
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => void printSingle(item)}
                          className="min-h-[40px] text-xs"
                        >
                          <Printer className="mr-1.5 size-4" aria-hidden="true" />
                          Cetak / PDF
                        </Button>
                        {item.status === 'DISETUJUI' && (
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => handleShareWa(item)}
                            className="min-h-[40px] text-xs text-emerald-600"
                          >
                            <MessageCircle className="mr-1.5 size-4" aria-hidden="true" />
                            WhatsApp
                          </Button>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {canEditItem && (
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => startEdit(item)}
                            className="min-h-[40px] text-xs"
                          >
                            <Edit2 className="mr-1 size-3.5" aria-hidden="true" />
                            Edit
                          </Button>
                        )}
                        {canDeleteItem && (
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => void handleDelete(item)}
                            className="min-h-[40px] text-xs text-red-600 hover:bg-red-500/10"
                          >
                            <Trash2 className="mr-1 size-3.5" aria-hidden="true" />
                            Hapus
                          </Button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB AJUKAN / EDIT */}
      {!loading && !error && tab === 'ajukan' && (
        <div className="rounded-xl border border-border bg-card p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h2 className="text-sm font-bold text-foreground">
              {editingId ? 'Edit Pengajuan Surat Pengantar' : 'Form Pengajuan Surat Pengantar MCU'}
            </h2>
            {editingId && (
              <Button type="button" variant="outline" onClick={resetForm} className="min-h-[40px] text-xs">
                Batal Edit
              </Button>
            )}
          </div>

          {/* Lookup NIK / Nama (standar EmployeeLookupInput) */}
          <div className="rounded-lg border border-border bg-muted/20 p-3.5 space-y-3">
            <EmployeeLookupInput
              label="Cari Identitas Karyawan (NIK KTP / NIK Karyawan / Nama)"
              value={lookupQ}
              onChange={setLookupQ}
              onEmployeeFound={(emp) => void handleEmployeeSelected(emp)}
              onNewIdentity={() => {
                setIdentityUnlocked(true);
                setIsCalon(true);
                setEmpStatus('Calon');
                setRecentHistory([]);
              }}
              newIdentityLabel="+ Input Manual (Calon Karyawan)"
              placeholder="Ketik NIK KTP, NIK Karyawan, atau Nama Karyawan..."
            />

            {/* Peringatan Riwayat N Hari Terakhir */}
            {recentHistory.length > 0 && (
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="size-4" aria-hidden="true" />
                  Riwayat Pengajuan MCU ({config.riwayat_hari} Hari Terakhir)
                </div>
                {recentHistory.map((h) => (
                  <div key={h.id} className="text-[11px] text-foreground">
                    {fmtTanggal(h.created_at)} | <strong>{h.jenis_pengantar}</strong> di {h.faskes_tujuan} (
                    {h.status}) - Pemohon: {h.created_by_name || '-'}
                  </div>
                ))}
              </div>
            )}

            {/* Identitas Karyawan */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Nama Lengkap *</label>
                <input
                  type="text"
                  value={nama}
                  disabled={!identityUnlocked && Boolean(nikKaryawan)}
                  onChange={(e) => setNama(e.target.value)}
                  className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs disabled:opacity-60"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">NIK Karyawan</label>
                <input
                  type="text"
                  value={nikKaryawan}
                  disabled={!identityUnlocked && Boolean(nikKaryawan)}
                  onChange={(e) => setNikKaryawan(e.target.value)}
                  className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs disabled:opacity-60"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">NIK KTP</label>
                <input
                  type="text"
                  value={nikKtp}
                  disabled={!identityUnlocked && Boolean(nikKtp)}
                  onChange={(e) => setNikKtp(e.target.value)}
                  className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs disabled:opacity-60"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Jabatan</label>
                <input
                  type="text"
                  value={jabatan}
                  disabled={!identityUnlocked && Boolean(nikKaryawan)}
                  onChange={(e) => setJabatan(e.target.value)}
                  className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs disabled:opacity-60"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Site Kerja *</label>
                <select
                  value={site}
                  onChange={(e) => setSite(e.target.value)}
                  className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs"
                >
                  {siteList.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                  {site && !siteList.includes(site) && <option value={site}>{site}</option>}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Client / User</label>
                <input
                  type="text"
                  value={client}
                  onChange={(e) => setClient(e.target.value)}
                  className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs"
                />
              </div>
            </div>

            {/* Toggle Mutasi */}
            <div className="pt-1">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-foreground">
                <input
                  type="checkbox"
                  checked={isMutasi}
                  onChange={(e) => {
                    const chk = e.target.checked;
                    setIsMutasi(chk);
                    if (chk) setSiteAsal(site);
                  }}
                  className="size-4 accent-primary"
                />
                Mutasi Karyawan
              </label>
              {isMutasi && (
                <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Site Asal</label>
                    <input
                      type="text"
                      value={siteAsal}
                      readOnly
                      className="h-10 w-full rounded-lg border border-dashed border-border bg-muted/40 px-3 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Site Tujuan *</label>
                    <select
                      value={siteTujuan}
                      onChange={(e) => setSiteTujuan(e.target.value)}
                      className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs"
                    >
                      <option value="">Pilih Site Tujuan</option>
                      {siteList.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </div>
          </div>

            {/* Kategori, Vendor, Paket & Selisih */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Kategori MCU *</label>
              <select
                value={jenisKode}
                onChange={(e) => handleSelectKategori(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs"
              >
                {availableKategoris.map((k) => (
                  <option key={k.kode} value={k.kode}>
                    {k.nama_label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Vendor / Faskes MCU *</label>
              <select
                value={isFaskesLain ? '__LAIN__' : faskesId}
                onChange={(e) => handleSelectFaskes(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs"
              >
                <option value="">Pilih Vendor Rekanan</option>
                {faskesList.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.nama}
                  </option>
                ))}
                <option value="__LAIN__">Faskes Lain (Input Manual)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Rencana Tanggal MCU *</label>
              <input
                type="date"
                value={tanggalRencana}
                onChange={(e) => setTanggalRencana(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs"
              />
            </div>
            {isFaskesLain && (
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Nama Faskes Lain *</label>
                <input
                  type="text"
                  value={faskesNama}
                  onChange={(e) => setFaskesNama(e.target.value)}
                  className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs"
                />
              </div>
            )}
            <div className={isFaskesLain ? '' : 'lg:col-span-2'}>
              <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Alamat Klinik</label>
              <input
                type="text"
                value={alamatFaskes}
                onChange={(e) => setAlamatFaskes(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Metode Pembayaran</label>
              <select
                value={metodePembayaran}
                onChange={(e) => setMetodePembayaran(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs"
              >
                {config.metode_pembayaran.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Mode Follow Up vs Mode Paket/Manual */}
          {isFollowUpMode ? (
            <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-3.5">
              <div className="text-xs font-bold text-foreground">Detail Rujukan Follow Up</div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">
                  Pilih Dokter Rujukan ({formatDokterRujukan(dokterSelected) || 'Belum dipilih'})
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {dokterList.map((d) => {
                    const active = dokterSelected.includes(d.nama_gelar);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() =>
                          setDokterSelected((prev) =>
                            active ? prev.filter((x) => x !== d.nama_gelar) : [...prev, d.nama_gelar],
                          )
                        }
                        className={`min-h-[36px] cursor-pointer rounded-lg border px-2.5 text-xs ${
                          active
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border bg-card text-foreground'
                        }`}
                      >
                        {d.nama_gelar}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Temuan MCU (Nilai Abnormal)</label>
                  <textarea
                    rows={3}
                    value={parameterAbnormal}
                    onChange={(e) => setParameterAbnormal(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background p-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Pemeriksaan Tambahan</label>
                  <textarea
                    rows={3}
                    value={parameterTambahan}
                    onChange={(e) => setParameterTambahan(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background p-2.5 text-xs"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-foreground">
                  Paket Vendor &amp; Selisih Pemeriksaan
                  {selisihEngine.matchedMatrices.length > 0 && (
                    <span className="ml-2 font-normal text-primary">
                      (Matrix cocok: {selisihEngine.matchedMatrices.join(', ')})
                    </span>
                  )}
                </div>
                {selectedKategori?.izinkan_manual_checklist && (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setModePemeriksaan('PAKET')}
                      className={`min-h-[36px] cursor-pointer rounded-lg border px-3 text-xs font-semibold ${
                        modePemeriksaan === 'PAKET'
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border bg-card text-foreground'
                      }`}
                    >
                      Mode Paket
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setModePemeriksaan('MANUAL');
                        setClModalOpen(true);
                      }}
                      className={`min-h-[36px] cursor-pointer rounded-lg border px-3 text-xs font-semibold ${
                        modePemeriksaan === 'MANUAL'
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border bg-card text-foreground'
                      }`}
                    >
                      <ClipboardList className="mr-1 inline size-3.5" />
                      Checklist Manual
                    </button>
                  </div>
                )}
              </div>

              {modePemeriksaan === 'PAKET' ? (
                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">
                      Paket MoU Vendor {vendorPaketsForSelected.length > 0 ? '(Rekomendasi Otomatis)' : ''}
                    </label>
                    {vendorPaketsForSelected.length > 0 ? (
                      <select
                        value={paketVendorId}
                        onChange={(e) => setPaketVendorId(e.target.value)}
                        className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs"
                      >
                        {vendorPaketsForSelected.map((vp) => (
                          <option key={vp.id} value={vp.id}>
                            {vp.nama_paket} ({vp.parameter_ids.length} parameter)
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={paketNama}
                        onChange={(e) => setPaketNama(e.target.value)}
                        placeholder="Nama paket MCU (opsional)"
                        className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs"
                      />
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">
                        Daftar Pemeriksaan dalam Paket
                      </label>
                      <textarea
                        rows={3}
                        value={paketText}
                        onChange={(e) => setPaketText(e.target.value)}
                        placeholder="Daftar item pemeriksaan dalam paket (1 baris 1 item)"
                        className="w-full rounded-lg border border-border bg-background p-2.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">
                        Pemeriksaan Tambahan (Selisih Matrix - Paket)
                      </label>
                      <textarea
                        rows={3}
                        value={parameterTambahan}
                        onChange={(e) => setParameterTambahan(e.target.value)}
                        placeholder="Terisi otomatis jika ada selisih kebutuhan di luar paket vendor..."
                        className="w-full rounded-lg border border-border bg-background p-2.5 text-xs"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Catatan PIC</label>
                    <textarea
                      rows={3}
                      value={catatanPic}
                      onChange={(e) => setCatatanPic(e.target.value)}
                      placeholder="Catatan tambahan untuk klinik atau Medic (opsional)"
                      className="w-full rounded-lg border border-border bg-background p-2.5 text-xs"
                    />
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card p-3">
                  <span className="text-xs text-foreground">
                    Mode Checklist Manual: <strong>{checklistIds.length} parameter</strong> dipilih.
                  </span>
                  <Button type="button" variant="outline" onClick={() => setClModalOpen(true)} className="min-h-[40px] text-xs">
                    Ubah Checklist Parameter
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* Soft-Block Peringatan Duplikat */}
          {dupConflictMsg && (
            <div role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 space-y-2">
              <div className="text-xs font-bold text-red-600">{dupConflictMsg}</div>
              {canOverrideDup && (
                <div className="space-y-2 pt-1">
                  <input
                    type="text"
                    value={alasanOverride}
                    onChange={(e) => setAlasanOverride(e.target.value)}
                    placeholder="Alasan wajib diisi oleh Medic/Superuser untuk melanjutkan pengajuan ulang..."
                    className="h-10 w-full rounded-lg border border-red-500/40 bg-background px-3 text-xs"
                  />
                  <Button
                    type="button"
                    onClick={() => void handleSubmit(true)}
                    disabled={saving || !alasanOverride.trim()}
                    className="min-h-[44px] bg-red-600 text-white hover:bg-red-700"
                  >
                    Tetap Ajukan (Override Medic)
                  </Button>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setTab('daftar')} className="h-9 rounded-lg px-4 text-xs font-semibold">
              Batal
            </Button>
            <Button type="button" onClick={() => void handleSubmit(false)} disabled={saving} className="h-9 rounded-lg px-4 text-xs font-semibold">
              <Send className="mr-1.5 size-3.5" aria-hidden="true" />
              {saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Kirim Pengajuan'}
            </Button>
          </div>
        </div>
      )}

      {/* TAB ARSIP BATCH */}
      {!loading && !error && tab === 'batch' && (
        <div className="space-y-3">
          {batches.length === 0 ? (
            <div className="rounded-xl border border-border bg-card p-10 text-center text-xs text-muted-foreground">
              Belum ada Surat Pengantar Batch yang diterbitkan.
            </div>
          ) : (
            batches.map((b) => {
              const count = items.filter((i) => i.batch_id === b.id).length;
              return (
                <div key={b.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
                  <div>
                    <div className="text-xs font-bold text-primary">{b.no_surat}</div>
                    <div className="mt-1 text-sm font-bold text-foreground">
                      {b.site} | {b.faskes_tujuan}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Tanggal MCU: {fmtTanggal(b.tanggal_rencana)} | {count} peserta | Disetujui oleh {b.qshe_by_name || '-'}
                    </div>
                  </div>
                  <Button type="button" variant="outline" onClick={() => void printBatch(b)} className="min-h-[44px] text-xs">
                    <Printer className="mr-1.5 size-4" aria-hidden="true" />
                    Cetak Lampiran Batch
                  </Button>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Modal Persetujuan Medic */}
      {approvalItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="approval-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => setApprovalItem(null)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-border bg-card p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 id="approval-modal-title" className="text-sm font-bold text-foreground">
                Persetujuan Medic: {approvalItem.nama}
              </h3>
              <button
                type="button"
                onClick={() => setApprovalItem(null)}
                aria-label="Tutup modal persetujuan"
                className="flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-lg border border-border"
              >
                <X className="size-4" />
              </button>
            </div>
            <p className="text-xs text-muted-foreground">
              {approvalItem.faskes_tujuan} | {fmtTanggal(approvalItem.tanggal_rencana)}
            </p>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">
                Catatan (Wajib diisi jika menolak)
              </label>
              <textarea
                rows={3}
                value={approvalNote}
                onChange={(e) => setApprovalNote(e.target.value)}
                className="w-full rounded-lg border border-border bg-background p-2.5 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={approving}
                onClick={() => void handleApproveReject('medic_reject')}
                className="min-h-[44px] text-red-600"
              >
                <XCircle className="mr-1.5 size-4" />
                Tolak
              </Button>
              <Button
                type="button"
                disabled={approving}
                onClick={() => void handleApproveReject('medic_approve')}
                className="min-h-[44px]"
              >
                <CheckCircle2 className="mr-1.5 size-4" />
                Setujui &amp; Terbitkan Nomor
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Batch Selection */}
      {batchModalGroup && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="batch-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => setBatchModalGroup(null)}
        >
          <div
            className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-border bg-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div>
                <h3 id="batch-modal-title" className="text-sm font-bold text-foreground">
                  Buat Surat Pengantar Batch - {batchModalGroup.site}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {batchModalGroup.faskes} | {fmtTanggal(batchModalGroup.tanggal)} (Pilih minimal 2 peserta)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBatchModalGroup(null)}
                aria-label="Tutup modal batch"
                className="flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-lg border border-border"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {batchModalGroup.items.map((it) => {
                const checked = batchSelectedIds.has(it.id);
                return (
                  <label
                    key={it.id}
                    className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-xs ${
                      checked ? 'border-primary bg-primary/5' : 'border-border bg-background'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        setBatchSelectedIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(it.id)) next.delete(it.id);
                          else next.add(it.id);
                          return next;
                        });
                      }}
                      className="mt-0.5 size-4 accent-primary"
                    />
                    <div className="flex-1">
                      <div className="font-bold text-foreground">
                        {it.nama} ({it.nik_karyawan || it.nik_ktp})
                      </div>
                      <div className="text-muted-foreground">
                        {it.jabatan || '-'} | {kategoriMap.get(it.jenis_pengantar)?.short_label || it.jenis_pengantar} |{' '}
                        {it.metode_pembayaran}
                      </div>
                      {(it.paket_nama || it.parameter_tambahan) && (
                        <div className="mt-0.5 text-[11px] text-foreground">
                          {it.paket_nama} {it.parameter_tambahan ? `+ ${it.parameter_tambahan}` : ''}
                        </div>
                      )}
                    </div>
                  </label>
                );
              })}
            </div>
            <div className="flex items-center justify-between border-t border-border px-4 py-3">
              <span className="text-xs font-semibold text-muted-foreground">
                {batchSelectedIds.size} peserta dipilih
              </span>
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={() => setBatchModalGroup(null)} className="min-h-[44px]">
                  Batal
                </Button>
                <Button
                  type="button"
                  disabled={batchSelectedIds.size < 2 || batchGenerating}
                  onClick={() => void handleGenerateBatch()}
                  className="min-h-[44px]"
                >
                  {batchGenerating ? 'Menerbitkan...' : 'Terbitkan Surat Batch'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Checklist Parameter Manual */}
      <ParameterChecklistModal
        open={clModalOpen}
        title="Checklist Parameter Pemeriksaan MCU"
        subtitle={nama ? `Peserta: ${nama} (${nikKaryawan || nikKtp || '-'})` : undefined}
        parameters={paramList}
        selectedIds={checklistIds}
        writeInValues={writeInValues}
        onClose={() => setClModalOpen(false)}
        onSave={(ids, wi) => {
          setChecklistIds(ids);
          setWriteInValues(wi);
          const names = ids
            .map((id) => {
              const p = paramList.find((x) => x.id === id);
              if (!p) return '';
              if (p.is_write_in && wi[id]?.trim()) {
                return (p.write_in_template || 'Kadar ({val}) Dalam Darah').replace('{val}', wi[id].trim());
              }
              return p.nama_parameter;
            })
            .filter(Boolean);
          setPaketText(names.join('\n'));
          setClModalOpen(false);
        }}
      />
    </div>
  );
}
