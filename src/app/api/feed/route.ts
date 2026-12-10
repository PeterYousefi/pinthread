import { NextResponse } from "next/server";
import { createSupabaseAnonServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = createSupabaseAnonServerClient();

    const [postsRes, listingsRes] = await Promise.all([
      supabase
        .from("posts")
        .select(
          `
          id,
          author_id,
          image_url,
          caption,
          creator_handle,
          aspect_ratio,
          is_seeded,
          created_at,
          pins (
            id,
            post_id,
            label,
            category,
            x,
            y,
            bbox,
            primary_listing_id,
            created_at
          )
        `
        )
        .order("is_seeded", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase
        .from("listings")
        .select(
          "id, title, brand, category, size, condition, price_cents, currency, image_url, description, status, reserved_until, sold_at"
        )
        .order("created_at", { ascending: true }),
    ]);

    if (postsRes.error) {
      return NextResponse.json({ error: postsRes.error.message }, { status: 500 });
    }
    if (listingsRes.error) {
      return NextResponse.json({ error: listingsRes.error.message }, { status: 500 });
    }

    const nowMs = Date.now();
    const listings = (listingsRes.data ?? []).map((item) => {
      const isExpiredHold =
        item.status === "reserved" &&
        item.reserved_until &&
        new Date(item.reserved_until).getTime() < nowMs;
      return {
        ...item,
        status: isExpiredHold ? "active" : item.status,
      };
    });

    const posts = (postsRes.data ?? []).map((post) => ({
      ...post,
      aspect_ratio: Number(post.aspect_ratio) || 0.75,
      pins: (post.pins ?? []).map((pin) => ({
        ...pin,
        x: Number(pin.x),
        y: Number(pin.y),
      })),
    }));

    return NextResponse.json({ posts, listings });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load feed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
