import { NextResponse } from "next/server";
import { createSupabaseAnonServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: pinId } = await context.params;
    if (!UUID_REGEX.test(pinId)) {
      return NextResponse.json({ error: "Invalid pin id" }, { status: 400 });
    }

    const supabase = createSupabaseAnonServerClient();

    const [pinRes, matchRes] = await Promise.all([
      supabase
        .from("pins")
        .select("id, post_id, label, category, x, y, bbox, primary_listing_id")
        .eq("id", pinId)
        .single(),
      supabase.rpc("match_listings_for_pin", {
        p_pin_id: pinId,
        p_limit: 6,
      }),
    ]);

    if (pinRes.error || !pinRes.data) {
      return NextResponse.json({ error: "Pin not found" }, { status: 404 });
    }
    if (matchRes.error) {
      return NextResponse.json({ error: matchRes.error.message }, { status: 500 });
    }

    return NextResponse.json({
      pin: {
        ...pinRes.data,
        x: Number(pinRes.data.x),
        y: Number(pinRes.data.y),
      },
      matches: matchRes.data ?? [],
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Visual search failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
