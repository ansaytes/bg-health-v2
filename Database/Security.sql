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
CREATE POLICY hra_all_authenticated ON public.hra_assessments
  FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY hra_hazards_all_authenticated ON public.hra_hazards
  FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY hra_mapping_read ON public.hra_mapping_jabatan
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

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
