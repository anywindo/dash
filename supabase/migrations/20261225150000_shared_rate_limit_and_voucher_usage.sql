-- Shared rate limiting (works across serverless instances) and pay-time voucher usage.

-- ============================================================================
-- 1. Fixed-window rate limit counters (service_role only)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.api_rate_limits (
  bucket_key text NOT NULL,
  window_start timestamptz NOT NULL,
  hits integer NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket_key, window_start)
);

CREATE INDEX IF NOT EXISTS api_rate_limits_window_idx
  ON public.api_rate_limits (window_start);

ALTER TABLE public.api_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.api_rate_limits FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.api_rate_limits TO service_role;

-- Atomically records one hit and reports whether it is within the limit.
CREATE OR REPLACE FUNCTION public.consume_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
RETURNS TABLE (allowed boolean, hits integer, retry_after_seconds integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_window_start timestamptz;
  v_hits integer;
BEGIN
  v_window_start := to_timestamp(
    floor(extract(epoch FROM now()) / p_window_seconds) * p_window_seconds
  );

  INSERT INTO public.api_rate_limits AS rl (bucket_key, window_start, hits)
  VALUES (p_key, v_window_start, 1)
  ON CONFLICT (bucket_key, window_start)
  DO UPDATE SET hits = rl.hits + 1
  RETURNING rl.hits INTO v_hits;

  -- Opportunistic cleanup of stale windows
  IF random() < 0.01 THEN
    DELETE FROM public.api_rate_limits
    WHERE window_start < now() - interval '1 day';
  END IF;

  RETURN QUERY SELECT
    v_hits <= p_limit,
    v_hits,
    GREATEST(
      1,
      ceil(extract(epoch FROM (v_window_start + make_interval(secs => p_window_seconds) - now())))::integer
    );
END;
$$;

REVOKE ALL ON FUNCTION public.consume_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_rate_limit(text, integer, integer) TO service_role;

-- ============================================================================
-- 2. Voucher usage is counted when the QRIS payment is actually paid
-- ============================================================================
ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS voucher_id uuid REFERENCES public.vouchers(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS transactions_voucher_pending_idx
  ON public.transactions (voucher_id)
  WHERE voucher_id IS NOT NULL AND status = 'pending';

CREATE OR REPLACE FUNCTION public.apply_voucher_usage_on_paid()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.voucher_id IS NOT NULL
     AND NEW.status = 'paid'
     AND OLD.status IS DISTINCT FROM 'paid' THEN
    UPDATE public.vouchers
    SET used_count = used_count + 1
    WHERE id = NEW.voucher_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS transactions_voucher_usage ON public.transactions;
CREATE TRIGGER transactions_voucher_usage
  AFTER UPDATE OF status ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.apply_voucher_usage_on_paid();
