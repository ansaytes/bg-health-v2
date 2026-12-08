-- Apply after Schema.sql. API routes use service_role for protected tables.

ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Profiles readable by authenticated users" ON public.user_profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.user_profiles;
DROP POLICY IF EXISTS "Service role can insert profiles" ON public.user_profiles;
DROP POLICY IF EXISTS "Superuser can delete profiles" ON public.user_profiles;
DROP POLICY IF EXISTS user_profiles_read_self ON public.user_profiles;
CREATE POLICY user_profiles_read_self ON public.user_profiles
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);
REVOKE UPDATE ON public.user_profiles FROM authenticated;

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS settings_read ON public.app_settings;
CREATE POLICY settings_read ON public.app_settings
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles up
      WHERE up.user_id = auth.uid() AND up.role = 'superuser'
    )
  );

ALTER TABLE public.integration_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.integration_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.integration_settings TO service_role;

ALTER TABLE public.login_attempt_windows ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.login_attempt_windows FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.login_attempt_windows TO service_role;

ALTER TABLE public.health_campaigns ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Campaigns readable by all" ON public.health_campaigns;
DROP POLICY IF EXISTS "Campaigns manageable by admin" ON public.health_campaigns;
CREATE POLICY "Campaigns readable by all" ON public.health_campaigns
  FOR SELECT USING (true);
CREATE POLICY "Campaigns manageable by admin" ON public.health_campaigns
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles
      WHERE user_id = auth.uid() AND role IN ('superuser', 'administrator')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_profiles
      WHERE user_id = auth.uid() AND role IN ('superuser', 'administrator')
    )
  );

ALTER TABLE public.instagram_posts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS instagram_posts_public_read ON public.instagram_posts;
DROP POLICY IF EXISTS instagram_posts_service_role_all ON public.instagram_posts;
CREATE POLICY instagram_posts_public_read ON public.instagram_posts
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY instagram_posts_service_role_all ON public.instagram_posts
  FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE public.mcu_ess ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mcu_mental_health ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcu_ess_service_all ON public.mcu_ess;
DROP POLICY IF EXISTS mcu_mental_health_service_all ON public.mcu_mental_health;
CREATE POLICY mcu_ess_service_all ON public.mcu_ess
  FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY mcu_mental_health_service_all ON public.mcu_mental_health
  FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE public.fit_to_work ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS fit_to_work_service_all ON public.fit_to_work;
CREATE POLICY fit_to_work_service_all ON public.fit_to_work
  FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE public.personel_legalitas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS personel_legalitas_service_all ON public.personel_legalitas;
CREATE POLICY personel_legalitas_service_all ON public.personel_legalitas
  FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE public.medevac_rujukan_rs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medevac_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS medevac_rujukan_rs_service_all ON public.medevac_rujukan_rs;
DROP POLICY IF EXISTS medevac_log_service_all ON public.medevac_log;
CREATE POLICY medevac_rujukan_rs_service_all ON public.medevac_rujukan_rs
  FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY medevac_log_service_all ON public.medevac_log
  FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE public.health_indicators ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS hi_public_read ON public.health_indicators;
DROP POLICY IF EXISTS hi_auth_all ON public.health_indicators;
CREATE POLICY hi_public_read ON public.health_indicators
  FOR SELECT USING (true);
CREATE POLICY hi_auth_all ON public.health_indicators
  FOR ALL USING (auth.role() = 'authenticated')
  WITH CHECK (auth.role() = 'authenticated');

ALTER TABLE public.sick_employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sick_employees FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS se_public_read ON public.sick_employees;
DROP POLICY IF EXISTS se_auth_all ON public.sick_employees;
DROP POLICY IF EXISTS sick_employees_authenticated_read ON public.sick_employees;
DROP POLICY IF EXISTS sick_employees_admin_write ON public.sick_employees;
CREATE POLICY sick_employees_authenticated_read ON public.sick_employees
  FOR SELECT TO authenticated USING (true);
CREATE POLICY sick_employees_admin_write ON public.sick_employees
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles p
      WHERE p.user_id = auth.uid() AND p.role IN ('superuser', 'administrator')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_profiles p
      WHERE p.user_id = auth.uid() AND p.role IN ('superuser', 'administrator')
    )
  );
REVOKE ALL ON public.sick_employees FROM anon;
GRANT SELECT ON public.sick_employees TO authenticated;

ALTER TABLE public.dkbm_katalog ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS dkbm_katalog_select ON public.dkbm_katalog;
DROP POLICY IF EXISTS dkbm_katalog_insert ON public.dkbm_katalog;
DROP POLICY IF EXISTS dkbm_katalog_update ON public.dkbm_katalog;
CREATE POLICY dkbm_katalog_select ON public.dkbm_katalog
  FOR SELECT TO authenticated USING (true);
CREATE POLICY dkbm_katalog_insert ON public.dkbm_katalog
  FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY dkbm_katalog_update ON public.dkbm_katalog
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

ALTER TABLE public.kunjungan_berobat_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.kunjungan_berobat_audit FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.kunjungan_berobat_audit TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.kunjungan_berobat_audit_id_seq TO service_role;

ALTER TABLE public.sarana_katalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sarana_site ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS sarana_katalog_rw ON public.sarana_katalog;
DROP POLICY IF EXISTS sarana_site_rw ON public.sarana_site;
CREATE POLICY sarana_katalog_rw ON public.sarana_katalog
  FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY sarana_site_rw ON public.sarana_site
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

ALTER TABLE public.followups_prokawan ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS kunjungan_all_authenticated ON public.followups_prokawan;
CREATE POLICY kunjungan_all_authenticated ON public.followups_prokawan
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

ALTER TABLE public.zona_histori ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS zona_histori_baca ON public.zona_histori;
CREATE POLICY zona_histori_baca ON public.zona_histori
  FOR SELECT TO authenticated USING (true);

ALTER TABLE public.hra_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hra_hazards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hra_mapping_jabatan ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS hra_all_authenticated ON public.hra_assessments;
DROP POLICY IF EXISTS hra_hazards_all_authenticated ON public.hra_hazards;
DROP POLICY IF EXISTS hra_assessments_read ON public.hra_assessments;
DROP POLICY IF EXISTS hra_hazards_read ON public.hra_hazards;
DROP POLICY IF EXISTS hra_mapping_read ON public.hra_mapping_jabatan;
DROP POLICY IF EXISTS hra_assessments_service_all ON public.hra_assessments;
DROP POLICY IF EXISTS hra_hazards_service_all ON public.hra_hazards;
DROP POLICY IF EXISTS hra_mapping_service_all ON public.hra_mapping_jabatan;
CREATE POLICY hra_assessments_service_all ON public.hra_assessments
  FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY hra_hazards_service_all ON public.hra_hazards
  FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY hra_mapping_service_all ON public.hra_mapping_jabatan
  FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE public.pak_cases ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pak_write_admin ON public.pak_cases;
DROP POLICY IF EXISTS pak_read_manager ON public.pak_cases;
CREATE POLICY pak_write_admin ON public.pak_cases
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles up
      WHERE up.user_id = auth.uid() AND up.role IN ('superuser', 'administrator')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_profiles up
      WHERE up.user_id = auth.uid() AND up.role IN ('superuser', 'administrator')
    )
  );
CREATE POLICY pak_read_manager ON public.pak_cases
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles up
      WHERE up.user_id = auth.uid() AND up.role IN ('superuser', 'administrator', 'manager', 'pic')
    )
  );

ALTER TABLE public.gizi_inspeksi_jasaboga ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sanitasi_inspeksi ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lingkungan_ruang ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lingkungan_ukur ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lingkungan_titik ENABLE ROW LEVEL SECURITY;


-- === Digabungkan dari Migration_2026_12_Audit_Closure.sql ===
ALTER TABLE IF EXISTS public.higiene_ukur ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.higiene_ukur_titik ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.higiene_nab_master ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.pengendalian_evaluasi ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.sanitasi_inspeksi_audit ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS higiene_ukur_service ON public.higiene_ukur;
DROP POLICY IF EXISTS higiene_ukur_titik_service ON public.higiene_ukur_titik;
DROP POLICY IF EXISTS higiene_nab_service ON public.higiene_nab_master;
DROP POLICY IF EXISTS pengendalian_evaluasi_service ON public.pengendalian_evaluasi;
DROP POLICY IF EXISTS sanitasi_audit_service ON public.sanitasi_inspeksi_audit;

CREATE POLICY higiene_ukur_service ON public.higiene_ukur
    FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY higiene_ukur_titik_service ON public.higiene_ukur_titik
    FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY higiene_nab_service ON public.higiene_nab_master
    FOR SELECT TO authenticated USING (true);
CREATE POLICY pengendalian_evaluasi_service ON public.pengendalian_evaluasi
    FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY sanitasi_audit_service ON public.sanitasi_inspeksi_audit
    FOR ALL TO service_role USING (true) WITH CHECK (true);

-- === Modul Surat Pengantar MCU, Master MoU Vendor & Audit ===
ALTER TABLE IF EXISTS public.master_parameter_mcu ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.master_kategori_mcu ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.master_matrix_mcu ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.master_faskes_mcu ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.vendor_paket_mcu ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.master_dokter_rujukan ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.surat_pengantar_mcu ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.surat_pengantar_batch ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.surat_pengantar_audit ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS master_parameter_mcu_read ON public.master_parameter_mcu;
DROP POLICY IF EXISTS master_parameter_mcu_service ON public.master_parameter_mcu;
CREATE POLICY master_parameter_mcu_read ON public.master_parameter_mcu
    FOR SELECT TO authenticated USING (true);
CREATE POLICY master_parameter_mcu_service ON public.master_parameter_mcu
    FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS master_kategori_mcu_read ON public.master_kategori_mcu;
DROP POLICY IF EXISTS master_kategori_mcu_service ON public.master_kategori_mcu;
CREATE POLICY master_kategori_mcu_read ON public.master_kategori_mcu
    FOR SELECT TO authenticated USING (true);
CREATE POLICY master_kategori_mcu_service ON public.master_kategori_mcu
    FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS master_matrix_mcu_read ON public.master_matrix_mcu;
DROP POLICY IF EXISTS master_matrix_mcu_service ON public.master_matrix_mcu;
CREATE POLICY master_matrix_mcu_read ON public.master_matrix_mcu
    FOR SELECT TO authenticated USING (true);
CREATE POLICY master_matrix_mcu_service ON public.master_matrix_mcu
    FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS master_faskes_mcu_read ON public.master_faskes_mcu;
DROP POLICY IF EXISTS master_faskes_mcu_service ON public.master_faskes_mcu;
CREATE POLICY master_faskes_mcu_read ON public.master_faskes_mcu
    FOR SELECT TO authenticated USING (true);
CREATE POLICY master_faskes_mcu_service ON public.master_faskes_mcu
    FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS vendor_paket_mcu_read ON public.vendor_paket_mcu;
DROP POLICY IF EXISTS vendor_paket_mcu_service ON public.vendor_paket_mcu;
CREATE POLICY vendor_paket_mcu_read ON public.vendor_paket_mcu
    FOR SELECT TO authenticated USING (true);
CREATE POLICY vendor_paket_mcu_service ON public.vendor_paket_mcu
    FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS master_dokter_rujukan_read ON public.master_dokter_rujukan;
DROP POLICY IF EXISTS master_dokter_rujukan_service ON public.master_dokter_rujukan;
CREATE POLICY master_dokter_rujukan_read ON public.master_dokter_rujukan
    FOR SELECT TO authenticated USING (true);
CREATE POLICY master_dokter_rujukan_service ON public.master_dokter_rujukan
    FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS surat_pengantar_mcu_service ON public.surat_pengantar_mcu;
CREATE POLICY surat_pengantar_mcu_service ON public.surat_pengantar_mcu
    FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS surat_pengantar_batch_service ON public.surat_pengantar_batch;
CREATE POLICY surat_pengantar_batch_service ON public.surat_pengantar_batch
    FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS surat_pengantar_audit_service ON public.surat_pengantar_audit;
CREATE POLICY surat_pengantar_audit_service ON public.surat_pengantar_audit
    FOR ALL TO service_role USING (true) WITH CHECK (true);
REVOKE ALL ON public.surat_pengantar_audit FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.surat_pengantar_audit TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.surat_pengantar_audit_id_seq TO service_role;

