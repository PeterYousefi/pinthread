import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  getUserFromBearerOrCookie,
} from "@/lib/supabase/server";
import { getStripeClient } from "@/lib/stripe";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: Request) {
  try {
    const user = await getUserFromBearerOrCookie(req);
    if (!user) {
      return NextResponse.json(
        { error: "Session required to reserve and buy an item. Please reload to start an anonymous session." },
        { status: 401 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as { listingId?: string };
    const listingId = body.listingId?.trim();
    if (!listingId || !UUID_REGEX.test(listingId)) {
      return NextResponse.json({ error: "Valid listingId is required" }, { status: 400 });
    }

    const admin = createSupabaseAdminClient();

    // 1. Atomically reserve the listing in Postgres (prevents double-sell race conditions)
    //    Price ALWAYS comes strictly from the database row returned here.
    const { data: reservedRows, error: reserveErr } = await admin.rpc(
      "reserve_listing_atomic",
      {
        p_listing_id: listingId,
        p_buyer_id: user.id,
        p_hold_minutes: 30,
      }
    );

    if (reserveErr) {
      return NextResponse.json({ error: reserveErr.message }, { status: 500 });
    }

    const reserved = Array.isArray(reservedRows) ? reservedRows[0] : reservedRows;
    if (!reserved) {
      // Check current status to give clear feedback
      const { data: existing } = await admin
        .from("listings")
        .select("status")
        .eq("id", listingId)
        .single();

      const status = existing?.status ?? "unavailable";
      return NextResponse.json(
        {
          error:
            status === "sold"
              ? "This piece just sold!"
              : "This piece is currently held in another checkout.",
          status,
        },
        { status: 409 }
      );
    }

    const origin =
      req.headers.get("origin") ||
      process.env.NEXT_PUBLIC_APP_URL ||
      "http://localhost:3000";

    const stripe = getStripeClient();
    const expiresAt = Math.floor(Date.now() / 1000) + 30 * 60; // Stripe minimum 30 minutes

    let session;
    try {
      session = await stripe.checkout.sessions.create({
        mode: "payment",
        payment_method_types: ["card"],
        expires_at: expiresAt,
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: (reserved.currency || "cad").toLowerCase(),
              unit_amount: reserved.price_cents, // strictly DB price!
              product_data: {
                name: reserved.title,
                description: `${reserved.brand} · Size ${reserved.size} · Pinthread Verified`,
                images: reserved.image_url ? [reserved.image_url] : undefined,
              },
            },
          },
        ],
        metadata: {
          listing_id: reserved.listing_id,
          buyer_id: user.id,
        },
        success_url: `${origin}/?checkout=success&listing=${reserved.listing_id}&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/?checkout=cancelled&listing=${reserved.listing_id}`,
      });
    } catch (stripeErr) {
      // Roll back atomic reservation immediately if Stripe session creation fails
      await admin
        .from("listings")
        .update({ status: "active", reserved_by: null, reserved_until: null })
        .eq("id", reserved.listing_id)
        .eq("status", "reserved");

      const msg =
        stripeErr instanceof Error ? stripeErr.message : "Failed creating Stripe Checkout";
      return NextResponse.json({ error: msg }, { status: 502 });
    }

    // 2. Record pending order strictly server-side (browser has NO write access to orders)
    const { error: orderErr } = await admin.from("orders").insert({
      listing_id: reserved.listing_id,
      buyer_id: user.id,
      stripe_session_id: session.id,
      amount_cents: reserved.price_cents,
      currency: (reserved.currency || "cad").toLowerCase(),
      status: "pending",
    });

    if (orderErr) {
      await admin
        .from("listings")
        .update({ status: "active", reserved_by: null, reserved_until: null })
        .eq("id", reserved.listing_id)
        .eq("status", "reserved");
      return NextResponse.json({ error: orderErr.message }, { status: 500 });
    }

    return NextResponse.json({
      checkoutUrl: session.url,
      sessionId: session.id,
      reservedUntil: reserved.reserved_until,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Checkout failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
