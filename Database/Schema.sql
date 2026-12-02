-- =============================================================================
-- BG-HEALTH - DATABASE TABLE SCHEMA
-- =============================================================================
-- Target Database : PostgreSQL 15+ (Supabase)
-- Purpose         : Current application table bootstrap.
-- =============================================================================

-- Extensions
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";


-- =============================================================================
-- BAGIAN 1: AUTHENTICATION, USER PROFILES & SETTINGS
-- =============================================================================

-- 1.1 Tabel Profil Pengguna
CREATE TABLE IF NOT EXISTS public.user_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    username TEXT NOT NULL,
    full_name TEXT,
    role TEXT NOT NULL DEFAULT 'employee' CHECK (role IN (
        'superuser', 'administrator', 'manager', 'pic', 'employee', 'disabled'
    )),
    national_id TEXT,
    employee_nik_hash TEXT,
    site TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_user_profiles_username UNIQUE (username),
    CONSTRAINT uq_user_profiles_user_id UNIQUE (user_id)
);

CREATE INDEX IF NOT EXISTS idx_user_profiles_nik_hash ON public.user_profiles(employee_nik_hash);
CREATE INDEX IF NOT EXISTS idx_user_profiles_site ON public.user_profiles(site);

-- 1.2 Tabel Persetujuan Registrasi Akun
CREATE TABLE IF NOT EXISTS public.user_approvals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id UUID,
    email TEXT NOT NULL,
    full_name TEXT NOT NULL,
    national_id TEXT,
    nik TEXT NOT NULL,
    jabatan TEXT,
    jobsite TEXT,
    username TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'employee',
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    reject_reason TEXT,
    reviewed_at TIMESTAMPTZ,
    reviewed_by TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_approvals_status ON public.user_approvals(status);

-- 1.3 Pengaturan Global Aplikasi
CREATE TABLE IF NOT EXISTS public.app_settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by TEXT
);

-- 1.4 Pengaturan Integrasi & Keamanan
CREATE TABLE IF NOT EXISTS public.integration_settings (
    key TEXT PRIMARY KEY CHECK (key IN ('ai', 'google_drive')),
    config JSONB NOT NULL DEFAULT '{}'::jsonb,
    secret_ciphertext TEXT,
    updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.login_attempt_windows (
    identifier_hash TEXT PRIMARY KEY,
    window_started_at TIMESTAMPTZ NOT NULL,
    attempt_count INTEGER NOT NULL CHECK (attempt_count > 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- BAGIAN 2: MASTER DATA KARYAWAN & DENOMINATOR KERJA
-- =============================================================================

-- 2.1 Master Karyawan (Murni Supabase - Single Source of Truth)
CREATE TABLE IF NOT EXISTS public.employees (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nik TEXT NOT NULL,
    nik_hash TEXT NOT NULL,
    nama TEXT NOT NULL,
    gender TEXT CHECK (gender IN ('L', 'P', 'Laki-laki', 'Perempuan')),
    department TEXT,
    division TEXT,
    job_position TEXT,
    level_golongan TEXT,
    tanggal_pkwt DATE,
    masa_kerja TEXT,
    employee_status TEXT,                       -- Kontrak, Tetap, Probation
    employment_status TEXT NOT NULL DEFAULT 'Aktif' CHECK (employment_status IN ('Aktif', 'Withdrawn', 'Resign', 'Pensiun')),
    tanggal_resign DATE,
    national_id TEXT,
    national_id_hash TEXT,
    phone_number TEXT,
    place_of_birth TEXT,
    birth_date DATE,
    age INTEGER,
    last_education TEXT,
    place_of_hire TEXT,
    site_name TEXT,
    client TEXT,
    address TEXT,
    religion TEXT,
    area TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_employees_nik_hash UNIQUE (nik_hash)
);

CREATE INDEX IF NOT EXISTS idx_emp_nik_hash ON public.employees (nik_hash);
CREATE INDEX IF NOT EXISTS idx_emp_national_id_hash
    ON public.employees (national_id_hash) WHERE national_id_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_emp_site ON public.employees (site_name);
CREATE INDEX IF NOT EXISTS idx_emp_status ON public.employees (employment_status);
CREATE INDEX IF NOT EXISTS idx_emp_dept ON public.employees (department);
CREATE INDEX IF NOT EXISTS idx_emp_site_status ON public.employees (site_name, employment_status);

-- 2.2 Denominator Jam Kerja (Man Power per Site per Bulan)
CREATE TABLE IF NOT EXISTS public.man_power (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    jobsite TEXT NOT NULL,
    bulan SMALLINT NOT NULL CHECK (bulan BETWEEN 1 AND 12),
    tahun INTEGER NOT NULL,
    man_power INTEGER NOT NULL DEFAULT 0,
    hari_kerja INTEGER NOT NULL DEFAULT 0,
    man_hours BIGINT GENERATED ALWAYS AS (man_power::BIGINT * hari_kerja::BIGINT) STORED,
    kunjungan_klinik INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_man_power_site_month UNIQUE (jobsite, bulan, tahun)
);

CREATE INDEX IF NOT EXISTS idx_mp_site_bulan_tahun ON public.man_power (jobsite, bulan, tahun);

-- =============================================================================
-- BAGIAN 3: PELAYANAN MEDIS, RAWAT JALAN & APOTEK / BHP
-- =============================================================================

-- 3.1 Master Diagnosa
CREATE TABLE IF NOT EXISTS public.diagnosa (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nama TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.2 Master Dosis & Aturan Minum Obat
CREATE TABLE IF NOT EXISTS public.dosis_obat (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    kode TEXT NOT NULL UNIQUE,
    keterangan TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.3 Inventori Obat & BHP (Master Item)
CREATE TABLE IF NOT EXISTS public.inventory_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('Obat', 'Bahan Medis', 'Lainnya')),
    stock INTEGER NOT NULL DEFAULT 0,
    unit TEXT NOT NULL,
    tanggal_masuk DATE,
    tanggal_expired DATE,
    avg_monthly_usage INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.4 Inventori Batches (FEFO Engine)
CREATE TABLE IF NOT EXISTS public.inventory_batches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    item_id UUID NOT NULL REFERENCES public.inventory_items(id) ON DELETE CASCADE,
    sisa_stok INTEGER NOT NULL DEFAULT 0,
    tanggal_masuk DATE NOT NULL,
    tanggal_expired DATE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inv_batches_fefo ON public.inventory_batches(item_id, tanggal_expired ASC);

-- 3.5 Mutasi Stok Inventori
CREATE TABLE IF NOT EXISTS public.inventory_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    item_id UUID NOT NULL REFERENCES public.inventory_items(id) ON DELETE CASCADE,
    transaction_type TEXT NOT NULL CHECK (transaction_type IN ('IN', 'OUT')),
    quantity INTEGER NOT NULL,
    reference_id TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.6 Kunjungan Berobat (Klinik Rawat Jalan)
CREATE TABLE IF NOT EXISTS public.kunjungan_berobat (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nik TEXT NOT NULL,
    nama TEXT NOT NULL,
    departemen TEXT,
    jobsite TEXT NOT NULL,
    tanggal DATE NOT NULL,
    usia NUMERIC,
    jk TEXT,
    jabatan TEXT,
    keluhan TEXT,
    diagnosa TEXT,                              -- JSON array atau teks diagnosa ICD-10
    jenis_obat TEXT,                            -- JSON array resep obat & kuantiti
    rujuk_rs BOOLEAN NOT NULL DEFAULT FALSE,
    nama_rs TEXT,
    izin_absen BOOLEAN NOT NULL DEFAULT FALSE,
    kategori TEXT DEFAULT 'Umum',               -- Umum / Kecelakaan Kerja / Dugaan PAK
    created_by UUID,
    created_by_role TEXT,
    updated_by UUID,
    updated_by_role TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_kb_site ON public.kunjungan_berobat (jobsite);
CREATE INDEX IF NOT EXISTS idx_kb_tanggal ON public.kunjungan_berobat (tanggal);
CREATE INDEX IF NOT EXISTS idx_kb_rujuk ON public.kunjungan_berobat (rujuk_rs) WHERE rujuk_rs = true;

-- 3.7 Audit Trail Kunjungan Berobat
CREATE TABLE IF NOT EXISTS public.kunjungan_berobat_audit (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    kunjungan_id UUID NOT NULL,
    action TEXT NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'DELETE')),
    actor_user_id UUID,
    actor_role TEXT,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    before_data JSONB,
    after_data JSONB
);

CREATE INDEX IF NOT EXISTS idx_kunjungan_audit_time ON public.kunjungan_berobat_audit (kunjungan_id, occurred_at DESC);

-- =============================================================================
-- BAGIAN 4: MONITORING KARYAWAN SAKIT, RTW & SICK EMPLOYEES
-- =============================================================================

-- 4.1 Episode Sakit Karyawan (Alur Pemantauan Sakit & RTW)
CREATE TABLE IF NOT EXISTS public.sakit_episode (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nik_hash TEXT NOT NULL,
    nik_enc TEXT,
    nama_enc TEXT,
    site TEXT,
    department TEXT,
    jabatan TEXT,
    no_wa TEXT,
    tanggal_mulai_sakit DATE NOT NULL,
    tanggal_sks_pertama DATE,
    diagnosis_awal TEXT,
    dokter_faskes TEXT,
    sumber_laporan TEXT CHECK (sumber_laporan IN (
        'SKS', 'SURAT_PERNYATAAN_MANDIRI', 'RUMAH_SAKIT', 'KECELAKAAN_KERJA', 'KUNJUNGAN_KLINIK', 'LAINNYA'
    )),
    jenis_sakit TEXT CHECK (jenis_sakit IN ('AKUT', 'KHUSUS', 'BERKEPANJANGAN', 'KRONIS')),
    status TEXT NOT NULL DEFAULT 'AKTIF' CHECK (status IN (
        'AKTIF', 'FIT', 'FIT_WITH_NOTE', 'CURRENTLY_UNFIT', 'UNFIT', 'SELESAI'
    )),
    tanggal_selesai_sakit DATE,
    tanggal_kembali_kerja DATE,
    jadwal_pemantauan_berikutnya DATE,
    kunjungan_id UUID,
    catatan TEXT,
    dibuat_oleh TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sakit_episode_nik ON public.sakit_episode(nik_hash);
CREATE INDEX IF NOT EXISTS idx_sakit_episode_aktif ON public.sakit_episode(status, tanggal_mulai_sakit DESC);

-- 4.2 Log Pemantauan Berkala Karyawan Sakit
CREATE TABLE IF NOT EXISTS public.sakit_pemantauan (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    episode_id UUID NOT NULL REFERENCES public.sakit_episode(id) ON DELETE CASCADE,
    tanggal DATE NOT NULL,
    media TEXT CHECK (media IN ('TELEPON', 'WHATSAPP', 'TELEMEDICINE', 'KUNJUNGAN_LANGSUNG', 'LAINNYA')),
    perkembangan TEXT CHECK (perkembangan IN ('MEMBAIK', 'STABIL', 'MEMBURUK')),
    keluhan TEXT,
    tatalaksana TEXT,
    kepatuhan_obat TEXT,
    perkiraan_pemulihan TEXT,
    petugas TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sakit_pemantauan_episode ON public.sakit_pemantauan(episode_id, tanggal DESC);

-- 4.3 Verifikasi Surat Keterangan Sakit (SKS)
CREATE TABLE IF NOT EXISTS public.sakit_verifikasi_sks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    episode_id UUID NOT NULL REFERENCES public.sakit_episode(id) ON DELETE CASCADE,
    tanggal_sks DATE,
    nama_dokter TEXT,
    faskes TEXT,
    hasil_verifikasi TEXT CHECK (hasil_verifikasi IN ('SAH', 'MERAGUKAN', 'TIDAK_SAH', 'BELUM')),
    catatan TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4.4 Rekomendasi Kelayakan Kerja / Return to Work
CREATE TABLE IF NOT EXISTS public.sakit_rekomendasi (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    episode_id UUID NOT NULL REFERENCES public.sakit_episode(id) ON DELETE CASCADE,
    no_dokumen TEXT,
    tanggal_penilaian DATE NOT NULL,
    diagnosis_terkini TEXT,
    status_fungsional TEXT,
    respons_tatalaksana TEXT CHECK (respons_tatalaksana IN ('MEMBAIK', 'STABIL', 'MEMBURUK')),
    prognosis TEXT,
    dasar_klinis TEXT,
    status_kelayakan TEXT NOT NULL CHECK (status_kelayakan IN ('FIT', 'FIT_WITH_NOTE', 'CURRENTLY_UNFIT', 'UNFIT')),
    catatan_batasan TEXT,
    tanggal_mulai_kembali_kerja DATE,
    berlaku_sampai DATE,
    tanggal_hari_pertama_sakit DATE,
    rekomendasi_tindak_lanjut TEXT[],
    disetujui_qshe_manager TEXT,
    tanggal_qshe_manager DATE,
    disetujui_general_manager TEXT,
    tanggal_general_manager DATE,
    diterbitkan_oleh TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sakit_rekomendasi_episode ON public.sakit_rekomendasi(episode_id, tanggal_penilaian DESC);

-- 4.5 Register Karyawan Sakit Bulanan (Tabel Lagging Excel)
CREATE TABLE IF NOT EXISTS public.sick_employees (
    id BIGSERIAL PRIMARY KEY,
    nik TEXT,
    nama TEXT NOT NULL,
    jobsite TEXT NOT NULL,
    jabatan TEXT,
    tgl_mulai_a DATE,
    tgl_selesai_a DATE,
    hari_a INTEGER NOT NULL DEFAULT 0,
    diag_a TEXT,
    tgl_mulai_b DATE,
    tgl_selesai_b DATE,
    hari_b INTEGER NOT NULL DEFAULT 0,
    diag_b TEXT,
    tgl_mulai_c DATE,
    tgl_selesai_c DATE,
    hari_c INTEGER NOT NULL DEFAULT 0,
    diag_c TEXT,
    jumlah_spell INTEGER NOT NULL DEFAULT 0,
    is_pak BOOLEAN NOT NULL DEFAULT FALSE,
    bulan INTEGER,
    tahun INTEGER,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_se_jobsite ON public.sick_employees(jobsite);
CREATE INDEX IF NOT EXISTS idx_se_bulan_tahun ON public.sick_employees(bulan, tahun);

-- 4.6 Indikator Kesehatan Bulanan (Leading & Lagging Ratios)
CREATE TABLE IF NOT EXISTS public.health_indicators (
    id BIGSERIAL PRIMARY KEY,
    tahun INTEGER NOT NULL,
    bulan INTEGER NOT NULL CHECK (bulan BETWEEN 1 AND 12),
    jobsite TEXT NOT NULL DEFAULT 'All Site',
    man_power INTEGER NOT NULL DEFAULT 0,
    man_hours BIGINT NOT NULL DEFAULT 0,
    kunjungan_klinik INTEGER NOT NULL DEFAULT 0,
    tk_sakit INTEGER NOT NULL DEFAULT 0,
    absensi_sakit INTEGER NOT NULL DEFAULT 0,
    spell INTEGER NOT NULL DEFAULT 0,
    penyakit_akibat_kerja INTEGER NOT NULL DEFAULT 0,
    kejadian_penyakit_tk INTEGER NOT NULL DEFAULT 0,
    layak_bekerja INTEGER NOT NULL DEFAULT 0,
    rkk NUMERIC(10,8) NOT NULL DEFAULT 0,
    cmr NUMERIC(10,8) NOT NULL DEFAULT 0,
    mfr NUMERIC(14,4) NOT NULL DEFAULT 0,
    ssr NUMERIC(10,4) NOT NULL DEFAULT 0,
    asr NUMERIC(14,4) NOT NULL DEFAULT 0,
    fr_pak NUMERIC(10,8) NOT NULL DEFAULT 0,
    kaptk INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(tahun, bulan, jobsite)
);

CREATE INDEX IF NOT EXISTS idx_hi_tahun_bulan ON public.health_indicators(tahun, bulan);
CREATE INDEX IF NOT EXISTS idx_hi_jobsite ON public.health_indicators(jobsite);

-- =============================================================================
-- BAGIAN 5: MEDICAL CHECK-UP (MCU) & PROGRAM PROKAWAN
-- =============================================================================

-- 5.1 Master Records MCU Komprehensif
CREATE TABLE IF NOT EXISTS public.mcu_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    national_id TEXT,
    national_id_hash TEXT,
    nik_karyawan TEXT,
    nik_karyawan_hash TEXT,
    nama TEXT,
    usia NUMERIC,
    jenis_kelamin TEXT,
    jabatan TEXT,
    site TEXT,
    status_mcu TEXT,
    tgl_mcu DATE,
    tempat_mcu TEXT,
    gol_darah TEXT,
    gigi_mulut TEXT,
    fisik_head_to_toe TEXT,
    hemoroid TEXT,
    visus_jauh TEXT,
    visus_dekat TEXT,
    def_warna TEXT,
    lapang_pandang TEXT,
    fisik_mata TEXT,
    merokok TEXT,
    jumlah_rokok NUMERIC,
    lama_merokok NUMERIC,
    olahraga TEXT,
    jenis_olahraga TEXT,
    kebiasaan_lain TEXT,
    td_s NUMERIC,
    td_d NUMERIC,
    nadi NUMERIC,
    bb NUMERIC,
    tb NUMERIC,
    bmi NUMERIC,
    lp NUMERIC,
    hb NUMERIC,
    leukosit NUMERIC,
    eritrosit NUMERIC,
    hematokrit NUMERIC,
    trombosit NUMERIC,
    mcv NUMERIC,
    mch NUMERIC,
    mchc NUMERIC,
    led NUMERIC,
    rdw NUMERIC,
    mpv NUMERIC,
    retikulosit NUMERIC,
    basofil NUMERIC,
    eosinofil NUMERIC,
    neutrofil_batang NUMERIC,
    neutrofil_segmen NUMERIC,
    limfosit NUMERIC,
    monosit NUMERIC,
    masa_perdarahan NUMERIC,
    masa_pembekuan NUMERIC,
    chol NUMERIC,
    tg NUMERIC,
    hdl NUMERIC,
    ldl NUMERIC,
    gdp NUMERIC,
    gd2pp NUMERIC,
    glukosa_sewaktu NUMERIC,
    hba1c NUMERIC,
    diabetes TEXT,
    au NUMERIC,
    ureum NUMERIC,
    kreatinin NUMERIC,
    egfr NUMERIC,
    sgot NUMERIC,
    sgpt NUMERIC,
    ggt NUMERIC,
    alp NUMERIC,
    billirubin NUMERIC,
    billirubin_direct NUMERIC,
    billirubin_indirect NUMERIC,
    protein_total NUMERIC,
    albumin NUMERIC,
    globulin NUMERIC,
    natrium NUMERIC,
    kalium NUMERIC,
    klorida NUMERIC,
    kalsium NUMERIC,
    ckmb NUMERIC,
    troponin NUMERIC,
    besi_fe NUMERIC,
    tibc NUMERIC,
    ferritin NUMERIC,
    ul TEXT,
    ul_warna TEXT,
    ul_kejernihan TEXT,
    ul_bau TEXT,
    ul_berat_jenis NUMERIC,
    ul_ph NUMERIC,
    ul_protein TEXT,
    ul_glukosa TEXT,
    ul_keton TEXT,
    ul_darah TEXT,
    ul_leukosit_esterase TEXT,
    ul_nitrit TEXT,
    ul_bilirubin TEXT,
    ul_urobilinogen TEXT,
    ul_eritrosit TEXT,
    ul_leukosit TEXT,
    ul_sel_epitel TEXT,
    ul_silinder TEXT,
    ul_kristal TEXT,
    ul_bakteri TEXT,
    ul_jamur TEXT,
    hbsag TEXT,
    anti_hbs TEXT,
    vdrl TEXT,
    tpha TEXT,
    hiv TEXT,
    widal TEXT,
    mantoux TEXT,
    kolinesterase NUMERIC,
    karboksihemoglobin NUMERIC,
    drug_amp TEXT,
    drug_meth TEXT,
    drug_morph TEXT,
    drug_canna TEXT,
    drug_coc TEXT,
    drug_benz TEXT,
    drug_caris TEXT,
    alkohol TEXT,
    psa NUMERIC,
    chest_xr TEXT,
    lumbo_xr TEXT,
    ecg_hasil TEXT,
    tm_hasil TEXT,
    usg TEXT,
    fvc_pred NUMERIC,
    fvc_act NUMERIC,
    fvc_pct NUMERIC,
    fev1_pred NUMERIC,
    fev1_act NUMERIC,
    fev1_pct NUMERIC,
    fev1_fvc_pred NUMERIC,
    fev1_fvc_act NUMERIC,
    fev1_fvc_pct NUMERIC,
    spi_interp TEXT,
    spi_metode TEXT,
    acr_500 NUMERIC,
    acr_1k NUMERIC,
    acr_2k NUMERIC,
    acr_3k NUMERIC,
    acr_4k NUMERIC,
    acr_6k NUMERIC,
    acr_8k NUMERIC,
    acl_500 NUMERIC,
    acl_1k NUMERIC,
    acl_2k NUMERIC,
    acl_3k NUMERIC,
    acl_4k NUMERIC,
    acl_6k NUMERIC,
    acl_8k NUMERIC,
    aud_interp TEXT,
    balance TEXT,
    romberg TEXT,
    phalen TEXT,
    thinel TEXT,
    patrick TEXT,
    kontra_patrick TEXT,
    laseque TEXT,
    kernig TEXT,
    tes_kebugaran TEXT,
    tes6mwt NUMERIC,
    tes_harvard NUMERIC,
    tes_ymcastep NUMERIC,
    tes_queens_college NUMERIC,
    tes_ergocycle NUMERIC,
    tes_sit_up NUMERIC,
    tes_push_up NUMERIC,
    tes_sit_and_reach NUMERIC,
    pemeriksaan_lain TEXT,
    riwayat_epilepsi TEXT,
    riwayat_jantung TEXT,
    riwayat_stroke TEXT,
    riwayat_asma TEXT,
    riwayat_sleep_apnea TEXT,
    lbp TEXT,
    ess_score NUMERIC(4,1),
    srq20_score INTEGER,
    srq17_bahaya TEXT,
    dass_depresi INTEGER,
    dass_cemas INTEGER,
    dass_stres INTEGER,
    sds_score INTEGER,
    kuesioner_tgl DATE,
    dugaan_pak TEXT,
    kes_vendor TEXT,
    rek_qshe TEXT,
    diagnosa_medis TEXT,
    perlu_fu TEXT,
    rek_fu TEXT,
    item_fu TEXT,
    link_mcu TEXT,
    tgl_expired DATE,
    fram_score NUMERIC,
    fram_prob TEXT,
    fram_kat TEXT,
    zonasi TEXT,
    trigger_zona TEXT,
    pengendalian TEXT,
    tgl_fu1 DATE,
    lokasi_fu1 TEXT,
    hasil_fu1 TEXT,
    kesimpulan_fu1 TEXT,
    link_fu1 TEXT,
    rek_fu2 TEXT,
    tgl_fu2 DATE,
    lokasi_fu2 TEXT,
    hasil_fu2 TEXT,
    kesimpulan_fu2 TEXT,
    link_fu2 TEXT,
    rek_fu3 TEXT,
    tgl_fu3 DATE,
    lokasi_fu3 TEXT,
    hasil_fu3 TEXT,
    kesimpulan_fu3 TEXT,
    link_fu3 TEXT,
    rek_fu4 TEXT,
    catatan TEXT
);

CREATE INDEX IF NOT EXISTS idx_mcu_nik_hash ON public.mcu_records(nik_karyawan_hash);
CREATE INDEX IF NOT EXISTS idx_mcu_site ON public.mcu_records(site);
CREATE INDEX IF NOT EXISTS idx_mcu_tgl ON public.mcu_records(tgl_mcu DESC);

-- 5.2 Penjadwalan MCU
CREATE TABLE IF NOT EXISTS public.mcu_schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nik_karyawan TEXT NOT NULL,
    nik_karyawan_hash TEXT NOT NULL,
    national_id TEXT,
    national_id_hash TEXT,
    nama TEXT NOT NULL,
    jenis_kelamin TEXT,
    usia NUMERIC,
    jabatan TEXT,
    site TEXT NOT NULL,
    tanggal_jadwal DATE NOT NULL,
    created_by UUID,
    updated_by UUID,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    UNIQUE (nik_karyawan_hash)
);

CREATE INDEX IF NOT EXISTS idx_mcu_schedules_site ON public.mcu_schedules(site);

CREATE TABLE IF NOT EXISTS public.mcu_schedule_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    schedule_id UUID NOT NULL REFERENCES public.mcu_schedules(id) ON DELETE CASCADE,
    changed_by UUID,
    old_date DATE,
    new_date DATE NOT NULL,
    note TEXT,
    changed_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- 5.3 Kuesioner ESS (Epworth Sleepiness Scale)
CREATE TABLE IF NOT EXISTS public.mcu_ess (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nik_karyawan_hash TEXT NOT NULL,
    national_id_hash TEXT,
    nik_enc TEXT,
    nama_enc TEXT,
    site TEXT,
    department TEXT,
    jabatan TEXT,
    tgl_pemeriksaan DATE NOT NULL,
    ess_1 SMALLINT CHECK (ess_1 BETWEEN 0 AND 4),
    ess_2 SMALLINT CHECK (ess_2 BETWEEN 0 AND 4),
    ess_3 SMALLINT CHECK (ess_3 BETWEEN 0 AND 4),
    ess_4 SMALLINT CHECK (ess_4 BETWEEN 0 AND 4),
    ess_5 SMALLINT CHECK (ess_5 BETWEEN 0 AND 4),
    ess_6 SMALLINT CHECK (ess_6 BETWEEN 0 AND 4),
    ess_7 SMALLINT CHECK (ess_7 BETWEEN 0 AND 4),
    ess_8 SMALLINT CHECK (ess_8 BETWEEN 0 AND 4),
    total_skor SMALLINT CHECK (total_skor BETWEEN 0 AND 24),
    kategori TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    UNIQUE(nik_karyawan_hash, tgl_pemeriksaan)
);

-- 5.4 Kuesioner Kesehatan Mental (SRQ-20, DASS-21, SDS-30 Kemenaker)
CREATE TABLE IF NOT EXISTS public.mcu_mental_health (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nik_karyawan_hash TEXT NOT NULL,
    national_id_hash TEXT,
    nik_enc TEXT,
    nama_enc TEXT,
    site TEXT,
    department TEXT,
    jabatan TEXT,
    tgl_pemeriksaan DATE NOT NULL,
    -- SRQ-20
    srq_1 SMALLINT, srq_2 SMALLINT, srq_3 SMALLINT, srq_4 SMALLINT, srq_5 SMALLINT,
    srq_6 SMALLINT, srq_7 SMALLINT, srq_8 SMALLINT, srq_9 SMALLINT, srq_10 SMALLINT,
    srq_11 SMALLINT, srq_12 SMALLINT, srq_13 SMALLINT, srq_14 SMALLINT, srq_15 SMALLINT,
    srq_16 SMALLINT, srq_17 SMALLINT, srq_18 SMALLINT, srq_19 SMALLINT, srq_20 SMALLINT,
    skor_srq20 SMALLINT,
    -- DASS-21
    dass_1 SMALLINT, dass_2 SMALLINT, dass_3 SMALLINT, dass_4 SMALLINT, dass_5 SMALLINT,
    dass_6 SMALLINT, dass_7 SMALLINT, dass_8 SMALLINT, dass_9 SMALLINT, dass_10 SMALLINT,
    dass_11 SMALLINT, dass_12 SMALLINT, dass_13 SMALLINT, dass_14 SMALLINT, dass_15 SMALLINT,
    dass_16 SMALLINT, dass_17 SMALLINT, dass_18 SMALLINT, dass_19 SMALLINT, dass_20 SMALLINT,
    dass_21 SMALLINT,
    dass_depresi SMALLINT, dass_ansietas SMALLINT, dass_stres SMALLINT,
    -- SDS-30 Kemenaker
    sds_1 SMALLINT, sds_2 SMALLINT, sds_3 SMALLINT, sds_4 SMALLINT, sds_5 SMALLINT,
    sds_6 SMALLINT, sds_7 SMALLINT, sds_8 SMALLINT, sds_9 SMALLINT, sds_10 SMALLINT,
    sds_11 SMALLINT, sds_12 SMALLINT, sds_13 SMALLINT, sds_14 SMALLINT, sds_15 SMALLINT,
    sds_16 SMALLINT, sds_17 SMALLINT, sds_18 SMALLINT, sds_19 SMALLINT, sds_20 SMALLINT,
    sds_21 SMALLINT, sds_22 SMALLINT, sds_23 SMALLINT, sds_24 SMALLINT, sds_25 SMALLINT,
    sds_26 SMALLINT, sds_27 SMALLINT, sds_28 SMALLINT, sds_29 SMALLINT, sds_30 SMALLINT,
    skor_sds30 SMALLINT,
    kategori_stres TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    UNIQUE(nik_karyawan_hash, tgl_pemeriksaan)
);

-- 5.5 Tindak Lanjut & Kontrol Rutin ProKawan
CREATE TABLE IF NOT EXISTS public.followups_prokawan (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nik_hash TEXT NOT NULL,
    nik_enc TEXT,
    nama_enc TEXT,
    site TEXT,
    department TEXT,
    jabatan TEXT,
    zona_risiko TEXT,
    jadwal_tanggal DATE NOT NULL,
    aktual_tanggal DATE,
    evidence_url TEXT,
    hasil TEXT,
    selesai BOOLEAN NOT NULL DEFAULT FALSE,
    catatan TEXT,
    no_wa TEXT,
    wa_sent_at TIMESTAMPTZ,
    nilai JSONB,
    baseline JSONB,
    zona_sebelum TEXT,
    zona_sesudah TEXT,
    arah TEXT CHECK (arah IN ('membaik','memburuk','tetap','tidak-dapat-dinilai')),
    evaluasi JSONB,
    dievaluasi_pada TIMESTAMPTZ,
    dievaluasi_oleh TEXT,
    jenis TEXT,
    mcu_record_id UUID REFERENCES public.mcu_records(id) ON DELETE SET NULL,
    kunjungan_ke INTEGER,
    ringkasan_teks TEXT,
    dicatat_oleh TEXT,
    created_by TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_followups_nik ON public.followups_prokawan(nik_hash, jadwal_tanggal DESC);
CREATE INDEX IF NOT EXISTS idx_followups_nilai_gin ON public.followups_prokawan USING GIN (nilai);

-- 5.6 Histori Perubahan Zona Risiko
CREATE TABLE IF NOT EXISTS public.zona_histori (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nik_hash TEXT NOT NULL,
    mcu_record_id UUID,
    kunjungan_kontrol_id UUID,
    sumber TEXT NOT NULL CHECK (sumber IN ('kontrol','mcu','manual')),
    zona_lama TEXT,
    zona_baru TEXT NOT NULL,
    trigger_lama TEXT,
    trigger_baru TEXT,
    tanggal_acuan DATE,
    nilai JSONB,
    evaluasi JSONB,
    catatan TEXT,
    diubah_oleh TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_zona_histori_nik ON public.zona_histori(nik_hash, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_zona_histori_tanggal ON public.zona_histori(created_at DESC);

-- =============================================================================
-- BAGIAN 6: HIGIENE INDUSTRI & LINGKUNGAN KERJA
-- =============================================================================

-- 6.1 HC: Master Area Kerja Kebisingan
CREATE TABLE IF NOT EXISTS public.hc_area (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    site TEXT NOT NULL,
    nama_area TEXT NOT NULL,
    sumber_bising TEXT,
    aktif BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (site, nama_area)
);

-- 6.2 HC: Sesi Noise Survey
CREATE TABLE IF NOT EXISTS public.hc_noise_survey (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    area_id UUID NOT NULL REFERENCES public.hc_area(id) ON DELETE RESTRICT,
    tanggal DATE NOT NULL,
    tipe TEXT NOT NULL DEFAULT 'BERKALA' CHECK (tipe IN ('BERKALA','PERUBAHAN_PROSES')),
    petugas TEXT NOT NULL,
    slm_merk_tipe TEXT,
    slm_serial TEXT,
    slm_kelas SMALLINT NOT NULL DEFAULT 2 CHECK (slm_kelas IN (1,2)),
    sertifikat_kalibrasi_sd DATE,
    kalibrasi_sebelum_db NUMERIC(4,1),
    kalibrasi_sesudah_db NUMERIC(4,1),
    rambu_terpasang BOOLEAN NOT NULL DEFAULT FALSE,
    apt_tersedia BOOLEAN NOT NULL DEFAULT FALSE,
    apt_nrr_tersedia SMALLINT,
    catatan TEXT,
    status TEXT NOT NULL DEFAULT 'FINAL' CHECK (status IN ('DRAFT','FINAL')),
    created_by TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6.3 HC: Titik Ukur Kebisingan
CREATE TABLE IF NOT EXISTS public.hc_noise_point (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    survey_id UUID NOT NULL REFERENCES public.hc_noise_survey(id) ON DELETE CASCADE,
    kode_titik TEXT NOT NULL,
    deskripsi TEXT,
    leq_dba NUMERIC(5,1) NOT NULL CHECK (leq_dba BETWEEN 30 AND 140),
    durasi_menit SMALLINT NOT NULL CHECK (durasi_menit >= 5),
    zona TEXT GENERATED ALWAYS AS (
        CASE
            WHEN leq_dba < 82.0 THEN 'HIJAU'
            WHEN leq_dba <= 85.0 THEN 'KUNING'
            ELSE 'MERAH'
        END
    ) STORED,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6.4 HC: Audiometri Baseline & Kasus STS
CREATE TABLE IF NOT EXISTS public.hc_baseline (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nik_hash TEXT NOT NULL UNIQUE,
    nik_enc TEXT,
    nama_enc TEXT,
    site TEXT,
    tgl_baseline DATE NOT NULL,
    mcu_record_id UUID REFERENCES public.mcu_records(id) ON DELETE SET NULL,
    acr_500 NUMERIC, acr_1k NUMERIC, acr_2k NUMERIC, acr_3k NUMERIC, acr_4k NUMERIC, acr_6k NUMERIC, acr_8k NUMERIC,
    acl_500 NUMERIC, acl_1k NUMERIC, acl_2k NUMERIC, acl_3k NUMERIC, acl_4k NUMERIC, acl_6k NUMERIC, acl_8k NUMERIC,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.hc_exposure_class (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    site TEXT NOT NULL,
    job_position TEXT NOT NULL,
    area_id UUID REFERENCES public.hc_area(id) ON DELETE SET NULL,
    kelas_paparan TEXT NOT NULL CHECK (kelas_paparan IN ('A','B','C','D')),
    frekuensi_audiometri TEXT NOT NULL CHECK (frekuensi_audiometri IN ('6_BULAN','12_BULAN','24_BULAN')),
    dosis_persen NUMERIC(5,1),
    twa_est_dba NUMERIC(4,1),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (site, job_position)
);

CREATE TABLE IF NOT EXISTS public.hc_sts_case (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nik_hash TEXT NOT NULL,
    tgl_terdeteksi DATE NOT NULL,
    telinga TEXT NOT NULL CHECK (telinga IN ('KANAN','KIRI','KEDUA')),
    shift_db NUMERIC(4,1) NOT NULL,
    mcu_record_id UUID REFERENCES public.mcu_records(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'TERDETEKSI' CHECK (status IN (
        'TERDETEKSI','RETEST_DIJADWALKAN','CONFIRMED_STS','TRANSIENT_RESOLVED','DIRUJUK_THT'
    )),
    tgl_retest_maks DATE NOT NULL,
    tgl_retest_aktual DATE,
    catatan TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6.5 Survei Ergonomi (ROSA, REBA, RULA, QEC, Nordic Body Map)
CREATE TABLE IF NOT EXISTS public.ergo_survey (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    site TEXT NOT NULL,
    lokasi TEXT NOT NULL,
    pekerjaan TEXT NOT NULL,
    pekerja_nama TEXT,
    pekerja_nik TEXT,
    metode TEXT NOT NULL CHECK (metode IN ('ROSA','REBA','RULA','QEC','NBM')),
    tanggal DATE NOT NULL,
    evaluator TEXT NOT NULL,
    skor_akhir NUMERIC(4,1) NOT NULL,
    tingkat_risiko TEXT NOT NULL CHECK (tingkat_risiko IN ('RENDAH','SEDANG','TINGGI','SANGAT_TINGGI')),
    tindakan_diperlukan TEXT,
    status TEXT NOT NULL DEFAULT 'SELESAI' CHECK (status IN ('DRAFT','SELESAI','DITINDAKLANJUTI')),
    input_detail JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ergo_survey_site ON public.ergo_survey(site, tanggal DESC);

CREATE TABLE IF NOT EXISTS public.ergo_recommendation (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    survey_id UUID NOT NULL REFERENCES public.ergo_survey(id) ON DELETE CASCADE,
    hirarki TEXT NOT NULL CHECK (hirarki IN ('ELIMINASI','SUBSTITUSI','REKAYASA_TEKNIK','ADMINISTRATIF','APD')),
    rekomendasi TEXT NOT NULL,
    pic TEXT,
    target_selesai DATE,
    status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','IN_PROGRESS','CLOSED')),
    bukti_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6.6 Inspeksi Higiene & Sanitasi Fasilitas
CREATE TABLE IF NOT EXISTS public.sanitasi_inspeksi (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    site TEXT NOT NULL,
    tanggal DATE NOT NULL,
    inspektur TEXT,
    nilai JSONB NOT NULL DEFAULT '{}'::jsonb,
    ringkasan JSONB,
    catatan TEXT,
    created_by TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (site, tanggal)
);

-- 6.7 Inspeksi Higiene Gizi Kerja & Jasaboga Kantin
CREATE TABLE IF NOT EXISTS public.gizi_inspeksi_jasaboga (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    site TEXT NOT NULL,
    tanggal DATE NOT NULL,
    inspektur TEXT DEFAULT '—',
    vendor TEXT DEFAULT '',
    nama_kantin TEXT DEFAULT '',
    jumlah_porsi INTEGER DEFAULT 0,
    jumlah_penjamah INTEGER DEFAULT 0,
    jumlah_buku_sehat INTEGER DEFAULT 0,
    no_slhs TEXT DEFAULT '',
    tgl_kadaluwarsa_slhs DATE,
    kalori_sarapan INTEGER DEFAULT 0,
    kalori_siang INTEGER DEFAULT 0,
    kalori_malam INTEGER DEFAULT 0,
    extra_fooding TEXT DEFAULT 'Tersedia',
    jawaban JSONB NOT NULL DEFAULT '{}'::jsonb,
    ringkasan JSONB,
    catatan TEXT DEFAULT '',
    created_by UUID,
    pica_no TEXT,
    pica_temuan TEXT,
    pica_akar_masalah TEXT,
    pica_tindakan TEXT,
    pica_pic TEXT,
    pica_due_date DATE,
    pica_status TEXT NOT NULL DEFAULT 'OPEN',
    pica_items JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_gizi_inspeksi_site_tgl ON public.gizi_inspeksi_jasaboga(site, tanggal DESC);
CREATE INDEX IF NOT EXISTS idx_gizi_inspeksi_pica_status
    ON public.gizi_inspeksi_jasaboga (pica_status, pica_due_date);
CREATE INDEX IF NOT EXISTS idx_gizi_inspeksi_pica_no
    ON public.gizi_inspeksi_jasaboga (pica_no);

-- 6.8 Kualitas Udara Dalam Ruangan & Pencahayaan (Faktor Fisika/Kimia)
CREATE TABLE IF NOT EXISTS public.lingkungan_ruang (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    site TEXT NOT NULL,
    nama_ruang TEXT NOT NULL,
    peruntukan TEXT NOT NULL CHECK (peruntukan IN (
        'ruang_kerja', 'ruang_gambar', 'resepsionis', 'ruang_arsip',
        'ruang_rapat', 'ruang_makan', 'koridor_lobi', 'lainnya'
    )),
    luas_m2 NUMERIC,
    jumlah_pekerja INTEGER,
    tinggi_ruangan_m NUMERIC,
    ventilasi_buatan BOOLEAN NOT NULL DEFAULT FALSE,
    tanggal_bersih_ventilasi DATE,
    catatan TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (site, nama_ruang)
);

CREATE TABLE IF NOT EXISTS public.lingkungan_ukur (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ruang_id UUID NOT NULL REFERENCES public.lingkungan_ruang(id) ON DELETE CASCADE,
    tanggal DATE NOT NULL,
    pengukur TEXT,
    jenis_pengukuran TEXT NOT NULL DEFAULT 'keduanya' CHECK (jenis_pengukuran IN ('pencahayaan', 'udara', 'keduanya')),
    alat_luxmeter TEXT,
    alat_udara TEXT,
    cuaca TEXT,
    catatan TEXT,
    created_by TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.lingkungan_titik (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ukur_id UUID NOT NULL REFERENCES public.lingkungan_ukur(id) ON DELETE CASCADE,
    kode_titik TEXT NOT NULL,
    deskripsi TEXT,
    lux_hasil NUMERIC,
    suhu_c NUMERIC,
    kelembapan_persen NUMERIC,
    debu_pm10_ug_m3 NUMERIC,
    co2_ppm NUMERIC,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- BAGIAN 7: SARANA & PRASARANA, P3K, AMBULANS, PICA & JADWAL
-- =============================================================================

-- 7.1 Sarana Fasilitas Klinik
CREATE TABLE IF NOT EXISTS public.sarana_katalog (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nama TEXT NOT NULL,
    kategori TEXT NOT NULL CHECK (kategori IN (
        'ruangan', 'peralatan_medis', 'sarana_penunjang', 'alat_evakuasi',
        'perlengkapan_umum', 'obat'
    )),
    wajib BOOLEAN NOT NULL DEFAULT TRUE,
    perlu_kalibrasi BOOLEAN NOT NULL DEFAULT FALSE,
    urutan INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (nama, kategori)
);

CREATE TABLE IF NOT EXISTS public.sarana_site (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    site TEXT NOT NULL,
    katalog_id UUID NOT NULL REFERENCES public.sarana_katalog(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'tidak_ada' CHECK (status IN ('ada', 'tidak_ada', 'rusak', 'tidak_diperlukan')),
    jumlah INTEGER DEFAULT 0,
    kondisi TEXT CHECK (kondisi IN ('baik', 'perlu_perbaikan', 'rusak_total')),
    tanggal_kalibrasi DATE,
    tanggal_inspeksi DATE,
    catatan TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (site, katalog_id)
);

-- 7.2 Kotak P3K
CREATE TABLE IF NOT EXISTS public.p3k_katalog (
    id BIGSERIAL PRIMARY KEY,
    nama TEXT NOT NULL UNIQUE,
    kategori TEXT NOT NULL DEFAULT 'isi',
    satuan TEXT,
    jumlah_standar NUMERIC,
    wajib BOOLEAN NOT NULL DEFAULT TRUE,
    urutan INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.p3k_site (
    id BIGSERIAL PRIMARY KEY,
    site TEXT NOT NULL,
    lokasi TEXT NOT NULL,
    katalog_id BIGINT REFERENCES public.p3k_katalog(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'tidak_ada',
    jumlah NUMERIC,
    tanggal_expired DATE,
    kondisi_kotak TEXT,
    ada_buku_catatan BOOLEAN,
    catatan TEXT,
    tanggal_inspeksi DATE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS p3k_site_unik ON public.p3k_site (site, lokasi, katalog_id);

-- 7.3 Unit Ambulans
CREATE TABLE IF NOT EXISTS public.ambulans_katalog (
    id BIGSERIAL PRIMARY KEY,
    nama TEXT NOT NULL UNIQUE,
    kategori TEXT NOT NULL DEFAULT 'medis',
    satuan TEXT,
    wajib BOOLEAN NOT NULL DEFAULT TRUE,
    urutan INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.ambulans_site (
    id BIGSERIAL PRIMARY KEY,
    site TEXT NOT NULL,
    unit TEXT NOT NULL,
    katalog_id BIGINT REFERENCES public.ambulans_katalog(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'tidak_ada',
    jumlah NUMERIC,
    kondisi TEXT,
    tanggal_inspeksi DATE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS ambulans_site_unik ON public.ambulans_site (site, unit, katalog_id);

CREATE TABLE IF NOT EXISTS public.ambulans_unit (
    id BIGSERIAL PRIMARY KEY,
    site TEXT NOT NULL,
    unit TEXT NOT NULL,
    status_kesiapan TEXT NOT NULL DEFAULT 'standby' CHECK (status_kesiapan IN ('ready', 'standby', 'breakdown')),
    bbm_persen NUMERIC,
    catatan TEXT,
    diperbarui_oleh TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS ambulans_unit_unik ON public.ambulans_unit (site, unit);

-- 7.4 Sarana Ergonomi Fisik
CREATE TABLE IF NOT EXISTS public.ergonomi_sarana_katalog (
    id BIGSERIAL PRIMARY KEY,
    nama TEXT NOT NULL UNIQUE,
    kategori TEXT NOT NULL DEFAULT 'operator',
    wajib BOOLEAN NOT NULL DEFAULT TRUE,
    urutan INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.ergonomi_sarana_site (
    id BIGSERIAL PRIMARY KEY,
    site TEXT NOT NULL,
    katalog_id BIGINT REFERENCES public.ergonomi_sarana_katalog(id) ON DELETE CASCADE,
    jumlah NUMERIC,
    layak NUMERIC,
    rusak NUMERIC,
    catatan TEXT,
    tanggal_inspeksi DATE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7.5 Jadwal Rencana vs Realisasi Inspeksi
CREATE TABLE IF NOT EXISTS public.inspeksi_jadwal (
    id BIGSERIAL PRIMARY KEY,
    jenis TEXT NOT NULL,
    site TEXT NOT NULL DEFAULT '',
    objek_id TEXT NOT NULL,
    objek_nama TEXT,
    periode TEXT NOT NULL DEFAULT '',
    tanggal_rencana DATE NOT NULL,
    tanggal_selesai DATE,
    status TEXT NOT NULL DEFAULT 'rencana' CHECK (status IN ('rencana', 'selesai', 'dibatalkan')),
    petugas TEXT,
    frekuensi_hari INTEGER,
    catatan TEXT,
    waktu_lapor TIMESTAMPTZ,
    waktu_verifikasi TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS inspeksi_jadwal_unik ON public.inspeksi_jadwal (jenis, site, objek_id, periode, tanggal_rencana);

-- 7.6 PICA (Plan of Action & Corrective Action)
CREATE TABLE IF NOT EXISTS public.pica (
    id BIGSERIAL PRIMARY KEY,
    kode TEXT,
    sumber TEXT,
    jenis_inspeksi TEXT,
    jenis_pica TEXT,
    site TEXT,
    lokasi TEXT,
    departemen TEXT,
    objek_id TEXT,
    objek_nama TEXT,
    deskripsi TEXT NOT NULL,
    tingkat TEXT NOT NULL DEFAULT 'minor' CHECK (tingkat IN ('kritis', 'mayor', 'minor')),
    pic_nama TEXT,
    inisiator TEXT,
    tanggal_dibuat DATE NOT NULL DEFAULT CURRENT_DATE,
    due_date DATE,
    tanggal_closed DATE,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'closed', 'dismissed')),
    akar_masalah TEXT,
    tindakan TEXT,
    tindakan_pencegahan TEXT,
    foto_url TEXT,
    dokumentasi_url TEXT,
    pic_tindak_lanjut TEXT,
    verifikasi_oleh TEXT,
    disetujui_oleh TEXT,
    kunci_berulang TEXT,
    kunci_sumber TEXT,
    auto_dibuat BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS pica_status ON public.pica (status);
CREATE INDEX IF NOT EXISTS pica_due ON public.pica (due_date);
CREATE UNIQUE INDEX IF NOT EXISTS pica_sumber_unik ON public.pica (kunci_sumber) WHERE kunci_sumber IS NOT NULL;

-- 7.7 HRA (Health Risk Assessment) & Register PAK
CREATE TABLE IF NOT EXISTS public.hra_assessments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lokasi_kerja TEXT NOT NULL,
    divisi_departemen TEXT NOT NULL,
    tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
    no_dokumen TEXT NOT NULL DEFAULT 'BG/QSHE/FORM/069',
    no_revisi TEXT NOT NULL DEFAULT '001',
    tgl_penerbitan DATE,
    tgl_persetujuan DATE,
    dibuat_oleh TEXT,
    diperiksa_oleh TEXT,
    disetujui_oleh TEXT,
    batas_review DATE,
    catatan_penilaian JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (lokasi_kerja, divisi_departemen, tanggal)
);

CREATE TABLE IF NOT EXISTS public.hra_hazards (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hra_id UUID NOT NULL REFERENCES public.hra_assessments(id) ON DELETE CASCADE,
    no_urut INTEGER NOT NULL,
    jenis_pekerjaan TEXT NOT NULL,
    jenis_hazard TEXT NOT NULL,
    sumber_hazard TEXT NOT NULL,
    kelompok_berisiko TEXT NOT NULL,
    efek_kesehatan TEXT NOT NULL,
    efek_akut TEXT,
    efek_kronis TEXT,
    init_p INTEGER NOT NULL CHECK (init_p BETWEEN 1 AND 5),
    init_e INTEGER NOT NULL CHECK (init_e BETWEEN 1 AND 5),
    init_r INTEGER NOT NULL,
    tindakan_pencegahan TEXT NOT NULL,
    kontrol_tingkat TEXT DEFAULT 'APD' CHECK (kontrol_tingkat IN ('APD','ADMINISTRATIF','ENGINEERING','SUBSTITUSI','ELIMINASI','TIDAK_ADA')),
    res_p INTEGER NOT NULL CHECK (res_p BETWEEN 1 AND 5),
    res_e INTEGER NOT NULL CHECK (res_e BETWEEN 1 AND 5),
    res_r INTEGER NOT NULL,
    regulasi TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.pak_cases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    id_register TEXT NOT NULL UNIQUE,
    tanggal_diterima TIMESTAMPTZ NOT NULL,
    diterima_oleh TEXT NOT NULL,
    lokasi TEXT CHECK (lokasi IN ('Head Office','Jobsite')),
    jobsite_nama TEXT,
    sumber_dugaan TEXT NOT NULL CHECK (sumber_dugaan IN ('MCU','PELAYANAN_INTERNAL','BEROBAT_LUAR','PIHAK_LAIN','KLUSTER_HRA')),
    sumber_detail TEXT,
    pelapor_nama TEXT,
    pelapor_telepon TEXT,
    nik_hash TEXT,
    nik_enc TEXT,
    nama_enc TEXT,
    jabatan TEXT,
    department TEXT,
    jenis_pekerjaan TEXT,
    masa_kerja_tahun INTEGER,
    masa_kerja_bulan INTEGER,
    sumber_pajanan TEXT,
    diagnosis_klinis TEXT,
    diagnosis_tgl DATE,
    diagnosis_faskes TEXT,
    diagnosis_dokter TEXT,
    hasil_mcu_pemicu TEXT,
    status_bpjs_tk TEXT,
    upah TEXT,
    mcu_record_id UUID REFERENCES public.mcu_records(id) ON DELETE SET NULL,
    triase_keputusan TEXT CHECK (triase_keputusan IN ('TIDAK_MEMENUHI','PERLU_TAMBAHAN','LANJUT_PAK02')),
    triase_alasan TEXT,
    triase_tgl TIMESTAMPTZ,
    triase_dokter TEXT,
    triase_batas TIMESTAMPTZ,
    telaah7 JSONB DEFAULT '[]'::jsonb,
    dokumen_pendukung JSONB DEFAULT '[]'::jsonb,
    konsultasi TEXT,
    diagnosis_okupasi TEXT CHECK (diagnosis_okupasi IN ('PAK','DUGAAN_PAK','BUKAN_PAK')),
    diagnosis_tegak_tgl TIMESTAMPTZ,
    kelaikan_kerja TEXT CHECK (kelaikan_kerja IN ('Fit','Fit with Note','Currently Unfit','Unfit')),
    tindak_lanjut_pengendalian TEXT,
    dokter_perusahaan TEXT,
    laporan_medis_tgl TIMESTAMPTZ,
    laporan_medis_batas TIMESTAMPTZ,
    tahap1_batas TIMESTAMPTZ,
    tahap1_selesai_tgl TIMESTAMPTZ,
    tahap1_tepat_waktu BOOLEAN,
    tahap1_bukti JSONB DEFAULT '[]'::jsonb,
    kesimpulan_bpjs TEXT CHECK (kesimpulan_bpjs IN ('PAK','BUKAN_PAK','MENUNGGU')),
    kesimpulan_bpjs_tgl DATE,
    tahap2_selesai_tgl TIMESTAMPTZ,
    tahap2_bukti JSONB DEFAULT '[]'::jsonb,
    status TEXT NOT NULL DEFAULT 'DITERIMA' CHECK (status IN ('DITERIMA','DITRIASE','PENEGAKAN','PAK','DUGAAN_PAK','BUKAN_PAK','TAHAP_I','TAHAP_II','DITUTUP')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- BAGIAN 8: MEDIA & EDUKASI KESEHATAN
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.health_campaigns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    description TEXT,
    image_url TEXT,
    content TEXT,
    author_id UUID REFERENCES auth.users(id),
    is_active BOOLEAN DEFAULT TRUE,
    start_date DATE,
    end_date DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.instagram_posts (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    caption TEXT,
    media_url TEXT,
    video_url TEXT,
    external_url TEXT,
    source TEXT DEFAULT 'instagram',
    published_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_instagram_posts_published_at
    ON public.instagram_posts (published_at DESC);

-- =============================================================================
-- Additional application tables added after the previous master snapshot
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.hra_mapping_jabatan (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nomor INTEGER,
    jabatan TEXT NOT NULL,
    lokasi_kerja TEXT DEFAULT 'Head Office',
    departemen TEXT NOT NULL,
    kelompok_pekerja TEXT NOT NULL,
    nilai_r_tertinggi INTEGER NOT NULL,
    kategori_risiko TEXT NOT NULL,
    dasar_pertimbangan TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.dkbm_katalog (
    id TEXT PRIMARY KEY,
    nama TEXT NOT NULL,
    kategori TEXT NOT NULL,
    kalori_per_100g NUMERIC NOT NULL,
    protein_per_100g NUMERIC NOT NULL DEFAULT 0,
    lemak_per_100g NUMERIC NOT NULL DEFAULT 0,
    karbohidrat_per_100g NUMERIC NOT NULL DEFAULT 0,
    porsi_umum TEXT,
    aktif BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.surat_pengantar_mcu (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    no_surat TEXT UNIQUE,
    nomor_urut INTEGER,
    tahun_surat INTEGER NOT NULL DEFAULT EXTRACT(YEAR FROM NOW()),
    jenis_pengantar TEXT NOT NULL CHECK (
        jenis_pengantar IN ('PRE_EMPLOYMENT', 'ANNUAL', 'SPESIFIK', 'RETIREMENT', 'FOLLOW_UP')
    ),
    is_calon_karyawan BOOLEAN NOT NULL DEFAULT FALSE,
    nik_karyawan_enc TEXT,
    nik_karyawan_hash TEXT,
    nik_ktp_enc TEXT,
    nik_ktp_hash TEXT,
    nama_enc TEXT NOT NULL,
    jenis_kelamin TEXT,
    usia INTEGER,
    jabatan TEXT,
    departemen TEXT,
    site TEXT NOT NULL,
    mcu_record_id UUID REFERENCES public.mcu_records(id) ON DELETE SET NULL,
    tgl_mcu DATE,
    faskes_tujuan TEXT NOT NULL,
    tanggal_rencana DATE NOT NULL,
    paket_pemeriksaan JSONB NOT NULL DEFAULT '[]'::jsonb,
    parameter_abnormal TEXT,
    paragraf_pendukung TEXT,
    catatan_pic TEXT,
    status TEXT NOT NULL DEFAULT 'MENUNGGU_HC' CHECK (
        status IN ('MENUNGGU_HC', 'MENUNGGU_QSHE', 'DISETUJUI', 'DITOLAK')
    ),
    created_by UUID,
    created_by_name TEXT,
    created_by_role TEXT,
    hc_status TEXT CHECK (hc_status IN ('DISETUJUI', 'DITOLAK')),
    hc_by UUID,
    hc_by_name TEXT,
    hc_at TIMESTAMPTZ,
    hc_catatan TEXT,
    qshe_status TEXT CHECK (qshe_status IN ('DISETUJUI', 'DITOLAK')),
    qshe_by UUID,
    qshe_by_name TEXT,
    qshe_at TIMESTAMPTZ,
    qshe_catatan TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_surat_pengantar_status ON public.surat_pengantar_mcu(status);
CREATE INDEX IF NOT EXISTS idx_surat_pengantar_site ON public.surat_pengantar_mcu(site);
CREATE INDEX IF NOT EXISTS idx_surat_pengantar_jenis ON public.surat_pengantar_mcu(jenis_pengantar);
CREATE INDEX IF NOT EXISTS idx_surat_pengantar_nik_hash ON public.surat_pengantar_mcu(nik_karyawan_hash);
CREATE INDEX IF NOT EXISTS idx_surat_pengantar_ktp_hash ON public.surat_pengantar_mcu(nik_ktp_hash);
CREATE INDEX IF NOT EXISTS idx_surat_pengantar_tahun_urut
    ON public.surat_pengantar_mcu(tahun_surat, nomor_urut DESC);
