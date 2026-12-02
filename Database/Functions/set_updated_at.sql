CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE TRIGGER mcu_ess_updated_at
  BEFORE UPDATE ON public.mcu_ess
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER mcu_mental_health_updated_at
  BEFORE UPDATE ON public.mcu_mental_health
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
