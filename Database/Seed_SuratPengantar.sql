-- =============================================================================
-- SEED DATA AWAL MODUL SURAT PENGANTAR MCU & FOLLOW UP (IDEMPOTENT)
-- Jalankan 1x di Supabase SQL Editor setelah Schema.sql & Security.sql.
-- Setelah terisi, seluruh data dikelola penuh melalui UI Pengaturan (Superuser).
-- =============================================================================

-- 1. Kamus Parameter Pemeriksaan MCU
INSERT INTO public.master_parameter_mcu (kategori_utama, sub_kategori, nama_parameter, is_write_in, write_in_template, urutan)
VALUES
  -- ANAMNESA
  ('ANAMNESA', NULL, 'Identitas', FALSE, NULL, 10),
  ('ANAMNESA', NULL, 'Riwayat Medis, Alergi, Gaya Hidup & Keluarga', FALSE, NULL, 20),
  ('ANAMNESA', NULL, 'Riwayat Vaksinasi', FALSE, NULL, 30),
  ('ANAMNESA', NULL, 'Riwayat Pekerjaan', FALSE, NULL, 40),
  ('ANAMNESA', NULL, 'Detail Pekerjaan Saat Ini', FALSE, NULL, 50),

  -- PEMERIKSAAN FISIK HEAD TO TOE
  ('PEMERIKSAAN FISIK HEAD TO TOE', 'VITAL SIGNS & ANTROPOMETRI', 'TTV (TD, Nadi, Suhu, RR, SpO2)', FALSE, NULL, 100),
  ('PEMERIKSAAN FISIK HEAD TO TOE', 'VITAL SIGNS & ANTROPOMETRI', 'Berat Badan', FALSE, NULL, 110),
  ('PEMERIKSAAN FISIK HEAD TO TOE', 'VITAL SIGNS & ANTROPOMETRI', 'Tinggi Badan', FALSE, NULL, 120),
  ('PEMERIKSAAN FISIK HEAD TO TOE', 'VITAL SIGNS & ANTROPOMETRI', 'Indeks Masa Tubuh', FALSE, NULL, 130),
  ('PEMERIKSAAN FISIK HEAD TO TOE', 'VITAL SIGNS & ANTROPOMETRI', 'Lingkar Perut', FALSE, NULL, 140),

  ('PEMERIKSAAN FISIK HEAD TO TOE', 'MATA', 'Fisik Mata', FALSE, NULL, 200),
  ('PEMERIKSAAN FISIK HEAD TO TOE', 'MATA', 'Tekanan Intraokular (Palpasi)', FALSE, NULL, 210),
  ('PEMERIKSAAN FISIK HEAD TO TOE', 'MATA', 'Jaeger Test', FALSE, NULL, 220),
  ('PEMERIKSAAN FISIK HEAD TO TOE', 'MATA', 'Tajam Penglihatan Jauh Dengan/Tanpa Kacamata', FALSE, NULL, 230),
  ('PEMERIKSAAN FISIK HEAD TO TOE', 'MATA', 'Tes Defisiensi Persepsi Warna', FALSE, NULL, 240),
  ('PEMERIKSAAN FISIK HEAD TO TOE', 'MATA', 'Lapang Pandang', FALSE, NULL, 250),
  ('PEMERIKSAAN FISIK HEAD TO TOE', 'MATA', 'Penglihatan Malam', FALSE, NULL, 260),
  ('PEMERIKSAAN FISIK HEAD TO TOE', 'MATA', 'Pemulihan Silau', FALSE, NULL, 270),

  ('PEMERIKSAAN FISIK HEAD TO TOE', 'TELINGA HIDUNG TENGGOROKAN (THT)', 'Telinga Hidung Tenggorokan (THT)', FALSE, NULL, 300),
  ('PEMERIKSAAN FISIK HEAD TO TOE', 'MULUT & GIGI', 'Mulut & Gigi', FALSE, NULL, 310),
  ('PEMERIKSAAN FISIK HEAD TO TOE', 'THORAKS & ABDOMEN', 'Dada, Perut (Termasuk Payudara)', FALSE, NULL, 320),

  ('PEMERIKSAAN FISIK HEAD TO TOE', 'MUSKULOSKELETAL & NEUROLOGIS', 'Kekuatan Otot & ROM', FALSE, NULL, 330),
  ('PEMERIKSAAN FISIK HEAD TO TOE', 'MUSKULOSKELETAL & NEUROLOGIS', 'Tes Balance''s', FALSE, NULL, 340),
  ('PEMERIKSAAN FISIK HEAD TO TOE', 'MUSKULOSKELETAL & NEUROLOGIS', 'Tes Romberg', FALSE, NULL, 350),
  ('PEMERIKSAAN FISIK HEAD TO TOE', 'MUSKULOSKELETAL & NEUROLOGIS', 'Tes Tinnel', FALSE, NULL, 360),
  ('PEMERIKSAAN FISIK HEAD TO TOE', 'MUSKULOSKELETAL & NEUROLOGIS', 'Tes Phalen', FALSE, NULL, 370),
  ('PEMERIKSAAN FISIK HEAD TO TOE', 'MUSKULOSKELETAL & NEUROLOGIS', 'Tes Patrick & Contra Patrick', FALSE, NULL, 380),
  ('PEMERIKSAAN FISIK HEAD TO TOE', 'MUSKULOSKELETAL & NEUROLOGIS', 'Tes Kernig', FALSE, NULL, 390),
  ('PEMERIKSAAN FISIK HEAD TO TOE', 'MUSKULOSKELETAL & NEUROLOGIS', 'Tes Laseque', FALSE, NULL, 400),

  ('PEMERIKSAAN FISIK HEAD TO TOE', 'EKSTREMITAS & INTEGUMEN', 'Ekstremitas (Atas dan Bawah)', FALSE, NULL, 410),
  ('PEMERIKSAAN FISIK HEAD TO TOE', 'EKSTREMITAS & INTEGUMEN', 'Varises Ekstremitas Bawah', FALSE, NULL, 420),
  ('PEMERIKSAAN FISIK HEAD TO TOE', 'EKSTREMITAS & INTEGUMEN', 'Kondisi Umum Kulit', FALSE, NULL, 430),

  ('PEMERIKSAAN FISIK HEAD TO TOE', 'GENITO-URINER & ANOREKTAL', 'Urogenital', FALSE, NULL, 440),
  ('PEMERIKSAAN FISIK HEAD TO TOE', 'GENITO-URINER & ANOREKTAL', 'Pemeriksaan Hemoroid', FALSE, NULL, 450),

  -- BUGAR
  ('BUGAR', NULL, 'Tes Harvard', FALSE, NULL, 500),
  ('BUGAR', NULL, 'Tes Treadmill', FALSE, NULL, 510),
  ('BUGAR', NULL, '6 Minutes Walking Test', FALSE, NULL, 520),

  -- LABORATORIUM
  ('LABORATORIUM', 'HEMATOLOGI', 'Darah Lengkap', FALSE, NULL, 600),
  ('LABORATORIUM', 'HEMATOLOGI', 'LED', FALSE, NULL, 610),
  ('LABORATORIUM', 'HEMATOLOGI', 'Gol. Darah & Rhesus', FALSE, NULL, 620),
  ('LABORATORIUM', 'HEMATOLOGI', 'Evaluasi Darah Tepi/Apusan Darah Tepi', FALSE, NULL, 630),
  ('LABORATORIUM', 'HEMATOLOGI', 'Retikulosit', FALSE, NULL, 640),

  ('LABORATORIUM', 'FUNGSI HATI (LIVER)', 'SGOT (AST), SGPT (ALT)', FALSE, NULL, 700),
  ('LABORATORIUM', 'FUNGSI HATI (LIVER)', 'Gamma - GT', FALSE, NULL, 710),
  ('LABORATORIUM', 'FUNGSI HATI (LIVER)', 'Alkali Phosfatase', FALSE, NULL, 720),
  ('LABORATORIUM', 'FUNGSI HATI (LIVER)', 'Bilirubin Total', FALSE, NULL, 730),
  ('LABORATORIUM', 'FUNGSI HATI (LIVER)', 'Bilirubin Direct', FALSE, NULL, 740),
  ('LABORATORIUM', 'FUNGSI HATI (LIVER)', 'Bilirubin Indirect', FALSE, NULL, 750),

  ('LABORATORIUM', 'FUNGSI GINJAL', 'Ureum', FALSE, NULL, 800),
  ('LABORATORIUM', 'FUNGSI GINJAL', 'Kreatinin', FALSE, NULL, 810),
  ('LABORATORIUM', 'FUNGSI GINJAL', 'eGfr', FALSE, NULL, 820),
  ('LABORATORIUM', 'FUNGSI GINJAL', 'Asam Urat', FALSE, NULL, 830),

  ('LABORATORIUM', 'PROFIL LIPID', 'Kolesterol', FALSE, NULL, 900),
  ('LABORATORIUM', 'PROFIL LIPID', 'Trigliserida', FALSE, NULL, 910),
  ('LABORATORIUM', 'PROFIL LIPID', 'HDL', FALSE, NULL, 920),
  ('LABORATORIUM', 'PROFIL LIPID', 'LDL', FALSE, NULL, 930),
  ('LABORATORIUM', 'PROFIL LIPID', 'Rasio Kolesterol Total : HDL', FALSE, NULL, 940),

  ('LABORATORIUM', 'METABOLISME GLUKOSA', 'Gula Darah Puasa', FALSE, NULL, 1000),
  ('LABORATORIUM', 'METABOLISME GLUKOSA', 'Gula Darah 2 Post Prandial', FALSE, NULL, 1010),
  ('LABORATORIUM', 'METABOLISME GLUKOSA', 'HbA1C', FALSE, NULL, 1020),

  ('LABORATORIUM', 'SEROLOGI & INFEKSI', 'Tes HIV', FALSE, NULL, 1100),
  ('LABORATORIUM', 'SEROLOGI & INFEKSI', 'Tes Malaria', FALSE, NULL, 1110),
  ('LABORATORIUM', 'SEROLOGI & INFEKSI', 'Tes Widal', FALSE, NULL, 1120),
  ('LABORATORIUM', 'SEROLOGI & INFEKSI', 'VDRL', FALSE, NULL, 1130),
  ('LABORATORIUM', 'SEROLOGI & INFEKSI', 'TPHA', FALSE, NULL, 1140),
  ('LABORATORIUM', 'SEROLOGI & INFEKSI', 'Tes Tubex', FALSE, NULL, 1150),
  ('LABORATORIUM', 'SEROLOGI & INFEKSI', 'HbsAg Kualitatif', FALSE, NULL, 1160),
  ('LABORATORIUM', 'SEROLOGI & INFEKSI', 'HbsAg Kuantitatif', FALSE, NULL, 1170),
  ('LABORATORIUM', 'SEROLOGI & INFEKSI', 'IgM Anti HAV', FALSE, NULL, 1180),
  ('LABORATORIUM', 'SEROLOGI & INFEKSI', 'IgG Anti HAV', FALSE, NULL, 1190),
  ('LABORATORIUM', 'SEROLOGI & INFEKSI', 'Anti HbeAg', FALSE, NULL, 1200),
  ('LABORATORIUM', 'SEROLOGI & INFEKSI', 'Anti Hbs Kualitatif', FALSE, NULL, 1210),
  ('LABORATORIUM', 'SEROLOGI & INFEKSI', 'Anti Hbs Kuantitatif', FALSE, NULL, 1220),

  ('LABORATORIUM', 'URINALISIS', 'Urine Rutin Lengkap', FALSE, NULL, 1300),

  ('LABORATORIUM', 'NAPZA & ALKOHOL', 'Tes Narkoba 3 P', FALSE, NULL, 1400),
  ('LABORATORIUM', 'NAPZA & ALKOHOL', 'Tes Narkoba 6 P', FALSE, NULL, 1410),
  ('LABORATORIUM', 'NAPZA & ALKOHOL', 'Tes Narkoba 7 P', FALSE, NULL, 1420),
  ('LABORATORIUM', 'NAPZA & ALKOHOL', 'Tes Alkohol', FALSE, NULL, 1430),

  ('LABORATORIUM', 'TOKSIKOLOGI & LOGAM BERAT', 'Kolinesterase', FALSE, NULL, 1500),
  ('LABORATORIUM', 'TOKSIKOLOGI & LOGAM BERAT', 'Kadar Logam Berat Dalam Darah', TRUE, 'Kadar ({val}) Dalam Darah', 1510),

  -- PENUNJANG
  ('PENUNJANG', 'PENCITRAAN', 'Foto X-ray Toraks', FALSE, NULL, 1600),
  ('PENUNJANG', 'PENCITRAAN', 'Foto X-ray Lumbosacral AP', FALSE, NULL, 1610),
  ('PENUNJANG', 'PENCITRAAN', 'USG Abdomen', FALSE, NULL, 1620),
  ('PENUNJANG', 'FUNGSI ORGAN', 'Elektrokardiogram (EKG)', FALSE, NULL, 1630),
  ('PENUNJANG', 'FUNGSI ORGAN', 'Spirometri', FALSE, NULL, 1640),
  ('PENUNJANG', 'FUNGSI ORGAN', 'Audiometri', FALSE, NULL, 1650),
  ('PENUNJANG', 'ANALISIS KHUSUS', 'PAP TB', FALSE, NULL, 1660),
  ('PENUNJANG', 'ANALISIS KHUSUS', 'Aberasi Kromosom', FALSE, NULL, 1670),

  -- LAIN - LAIN
  ('LAIN - LAIN', NULL, 'Skor Risiko CVD (Framingham)', FALSE, NULL, 1700),
  ('LAIN - LAIN', NULL, 'Framingham Risk Score (BMI)', FALSE, NULL, 1710),
  ('LAIN - LAIN', NULL, 'Framingham Risk Score (Lipid)', FALSE, NULL, 1720),
  ('LAIN - LAIN', NULL, 'Sindrom Metabolik (NCEP-ATP)', FALSE, NULL, 1730),
  ('LAIN - LAIN', NULL, 'Edinburgh Cardiovascular Score', FALSE, NULL, 1740),
  ('LAIN - LAIN', NULL, 'Australian Type 2 Diabetes Risk', FALSE, NULL, 1750),
  ('LAIN - LAIN', NULL, 'Michigan Wellness Study', FALSE, NULL, 1760),
  ('LAIN - LAIN', NULL, 'DASS-21 (Kesehatan Mental)', FALSE, NULL, 1770),
  ('LAIN - LAIN', NULL, 'SRQ-20 (Kesehatan Mental)', FALSE, NULL, 1780),
  ('LAIN - LAIN', NULL, 'Kuesioner Stres Kerja', FALSE, NULL, 1790),
  ('LAIN - LAIN', NULL, 'MMSE (Kesehatan Mental)', FALSE, NULL, 1800),
  ('LAIN - LAIN', NULL, 'Sertifikat Kebugaran (COF)', FALSE, NULL, 1810),
  ('LAIN - LAIN', NULL, 'Surat Keterangan Sehat', FALSE, NULL, 1820),
  ('LAIN - LAIN', NULL, 'Vaksin Hepatitis B', FALSE, NULL, 1830)
ON CONFLICT DO NOTHING;

-- 2. Master Kategori MCU
INSERT INTO public.master_kategori_mcu (
    kode, nama_label, short_label, target_status_karyawan,
    butuh_dokter_rujukan, izinkan_manual_checklist, izinkan_batch, gunakan_hra,
    batas_duplikat_hari, template_paragraf, warna_badge, urutan
)
VALUES
  (
    'PRE_EMPLOYMENT',
    'Pre Employee MCU',
    'Pre-Employment',
    'NON_AKTIF_CALON',
    FALSE, TRUE, TRUE, FALSE,
    180,
    'Bersama ini kami mengajukan permohonan pelaksanaan pemeriksaan Medical Check Up (MCU) Pre-Employment bagi calon karyawan tersebut di atas. Mohon hasil pemeriksaan serta kesimpulan kelaikan kerja dapat disampaikan kembali kepada tim HC dan QSHE Medic PT Bagong Dekaka Makmur.',
    '#0284c7',
    10
  ),
  (
    'ANNUAL',
    'Annual MCU',
    'Annual',
    'AKTIF',
    FALSE, TRUE, TRUE, FALSE,
    180,
    'Bersama ini kami mengajukan permohonan pelaksanaan pemeriksaan Medical Check Up (MCU) Berkala / Annual bagi karyawan tersebut di atas. Mohon hasil pemeriksaan serta kesimpulan kelaikan kerja dapat disampaikan kembali kepada tim HC dan QSHE Medic PT Bagong Dekaka Makmur.',
    '#00B894',
    20
  ),
  (
    'SPESIFIK',
    'Spesific / Hazard MCU',
    'Spesifik',
    'AKTIF',
    FALSE, TRUE, TRUE, TRUE,
    0,
    'Bersama ini kami mengajukan permohonan pelaksanaan pemeriksaan Medical Check Up (MCU) Khusus / Hazard sesuai paparan risiko pekerjaan bagi karyawan tersebut di atas. Mohon hasil pemeriksaan dapat disampaikan kembali kepada tim HC dan QSHE Medic PT Bagong Dekaka Makmur.',
    '#7c3aed',
    30
  ),
  (
    'RETIREMENT',
    'Retirement MCU',
    'Retirement',
    'AKTIF',
    FALSE, TRUE, TRUE, FALSE,
    0,
    'Bersama ini kami mengajukan permohonan pelaksanaan pemeriksaan Medical Check Up (MCU) Purnabakti / Retirement bagi karyawan tersebut di atas. Mohon hasil pemeriksaan dapat disampaikan kembali kepada tim HC dan QSHE Medic PT Bagong Dekaka Makmur.',
    '#64748b',
    40
  ),
  (
    'FOLLOW_UP',
    'Follow Up MCU',
    'Follow Up',
    'SEMUA',
    TRUE, FALSE, FALSE, FALSE,
    0,
    'Sehubungan dengan hasil pemeriksaan Medical Check Up (MCU) yang telah dilakukan sebelumnya dan ditemukannya beberapa nilai parameter di luar batas normal, bersama ini kami mohon kesediaan Dokter / Fasilitas Kesehatan Rekanan untuk melakukan pemeriksaan lanjutan (follow up), evaluasi klinis, serta memberikan rekomendasi kelaikan kerja bagi karyawan/calon karyawan tersebut di atas.',
    '#FF4D00',
    50
  ),
  (
    'PENAMBAHAN_MATRIX',
    'Penambahan Matrix',
    'Tambah Matrix',
    'SEMUA',
    FALSE, TRUE, TRUE, FALSE,
    0,
    'Bersama ini kami mengajukan permohonan pemeriksaan tambahan (Penambahan Matrix) sesuai persyaratan site/client bagi karyawan/calon karyawan tersebut di atas.',
    '#0ea5e9',
    60
  ),
  (
    'SURAT_SEHAT',
    'Surat Sehat',
    'Surat Sehat',
    'AKTIF',
    FALSE, FALSE, TRUE, FALSE,
    0,
    'Bersama ini kami mengajukan permohonan pemeriksaan fisik dan penerbitan Surat Keterangan Sehat bagi karyawan tersebut di atas.',
    '#10b981',
    70
  )
ON CONFLICT (kode) DO NOTHING;

-- 3. Master Vendor / Faskes Rekanan Awal
INSERT INTO public.master_faskes_mcu (nama, pakai_template_paket_untuk_followup, urutan)
VALUES
  ('RS Wava Husada', FALSE, 10),
  ('Klinik Tirta Medical Centre', TRUE, 20),
  ('Klinik Hasna Medika PACCE', FALSE, 30),
  ('KRI Ramdani Husada', FALSE, 40),
  ('Klinik Ultra Medica', FALSE, 50),
  ('Klinik Kasih Ibu Satui', FALSE, 60),
  ('RS Trijaya Medical Centre', FALSE, 70),
  ('Klinik Mitra Sehat Binuang', FALSE, 80),
  ('RS Ceria Kandangan', FALSE, 90),
  ('Klinik Medika BOHC Batulicin', FALSE, 100),
  ('Kaltim Medika Gemilang (RS PKT)', FALSE, 110),
  ('RS Al Huda Banyuwangi', FALSE, 120),
  ('Lab. Klinik Kumala Samarinda', FALSE, 130),
  ('IDKI Jatim', FALSE, 140),
  ('IHC RS Elizabeth Situbondo', FALSE, 150),
  ('Klinik Karya Utama Medika', FALSE, 160),
  ('Klinik Permata Bunda II', FALSE, 170),
  ('RS Meloy', FALSE, 180),
  ('Laboratorium Klinik Khatulistiwa', FALSE, 190)
ON CONFLICT (nama) DO NOTHING;

-- 4. Master Dokter Rujukan Awal
INSERT INTO public.master_dokter_rujukan (nama_gelar, spesialisasi, urutan)
VALUES
  ('Dokter Sp. PD', 'Penyakit Dalam', 10),
  ('Dokter Sp. P', 'Paru', 20),
  ('Dokter Sp. GK', 'Gizi Klinik', 30),
  ('Dokter Sp. M', 'Mata', 40),
  ('Dokter Sp. B', 'Bedah', 50),
  ('Dokter Sp. THT', 'Telinga Hidung Tenggorokan', 60),
  ('Dokter Gigi', 'Gigi & Mulut', 70),
  ('Dokter Sp. JP', 'Jantung & Pembuluh Darah', 80),
  ('Dokter Sp. OT', 'Orthopedi & Traumatologi', 90),
  ('Dokter Sp. KK', 'Kulit & Kelamin', 100),
  ('Dokter Sp. S', 'Saraf / Neurologi', 110),
  ('Dokter Sp. KJ', 'Kedokteran Jiwa', 120),
  ('Dokter Umum', 'Umum', 130),
  ('Ahli Gizi', 'Nutrisi', 140),
  ('Psikolog', 'Psikologi Klinis', 150)
ON CONFLICT (nama_gelar) DO NOTHING;

-- 5. Konfigurasi Global Surat Pengantar di app_settings
INSERT INTO public.app_settings (key, value)
VALUES (
  'surat_pengantar_config',
  '{
    "nomor_prefix": "MC",
    "nomor_kode_perusahaan": "QSHE-BDM",
    "nomor_kode_lokasi": "HO",
    "riwayat_hari": 30,
    "metode_pembayaran": ["Perusahaan", "Mandiri", "BPJS"],
    "template_wa": "Halo {pemohon}, Surat Pengantar MCU untuk {nama} (NIK: {nik}) kategori {kategori} di {faskes} dengan nomor {no_surat} telah terbit. Link verifikasi: {link}"
  }'::jsonb
)
ON CONFLICT (key) DO NOTHING;
