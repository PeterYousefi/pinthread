import { NextResponse } from "next/server";
import { createSupabaseAnonServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = createSupabaseAnonServerClient();
    const [postsRes, listingsRes, pinsRes] = await Promise.all([
      supabase.from("posts").select("id", { count: "exact", head: true }),
      supabase.from("listings").select("status"),
      supabase.from("pins").select("id", { count: "exact", head: true }),
    ]);

    if (postsRes.error || listingsRes.error || pinsRes.error) {
      return NextResponse.json({ ok: false, error: "Database query failed" }, { status: 500 });
    }

    const rows = listingsRes.data ?? [];
    const active = rows.filter((r) => r.status === "active").length;
    const reserved = rows.filter((r) => r.status === "reserved").length;
    const sold = rows.filter((r) => r.status === "sold").length;

    return NextResponse.json({
      ok: true,
      posts: postsRes.count ?? 0,
      pins: pinsRes.count ?? 0,
      listings: { total: rows.length, active, reserved, sold },
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Health check failed" },
      { status: 500 }
    );
  }
}
