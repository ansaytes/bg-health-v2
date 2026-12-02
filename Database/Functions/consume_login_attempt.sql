CREATE OR REPLACE FUNCTION public.consume_login_attempt(
  p_identifier_hash TEXT,
  p_limit INTEGER,
  p_window_seconds INTEGER
) RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE attempts INTEGER;
DECLARE started_at TIMESTAMPTZ;
BEGIN
  IF p_identifier_hash IS NULL OR length(p_identifier_hash) <> 64
     OR p_limit < 1 OR p_window_seconds < 1 THEN
    RETURN FALSE;
  END IF;

  INSERT INTO public.login_attempt_windows(identifier_hash, window_started_at, attempt_count)
  VALUES (p_identifier_hash, now(), 1)
  ON CONFLICT (identifier_hash) DO UPDATE
  SET window_started_at = CASE
        WHEN login_attempt_windows.window_started_at
          + make_interval(secs => p_window_seconds) <= now() THEN now()
        ELSE login_attempt_windows.window_started_at
      END,
      attempt_count = CASE
        WHEN login_attempt_windows.window_started_at
          + make_interval(secs => p_window_seconds) <= now() THEN 1
        ELSE login_attempt_windows.attempt_count + 1
      END,
      updated_at = now()
  RETURNING attempt_count, window_started_at INTO attempts, started_at;

  RETURN attempts <= p_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_login_attempt(TEXT, INTEGER, INTEGER)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_login_attempt(TEXT, INTEGER, INTEGER)
  TO service_role;
