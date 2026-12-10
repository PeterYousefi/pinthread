import "dotenv/config";
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function resetDemo() {
  console.log("Resetting Pinthread demo state...");

  // 1. Delete orders for seeded listings so voters can buy them again cleanly
  const { data: seededListings, error: listErr } = await supabase
    .from("listings")
    .select("id")
    .eq("is_seeded", true);

  if (listErr) throw listErr;
  const seededIds = (seededListings ?? []).map((r) => r.id);

  if (seededIds.length > 0) {
    const { error: delOrdersErr } = await supabase
      .from("orders")
      .delete()
      .in("listing_id", seededIds);
    if (delOrdersErr) throw delOrdersErr;

    // 2. Flip all seeded listings back to active (broadcasts Realtime UPDATE to open screens!)
    const { error: resetErr } = await supabase
      .from("listings")
      .update({
        status: "active",
        reserved_by: null,
        reserved_until: null,
        sold_at: null,
      })
      .in("id", seededIds);

    if (resetErr) throw resetErr;
  }

  // 3. Optionally clean up non-seeded user-uploaded demo posts if --clean-uploads flag is passed
  if (process.argv.includes("--clean-uploads")) {
    const { error: delPostsErr } = await supabase
      .from("posts")
      .delete()
      .eq("is_seeded", false);
    if (delPostsErr) throw delPostsErr;
    console.log("Removed user-uploaded posts.");
  }

  // 4. Reset today's AI upload usage counters if --reset-quota flag is passed
  if (process.argv.includes("--reset-quota")) {
    const { error: delUsageErr } = await supabase
      .from("ai_upload_usage")
      .delete()
      .gte("id", 0);
    if (delUsageErr) throw delUsageErr;
    console.log("Cleared AI upload rate-limit counters.");
  }

  console.log(`✅ Reset complete: ${seededIds.length} seeded listings are ACTIVE again.`);
}

resetDemo().catch((err) => {
  console.error("Reset failed:", err);
  process.exit(1);
});
