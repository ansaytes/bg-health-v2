// Higiene Industri — Faktor Fisika (tekanan panas & getaran) dan Kimia
//
// KENAPA MODUL SENDIRI
// Pencahayaan & kualitas udara dalam ruangan (lingkungan-kerja.ts) diukur PER
// RUANG dengan parameter yang sama untuk semua peruntukan. Tiga faktor di bawah
// ini berbeda sifatnya:
//   • ISBB/WBGT bergantung BEBAN KERJA (ringan–sangat berat) dan diukur pada
//     titik kerja, bukan per ruang.
//   • Getaran bergantung ALAT dan KONTEKS (tangan-lengan vs seluruh tubuh).
//   • Bahan kimia punya NAB per PARAMETER (puluhan zat), satu nilai per titik.
// Karena itu datanya disimpan di higiene_ukur + higiene_ukur_titik, terpisah
// dari lingkungan_ruang, namun tetap di bawah menu Higiene Industri.
//
// ACUAN
//  • Permenaker No. 5 Tahun 2018 — Lampiran I (faktor fisika: ISBB & getaran),
//    Lampiran II (faktor kimia).
//  • Permenkes No. 48 Tahun 2016 — Tabel 1 (asbes bebas ≤ 0,1 serat/ml).
//    Nilai NAB dapat diubah lewat tabel higiene_nab_master (master data), bukan
//    di-hardcode di sini.
//
// BATASAN YANG DISENGAJA
//  • Apakah nilai memenuhi NAB diputuskan di satu tempat (nilaiParameter) agar
//    form (preview) dan server (otoritatif) tidak pernah berbeda.
//  • Untuk ISBB, ambang bergantung beban kerja; bila beban kerja kosong,
//    status = 'tidak-dinilai' — TIDAK dipinjamkan ambang beban ringan karena
//    itu akan menurunkan temuan yang sebenarnya ada.

export type JenisHigiene = 'ISBB' | 'GETARAN' | 'KIMIA';
export type BebanKerjaIsbb = 'ringan' | 'sedang' | 'berat' | 'sangat_berat';
export type KonteksGetaran = 'tangan' | 'seluruh_tubuh';

/** Status hasil ukur — sama dengan modul lingkungan agar label UI konsisten. */
export type StatusUkur = 'memenuhi' | 'tidak-memenuhi' | 'tidak-dinilai';

export interface NabFisik {
  parameter: string;
  label: string;
  min: number | null;
  max: number | null;
  satuan: string;
  sumber: string;
  catatan?: string;
}

/**
 * Ambang ISBB (WBGT, °C) menurut beban kerja.
 * Permenaker 5/2018 Lampiran I menetapkan ambang yang lebih rendah untuk
 * aktivitas yang lebih berat, karena panas metabolik ikut menambah beban.
 */
export const ISBB_AMBANG: Record<BebanKerjaIsbb, number> = {
  ringan: 30.0,
  sedang: 27.0,
  berat: 26.0,
  sangat_berat: 25.0,
};

export const BEBAN_KERJA_LABEL: Record<BebanKerjaIsbb, string> = {
  ringan: 'Ringan (< 200 kkal/jam)',
  sedang: 'Sedang (± 200–350 kkal/jam)',
  berat: 'Berat (± 350–500 kkal/jam)',
  sangat_berat: 'Sangat Berat (> 500 kkal/jam)',
};

export const NAB_GETARAN: Record<KonteksGetaran, { max: number; satuan: string; durasi: string }> = {
  // Getaran tangan-lengan (HAV): NAB 5 m/s² untuk 4 jam, 8 m/s² untuk 1–2 jam.
  tangan: { max: 5, satuan: 'm/s² RMS', durasi: '4 jam/hari' },
  // Getaran seluruh tubuh (WBV): NAB 0,5 m/s² untuk 8 jam.
  seluruh_tubuh: { max: 0.5, satuan: 'm/s² RMS', durasi: '8 jam/hari' },
};

/**
 * Kalkulasi ISBB dari tiga komponen (Badan Meteorologi & Geofisika/SNI 16-7063):
 *
 *   Di luar ruangan (dengan radiasi matahari):
 *     ISBB = 0,7 TGB + 0,2 TG + 0,1 TDB
 *   Di dalam ruangan (tanpa radiasi matahari):
 *     ISBB = 0,7 TGB + 0,3 TG
 *
 * TDB = suhu bola kering, TGB = suhu bola basah alami, TG = suhu bola hitam.
 * Nilai yang tidak lengkap mengembalikan null — BUKAN ditebak.
 */
export function hitungIsbb(input: {
  tdb?: number | null;
  tgb?: number | null;
  tg?: number | null;
  luarRuangan?: boolean;
}): number | null {
  const { tdb, tgb, tg } = input;
  if (tgb == null || tg == null) return null;
  const nilai = input.luarRuangan
    ? (tdb == null ? null : 0.7 * tgb + 0.2 * tg + 0.1 * tdb)
    : 0.7 * tgb + 0.3 * tg;
  return nilai == null ? null : Number(nilai.toFixed(1));
}

/** NAB ISBB untuk beban kerja; null bila beban kerja belum ditetapkan. */
export function nabIsbb(beban: BebanKerjaIsbb | string | null | undefined): number | null {
  const b = typeof beban === 'string' ? beban.trim() : '';
  return b && Object.prototype.hasOwnProperty.call(ISBB_AMBANG, b)
    ? ISBB_AMBANG[b as BebanKerjaIsbb]
    : null;
}

/**
 * NAB getaran yang berlaku. Kerja > 4 jam/hari dengan alat getar berarti
 * pemaparan melebihi batas 4 jam pada NAB HAV — diperlakukan sebagai pelanggaran
 * bila nilai sudah mendekati/melewati NAB (konservatif, sesuai niat aturan).
 */
export function nabGetaran(konteks: KonteksGetaran | string | null | undefined): NabFisik {
  const k = (String(konteks ?? 'tangan') as KonteksGetaran) === 'seluruh_tubuh' ? 'seluruh_tubuh' : 'tangan';
  const n = NAB_GETARAN[k];
  return {
    parameter: 'getaran',
    label: k === 'tangan' ? 'Getaran tangan-lengan (HAV)' : 'Getaran seluruh tubuh (WBV)',
    min: null,
    max: n.max,
    satuan: n.satuan,
    sumber: 'Permenaker 5/2018 Lampiran I',
    catatan: `NAB untuk ${n.durasi}`,
  };
}

export interface NabKimia extends NabFisik {
  id: string;
  jenis: 'KIMIA';
}

/**
 * Penilaian generik (min/max), dipakai bersama form & server.
 *
 * ATURAN: parameter TANPA ambang (min & max sama-sama null) berstatus
 * 'tidak-dinilai'. Sebelumnya fungsi mengembalikan 'memenuhi' untuk kondisi
 * ini, sehingga pengukuran tanpa NAB tampil sebagai patuh — persis kebalikan
 * dari yang dibutuhkan audit.
 */
export function nilaiParameter(nilai: number | null, min: number | null, max: number | null): StatusUkur {
  if (nilai === null || !Number.isFinite(nilai)) return 'tidak-dinilai';
  if (min === null && max === null) return 'tidak-dinilai';
  if (min !== null && nilai < min) return 'tidak-memenuhi';
  if (max !== null && nilai > max) return 'tidak-memenuhi';
  return 'memenuhi';
}

export interface HasilIsbb {
  isbb: number | null;
  bebanKerja: BebanKerjaIsbb | null;
  nab: number | null;
  status: StatusUkur;
  selisih: number | null;
}

export function nilaiIsbb(
  isbb: number | null,
  bebanKerja: BebanKerjaIsbb | string | null | undefined,
): HasilIsbb {
  // PENTING: beban kerja kosong/null TIDAK boleh diberi ambang.
  // `typeof null === 'object'`, sehingga tanpa pemeriksaan tipe string yang
  // eksplisit, nilai null bisa terbaca sebagai kunci resmi dan hasilnya diberi
  // ambang beban ringan — temuan tekanan panas yang sebenarnya ada jadi hilang.
  const b = typeof bebanKerja === 'string' ? bebanKerja.trim() : '';
  const beban = b && Object.prototype.hasOwnProperty.call(ISBB_AMBANG, b) ? (b as BebanKerjaIsbb) : null;
  const nab = beban ? ISBB_AMBANG[beban] : null;
  return {
    isbb,
    bebanKerja: beban,
    nab,
    status: nilaiParameter(isbb, null, nab),
    selisih: isbb !== null && nab !== null ? Number((isbb - nab).toFixed(1)) : null,
  };
}

export interface HasilGetaran {
  nilai: number | null;
  konteks: KonteksGetaran;
  nab: number;
  satuan: string;
  status: StatusUkur;
}

export function nilaiGetaran(
  nilai: number | null,
  konteks: KonteksGetaran | string | null | undefined,
): HasilGetaran {
  const n = nabGetaran(konteks);
  const k: KonteksGetaran = String(konteks ?? 'tangan') === 'seluruh_tubuh' ? 'seluruh_tubuh' : 'tangan';
  return {
    nilai,
    konteks: k,
    nab: n.max ?? 0,
    satuan: n.satuan,
    status: nilaiParameter(nilai, n.min, n.max),
  };
}

export interface HasilKimia {
  parameter: string;
  nilai: number | null;
  nab: NabKimia | null;
  status: StatusUkur;
}

export function nilaiKimia(
  parameter: string | null | undefined,
  nilai: number | null,
  daftarNab: NabKimia[],
): HasilKimia {
  const p = String(parameter ?? '').trim().toUpperCase();
  // Cocokkan pada KODE PARAMETER (mis. 'CO'), bukan id master internal
  // ('kimia_co') — memakai id membuat SEMUA parameter dianggap tak dikenal
  // sehingga tidak pernah ada temuan.
  const nab = daftarNab.find((n) => n.jenis === 'KIMIA'
    && (n.parameter.toUpperCase() === p || n.id.toUpperCase() === p)) ?? null;
  if (!nab) return { parameter: p, nilai, nab: null, status: 'tidak-dinilai' };
  return { parameter: p, nilai, nab, status: nilaiParameter(nilai, nab.min, nab.max) };
}

/** Beban kerja dapat diturunkan dari nadi kerja (Permenaker 5/2018). */
export function bebanKerjaDariDenyut(nadi: number | null | undefined): BebanKerjaIsbb | null {
  if (nadi == null || !Number.isFinite(Number(nadi))) return null;
  const n = Number(nadi);
  if (n < 100) return 'ringan';
  if (n <= 125) return 'sedang';
  if (n <= 150) return 'berat';
  return 'sangat_berat';
}
