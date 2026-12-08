-- BAGIAN 9: DATABASE VIEWS (DASHBOARD & AGREGASI)
-- =============================================================================

-- 9.1 View: Ringkasan Stok Obat & Batch Expired Terdekat
CREATE OR REPLACE VIEW public.v_inventory_summary AS
SELECT
    i.id,
    i.name,
    i.category,
    i.unit,
    i.avg_monthly_usage,
    COALESCE(SUM(b.sisa_stok), 0)::INTEGER AS total_stock,
    (
        SELECT b.tanggal_expired
        FROM public.inventory_batches b
        WHERE b.item_id = i.id AND b.sisa_stok > 0
        ORDER BY b.tanggal_expired ASC
        LIMIT 1
    ) AS closest_expired_date,
    (
        SELECT b.tanggal_masuk
        FROM public.inventory_batches b
        WHERE b.item_id = i.id AND b.sisa_stok > 0
        ORDER BY b.tanggal_expired ASC
        LIMIT 1
    ) AS closest_tanggal_masuk
FROM public.inventory_items i
LEFT JOIN public.inventory_batches b ON i.id = b.item_id
GROUP BY i.id, i.name, i.category, i.unit, i.avg_monthly_usage;

-- 9.2 View: Pasien Rujuk RS
CREATE OR REPLACE VIEW public.v_rujuk_rs AS
SELECT nik, nama, departemen, jobsite, tanggal, diagnosa, nama_rs
FROM public.kunjungan_berobat
WHERE rujuk_rs = TRUE
ORDER BY tanggal DESC;

-- 9.3 View: KPI Kesehatan per Site per Bulan
CREATE OR REPLACE VIEW public.v_kpi_per_site AS
SELECT
    mp.jobsite,
    mp.bulan,
    mp.tahun,
    mp.man_power,
    mp.man_hours,
    mp.hari_kerja,
    mp.kunjungan_klinik,
    COALESCE(ab.total_karyawan_sakit, 0) AS total_karyawan_sakit,
    COALESCE(ab.total_hari_absensi, 0) AS total_hari_absensi,
    COALESCE(ab.total_spell, 0) AS total_spell,
    COALESCE(ab.total_pak, 0) AS total_pak,
    COALESCE(ab.karyawan_lebih_3hari, 0) AS karyawan_lebih_3hari,
    CASE WHEN mp.man_hours > 0
        THEN ROUND((COALESCE(ab.total_hari_absensi, 0)::NUMERIC * 1000) / mp.man_hours, 2)
        ELSE 0
    END AS rkk,
    CASE WHEN mp.man_hours > 0
        THEN ROUND((mp.kunjungan_klinik::NUMERIC * 1000) / mp.man_hours, 2)
        ELSE 0
    END AS cmr,
    CASE WHEN mp.man_power > 0
        THEN ROUND(COALESCE(ab.total_hari_absensi, 0)::NUMERIC / mp.man_power, 2)
        ELSE 0
    END AS asr,
    CASE WHEN mp.man_power > 0
        THEN ROUND((COALESCE(ab.total_pak, 0)::NUMERIC / mp.man_power) * 100, 2)
        ELSE 0
    END AS fr_pak,
    CASE WHEN mp.man_power > 0
        THEN ROUND((COALESCE(ab.karyawan_lebih_3hari, 0)::NUMERIC * 1000) / mp.man_power, 2)
        ELSE 0
    END AS kaptk
FROM public.man_power mp
LEFT JOIN (
    SELECT
        jobsite, bulan, tahun,
        COUNT(*) AS total_karyawan_sakit,
        SUM(hari_a + hari_b + hari_c) AS total_hari_absensi,
        SUM(jumlah_spell) AS total_spell,
        COUNT(*) FILTER (WHERE is_pak = TRUE) AS total_pak,
        COUNT(*) FILTER (WHERE (hari_a + hari_b + hari_c) > 3) AS karyawan_lebih_3hari
    FROM public.sick_employees
    GROUP BY jobsite, bulan, tahun
) ab ON mp.jobsite = ab.jobsite AND mp.bulan = ab.bulan AND mp.tahun = ab.tahun;

-- 9.4 View: KPI All Site Agregasi
CREATE OR REPLACE VIEW public.v_kpi_all_site AS
SELECT
    bulan,
    tahun,
    SUM(man_power) AS total_man_power,
    SUM(man_hours) AS total_man_hours,
    SUM(kunjungan_klinik) AS total_kunjungan_klinik,
    SUM(total_karyawan_sakit) AS total_karyawan_sakit,
    SUM(total_hari_absensi) AS total_hari_absensi,
    SUM(total_spell) AS total_spell,
    SUM(total_pak) AS total_pak,
    CASE WHEN SUM(man_hours) > 0
        THEN ROUND((SUM(total_hari_absensi)::NUMERIC * 1000) / SUM(man_hours), 2)
        ELSE 0
    END AS rkk,
    CASE WHEN SUM(man_hours) > 0
        THEN ROUND((SUM(kunjungan_klinik)::NUMERIC * 1000) / SUM(man_hours), 2)
        ELSE 0
    END AS cmr,
    CASE WHEN SUM(total_karyawan_sakit) > 0
        THEN ROUND(SUM(total_spell)::NUMERIC / SUM(total_karyawan_sakit), 2)
        ELSE 0
    END AS ssr,
    CASE WHEN SUM(total_karyawan_sakit) > 0
        THEN ROUND(SUM(total_hari_absensi)::NUMERIC / SUM(total_karyawan_sakit), 2)
        ELSE 0
    END AS mfr,
    CASE WHEN SUM(man_power) > 0
        THEN ROUND(SUM(total_hari_absensi)::NUMERIC / SUM(man_power), 2)
        ELSE 0
    END AS asr,
    CASE WHEN SUM(man_power) > 0
        THEN ROUND((SUM(total_pak)::NUMERIC / SUM(man_power)) * 100, 2)
        ELSE 0
    END AS fr_pak,
    CASE WHEN SUM(man_power) > 0
        THEN ROUND((SUM(karyawan_lebih_3hari)::NUMERIC * 1000) / SUM(man_power), 2)
        ELSE 0
    END AS kaptk
FROM public.v_kpi_per_site
GROUP BY bulan, tahun;

-- 9.5 Health indicators aggregated across sites, excluding stored All Site rows
CREATE OR REPLACE VIEW public.v_health_all_site AS
WITH monthly AS (
    SELECT
        tahun,
        bulan,
        'All Site'::TEXT AS jobsite,
        SUM(man_power)::INTEGER AS man_power,
        SUM(man_hours)::BIGINT AS man_hours,
        SUM(kunjungan_klinik)::INTEGER AS kunjungan_klinik,
        SUM(tk_sakit)::INTEGER AS tk_sakit,
        SUM(absensi_sakit)::INTEGER AS absensi_sakit,
        SUM(spell)::INTEGER AS spell,
        SUM(penyakit_akibat_kerja)::INTEGER AS penyakit_akibat_kerja,
        SUM(kejadian_penyakit_tk)::INTEGER AS kejadian_penyakit_tk,
        SUM(layak_bekerja)::INTEGER AS layak_bekerja,
        SUM(kaptk)::INTEGER AS kaptk
    FROM public.health_indicators
    WHERE jobsite <> 'All Site'
    GROUP BY tahun, bulan
)
SELECT
    tahun,
    bulan,
    jobsite,
    man_power,
    man_hours,
    kunjungan_klinik,
    tk_sakit,
    absensi_sakit,
    spell,
    penyakit_akibat_kerja,
    kejadian_penyakit_tk,
    layak_bekerja,
    CASE WHEN man_power > 0
        THEN layak_bekerja::NUMERIC / man_power ELSE 0
    END AS rkk,
    CASE WHEN man_power > 0
        THEN tk_sakit::NUMERIC / man_power ELSE 0
    END AS cmr,
    CASE WHEN man_hours > 0
        THEN (tk_sakit::NUMERIC * 1000000) / man_hours ELSE 0
    END AS mfr,
    CASE WHEN tk_sakit > 0
        THEN absensi_sakit::NUMERIC / tk_sakit ELSE 0
    END AS ssr,
    CASE WHEN man_hours > 0
        THEN (absensi_sakit::NUMERIC * 1000000) / man_hours ELSE 0
    END AS asr,
    CASE WHEN man_power > 0
        THEN penyakit_akibat_kerja::NUMERIC / man_power ELSE 0
    END AS fr_pak,
    kaptk
FROM monthly;

-- YTD uses average monthly manpower and summed counts, matching dashboard calculations.
CREATE OR REPLACE VIEW public.v_health_ytd_per_site AS
WITH yearly AS (
    SELECT
        tahun,
        jobsite,
        COUNT(*) FILTER (
            WHERE man_power > 0 OR man_hours > 0 OR tk_sakit > 0
        ) AS active_months,
        SUM(man_power)::BIGINT AS total_man_power,
        SUM(man_hours)::BIGINT AS man_hours,
        SUM(kunjungan_klinik)::INTEGER AS kunjungan_klinik,
        SUM(tk_sakit)::INTEGER AS tk_sakit,
        SUM(absensi_sakit)::INTEGER AS absensi_sakit,
        SUM(spell)::INTEGER AS spell,
        SUM(penyakit_akibat_kerja)::INTEGER AS penyakit_akibat_kerja,
        SUM(kejadian_penyakit_tk)::INTEGER AS kejadian_penyakit_tk,
        SUM(layak_bekerja)::BIGINT AS total_layak_bekerja,
        SUM(kaptk)::INTEGER AS kaptk
    FROM public.health_indicators
    WHERE jobsite <> 'All Site'
    GROUP BY tahun, jobsite
)
SELECT
    tahun,
    0::INTEGER AS bulan,
    jobsite,
    COALESCE(ROUND(total_man_power::NUMERIC / NULLIF(active_months, 0))::INTEGER, 0) AS man_power,
    man_hours,
    kunjungan_klinik,
    tk_sakit,
    absensi_sakit,
    spell,
    penyakit_akibat_kerja,
    kejadian_penyakit_tk,
    COALESCE(ROUND(total_layak_bekerja::NUMERIC / NULLIF(active_months, 0))::INTEGER, 0) AS layak_bekerja,
    CASE WHEN total_man_power > 0
        THEN total_layak_bekerja::NUMERIC / total_man_power ELSE 0
    END AS rkk,
    CASE WHEN total_man_power > 0 AND active_months > 0
        THEN (tk_sakit::NUMERIC * active_months) / total_man_power ELSE 0
    END AS cmr,
    CASE WHEN man_hours > 0
        THEN (tk_sakit::NUMERIC * 1000000) / man_hours ELSE 0
    END AS mfr,
    CASE WHEN tk_sakit > 0
        THEN absensi_sakit::NUMERIC / tk_sakit ELSE 0
    END AS ssr,
    CASE WHEN man_hours > 0
        THEN (absensi_sakit::NUMERIC * 1000000) / man_hours ELSE 0
    END AS asr,
    CASE WHEN total_man_power > 0 AND active_months > 0
        THEN (penyakit_akibat_kerja::NUMERIC * active_months) / total_man_power ELSE 0
    END AS fr_pak,
    kaptk
FROM yearly;

-- 9.6 Current MCU monitoring view
CREATE OR REPLACE VIEW public.monitor_mcu AS
WITH manpower AS (
  SELECT
    e.id AS employee_id,
    e.nik,
    e.nik_hash,
    e.national_id_hash,
    e.nama,
    e.gender AS jenis_kelamin,
    e.age AS usia,
    e.job_position AS jabatan,
    e.site_name AS site,
    e.area AS area_raw,
    e.client,
    -- Exempt = jabatan tertentu DAN bukan Head Office.
    (
      lower(coalesce(e.site_name, '')) NOT IN ('head office', 'ho', 'headoffice')
      AND lower(coalesce(e.job_position, '')) ~
        '(wakar|cook|masak|juru masak|clean|cleaning|cs|security|sec)'
    ) AS exempt
  FROM public.employees e
  WHERE lower(coalesce(e.division, '')) = 'mining'
    AND lower(coalesce(e.employment_status, '')) = 'aktif'
    AND lower(coalesce(e.employee_status, '')) IN ('pkwt', 'permanen')
    AND e.site_name IS NOT NULL
),
ranked_records AS (
  SELECT
    e.employee_id,
    r.id AS record_id,
    r.nik_karyawan,
    r.nik_karyawan_hash,
    r.national_id_hash,
    r.status_mcu,
    r.tgl_mcu,
    r.tgl_expired,
    r.kes_vendor,
    r.perlu_fu,
    r.rek_fu,
    r.item_fu,
    r.diagnosa_medis,
    r.fram_score,
    r.fram_prob,
    r.fram_kat,
    r.zonasi,
    r.pengendalian,
    r.frekuensi_evaluasi,
    r.trigger_zona,
    r.kesimpulan_fu1,
    r.kesimpulan_fu2,
    r.kesimpulan_fu3,
    r.tgl_fu1,
    r.tgl_fu2,
    r.tgl_fu3,
    r.created_at,
    row_number() OVER (
      PARTITION BY e.employee_id
      ORDER BY r.tgl_mcu DESC NULLS LAST, r.created_at DESC NULLS LAST
    ) AS record_rank
  FROM manpower e
  LEFT JOIN public.mcu_records r
    ON (
      (e.nik_hash IS NOT NULL AND r.nik_karyawan_hash = e.nik_hash)
      OR (e.national_id_hash IS NOT NULL AND r.national_id_hash = e.national_id_hash)
    )
   AND (lower(coalesce(r.status_mcu, '')) LIKE '%pre%'
     OR lower(coalesce(r.status_mcu, '')) LIKE '%ann%')
),
record_history AS (
  SELECT
    employee_id,
    count(record_id)::INTEGER AS total_mcu,
    max(tgl_mcu) AS mcu_terakhir_semua,
    count(record_id) FILTER (
      WHERE extract(year FROM tgl_mcu) = 2024
    )::INTEGER AS mcu_2024_count,
    count(record_id) FILTER (
      WHERE extract(year FROM tgl_mcu) = 2025
    )::INTEGER AS mcu_2025_count,
    count(record_id) FILTER (
      WHERE extract(year FROM tgl_mcu) = 2026
    )::INTEGER AS mcu_2026_count,
    max(tgl_mcu) FILTER (WHERE extract(year FROM tgl_mcu) = 2024) AS mcu_2024,
    max(tgl_mcu) FILTER (WHERE extract(year FROM tgl_mcu) = 2025) AS mcu_2025,
    max(tgl_mcu) FILTER (WHERE extract(year FROM tgl_mcu) = 2026) AS mcu_2026
  FROM ranked_records
  GROUP BY employee_id
)
SELECT
  e.employee_id,
  coalesce(l.nik_karyawan, e.nik) AS nik_karyawan,
  e.nama,
  e.jenis_kelamin,
  e.usia,
  e.jabatan,
  e.site,
  e.area_raw,
  e.client,
  e.exempt,
  h.total_mcu,
  h.mcu_2024_count,
  h.mcu_2025_count,
  h.mcu_2026_count,
  h.mcu_2024,
  h.mcu_2025,
  h.mcu_2026,
  l.tgl_mcu AS mcu_terakhir,
  l.status_mcu AS kategori_mcu_terakhir,
  l.kes_vendor AS hasil_mcu,
  l.perlu_fu,
  l.rek_fu AS rekomendasi_fu,
  l.item_fu,
  l.diagnosa_medis AS diagnosa,
  l.fram_score,
  l.fram_prob,
  l.fram_kat AS frs_kategori,
  l.zonasi AS zona_risiko,
  l.trigger_zona,
  l.pengendalian,
  l.frekuensi_evaluasi,
  coalesce(l.tgl_expired, l.tgl_mcu + INTERVAL '1 year')::DATE AS masa_berlaku_mcu,
  CASE
    WHEN e.exempt THEN 'Exempt'
    WHEN h.mcu_terakhir_semua IS NULL THEN 'No Data'
    WHEN coalesce(l.tgl_expired, l.tgl_mcu + INTERVAL '1 year')::DATE < CURRENT_DATE THEN 'Expired'
    ELSE 'Valid'
  END AS status_mcu,
  CASE
    WHEN e.exempt THEN 'Exempt'
    WHEN l.record_id IS NULL OR nullif(trim(l.kes_vendor), '') IS NULL THEN 'Belum Review'
    WHEN lower(coalesce(l.perlu_fu, '')) IN ('tidak', 'no', 'false') THEN 'Tidak Perlu FU'
    WHEN lower(coalesce(
      nullif(trim(l.kesimpulan_fu3), ''),
      nullif(trim(l.kesimpulan_fu2), ''),
      nullif(trim(l.kesimpulan_fu1), ''),
      ''
    ))
      IN ('fit to work', 'unfit') THEN 'Selesai FU'
    WHEN lower(coalesce(l.perlu_fu, '')) IN ('ya', 'yes', 'true') THEN 'Perlu FU'
    WHEN l.tgl_fu1 IS NOT NULL OR l.tgl_fu2 IS NOT NULL OR l.tgl_fu3 IS NOT NULL THEN 'Selesai FU'
    ELSE 'Belum Review'
  END AS status_follow_up,
  s.tanggal_jadwal AS jadwal_mcu_selanjutnya
FROM manpower e
JOIN record_history h ON h.employee_id = e.employee_id
LEFT JOIN ranked_records l ON l.employee_id = e.employee_id AND l.record_rank = 1
LEFT JOIN public.mcu_schedules s ON s.nik_karyawan_hash = e.nik_hash;

COMMENT ON VIEW public.monitor_mcu IS
  'Satu baris per karyawan Mining aktif. `exempt` TIDAK berlaku untuk Head Office — semua karyawan HO wajib MCU.';

REVOKE ALL ON public.monitor_mcu FROM anon, authenticated;
GRANT SELECT ON public.monitor_mcu TO service_role;

-- 9.6 View: Zona Kebisingan HC Terkini
CREATE OR REPLACE VIEW public.v_hc_area_zona_terkini AS
WITH survey_terakhir AS (
    SELECT DISTINCT ON (area_id)
        id AS survey_id, area_id, tanggal
    FROM public.hc_noise_survey
    ORDER BY area_id, tanggal DESC
),
titik_agregat AS (
    SELECT
        st.area_id,
        st.tanggal AS tanggal_survey_terakhir,
        COUNT(p.id) AS jumlah_titik,
        ROUND(AVG(p.leq_dba), 1) AS leq_rata_rata,
        MAX(p.leq_dba) AS leq_maksimum,
        COUNT(CASE WHEN p.zona = 'MERAH' THEN 1 END) AS titik_merah,
        COUNT(CASE WHEN p.zona = 'KUNING' THEN 1 END) AS titik_kuning,
        COUNT(CASE WHEN p.zona = 'HIJAU' THEN 1 END) AS titik_hijau
    FROM survey_terakhir st
    LEFT JOIN public.hc_noise_point p ON p.survey_id = st.survey_id
    GROUP BY st.area_id, st.tanggal
)
SELECT
    a.id AS area_id,
    a.site,
    a.nama_area,
    a.sumber_bising,
    a.aktif,
    t.tanggal_survey_terakhir,
    COALESCE(t.jumlah_titik, 0)::INTEGER AS jumlah_titik,
    t.leq_rata_rata,
    t.leq_maksimum,
    CASE
        WHEN t.leq_maksimum IS NULL THEN 'BELUM_DIUKUR'
        WHEN t.titik_merah > 0 THEN 'MERAH'
        WHEN t.titik_kuning > 0 THEN 'KUNING'
        ELSE 'HIJAU'
    END AS zona_area
FROM public.hc_area a
LEFT JOIN titik_agregat t ON t.area_id = a.id;

-- =============================================================================


-- === Digabungkan dari Migration_2026_12_Audit_Closure.sql ===
CREATE OR REPLACE VIEW public.v_kelaikan_kerja AS
SELECT 'mcu' AS sumber, id::text AS id, site, tgl_mcu AS tanggal,
       CASE
         WHEN lower(btrim(coalesce(kes_vendor, ''))) LIKE '%unfit%'
           THEN 'CURRENTLY_UNFIT'
         WHEN lower(btrim(coalesce(kes_vendor, ''))) LIKE '%fit with%'
           THEN 'FIT_WITH_NOTE'
         WHEN lower(btrim(coalesce(kes_vendor, ''))) LIKE '%fit%'
           THEN 'FIT'
         ELSE 'BELUM_DINILAI'
       END AS kelaikan_kerja
FROM public.mcu_records
UNION ALL
SELECT 'pak', id_register, jobsite_nama, diagnosis_tegak_tgl::date,
       COALESCE(NULLIF(kelaikan_kerja, ''), 'BELUM_DINILAI')
FROM public.pak_cases
UNION ALL
SELECT 'sakit', r.id::text, e.site, r.tanggal_penilaian, r.status_kelayakan
FROM public.sakit_rekomendasi r
JOIN public.sakit_episode e ON e.id = r.episode_id;

CREATE OR REPLACE VIEW public.v_gizi_kecukupan AS
SELECT
    g.id,
    g.site,
    g.tanggal,
    g.vendor,
    g.nama_kantin,
    COALESCE((g.ringkasan->>'persenSkor')::numeric, 0) AS persen_skor,
    COALESCE((g.ringkasan->>'statusLaik'), 'tidak_laik') AS status_laik,
    (g.kalori_sarapan + g.kalori_siang + g.kalori_malam) AS kalori_menu_total,
    g.konsumsi_aktual_kkal,
    CASE
      WHEN g.konsumsi_aktual_kkal IS NULL THEN 'belum_terukur'
      WHEN g.konsumsi_aktual_kkal >= (g.kalori_sarapan + g.kalori_siang + g.kalori_malam) * 0.9 THEN 'mencukupi'
      WHEN g.konsumsi_aktual_kkal >= (g.kalori_sarapan + g.kalori_siang + g.kalori_malam) * 0.7 THEN 'kurang'
      ELSE 'defisit'
    END AS status_kecukupan
FROM public.gizi_inspeksi_jasaboga g;
