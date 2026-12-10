import { NextResponse } from "next/server";
import sharp from "sharp";
import {
  createSupabaseAdminClient,
  getUserFromBearerOrCookie,
} from "@/lib/supabase/server";
import { checkAndRecordAiUploadLimit } from "@/lib/rate-limit";
import {
  detectGarmentsInPhoto,
  embedVisualItem,
  vectorToPgString,
} from "@/lib/gemini";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_BYTES = 8 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const BUCKET = "pinthread-media";

async function cropGarmentBase64(
  imgBuf: Buffer,
  bbox: { x1: number; y1: number; x2: number; y2: number }
): Promise<string> {
  const meta = await sharp(imgBuf).metadata();
  const w = meta.width ?? 960;
  const h = meta.height ?? 1280;
  const left = Math.max(0, Math.floor(bbox.x1 * w));
  const top = Math.max(0, Math.floor(bbox.y1 * h));
  const width = Math.max(32, Math.min(w - left, Math.ceil((bbox.x2 - bbox.x1) * w)));
  const height = Math.max(32, Math.min(h - top, Math.ceil((bbox.y2 - bbox.y1) * h)));

  const cropped = await sharp(imgBuf)
    .extract({ left, top, width, height })
    .resize({ width: 512, withoutEnlargement: true })
    .jpeg({ quality: 82 })
    .toBuffer();

  return cropped.toString("base64");
}

export async function POST(req: Request) {
  try {
    // 1. Require authenticated session (including anonymous Supabase session)
    const user = await getUserFromBearerOrCookie(req);
    if (!user) {
      return NextResponse.json(
        { error: "Authentication session required to upload and pin photos." },
        { status: 401 }
      );
    }

    // 2. Enforce per-user hourly rate limit + global daily AI cap
    const quota = await checkAndRecordAiUploadLimit(user.id);
    if (!quota.allowed) {
      return NextResponse.json(
        { error: quota.reason, quota },
        { status: 429 }
      );
    }

    // 3. Parse multipart upload
    const formData = await req.formData();
    const file = formData.get("file");
    const captionRaw = String(formData.get("caption") ?? "").trim();
    const handleRaw = String(formData.get("handle") ?? "").trim();

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Photo file is required" }, { status: 400 });
    }
    if (!ALLOWED_TYPES.has(file.type)) {
      return NextResponse.json(
        { error: "Unsupported format. Please upload a JPEG, PNG, or WebP photo." },
        { status: 400 }
      );
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "Image is too large (max 8 MB)." },
        { status: 400 }
      );
    }

    const rawBuf = Buffer.from(await file.arrayBuffer());
    const optimizedBuf = await sharp(rawBuf)
      .rotate()
      .resize({ width: 1080, height: 1440, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 85, mozjpeg: true })
      .toBuffer();

    const meta = await sharp(optimizedBuf).metadata();
    const aspectRatio =
      meta.width && meta.height
        ? Number(Math.max(0.55, Math.min(1.35, meta.width / meta.height)).toFixed(3))
        : 0.75;

    // 4. Upload to Supabase Storage
    const admin = createSupabaseAdminClient();
    const storagePath = `uploads/${user.id}/${Date.now()}.jpg`;
    const { error: uploadErr } = await admin.storage
      .from(BUCKET)
      .upload(storagePath, optimizedBuf, {
        contentType: "image/jpeg",
        upsert: false,
      });

    if (uploadErr) {
      return NextResponse.json(
        { error: `Storage upload failed: ${uploadErr.message}` },
        { status: 500 }
      );
    }

    const { data: pubUrlData } = admin.storage.from(BUCKET).getPublicUrl(storagePath);
    const imageUrl = pubUrlData.publicUrl;

    // 5. Run Gemini 3.8 Flash garment detection
    const detected = await detectGarmentsInPhoto(
      optimizedBuf.toString("base64"),
      "image/jpeg"
    );

    if (detected.length === 0) {
      return NextResponse.json(
        { error: "No clear wearable items detected. Try a brighter full-outfit photo." },
        { status: 422 }
      );
    }

    // 6. Create post record
    const cleanHandle = handleRaw
      ? handleRaw.startsWith("@")
        ? handleRaw.slice(0, 28)
        : `@${handleRaw.slice(0, 27)}`
      : `@guest.${user.id.slice(0, 5)}`;

    const { data: postRow, error: postErr } = await admin
      .from("posts")
      .insert({
        author_id: user.id,
        image_url: imageUrl,
        caption: captionRaw.slice(0, 160) || "Pinned live with Gemini 3.8 Flash.",
        creator_handle: cleanHandle,
        aspect_ratio: aspectRatio,
        is_seeded: false,
      })
      .select("id, author_id, image_url, caption, creator_handle, aspect_ratio, is_seeded, created_at")
      .single();

    if (postErr || !postRow) {
      return NextResponse.json(
        { error: postErr?.message || "Failed saving post" },
        { status: 500 }
      );
    }

    // 7. Crop each detected garment + compute 768-dim multimodal embedding in parallel
    const pinInserts = await Promise.all(
      detected.map(async (item) => {
        const cropB64 = await cropGarmentBase64(optimizedBuf, item.bbox);
        const vec = await embedVisualItem({
          imageBase64: cropB64,
          mimeType: "image/jpeg",
          text: `${item.label}. Category: ${item.category}. ${item.visualDescription}`,
        });
        return {
          post_id: postRow.id,
          label: item.label,
          category: item.category,
          x: item.x,
          y: item.y,
          bbox: item.bbox,
          embedding: vectorToPgString(vec),
        };
      })
    );

    const { data: insertedPins, error: pinsErr } = await admin
      .from("pins")
      .insert(pinInserts)
      .select("id, post_id, label, category, x, y, bbox, primary_listing_id, created_at");

    if (pinsErr) {
      return NextResponse.json({ error: pinsErr.message }, { status: 500 });
    }

    return NextResponse.json({
      post: {
        ...postRow,
        aspect_ratio: Number(postRow.aspect_ratio) || aspectRatio,
        pins: (insertedPins ?? []).map((p) => ({
          ...p,
          x: Number(p.x),
          y: Number(p.y),
        })),
      },
      quota,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed analyzing outfit photo";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
