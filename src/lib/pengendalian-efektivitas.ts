// Efektivitas Pengendalian & Kode Kelayakan Kerja
//
// DASAR
//  • ISO 45001:2018 klausul 9.1.2 — evaluasi kepatuhan & efektivitas tindakan
//    pengendalian: pengukuran sebelum vs sesudah, bukan sekadar "tindakan
//    sudah ditutup".
//  • ISO 45001:2018 klausul 10.2 — tindakan korektif wajib diverifikasi
//    efektivitasnya dan dicegah berulang.
//  • Kepdirjen Minerba No. 185.K/2019 Elemen V — pemantauan, evaluasi, tindak
//    lanjut harus dapat dibuktikan.
//
// MENGAPA DIPISAH DARI PICA
// `pica` mencatat APA yang harus diperbaiki dan KAPAN ditutup. Selisih nilai
// sebelum–sesudah adalah bukti bahwa penutupan itu benar-benar berpengaruh.
// Tanpa tabel evaluasi, MTTR yang baik bisa menutupi pengendalian yang tidak
// menurunkan paparan.

export type SumberEvaluasi =
  | 'HIGIENE_ISBB'
  | 'HIGIENE_GETARAN'
  | 'HIGIENE_KIMIA'
  | 'PENCAHAYAAN'
  | 'SANITASI'
  | 'ERGONOMI'
  | 'HEARING'
  | 'PICA'
  | 'LAINNYA';

export const SUMBER_EVALUASI_LABEL: Record<SumberEvaluasi, string> = {
  HIGIENE_ISBB: 'Higiene — ISBB/WBGT',
  HIGIENE_GETARAN: 'Higiene — Getaran',
  HIGIENE_KIMIA: 'Higiene — Bahan Kimia',
  PENCAHAYAAN: 'Pencahayaan & Kualitas Udara',
  SANITASI: 'Higiene & Sanitasi',
  ERGONOMI: 'Ergonomi',
  HEARING: 'Hearing Conservation',
  PICA: 'Register PICA',
  LAINNYA: 'Lainnya',
};

/** 'turun' = angka lebih kecil lebih baik (paparan, skor risiko). */
export type ArahPerbaikan = 'turun' | 'naik';
export type StatusEfektif = 'efektif' | 'tidak_efektif' | 'belum_dinilai';

export interface BarisEvaluasi {
  id?: string;
  sumber: SumberEvaluasi | string;
  jenis_referensi?: string | null;
  referensi_id?: string | null;
  pica_id?: string | null;
  site?: string | null;
  parameter: string;
  satuan?: string | null;
  nilai_awal: number | null;
  nilai_akhir: number | null;
  ambang?: number | null;
  arah_perbaikan?: ArahPerbaikan | string | null;
  tanggal_awal?: string | null;
  tanggal_akhir?: string | null;
  status_efektif?: StatusEfektif | string;
  keterangan?: string | null;
  evaluator?: string | null;
}

export interface HasilEfektivitas {
  deltaAbs: number | null;
  deltaPersen: number | null;
  arahBenar: boolean | null;
  /** Nilai akhir sudah memenuhi ambang (bila ambang diisi). */
  memenuhiAmbang: boolean | null;
  status: StatusEfektif;
  keterangan: string;
}

/** Arah perbaikan bawaan per sumber — skor risiko & paparan turun, capaian naik. */
export function arahBawaan(sumber: SumberEvaluasi | string): ArahPerbaikan {
  switch (String(sumber)) {
    case 'SANITASI':
    case 'HEARING':
      return 'naik';
    default:
      return 'turun';
  }
}

/**
 * Menilai efektivitas satu tindakan pengendalian.
 *
 * ATURAN
 *  • Tanpa salah satu nilai → 'belum_dinilai'. Angka tidak dikarang.
 *  • Efektif bila arah perbaikan benar DAN (ambang tidak diisi ATAU nilai akhir
 *    memenuhi ambang). Hanya "turun sedikit" tetapi masih di atas NAB BUKAN
 *    pengendalian efektif — itu masih temuan terbuka.
 */
export function nilaiEfektivitas(b: BarisEvaluasi): HasilEfektivitas {
  const awal = b.nilai_awal;
  const akhir = b.nilai_akhir;
  if (awal == null || akhir == null || !Number.isFinite(Number(awal)) || !Number.isFinite(Number(akhir))) {
    return {
      deltaAbs: null,
      deltaPersen: null,
      arahBenar: null,
      memenuhiAmbang: null,
      status: 'belum_dinilai',
      keterangan: 'Nilai sebelum dan sesudah wajib diisi untuk menilai efektivitas.',
    };
  }

  const a0 = Number(awal);
  const a1 = Number(akhir);
  const arah = (String(b.arah_perbaikan ?? arahBawaan(b.sumber)) as ArahPerbaikan);
  const deltaAbs = Number((a1 - a0).toFixed(4));
  const deltaPersen = a0 !== 0 ? Number(((deltaAbs / Math.abs(a0)) * 100).toFixed(1)) : null;

  const arahBenar = arah === 'naik' ? a1 > a0 : a1 < a0;

  let memenuhiAmbang: boolean | null = null;
  if (b.ambang != null && Number.isFinite(Number(b.ambang))) {
    const am = Number(b.ambang);
    memenuhiAmbang = arah === 'naik' ? a1 >= am : a1 <= am;
  }

  const efektif = arahBenar && (memenuhiAmbang === null || memenuhiAmbang);
  const status: StatusEfektif = efektif ? 'efektif' : 'tidak_efektif';

  const keterangan = efektif
    ? `Pengendalian efektif: ${a0} → ${a1}${b.satuan ? ` ${b.satuan}` : ''} (${deltaAbs > 0 ? '+' : ''}${deltaAbs}).`
    : !arahBenar
      ? `Nilai belum bergerak ke arah perbaikan (${a0} → ${a1}).`
      : `Nilai membaik tetapi belum memenuhi ambang (${a1} vs ${b.ambang}${b.satuan ? ` ${b.satuan}` : ''}).`;

  return { deltaAbs, deltaPersen, arahBenar, memenuhiAmbang, status, keterangan };
}

export interface RingkasanEfektivitas {
  total: number;
  efektif: number;
  tidakEfektif: number;
  belumDinilai: number;
  persenEfektif: number;
  perSumber: { sumber: string; label: string; total: number; efektif: number; tidakEfektif: number }[];
  tidakEfektifList: (BarisEvaluasi & { hasil: HasilEfektivitas })[];
}

/** Ringkasan tingkat kepatuhan untuk dashboard & laporan audit. */
export function ringkasEfektivitas(daftar: BarisEvaluasi[]): RingkasanEfektivitas {
  const dinilai = daftar.map((b) => ({ ...b, hasil: nilaiEfektivitas(b) }));
  const efektif = dinilai.filter((d) => d.hasil.status === 'efektif');
  const tidakEfektif = dinilai.filter((d) => d.hasil.status === 'tidak_efektif');
  const belum = dinilai.filter((d) => d.hasil.status === 'belum_dinilai');

  const perSumber = new Map<string, { total: number; efektif: number; tidakEfektif: number }>();
  for (const d of dinilai) {
    const s = String(d.sumber);
    const cur = perSumber.get(s) ?? { total: 0, efektif: 0, tidakEfektif: 0 };
    cur.total += 1;
    if (d.hasil.status === 'efektif') cur.efektif += 1;
    if (d.hasil.status === 'tidak_efektif') cur.tidakEfektif += 1;
    perSumber.set(s, cur);
  }

  const dinilaiEfektif = efektif.length + tidakEfektif.length;
  return {
    total: daftar.length,
    efektif: efektif.length,
    tidakEfektif: tidakEfektif.length,
    belumDinilai: belum.length,
    persenEfektif: dinilaiEfektif ? Math.round((efektif.length / dinilaiEfektif) * 1000) / 10 : 0,
    perSumber: [...perSumber.entries()]
      .map(([sumber, v]) => ({
        sumber,
        label: SUMBER_EVALUASI_LABEL[sumber as SumberEvaluasi] ?? sumber,
        ...v,
      }))
      .sort((a, b) => b.total - a.total),
    tidakEfektifList: tidakEfektif,
  };
}

/* ── Kode kelayakan kerja tunggal (T-11 / S-10) ─────────────────────────── */

export type KelaikanKerja = 'FIT' | 'FIT_WITH_NOTE' | 'CURRENTLY_UNFIT' | 'UNFIT' | 'BELUM_DINILAI';

export const KELAIKAN_LABEL: Record<KelaikanKerja, string> = {
  FIT: 'Fit to Work',
  FIT_WITH_NOTE: 'Fit with Note',
  CURRENTLY_UNFIT: 'Currently Unfit',
  UNFIT: 'Unfit',
  BELUM_DINILAI: 'Belum Dinilai',
};

export const KELAIKAN_WARNA: Record<KelaikanKerja, string> = {
  FIT: '#00B894',
  FIT_WITH_NOTE: '#F1C40F',
  CURRENTLY_UNFIT: '#FF7A00',
  UNFIT: '#FF2D2D',
  BELUM_DINILAI: '#778899',
};

/**
 * Menyeragamkan penulisan kelaikan kerja dari berbagai sumber tabel
 * ('Fit', 'Fit with Note', 'FIT_WITH_NOTE', 'Currently Unfit', dst) menjadi
 * satu kode. Dipakai untuk laporan agregat agar "Fit" dan "FIT" tidak dihitung
 * sebagai dua kategori berbeda.
 */
export function normalisasiKelaikan(nilai: string | null | undefined): KelaikanKerja {
  const s = String(nilai ?? '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (!s) return 'BELUM_DINILAI';
  if (s === 'FIT' || s === 'FIT_TO_WORK' || s === 'FIT TO WORK') return 'FIT';
  if (s.includes('WITH') && s.includes('NOTE')) return 'FIT_WITH_NOTE';
  if (s.includes('CURRENTLY')) return 'CURRENTLY_UNFIT';
  if (s === 'UNFIT') return 'UNFIT';
  if (s.includes('UNFIT')) return 'UNFIT';
  if (s.includes('FIT')) return 'FIT';
  return 'BELUM_DINILAI';
}
