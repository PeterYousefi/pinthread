import { createSupabaseAdminClient } from "@/lib/supabase/server";

export interface RateLimitResult {
  allowed: boolean;
  reason?: string;
  userRemaining: number;
  dailyRemaining: number;
  dailyCap: number;
  hourlyLimit: number;
}

export async function checkAndRecordAiUploadLimit(userId: string): Promise<RateLimitResult> {
  const dailyCap = Math.max(1, Number(process.env.AI_UPLOAD_DAILY_CAP || 200));
  const hourlyLimit = Math.max(1, Number(process.env.AI_UPLOAD_USER_HOURLY_LIMIT || 10));

  const supabase = createSupabaseAdminClient();
  const todayUtc = new Date().toISOString().slice(0, 10);
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();

  const [dailyRes, userRes] = await Promise.all([
    supabase
      .from("ai_upload_usage")
      .select("id", { count: "exact", head: true })
      .eq("usage_day", todayUtc),
    supabase
      .from("ai_upload_usage")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("created_at", oneHourAgo),
  ]);

  const dailyUsed = dailyRes.count ?? 0;
  const userUsed = userRes.count ?? 0;

  if (dailyUsed >= dailyCap) {
    return {
      allowed: false,
      reason: `Global daily AI pinning cap (${dailyCap}/day) reached. Try again tomorrow.`,
      userRemaining: Math.max(0, hourlyLimit - userUsed),
      dailyRemaining: 0,
      dailyCap,
      hourlyLimit,
    };
  }

  if (userUsed >= hourlyLimit) {
    return {
      allowed: false,
      reason: `Rate limit reached (${hourlyLimit} uploads/hour per session). Please wait before uploading again.`,
      userRemaining: 0,
      dailyRemaining: Math.max(0, dailyCap - dailyUsed),
      dailyCap,
      hourlyLimit,
    };
  }

  const { error: insertErr } = await supabase.from("ai_upload_usage").insert({
    user_id: userId,
    usage_day: todayUtc,
  });

  if (insertErr) {
    throw new Error(`Failed recording AI upload usage: ${insertErr.message}`);
  }

  return {
    allowed: true,
    userRemaining: Math.max(0, hourlyLimit - userUsed - 1),
    dailyRemaining: Math.max(0, dailyCap - dailyUsed - 1),
    dailyCap,
    hourlyLimit,
  };
}
