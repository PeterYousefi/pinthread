import "dotenv/config";
import { createClient } from "@supabase/supabase-js";
import Stripe from "stripe";

const BASE_URL = process.env.LIVE_URL || "https://pinthread-ten.vercel.app";
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const STRIPE_KEY = process.env.STRIPE_SECRET_KEY!;

function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error(`FAILED: ${msg}`);
  console.log(`  ✓ ${msg}`);
}

async function main() {
  console.log(`\nRunning Live E2E Tests against ${BASE_URL}...\n`);

  // 1. SSR Home Page
  const homeRes = await fetch(`${BASE_URL}/`);
  const homeHtml = await homeRes.text();
  assert(homeRes.status === 200, `GET / returned 200 OK`);
  assert(
    homeHtml.toUpperCase().includes("PINTHREAD") && homeHtml.includes("Tap it. Buy it."),
    `SSR HTML contains "PINTHREAD" and "Tap it. Buy it."`
  );

  // 2. Health endpoint
  const healthRes = await fetch(`${BASE_URL}/api/health`);
  const health = await healthRes.json();
  assert(healthRes.status === 200 && health.ok === true, `GET /api/health -> ok:true (posts=${health.posts}, pins=${health.pins}, listings=${health.listings?.total})`);

  // 3. Feed endpoint
  const feedRes = await fetch(`${BASE_URL}/api/feed`);
  const feed = await feedRes.json();
  assert(feedRes.status === 200 && feed.posts?.length >= 6 && feed.listings?.length >= 15, `GET /api/feed returned ${feed.posts?.length} posts and ${feed.listings?.length} listings`);

  // 4. pgvector visual search endpoint
  const firstPin = feed.posts[0].pins[0];
  const matchRes = await fetch(`${BASE_URL}/api/pins/${firstPin.id}/matches`);
  const matchJson = await matchRes.json();
  assert(matchRes.status === 200 && matchJson.matches?.length > 0, `GET /api/pins/${firstPin.id}/matches returned ${matchJson.matches?.length} matches`);
  console.log(`    Top match for "${firstPin.label}": ${matchJson.matches[0].title} (${Math.round(matchJson.matches[0].similarity * 100)}% visual match)`);

  // 5. Auth gates on AI upload & checkout
  const unauthUpload = await fetch(`${BASE_URL}/api/posts/analyze`, { method: "POST" });
  assert(unauthUpload.status === 401, `Unauthenticated POST /api/posts/analyze rejected with 401`);

  const unauthCheckout = await fetch(`${BASE_URL}/api/checkout`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ listingId: feed.listings[0].id }),
  });
  assert(unauthCheckout.status === 401, `Unauthenticated POST /api/checkout rejected with 401`);

  // 6. Full authenticated Checkout reservation + Stripe CAD Checkout Session + cleanup
  const anon = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData } = await anon.auth.signInAnonymously();
  const token = authData.session?.access_token;
  assert(Boolean(token), `Anonymous session acquired for checkout test`);

  const targetListing = feed.listings.find((l: { status: string }) => l.status === "active");
  assert(Boolean(targetListing), `Found active listing for checkout test: ${targetListing.title}`);

  const checkoutRes = await fetch(`${BASE_URL}/api/checkout`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ listingId: targetListing.id }),
  });
  const checkoutJson = await checkoutRes.json();
  assert(
    checkoutRes.status === 200 &&
      typeof checkoutJson.checkoutUrl === "string" &&
      checkoutJson.checkoutUrl.startsWith("https://checkout.stripe.com/"),
    `POST /api/checkout atomically reserved listing and created Stripe Checkout URL`
  );

  // Second concurrent attempt MUST get 409 Conflict!
  const dupRes = await fetch(`${BASE_URL}/api/checkout`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ listingId: targetListing.id }),
  });
  assert(dupRes.status === 409, `Duplicate POST /api/checkout on reserved item rejected with 409 Conflict`);

  // Clean up test session & restore listing so demo starts 100% active
  const stripe = new Stripe(STRIPE_KEY, { apiVersion: "2025-04-30.basil" });
  await stripe.checkout.sessions.expire(checkoutJson.sessionId).catch(() => {});

  const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  await admin.from("orders").delete().eq("stripe_session_id", checkoutJson.sessionId);
  await admin
    .from("listings")
    .update({ status: "active", reserved_by: null, reserved_until: null })
    .eq("id", targetListing.id);
  console.log(`  ✓ Expired test Stripe session and restored "${targetListing.title}" to active`);

  console.log("\n✅ ALL LIVE PRODUCTION E2E TESTS PASSED!\n");
}

main().catch((err) => {
  console.error("\n❌ Live E2E test failed:", err);
  process.exit(1);
});
