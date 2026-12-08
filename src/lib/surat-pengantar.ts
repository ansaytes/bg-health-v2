// Tipe data & pure engine untuk modul Surat Pengantar MCU & Follow Up
// Seluruh referensi (vendor, paket, kategori, matrix, parameter, dokter, template)
// bersumber dari database (zero hardcoded business data).

export type JenisPengantar = string;

export type StatusSuratPengantar =
  | 'MENUNGGU_MEDIC'
  | 'MENUNGGU_HC'
  | 'MENUNGGU_QSHE'
  | 'DISETUJUI'
  | 'DITOLAK';

export type ModePemeriksaan = 'PAKET' | 'MANUAL';

export interface MasterParameterMcu {
  id: string;
  kode: string | null;
  kategori_utama: string;
  sub_kategori: string | null;
  nama_parameter: string;
  is_write_in: boolean;
  write_in_template: string | null;
  aktif: boolean;
  urutan: number;
}

export interface MasterKategoriMcu {
  id: string;
  kode: string;
  nama_label: string;
  short_label: string;
  target_status_karyawan: 'AKTIF' | 'NON_AKTIF_CALON' | 'SEMUA';
  butuh_dokter_rujukan: boolean;
  izinkan_manual_checklist: boolean;
  izinkan_batch: boolean;
  gunakan_hra: boolean;
  batas_duplikat_hari: number;
  required_parameter_ids: string[];
  default_paket_teks: string[];
  template_paragraf: string | null;
  warna_badge: string;
  aktif: boolean;
  urutan: number;
}

export interface MasterMatrixMcu {
  id: string;
  nama_matrix: string;
  kategori_kode: string;
  site: string | null;
  client: string | null;
  jabatan: string | null;
  required_parameter_ids: string[];
  catatan: string | null;
  aktif: boolean;
  urutan: number;
}

export interface MasterFaskesMcu {
  id: string;
  nama: string;
  alamat: string | null;
  kota: string | null;
  kontak_pic: string | null;
  telepon: string | null;
  mou_nomor: string | null;
  mou_berlaku_sd: string | null;
  pakai_template_paket_untuk_followup: boolean;
  catatan: string | null;
  aktif: boolean;
  urutan: number;
}

export interface VendorPaketMcu {
  id: string;
  faskes_id: string;
  nama_paket: string;
  kode_paket: string | null;
  deskripsi: string | null;
  parameter_ids: string[];
  harga_estimasi: number | null;
  aktif: boolean;
  urutan: number;
}

export interface MasterDokterRujukan {
  id: string;
  nama_gelar: string;
  spesialisasi: string | null;
  aktif: boolean;
  urutan: number;
}

export interface SuratPengantarConfig {
  nomor_prefix: string;
  nomor_kode_perusahaan: string;
  nomor_kode_lokasi: string;
  riwayat_hari: number;
  metode_pembayaran: string[];
  template_wa: string;
}

export interface SuratPengantarItem {
  id: string;
  no_surat: string | null;
  nomor_urut: number | null;
  tahun_surat: number;
  jenis_pengantar: JenisPengantar;
  is_calon_karyawan: boolean;
  nik_karyawan: string;
  nik_ktp: string;
  nama: string;
  jenis_kelamin: string;
  usia: number | null;
  jabatan: string;
  departemen: string;
  site: string;
  client: string;
  area: string;
  mcu_record_id: string | null;
  tgl_mcu: string | null;
  faskes_id: string | null;
  faskes_tujuan: string;
  alamat_faskes: string;
  metode_pembayaran: string;
  tanggal_rencana: string;
  is_mutasi: boolean;
  site_asal: string;
  site_tujuan: string;
  mode_pemeriksaan: ModePemeriksaan;
  paket_vendor_id: string | null;
  paket_nama: string;
  paket_pemeriksaan: string[];
  paket_sumber?: 'HRA' | 'MANUAL' | 'DEFAULT' | null;
  hra_risiko_tertinggi?: number | null;
  hra_hazard?: string[];
  parameter_tambahan: string;
  parameter_abnormal: string;
  dokter_rujukan: string[];
  checklist_parameter_ids: string[];
  paragraf_pendukung: string;
  catatan_pic: string;
  status: StatusSuratPengantar;
  batch_id: string | null;
  override_duplikat: boolean;
  alasan_override: string | null;
  created_by: string | null;
  created_by_name: string;
  created_by_role: string;
  pemohon_phone?: string | null;
  hc_status: 'DISETUJUI' | 'DITOLAK' | null;
  hc_by_name: string | null;
  hc_at: string | null;
  hc_catatan: string | null;
  qshe_status: 'DISETUJUI' | 'DITOLAK' | null;
  qshe_by_name: string | null;
  qshe_at: string | null;
  qshe_catatan: string | null;
  verify_sig?: string | null;
  created_at: string;
  updated_at: string;
}

export interface SuratPengantarBatchItem {
  id: string;
  no_surat: string | null;
  nomor_urut: number | null;
  tahun_surat: number;
  site: string;
  faskes_id: string | null;
  faskes_tujuan: string;
  alamat_faskes: string | null;
  tanggal_rencana: string;
  mode_pemeriksaan: ModePemeriksaan;
  paket_pemeriksaan: string[];
  paragraf_pendukung: string | null;
  status: StatusSuratPengantar;
  created_by_name: string | null;
  qshe_by_name: string | null;
  qshe_at: string | null;
  qshe_catatan: string | null;
  verify_sig?: string | null;
  items?: SuratPengantarItem[];
  created_at: string;
}

export interface SuratPengantarDraft {
  jenis_pengantar: JenisPengantar;
  is_calon_karyawan: boolean;
  nik_karyawan?: string;
  nik_ktp?: string;
  nama: string;
  jenis_kelamin?: string;
  usia?: string;
  jabatan?: string;
  departemen?: string;
  site: string;
  client?: string;
  area?: string;
  mcu_record_id?: string | null;
  tgl_mcu?: string | null;
  parameter_abnormal?: string;
  faskes_tujuan?: string;
}

export const STATUS_PENGANTAR_META: Record<
  StatusSuratPengantar,
  { label: string; color: string; bg: string }
> = {
  MENUNGGU_MEDIC: {
    label: 'Menunggu Persetujuan Medic',
    color: '#d97706',
    bg: 'rgba(217, 119, 6, 0.12)',
  },
  MENUNGGU_HC: {
    label: 'Menunggu Persetujuan HC',
    color: '#0284c7',
    bg: 'rgba(2, 132, 199, 0.12)',
  },
  MENUNGGU_QSHE: {
    label: 'Menunggu Persetujuan QSHE Medic',
    color: '#d97706',
    bg: 'rgba(217, 119, 6, 0.12)',
  },
  DISETUJUI: {
    label: 'Disetujui & Terbit',
    color: '#00806a',
    bg: 'rgba(0, 184, 148, 0.14)',
  },
  DITOLAK: {
    label: 'Ditolak',
    color: '#FF2D2D',
    bg: 'rgba(255, 45, 45, 0.12)',
  },
};

const ROMAN_MONTHS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

export function isWaitingStatus(status: string): boolean {
  return status === 'MENUNGGU_MEDIC' || status === 'MENUNGGU_HC' || status === 'MENUNGGU_QSHE';
}

export function formatNomorSuratPengantar(
  nomorUrut: number,
  config?: Partial<SuratPengantarConfig> | null,
  date: Date = new Date(),
): string {
  const prefix = (config?.nomor_prefix || 'MC').trim();
  const perusahaan = (config?.nomor_kode_perusahaan || 'QSHE-BDM').trim();
  const lokasi = (config?.nomor_kode_lokasi || 'HO').trim();
  const urut = String(Math.max(1, nomorUrut)).padStart(4, '0');
  const roman = ROMAN_MONTHS[date.getMonth()] || 'I';
  const year = date.getFullYear();
  return `${prefix}${urut}/${perusahaan}/${lokasi}/${roman}/${year}`;
}

export function formatDokterRujukan(list: string[]): string {
  const clean = list.map((s) => s.trim()).filter(Boolean);
  if (clean.length === 0) return '';
  if (clean.length === 1) return clean[0];
  if (clean.length === 2) return `${clean[0]} dan ${clean[1]}`;
  return `${clean.slice(0, -1).join(', ')}, dan ${clean[clean.length - 1]}`;
}

export function normalizeWaPhone(raw: string | null | undefined): string {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('62')) return digits;
  return `62${digits}`;
}

export function buildWaLink(
  phone: string | null | undefined,
  template: string | null | undefined,
  vars: {
    pemohon?: string;
    nama?: string;
    nik?: string;
    kategori?: string;
    faskes?: string;
    no_surat?: string;
    link?: string;
  },
): string | null {
  const cleanPhone = normalizeWaPhone(phone);
  if (!cleanPhone) return null;
  const tpl =
    (template || '').trim() ||
    'Halo {pemohon}, Surat Pengantar MCU untuk {nama} ({nik}) kategori {kategori} di {faskes} nomor {no_surat} telah terbit. {link}';
  const msg = tpl
    .replace(/\{pemohon\}/g, vars.pemohon || '-')
    .replace(/\{nama\}/g, vars.nama || '-')
    .replace(/\{nik\}/g, vars.nik || '-')
    .replace(/\{kategori\}/g, vars.kategori || '-')
    .replace(/\{faskes\}/g, vars.faskes || '-')
    .replace(/\{no_surat\}/g, vars.no_surat || '-')
    .replace(/\{link\}/g, vars.link || '');
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg.trim())}`;
}

export interface KebutuhanSelisihResult {
  requiredParamIds: string[];
  requiredParamNames: string[];
  matchedMatrices: string[];
  recommendedPaket: VendorPaketMcu | null;
  selectedPaket: VendorPaketMcu | null;
  coveredParamNames: string[];
  selisihTambahanIds: string[];
  selisihTambahanNames: string[];
}

/**
 * Pure Set-Difference Engine:
 * Total Kebutuhan = (Kategori ∪ Matrix Khusus Cocok ∪ HRA)
 * Pemeriksaan Tambahan = Total Kebutuhan - Isi Paket Vendor
 */
export function hitungKebutuhanDanSelisihPaket(input: {
  kategori: MasterKategoriMcu | null;
  matrices: MasterMatrixMcu[];
  hraPaketNames?: string[];
  allParams: MasterParameterMcu[];
  vendorPakets: VendorPaketMcu[];
  selectedPaketId?: string | null;
  site?: string;
  client?: string;
  jabatan?: string;
}): KebutuhanSelisihResult {
  const paramById = new Map<string, MasterParameterMcu>();
  const paramByLowerName = new Map<string, MasterParameterMcu>();
  for (const p of input.allParams) {
    paramById.set(p.id, p);
    paramByLowerName.set(p.nama_parameter.trim().toLowerCase(), p);
  }

  const requiredSet = new Set<string>();
  for (const id of input.kategori?.required_parameter_ids || []) {
    if (paramById.has(id)) requiredSet.add(id);
  }

  const siteNorm = (input.site || '').trim().toLowerCase();
  const clientNorm = (input.client || '').trim().toLowerCase();
  const jabatanNorm = (input.jabatan || '').trim().toLowerCase();
  const matchedMatrices: string[] = [];

  for (const m of input.matrices) {
    if (!m.aktif) continue;
    if (input.kategori && m.kategori_kode !== input.kategori.kode) continue;
    if (m.site && m.site.trim().toLowerCase() !== siteNorm) continue;
    if (m.client && m.client.trim().toLowerCase() !== clientNorm) continue;
    if (m.jabatan && !jabatanNorm.includes(m.jabatan.trim().toLowerCase())) continue;

    matchedMatrices.push(m.nama_matrix);
    for (const id of m.required_parameter_ids || []) {
      if (paramById.has(id)) requiredSet.add(id);
    }
  }

  for (const hraName of input.hraPaketNames || []) {
    const clean = hraName.trim().toLowerCase();
    const exact = paramByLowerName.get(clean);
    if (exact) {
      requiredSet.add(exact.id);
      continue;
    }
    for (const [k, p] of paramByLowerName.entries()) {
      if (k.includes(clean) || clean.includes(k)) {
        requiredSet.add(p.id);
        break;
      }
    }
  }

  const requiredParamIds = Array.from(requiredSet);
  const requiredParamNames = requiredParamIds
    .map((id) => paramById.get(id)?.nama_parameter || '')
    .filter(Boolean);

  const activePakets = input.vendorPakets.filter((vp) => vp.aktif);
  let recommendedPaket: VendorPaketMcu | null = null;
  if (activePakets.length > 0 && requiredParamIds.length > 0) {
    let bestScore = -Infinity;
    for (const vp of activePakets) {
      const vpSet = new Set(vp.parameter_ids || []);
      let covered = 0;
      for (const reqId of requiredParamIds) {
        if (vpSet.has(reqId)) covered++;
      }
      const missing = requiredParamIds.length - covered;
      const extra = Math.max(0, vpSet.size - covered);
      const score = covered * 10 - missing * 5 - extra;
      if (score > bestScore) {
        bestScore = score;
        recommendedPaket = vp;
      }
    }
  } else if (activePakets.length > 0) {
    recommendedPaket = activePakets[0];
  }

  const selectedPaket =
    (input.selectedPaketId
      ? activePakets.find((vp) => vp.id === input.selectedPaketId) || null
      : null) || recommendedPaket;

  const coveredSet = new Set(selectedPaket?.parameter_ids || []);
  const coveredParamNames = (selectedPaket?.parameter_ids || [])
    .map((id) => paramById.get(id)?.nama_parameter || '')
    .filter(Boolean);

  const selisihTambahanIds = requiredParamIds.filter((id) => !coveredSet.has(id));
  const selisihTambahanNames = selisihTambahanIds
    .map((id) => paramById.get(id)?.nama_parameter || '')
    .filter(Boolean);

  return {
    requiredParamIds,
    requiredParamNames,
    matchedMatrices,
    recommendedPaket,
    selectedPaket,
    coveredParamNames,
    selisihTambahanIds,
    selisihTambahanNames,
  };
}
