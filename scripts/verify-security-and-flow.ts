import "dotenv/config";
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;

if (!SUPABASE_URL || !ANON_KEY || !SERVICE_KEY) {
  throw new Error("Missing Supabase env vars");
}

function assert(cond: unknown, msg: string) {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${msg}`);
  }
  console.log(`  ✓ ${msg}`);
}

async function main() {
  console.log("Running Pinthread Security, RLS, pgvector & Atomicity Verification...\n");

  const anon = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 1. Anonymous sign-in works
  const { data: anonAuth, error: authErr } = await anon.auth.signInAnonymously();
  assert(!authErr && Boolean(anonAuth.user?.id), "Anonymous sign-in issues valid session");
  const authedClient = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${anonAuth.session!.access_token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 2. Fetch a real listing & pin
  const { data: listings } = await authedClient
    .from("listings")
    .select("id, title, price_cents, status")
    .limit(5);
  assert(Boolean(listings && listings.length >= 1), "Public listings readable by anonymous user");
  const target = listings![0];

  // 3. RLS blocks direct browser write to listings.price_cents & listings.status
  const { data: tamperRows, error: tamperErr } = await authedClient
    .from("listings")
    .update({ price_cents: 1, status: "sold" })
    .eq("id", target.id)
    .select();
  assert(
    Boolean(tamperErr) || (tamperRows?.length ?? 0) === 0,
    "RLS blocks browser UPDATE to listing price_cents and status"
  );

  // 4. RLS blocks direct browser INSERT into orders
  const { error: orderInsertErr } = await authedClient.from("orders").insert({
    listing_id: target.id,
    buyer_id: anonAuth.user!.id,
    amount_cents: 1,
    currency: "cad",
    status: "paid",
  });
  assert(Boolean(orderInsertErr), "RLS blocks browser INSERT into orders");

  // 5. Privileged RPCs are NOT callable by browser authenticated role
  const { error: rpcErr } = await authedClient.rpc("reserve_listing_atomic", {
    p_listing_id: target.id,
    p_buyer_id: anonAuth.user!.id,
    p_hold_minutes: 30,
  });
  assert(Boolean(rpcErr), "Browser cannot call reserve_listing_atomic directly");

  const { error: completeRpcErr } = await authedClient.rpc("complete_order_by_session", {
    p_stripe_session_id: "cs_fake_123",
  });
  assert(Boolean(completeRpcErr), "Browser cannot call complete_order_by_session directly");

  // 6. pgvector match_listings_for_pin returns ranked matches with cosine similarity
  const { data: pins } = await authedClient
    .from("pins")
    .select("id, label")
    .limit(3);
  assert(Boolean(pins && pins.length >= 1), "Seeded pins readable by browser");

  const { data: matches, error: matchErr } = await authedClient.rpc(
    "match_listings_for_pin",
    { p_pin_id: pins![0].id, p_limit: 5 }
  );
  assert(!matchErr && Array.isArray(matches) && matches.length > 0, `pgvector match_listings_for_pin returned ${matches?.length} matches for "${pins![0].label}"`);
  assert(
    typeof matches![0].similarity === "number" && matches![0].similarity > 0.3,
    `Top pgvector match "${matches![0].title}" has cosine similarity ${(matches![0].similarity * 100).toFixed(1)}%`
  );

  // 7. Atomic reservation race-condition check (2 concurrent reserves -> exactly 1 succeeds!)
  const [r1, r2] = await Promise.all([
    admin.rpc("reserve_listing_atomic", {
      p_listing_id: target.id,
      p_buyer_id: anonAuth.user!.id,
      p_hold_minutes: 30,
    }),
    admin.rpc("reserve_listing_atomic", {
      p_listing_id: target.id,
      p_buyer_id: anonAuth.user!.id,
      p_hold_minutes: 30,
    }),
  ]);
  const wins = (r1.data?.length ?? 0) + (r2.data?.length ?? 0);
  assert(wins === 1, "Concurrent atomic reservation allows exactly 1 winner (no double-sell)");

  // Restore target back to active cleanly
  await admin
    .from("listings")
    .update({ status: "active", reserved_by: null, reserved_until: null })
    .eq("id", target.id);
  console.log("  ✓ Restored test listing back to active");

  console.log("\n✅ ALL SECURITY, RLS, PGVECTOR & ATOMICITY CHECKS PASSED!");
}

main().catch((err) => {
  console.error("\n❌ Verification failed:", err);
  process.exit(1);
});
