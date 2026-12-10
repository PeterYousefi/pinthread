-- Pinthread core schema with strict RLS, pgvector (768 dims), atomic reservation, and Realtime

CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;

CREATE TABLE IF NOT EXISTS public.posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  image_url text NOT NULL,
  caption text NOT NULL DEFAULT '',
  creator_handle text NOT NULL DEFAULT '@pinthread',
  aspect_ratio numeric(5,3) NOT NULL DEFAULT 0.800,
  is_seeded boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  brand text NOT NULL DEFAULT '',
  category text NOT NULL,
  size text NOT NULL DEFAULT 'M',
  condition text NOT NULL DEFAULT 'Excellent',
  price_cents integer NOT NULL CHECK (price_cents > 0),
  currency text NOT NULL DEFAULT 'cad',
  image_url text NOT NULL,
  description text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'reserved', 'sold')),
  reserved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reserved_until timestamptz,
  sold_at timestamptz,
  is_seeded boolean NOT NULL DEFAULT false,
  embedding extensions.vector(768),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.pins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  label text NOT NULL,
  category text NOT NULL,
  x numeric(5,4) NOT NULL CHECK (x >= 0 AND x <= 1),
  y numeric(5,4) NOT NULL CHECK (y >= 0 AND y <= 1),
  bbox jsonb,
  embedding extensions.vector(768),
  primary_listing_id uuid REFERENCES public.listings(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE RESTRICT,
  buyer_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  stripe_session_id text UNIQUE,
  stripe_payment_intent_id text,
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  currency text NOT NULL DEFAULT 'cad',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'expired', 'failed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ai_upload_usage (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  usage_day date NOT NULL DEFAULT (now() AT TIME ZONE 'utc')::date,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_posts_created_at ON public.posts (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pins_post_id ON public.pins (post_id);
CREATE INDEX IF NOT EXISTS idx_listings_status ON public.listings (status);
CREATE INDEX IF NOT EXISTS idx_listings_embedding_hnsw ON public.listings USING hnsw (embedding extensions.vector_cosine_ops);
CREATE INDEX IF NOT EXISTS idx_orders_listing_id ON public.orders (listing_id);
CREATE INDEX IF NOT EXISTS idx_orders_buyer_id ON public.orders (buyer_id);
CREATE INDEX IF NOT EXISTS idx_ai_upload_usage_day ON public.ai_upload_usage (usage_day);
CREATE INDEX IF NOT EXISTS idx_ai_upload_usage_user_created ON public.ai_upload_usage (user_id, created_at DESC);

ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_upload_usage ENABLE ROW LEVEL SECURITY;

CREATE POLICY "posts_public_select" ON public.posts
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "listings_public_select" ON public.listings
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "pins_public_select" ON public.pins
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "orders_select_own" ON public.orders
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = buyer_id);

CREATE OR REPLACE FUNCTION public.match_listings_for_pin(
  p_pin_id uuid,
  p_limit integer DEFAULT 6
)
RETURNS TABLE (
  id uuid,
  title text,
  brand text,
  category text,
  size text,
  condition text,
  price_cents integer,
  currency text,
  image_url text,
  description text,
  status text,
  reserved_until timestamptz,
  sold_at timestamptz,
  similarity double precision
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, extensions
AS $$
  WITH target_pin AS (
    SELECT embedding, category, primary_listing_id
    FROM public.pins
    WHERE id = p_pin_id
  )
  SELECT
    l.id,
    l.title,
    l.brand,
    l.category,
    l.size,
    l.condition,
    l.price_cents,
    l.currency,
    l.image_url,
    l.description,
    CASE
      WHEN l.status = 'reserved' AND l.reserved_until IS NOT NULL AND l.reserved_until < now() THEN 'active'
      ELSE l.status
    END AS status,
    l.reserved_until,
    l.sold_at,
    CASE
      WHEN tp.embedding IS NOT NULL AND l.embedding IS NOT NULL
        THEN GREATEST(0.0, 1.0 - (l.embedding <=> tp.embedding))
      WHEN l.id = tp.primary_listing_id THEN 0.99
      WHEN l.category = tp.category THEN 0.75
      ELSE 0.30
    END AS similarity
  FROM public.listings l
  CROSS JOIN target_pin tp
  ORDER BY
    CASE
      WHEN tp.embedding IS NOT NULL AND l.embedding IS NOT NULL
        THEN (l.embedding <=> tp.embedding)
      WHEN l.id = tp.primary_listing_id THEN 0.01
      WHEN l.category = tp.category THEN 0.25
      ELSE 0.70
    END ASC,
    l.created_at DESC
  LIMIT GREATEST(1, LEAST(p_limit, 20));
$$;

GRANT EXECUTE ON FUNCTION public.match_listings_for_pin(uuid, integer) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.reserve_listing_atomic(
  p_listing_id uuid,
  p_buyer_id uuid,
  p_hold_minutes integer DEFAULT 30
)
RETURNS TABLE (
  listing_id uuid,
  title text,
  brand text,
  size text,
  price_cents integer,
  currency text,
  image_url text,
  reserved_until timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_until timestamptz := now() + make_interval(mins => GREATEST(5, LEAST(p_hold_minutes, 60)));
BEGIN
  RETURN QUERY
  UPDATE public.listings l
  SET
    status = 'reserved',
    reserved_by = p_buyer_id,
    reserved_until = v_until
  WHERE l.id = p_listing_id
    AND (
      l.status = 'active'
      OR (l.status = 'reserved' AND l.reserved_until IS NOT NULL AND l.reserved_until < now())
    )
  RETURNING
    l.id, l.title, l.brand, l.size, l.price_cents, l.currency, l.image_url, l.reserved_until;
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_listing_atomic(uuid, uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_listing_atomic(uuid, uuid, integer) TO service_role;

CREATE OR REPLACE FUNCTION public.complete_order_by_session(
  p_stripe_session_id text,
  p_payment_intent_id text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_listing_id uuid;
BEGIN
  UPDATE public.orders
  SET
    status = 'paid',
    stripe_payment_intent_id = COALESCE(p_payment_intent_id, stripe_payment_intent_id),
    updated_at = now()
  WHERE stripe_session_id = p_stripe_session_id
  RETURNING listing_id INTO v_listing_id;

  IF v_listing_id IS NULL THEN
    RETURN NULL;
  END IF;

  UPDATE public.listings
  SET
    status = 'sold',
    sold_at = COALESCE(sold_at, now()),
    reserved_until = NULL
  WHERE id = v_listing_id;

  RETURN v_listing_id;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_order_by_session(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_order_by_session(text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.release_order_by_session(
  p_stripe_session_id text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_listing_id uuid;
BEGIN
  UPDATE public.orders
  SET
    status = 'expired',
    updated_at = now()
  WHERE stripe_session_id = p_stripe_session_id
    AND status = 'pending'
  RETURNING listing_id INTO v_listing_id;

  IF v_listing_id IS NULL THEN
    RETURN NULL;
  END IF;

  UPDATE public.listings
  SET
    status = 'active',
    reserved_by = NULL,
    reserved_until = NULL
  WHERE id = v_listing_id
    AND status = 'reserved';

  RETURN v_listing_id;
END;
$$;

REVOKE ALL ON FUNCTION public.release_order_by_session(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_order_by_session(text) TO service_role;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('pinthread-media', 'pinthread-media', true, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "pinthread_media_public_read"
  ON storage.objects FOR SELECT TO anon, authenticated
  USING (bucket_id = 'pinthread-media');

ALTER TABLE public.listings REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.listings;
