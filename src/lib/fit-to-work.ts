export type ShiftFtw = 'Pagi' | 'Malam';
export type StatusFtw = 'FIT' | 'FIT_MONITORING' | 'UNFIT';

export const SHIFT_FTW: ShiftFtw[] = ['Pagi', 'Malam'];

export const RISIKO_KERJA_OPTIONS = [
  'Umum',
  'Operator / Hauling',
  'Ketinggian',
  'Ruang Terbatas',
  'Panas / Bising',
] as const;

export const KSS_SCALE: { nilai: number; label: string; singkat: string }[] = [
  { nilai: 1, label: 'Sangat segar & fokus', singkat: 'Sangat segar' },
  { nilai: 2, label: 'Segar & fokus penuh', singkat: 'Segar penuh' },
  { nilai: 3, label: 'Segar', singkat: 'Segar' },
  { nilai: 4, label: 'Cukup segar', singkat: 'Cukup segar' },
  { nilai: 5, label: 'Biasa saja (tidak segar, tidak mengantuk)', singkat: 'Biasa saja' },
  { nilai: 6, label: 'Mulai agak mengantuk', singkat: 'Agak kantuk' },
  { nilai: 7, label: 'Mengantuk, tapi masih bisa bertahan', singkat: 'Mengantuk' },
  { nilai: 8, label: 'Mengantuk berat, perlu usaha menahan kantuk', singkat: 'Kantuk berat' },
  { nilai: 9, label: 'Sangat mengantuk, hampir tertidur', singkat: 'Hampir tidur' },
];

export interface InputEvaluasiFtw {
  tidur24j: number;
  kssSkor: number;
  pekerjaanRisiko: string;
  obatKantuk: boolean;
  alkohol: boolean;
  keluhanFisik: boolean;
  pvtMeanMs?: number | null;
  pvtLapses?: number | null;
  tdSistol?: number | null;
  tdDiastol?: number | null;
  nadi?: number | null;
  suhuC?: number | null;
}

export interface HasilEvaluasiFtw {
  status: StatusFtw;
  label: string;
  alasan: string[];
  rekomendasi: string;
  denganTandaVital: boolean;
}

/**
 * Penilaian kelayakan kerja pre-shift (Fit-to-Work).
 * Tanda vital bersifat opsional: jika dikosongkan, status tetap disimpulkan
 * dari durasi tidur, KSS, keluhan/obat/alkohol, dan hasil PVT (bila ada).
 */
export function evaluasiFitToWork(input: InputEvaluasiFtw): HasilEvaluasiFtw {
  const unfitAlasan: string[] = [];
  const monAlasan: string[] = [];
  const risikoTinggi = input.pekerjaanRisiko !== 'Umum';

  if (input.alkohol) unfitAlasan.push('Terindikasi konsumsi alkohol');
  if (input.keluhanFisik) unfitAlasan.push('Ada keluhan fisik akut yang mengganggu keselamatan');
  if (input.tidur24j < 4) unfitAlasan.push(`Durasi tidur 24 jam sangat kurang (${input.tidur24j} jam)`);
  else if (input.tidur24j < 6) monAlasan.push(`Durasi tidur 24 jam di bawah 6 jam (${input.tidur24j} jam)`);

  if (input.kssSkor >= 8) unfitAlasan.push(`Skor kantuk KSS tinggi (${input.kssSkor}/9)`);
  else if (input.kssSkor >= 6) monAlasan.push(`Skor kantuk KSS mulai mengantuk (${input.kssSkor}/9)`);

  if (input.obatKantuk) {
    if (risikoTinggi) unfitAlasan.push(`Konsumsi obat penyebab kantuk pada pekerjaan ${input.pekerjaanRisiko}`);
    else monAlasan.push('Konsumsi obat yang berpotensi menyebabkan kantuk');
  }

  if (typeof input.pvtLapses === 'number' && input.pvtLapses >= 3) {
    unfitAlasan.push(`PVT menunjukkan ${input.pvtLapses} kali lapse (> 500 ms)`);
  } else if (typeof input.pvtLapses === 'number' && input.pvtLapses >= 1) {
    monAlasan.push(`PVT mencatat ${input.pvtLapses} kali lapse (> 500 ms)`);
  }

  if (typeof input.pvtMeanMs === 'number') {
    if (input.pvtMeanMs >= 500) unfitAlasan.push(`Rata-rata reaksi PVT lambat (${input.pvtMeanMs} ms)`);
    else if (input.pvtMeanMs >= 380) monAlasan.push(`Rata-rata reaksi PVT melambat (${input.pvtMeanMs} ms)`);
  }

  const denganTandaVital =
    input.tdSistol != null ||
    input.tdDiastol != null ||
    input.nadi != null ||
    input.suhuC != null;

  if (typeof input.suhuC === 'number') {
    if (input.suhuC >= 37.8) unfitAlasan.push(`Demam (${input.suhuC}°C)`);
    else if (input.suhuC >= 37.3) monAlasan.push(`Suhu tubuh meningkat (${input.suhuC}°C)`);
  }

  if (typeof input.tdSistol === 'number' || typeof input.tdDiastol === 'number') {
    const sis = input.tdSistol ?? 0;
    const dia = input.tdDiastol ?? 0;
    if (sis >= 160 || dia >= 100) unfitAlasan.push(`Tekanan darah tinggi (${sis}/${dia} mmHg)`);
    else if (sis >= 140 || dia >= 90) monAlasan.push(`Tekanan darah waspada (${sis}/${dia} mmHg)`);
  }

  if (typeof input.nadi === 'number' && (input.nadi > 120 || input.nadi < 45)) {
    unfitAlasan.push(`Denyut nadi di luar batas aman (${input.nadi} bpm)`);
  }

  if (unfitAlasan.length > 0) {
    return {
      status: 'UNFIT',
      label: 'Currently Unfit',
      alasan: [...unfitAlasan, ...monAlasan],
      rekomendasi: 'Tidak diizinkan mengoperasikan unit atau bekerja di area berisiko tinggi. Istirahatkan pekerja dan rujuk ke klinik/paramedik untuk evaluasi.',
      denganTandaVital,
    };
  }

  if (monAlasan.length > 0) {
    return {
      status: 'FIT_MONITORING',
      label: 'Fit With Note',
      alasan: monAlasan,
      rekomendasi: 'Layak bekerja dengan catatan pengawasan pengawas lapangan, berikan micro-break terjadwal, dan hindari kerja lembur pada shift ini.',
      denganTandaVital,
    };
  }

  return {
    status: 'FIT',
    label: 'Fit To Work',
    alasan: [],
    rekomendasi: denganTandaVital
      ? 'Layak bekerja penuh berdasarkan skrining kesiapan, fatigue, dan tanda vital.'
      : 'Layak bekerja penuh berdasarkan skrining kesiapan dan fatigue (tanpa pemeriksaan tanda vital).',
    denganTandaVital,
  };
}
