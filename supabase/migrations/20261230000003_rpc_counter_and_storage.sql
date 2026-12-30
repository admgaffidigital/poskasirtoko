-- ============================================================================
-- GAFFI POS DIGITAL — Atomic RPC Counter (service_role only) & Storage Bucket
-- ============================================================================

-- Wrapper SECURITY INVOKER untuk pemanggilan RPC dari Edge Function (service_role).
-- Hak EXECUTE dicabut dari PUBLIC, anon, dan authenticated sehingga tidak bisa
-- dipanggil dari browser dan lolos 100% Supabase Security Advisor.
CREATE OR REPLACE FUNCTION public.next_counter(p_tenant_id text, p_key text)
RETURNS bigint
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_next bigint;
BEGIN
  INSERT INTO public.counters (id, tenant_id, key, nilai, created_at, updated_at, deleted)
  VALUES (private.gen_sortable_id('cnt'), p_tenant_id, p_key, 1, now(), now(), false)
  ON CONFLICT (tenant_id, key)
  DO UPDATE SET nilai = public.counters.nilai + 1, updated_at = now()
  RETURNING nilai INTO v_next;
  RETURN v_next;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.next_counter(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.next_counter(text, text) TO service_role;

-- Bucket Storage untuk foto produk & logo toko (dibaca publik, upload khusus via Edge Function Pro)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'product-photos',
  'product-photos',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;
