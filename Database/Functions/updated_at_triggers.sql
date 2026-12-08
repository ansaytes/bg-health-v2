-- Fungsi & trigger otomatis untuk kolom updated_at (idempoten)

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_user_profiles_updated ON public.user_profiles;
CREATE TRIGGER trg_user_profiles_updated
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

DROP TRIGGER IF EXISTS trg_employees_updated ON public.employees;
CREATE TRIGGER trg_employees_updated
  BEFORE UPDATE ON public.employees
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

DROP TRIGGER IF EXISTS trg_man_power_updated ON public.man_power;
CREATE TRIGGER trg_man_power_updated
  BEFORE UPDATE ON public.man_power
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

DROP TRIGGER IF EXISTS trg_inventory_items_updated ON public.inventory_items;
CREATE TRIGGER trg_inventory_items_updated
  BEFORE UPDATE ON public.inventory_items
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

DROP TRIGGER IF EXISTS trg_kunjungan_berobat_updated ON public.kunjungan_berobat;
CREATE TRIGGER trg_kunjungan_berobat_updated
  BEFORE UPDATE ON public.kunjungan_berobat
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

DROP TRIGGER IF EXISTS trg_sakit_episode_updated ON public.sakit_episode;
CREATE TRIGGER trg_sakit_episode_updated
  BEFORE UPDATE ON public.sakit_episode
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

DROP TRIGGER IF EXISTS trg_sick_employees_updated ON public.sick_employees;
CREATE TRIGGER trg_sick_employees_updated
  BEFORE UPDATE ON public.sick_employees
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

DROP TRIGGER IF EXISTS trg_health_indicators_updated ON public.health_indicators;
CREATE TRIGGER trg_health_indicators_updated
  BEFORE UPDATE ON public.health_indicators
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

DROP TRIGGER IF EXISTS trg_mcu_records_updated ON public.mcu_records;
CREATE TRIGGER trg_mcu_records_updated
  BEFORE UPDATE ON public.mcu_records
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

DROP TRIGGER IF EXISTS mcu_ess_updated_at ON public.mcu_ess;
CREATE TRIGGER mcu_ess_updated_at
  BEFORE UPDATE ON public.mcu_ess
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS mcu_mental_health_updated_at ON public.mcu_mental_health;
CREATE TRIGGER mcu_mental_health_updated_at
  BEFORE UPDATE ON public.mcu_mental_health
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS fit_to_work_updated_at ON public.fit_to_work;
CREATE TRIGGER fit_to_work_updated_at
  BEFORE UPDATE ON public.fit_to_work
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS personel_legalitas_updated_at ON public.personel_legalitas;
CREATE TRIGGER personel_legalitas_updated_at
  BEFORE UPDATE ON public.personel_legalitas
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS medevac_rujukan_rs_updated_at ON public.medevac_rujukan_rs;
CREATE TRIGGER medevac_rujukan_rs_updated_at
  BEFORE UPDATE ON public.medevac_rujukan_rs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS medevac_log_updated_at ON public.medevac_log;
CREATE TRIGGER medevac_log_updated_at
  BEFORE UPDATE ON public.medevac_log
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
