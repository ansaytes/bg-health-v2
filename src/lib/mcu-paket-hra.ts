// Paket MCU Spesifik diturunkan dari HRA (FORM/069) — bukan dipilih manual.
//
// MASALAH YANG DISELESAIKAN
// Sebelumnya paket MCU Spesifik hanya berbunyi "sesuai paparan hazard /
// indikasi klinis" tanpa mesin penentu. Akibatnya:
//   • pekerja di area bising bisa lulus MCU tanpa audiometri,
//   • hasil HRA tidak pernah memengaruhi pemeriksaan kesehatan,
//   • auditor tidak dapat menelusuri DASAR pemilihan setiap pemeriksaan.
//
// DASAR
//  • ISO 45001:2018 klausul 8.1.2 & 8.2.2 — identifikasi bahaya harus menjadi
//    dasar pengendalian, termasuk pengawasan kesehatan.
//  • Permenaker No. 5 Tahun 2018 Pasal 12 ayat (1): pemeriksaan kesehatan
//    disesuaikan dengan faktor risiko di tempat kerja.
//  • Kepmen ESDM 1827 K/30/MEM/2018 Lampiran IV (Kesehatan Kerja Pertambangan).
//
// ATURAN
//  • Pemeriksaan dasar SELALU disertakan; pemeriksaan tambahan ditambahkan
//    bila hazard-nya ada ATAU nilainya High Risk (R ≥ 15).
//  • Setiap pemeriksaan membawa alasan (sumber hazard + streferensi pasal) agar
//    surat pengantar dapat diaudit.

export interface HazardRingkas {
  jenis_hazard?: string | null;
  sumber_hazard?: string | null;
  jenis_pekerjaan?: string | null;
  init_r?: number | null;
  res_r?: number | null;
}

export interface PemeriksaanMcu {
  nama: string;
  kode: string;
  alasan: string;
  wajib: boolean;
}

export interface HasilPaketMcu {
  paket: string[];
  pemeriksaan: PemeriksaanMcu[];
  hazardDominan: string[];
  risikoTertinggi: number | null;
  risikoSisaTertinggi: number | null;
  kategoriRisiko: 'Low Risk' | 'Medium Risk' | 'High Risk';
  sumber: 'HRA' | 'MANUAL' | 'DEFAULT';
}

const DASAR_MCU = [
  'Pemeriksaan Fisik Lengkap & Visus',
  'Darah Lengkap & Urine Rutin',
  'Kimia Darah (GDP, Profil Lipid, SGOT/SGPT, Ureum/Kreatinin)',
  'Rontgen Thorax',
  'EKG',
];

/** Pemetaan kata kunci hazard → pemeriksaan. Urutan = prioritas tampilan. */
const ATURAN_PEMERIKSAAN: { kode: string; nama: string; pola: RegExp; alasan: string }[] = [
  {
    kode: 'AUDIOMETRI',
    nama: 'Audiometri (Hearing Conservation)',
    pola: /bising|noise|kebisingan|dB|desibel|genset|compressor|turbin|tambang\s*suara/i,
    alasan: 'Bahaya kebisingan/Leq melebihi NAB — wajib audiometri berkala (STD/033).',
  },
  {
    kode: 'SPIROMETRI',
    nama: 'Spirometri (Fungsi Paru)',
    pola: /debu|dust|silika|silikosis|partikulat|pm10|pm2\.?5|asbes|serat|batu\s*bara|batubara|kayu|tembakau|uap\s*logam/i,
    alasan: 'Paparan debu/serat/silika — risiko penyakit paru non-maligna (pneumokoniosis).',
  },
  {
    kode: 'KIMIA',
    nama: 'Uji Pajanan Kimia (Pb dalam darah / kolinesterase / urin)',
    pola: /kimia|logam|timbal|pb\b|merkuri|hg|kromium|kadmium|pestisida|pelarut|solvent|benzena|toluena|xilena|formalin|asam\s*kuat|bahan\s*kimia/i,
    alasan: 'Paparan bahan kimia berbahaya — wajib pengukuran kadar biologis sesuai zat.',
  },
  {
    kode: 'FISIK',
    nama: 'Pemeriksaan Fisik Terarah (Musculoskeletal & Postur)',
    pola: /ergonomi|postur|manual\s*handling|angkat|angkut|bahu|pinggang|punggung|low\s*back|lokasi\s*kantor/i,
    alasan: 'Beban ergonomi/dinamis — skrining kelainan muskuloskeletal.',
  },
  {
    kode: 'GETARAN',
    nama: 'Pemeriksaan Sistem Saraf Tepi & Vaskular Tangan',
    pola: /getaran|vibrasi|hav|wbv|bor|gerinda|jack\s*hammer|gergaji\s*mesin/i,
    alasan: 'Paparan getaran tangan-lengan — risiko Hand-Arm Vibration Syndrome.',
  },
  {
    kode: 'PANAS',
    nama: 'Pemeriksaan Tekanan Darah, Hidrasi & Fungsi Ginjal',
    pola: /panas|isbb|wbgt|heat|kiln|smelter|tungku|furnace|api|asap\s*panas/i,
    alasan: 'Paparan tekanan panas — risiko heat stress & gangguan hidrasi.',
  },
  {
    kode: 'RADIO',
    nama: 'Pemeriksaan Darah Tepi & Dosimetri (Radiasi)',
    pola: /radiasi|radiasi\s*ion|nuklir|sinar-x|x-ray|xray|gamma|radioaktif/i,
    alasan: 'Paparan radiasi pengion — wajib pemantauan dosis dan darah tepi.',
  },
  {
    kode: 'BIOLOGI',
    nama: 'Skrining Infeksi (Jasaboga/Kesehatan/Biologi)',
    pola: /biologi|bakteri|virus|infeksi|jarum|darah\s*manusia|limbah\s*infeksius|kantin|jasaboga|food\s*handler/i,
    alasan: 'Bahaya biologis — skrining infeksi (swab/antibodi) sesuai jenis paparan.',
  },
  {
    kode: 'SDS_LINGKUNGAN',
    nama: 'Skrining Psikologi Lingkungan Kerja (SDS-30)',
    pola: /psikososial|stres|mental|shift\s*malam|lembur|kekerasan|pelecehan/i,
    alasan: 'Faktor psikososial — skrining SDS-30 & tindak lanjut EAP.',
  },
  {
    kode: 'LISTRIK',
    nama: 'Pemeriksaan Fungsi Jantung (EKG & Risiko Listrik)',
    pola: /listrik|tegangan|electrical|panel|trafo|hot\s*work/i,
    alasan: 'Bahaya listrik — kesesuaian fungsi jantung untuk pekerja berisiko.',
  },
];

function kategoriRisiko(r: number | null): HasilPaketMcu['kategoriRisiko'] {
  if (r == null) return 'Low Risk';
  if (r >= 15) return 'High Risk';
  if (r >= 5) return 'Medium Risk';
  return 'Low Risk';
}

/**
 * Menyusun paket MCU Spesifik dari daftar hazard jabatan.
 * Bila tidak ada hazard sama sekali, hanya paket dasar yang dikembalikan
 * dengan `sumber: 'DEFAULT'` — bukan paket yang dipaksakan.
 */
export function paketMcuDariHra(hazards: HazardRingkas[], options: { dasarkanHighRisk?: boolean } = {}): HasilPaketMcu {
  const dasarkanHighRisk = options.dasarkanHighRisk !== false;
  const dipilih = new Map<string, PemeriksaanMcu>();
  const kodeHazard: string[] = [];

  let risikoTertinggi: number | null = null;
  let risikoSisaTertinggi: number | null = null;

  for (const h of hazards) {
    const teks = `${h.jenis_hazard ?? ''} ${h.sumber_hazard ?? ''} ${h.jenis_pekerjaan ?? ''}`;
    const initR = h.init_r != null && Number.isFinite(Number(h.init_r)) ? Number(h.init_r) : null;
    const resR = h.res_r != null && Number.isFinite(Number(h.res_r)) ? Number(h.res_r) : null;
    if (initR !== null) risikoTertinggi = Math.max(risikoTertinggi ?? 0, initR);
    if (resR !== null) risikoSisaTertinggi = Math.max(risikoSisaTertinggi ?? 0, resR);

    for (const a of ATURAN_PEMERIKSAAN) {
      if (!a.pola.test(teks)) continue;
      if (!dipilih.has(a.kode)) {
        dipilih.set(a.kode, {
          nama: a.nama,
          kode: a.kode,
          alasan: `${a.alasan} Pemicu: ${(h.sumber_hazard || h.jenis_hazard || 'hazard jabatan').toString().slice(0, 90)}`,
          wajib: kategoriRisiko(initR) === 'High Risk',
        });
      } else {
        const ada = dipilih.get(a.kode)!;
        if (kategoriRisiko(initR) === 'High Risk') ada.wajib = true;
      }
      if (!kodeHazard.includes(a.kode)) kodeHazard.push(a.kode);
    }
  }

  const pemeriksaan: PemeriksaanMcu[] = [
    ...DASAR_MCU.map((nama) => ({
      nama,
      kode: 'DASAR',
      alasan: 'Pemeriksaan dasar MCU perusahaan.',
      wajib: true,
    })),
    ...dipilih.values(),
  ];

  const risiko = risikoTertinggi ?? risikoSisaTertinggi;
  return {
    paket: pemeriksaan.map((p) => p.nama),
    pemeriksaan,
    hazardDominan: kodeHazard,
    risikoTertinggi,
    risikoSisaTertinggi,
    kategoriRisiko: kategoriRisiko(risiko),
    sumber: hazards.length ? 'HRA' : 'DEFAULT',
  };
}
