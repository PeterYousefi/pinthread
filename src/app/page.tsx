import React from "react";
import { createSupabaseAnonServerClient } from "@/lib/supabase/server";
import { FeedClient } from "@/components/FeedClient";
import type { ListingRecord, PostWithPins } from "@/types/pinthread";

export const dynamic = "force-dynamic";

async function loadInitialFeed(): Promise<{
  posts: PostWithPins[];
  listings: ListingRecord[];
}> {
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

  const nowMs = Date.now();
  const listings: ListingRecord[] = (listingsRes.data ?? []).map((item) => {
    const isExpiredHold =
      item.status === "reserved" &&
      item.reserved_until &&
      new Date(item.reserved_until).getTime() < nowMs;
    return {
      ...item,
      status: isExpiredHold ? "active" : item.status,
    } as ListingRecord;
  });

  const posts: PostWithPins[] = (postsRes.data ?? []).map((post) => ({
    ...post,
    aspect_ratio: Number(post.aspect_ratio) || 0.75,
    pins: (post.pins ?? []).map((pin) => ({
      ...pin,
      x: Number(pin.x),
      y: Number(pin.y),
    })),
  })) as PostWithPins[];

  return { posts, listings };
}

export default async function HomePage() {
  const { posts, listings } = await loadInitialFeed();
  return <FeedClient initialPosts={posts} initialListings={listings} />;
}
