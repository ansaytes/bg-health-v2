import { describe, expect, it } from 'vitest';

import {
  buildWaLink,
  formatDokterRujukan,
  formatNomorSuratPengantar,
  hitungKebutuhanDanSelisihPaket,
  normalizeWaPhone,
  type MasterKategoriMcu,
  type MasterMatrixMcu,
  type MasterParameterMcu,
  type VendorPaketMcu,
} from '@/lib/surat-pengantar';
import { peranAllowsScope } from '@/lib/legalitas-guard';

const PARAMS: MasterParameterMcu[] = [
  {
    id: 'p1',
    kode: null,
    kategori_utama: 'ANAMNESA',
    sub_kategori: null,
    nama_parameter: 'Identitas',
    is_write_in: false,
    write_in_template: null,
    aktif: true,
    urutan: 1,
  },
  {
    id: 'p2',
    kode: null,
    kategori_utama: 'LABORATORIUM',
    sub_kategori: 'HEMATOLOGI',
    nama_parameter: 'Darah Lengkap',
    is_write_in: false,
    write_in_template: null,
    aktif: true,
    urutan: 2,
  },
  {
    id: 'p3',
    kode: null,
    kategori_utama: 'PENUNJANG',
    sub_kategori: 'FUNGSI ORGAN',
    nama_parameter: 'Audiometri',
    is_write_in: false,
    write_in_template: null,
    aktif: true,
    urutan: 3,
  },
  {
    id: 'p4',
    kode: null,
    kategori_utama: 'PENUNJANG',
    sub_kategori: 'FUNGSI ORGAN',
    nama_parameter: 'Spirometri',
    is_write_in: false,
    write_in_template: null,
    aktif: true,
    urutan: 4,
  },
  {
    id: 'p5',
    kode: null,
    kategori_utama: 'LABORATORIUM',
    sub_kategori: 'METABOLISME GLUKOSA',
    nama_parameter: 'HbA1C',
    is_write_in: false,
    write_in_template: null,
    aktif: true,
    urutan: 5,
  },
];

const KATEGORI: MasterKategoriMcu = {
  id: 'k1',
  kode: 'PRE_EMPLOYMENT',
  nama_label: 'Pre Employee MCU',
  short_label: 'Pre-Employment',
  target_status_karyawan: 'NON_AKTIF_CALON',
  butuh_dokter_rujukan: false,
  izinkan_manual_checklist: true,
  izinkan_batch: true,
  gunakan_hra: false,
  batas_duplikat_hari: 180,
  required_parameter_ids: ['p1', 'p2', 'p3', 'p4'],
  default_paket_teks: [],
  template_paragraf: null,
  warna_badge: '#0284c7',
  aktif: true,
  urutan: 1,
};

const VENDOR_PAKETS: VendorPaketMcu[] = [
  {
    id: 'vp1',
    faskes_id: 'f1',
    nama_paket: 'Paket Basic',
    kode_paket: 'BSC',
    deskripsi: null,
    parameter_ids: ['p1'],
    harga_estimasi: null,
    aktif: true,
    urutan: 1,
  },
  {
    id: 'vp2',
    faskes_id: 'f1',
    nama_paket: 'Paket Lengkap',
    kode_paket: 'LNG',
    deskripsi: null,
    parameter_ids: ['p1', 'p2'],
    harga_estimasi: null,
    aktif: true,
    urutan: 2,
  },
];

describe('Surat Pengantar Engine (Zero Hardcode)', () => {
  it('merekomendasikan paket vendor terbaik & menghitung selisih parameter otomatis', () => {
    const matrices: MasterMatrixMcu[] = [
      {
        id: 'm1',
        nama_matrix: 'Matrix Site Kideco',
        kategori_kode: 'PRE_EMPLOYMENT',
        site: 'KIDECO',
        client: null,
        jabatan: null,
        required_parameter_ids: ['p5'],
        catatan: null,
        aktif: true,
        urutan: 1,
      },
    ];

    const res = hitungKebutuhanDanSelisihPaket({
      kategori: KATEGORI,
      matrices,
      allParams: PARAMS,
      vendorPakets: VENDOR_PAKETS,
      site: 'KIDECO',
    });

    expect(res.recommendedPaket?.id).toBe('vp2');
    expect(res.coveredParamNames).toEqual(['Identitas', 'Darah Lengkap']);
    expect(res.selisihTambahanNames).toEqual(['Audiometri', 'Spirometri', 'HbA1C']);
    expect(res.matchedMatrices).toEqual(['Matrix Site Kideco']);
  });

  it('memformat daftar dokter rujukan dengan tata bahasa Indonesia', () => {
    expect(formatDokterRujukan([])).toBe('');
    expect(formatDokterRujukan(['Dokter Sp. PD'])).toBe('Dokter Sp. PD');
    expect(formatDokterRujukan(['Dokter Sp. PD', 'Dokter Sp. P'])).toBe(
      'Dokter Sp. PD dan Dokter Sp. P',
    );
    expect(formatDokterRujukan(['Dokter Sp. PD', 'Dokter Sp. P', 'Ahli Gizi'])).toBe(
      'Dokter Sp. PD, Dokter Sp. P, dan Ahli Gizi',
    );
  });

  it('menormalisasi nomor WA dan menyusun link dinamis dari template', () => {
    expect(normalizeWaPhone('0812-3456-7890')).toBe('6281234567890');
    const url = buildWaLink('081234567890', 'Halo {pemohon}, surat {no_surat} untuk {nama}', {
      pemohon: 'Budi',
      no_surat: 'MC0001/QSHE-BDM/HO/XII/2026',
      nama: 'Andi',
    });
    expect(url).toContain('https://wa.me/6281234567890?text=');
    expect(decodeURIComponent(url!)).toContain('Halo Budi, surat MC0001/QSHE-BDM/HO/XII/2026 untuk Andi');
  });

  it('memformat nomor surat dari konfigurasi dinamis', () => {
    const no = formatNomorSuratPengantar(
      7,
      { nomor_prefix: 'MC', nomor_kode_perusahaan: 'QSHE-BDM', nomor_kode_lokasi: 'HO' },
      new Date(2026, 11, 8),
    );
    expect(no).toBe('MC0007/QSHE-BDM/HO/XII/2026');
  });

  it('memetakan kewenangan legalitas personel sesuai peran operasional', () => {
    expect(peranAllowsScope('Dokter Perusahaan', 'medis_klinis')).toBe(true);
    expect(peranAllowsScope('Paramedik', 'medis_klinis')).toBe(true);
    expect(peranAllowsScope('Paramedik', 'higiene_hra')).toBe(true);
    expect(peranAllowsScope('Ahli K3 / Higiene Industri', 'higiene_hra')).toBe(true);
    expect(peranAllowsScope('Ahli K3 / Higiene Industri', 'medis_klinis')).toBe(false);
    expect(peranAllowsScope('Petugas P3K', 'p3k_darurat')).toBe(true);
    expect(peranAllowsScope('Petugas P3K', 'medis_klinis')).toBe(false);
    expect(peranAllowsScope('Petugas P3K', 'higiene_hra')).toBe(false);
  });
});
