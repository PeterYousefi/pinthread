import "dotenv/config";
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";
import {
  detectGarmentsInPhoto,
  embedVisualItem,
  vectorToPgString,
} from "../src/lib/gemini";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_KEY) {
  throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
}

const supabase = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const BUCKET = "pinthread-media";

export interface SeedListingDef {
  slug: string;
  file: string;
  title: string;
  brand: string;
  category: string;
  size: string;
  condition: string;
  price_cents: number;
  description: string;
}

export interface SeedPostDef {
  slug: string;
  file: string;
  creator_handle: string;
  caption: string;
  fallbackPins: Array<{
    label: string;
    category: string;
    x: number;
    y: number;
    listingSlug: string;
    visualDescription: string;
  }>;
}

const SEED_LISTINGS: SeedListingDef[] = [
  {
    slug: "listing-01",
    file: "seed-images/listings/listing-01.jpg",
    title: "Camel Double-Breasted Wool Trench",
    brand: "Aritzia Babaton",
    category: "jacket",
    size: "M",
    condition: "Like New",
    price_cents: 18500,
    description: "Tailored warm camel virgin wool blend double-breasted trench coat with storm flap and belt.",
  },
  {
    slug: "listing-02",
    file: "seed-images/listings/listing-02.jpg",
    title: "Chunky Ribbed Merino Turtleneck",
    brand: "COS",
    category: "knitwear",
    size: "S",
    condition: "Excellent",
    price_cents: 7800,
    description: "Plush cream-ivory heavyweight fisherman ribbed turtleneck sweater in 100% RWS merino wool.",
  },
  {
    slug: "listing-03",
    file: "seed-images/listings/listing-03.jpg",
    title: "Wide-Leg Raw Indigo Selvedge Jeans",
    brand: "Naked & Famous",
    category: "pants",
    size: "30",
    condition: "Excellent",
    price_cents: 11500,
    description: "13oz Japanese dark indigo selvedge denim cut in a relaxed wide straight leg with clean cuff.",
  },
  {
    slug: "listing-04",
    file: "seed-images/listings/listing-04.jpg",
    title: "Espresso Leather Saddle Crossbody",
    brand: "Coach Vintage",
    category: "bag",
    size: "OS",
    condition: "Very Good",
    price_cents: 14000,
    description: "Glove-tanned espresso brown full-grain leather saddle bag with solid brass turnlock hardware.",
  },
  {
    slug: "listing-05",
    file: "seed-images/listings/listing-05.jpg",
    title: "Cropped Boxy Lambskin Moto Jacket",
    brand: "AllSaints",
    category: "jacket",
    size: "M",
    condition: "Excellent",
    price_cents: 24500,
    description: "Supple matte black lambskin cropped biker jacket with asymmetric brushed silver zippers.",
  },
  {
    slug: "listing-06",
    file: "seed-images/listings/listing-06.jpg",
    title: "Charcoal Double-Pleat Wool Trousers",
    brand: "Our Legacy",
    category: "pants",
    size: "32",
    condition: "Like New",
    price_cents: 13500,
    description: "Fluid charcoal virgin wool tailored trousers with deep double front pleats and full drape.",
  },
  {
    slug: "listing-07",
    file: "seed-images/listings/listing-07.jpg",
    title: "Square-Toe Glossy Penny Loafers",
    brand: "Vagabond",
    category: "shoes",
    size: "US 9",
    condition: "Excellent",
    price_cents: 11000,
    description: "Polished black calfskin penny loafers with architectural square toe and stacked leather heel.",
  },
  {
    slug: "listing-08",
    file: "seed-images/listings/listing-08.jpg",
    title: "Espresso Burnished Leather Ankle Boots",
    brand: "Blundstone Heritage",
    category: "shoes",
    size: "US 8.5",
    condition: "Very Good",
    price_cents: 15800,
    description: "Rich espresso brown burnished full-grain leather ankle boots with stacked heel and Goodyear welt.",
  },
  {
    slug: "listing-09",
    file: "seed-images/listings/listing-09.jpg",
    title: "Crisp White Poplin Tailored Shirt",
    brand: "Margaret Howell",
    category: "top",
    size: "M",
    condition: "Like New",
    price_cents: 9200,
    description: "Structured Japanese cotton poplin button-down shirt in bright chalk white with mother-of-pearl buttons.",
  },
  {
    slug: "listing-10",
    file: "seed-images/listings/listing-10.jpg",
    title: "Intrecciato Woven Cognac Leather Tote",
    brand: "Madewell",
    category: "bag",
    size: "OS",
    condition: "Excellent",
    price_cents: 12800,
    description: "Hand-woven cognac tan leather everyday shopper tote that fits a 14-inch laptop effortlessly.",
  },
  {
    slug: "listing-11",
    file: "seed-images/listings/listing-11.jpg",
    title: "Brushed Forest Mohair Crewneck",
    brand: "Acne Studios",
    category: "knitwear",
    size: "L",
    condition: "Excellent",
    price_cents: 19500,
    description: "Fluffy brushed deep forest green kid-mohair blend crewneck sweater with dropped shoulders.",
  },
  {
    slug: "listing-12",
    file: "seed-images/listings/listing-12.jpg",
    title: "Stone Duck Canvas Carpenter Pants",
    brand: "Carhartt WIP",
    category: "pants",
    size: "31",
    condition: "Very Good",
    price_cents: 8800,
    description: "12oz stone-beige organic cotton duck canvas carpenter pants with utility tool pocket.",
  },
  {
    slug: "listing-13",
    file: "seed-images/listings/listing-13.jpg",
    title: "Washed Olive Cotton Field Chore Jacket",
    brand: "Engineered Garments",
    category: "jacket",
    size: "L",
    condition: "Like New",
    price_cents: 16500,
    description: "Sun-washed olive green heavy cotton workwear field jacket with deep patch pockets and tonal buttons.",
  },
  {
    slug: "listing-14",
    file: "seed-images/listings/listing-14.jpg",
    title: "Vermilion Ribbed Fine-Merino Cardigan",
    brand: "Sézane",
    category: "knitwear",
    size: "S",
    condition: "Like New",
    price_cents: 12400,
    description: "Statement vermilion red fine-gauge ribbed merino cardigan with tonal horn buttons.",
  },
  {
    slug: "listing-15",
    file: "seed-images/listings/listing-15.jpg",
    title: "Navy Waxed Cotton French Chore Coat",
    brand: "Le Mont Saint Michel",
    category: "jacket",
    size: "M",
    condition: "Excellent",
    price_cents: 17200,
    description: "Authentic French workwear chore coat in deep navy waxed cotton moleskin with three patch pockets.",
  },
];

const SEED_POSTS: SeedPostDef[] = [
  {
    slug: "post-6",
    file: "seed-images/posts/post-6.jpg",
    creator_handle: "@kai.lindqvist",
    caption: "After-hours capsule — washed olive chore coat, raw selvedge & glossy loafers.",
    fallbackPins: [
      { label: "Washed Olive Field Jacket", category: "jacket", x: 0.27, y: 0.24, listingSlug: "listing-13", visualDescription: "washed olive green cotton field chore jacket" },
      { label: "Square-Toe Penny Loafers", category: "shoes", x: 0.73, y: 0.24, listingSlug: "listing-07", visualDescription: "glossy black square toe leather penny loafers" },
      { label: "Indigo Selvedge Jeans", category: "pants", x: 0.50, y: 0.72, listingSlug: "listing-03", visualDescription: "wide leg dark indigo selvedge denim jeans" },
    ],
  },
  {
    slug: "post-5",
    file: "seed-images/posts/post-5.jpg",
    creator_handle: "@theo.okafor",
    caption: "French workwear edit — navy waxed chore coat, ribbed merino & pleated wool.",
    fallbackPins: [
      { label: "Navy Waxed Chore Coat", category: "jacket", x: 0.27, y: 0.24, listingSlug: "listing-15", visualDescription: "navy blue waxed cotton french chore coat" },
      { label: "Cream Ribbed Turtleneck", category: "knitwear", x: 0.73, y: 0.24, listingSlug: "listing-02", visualDescription: "chunky cream ribbed merino turtleneck sweater" },
      { label: "Charcoal Wool Trousers", category: "pants", x: 0.50, y: 0.72, listingSlug: "listing-06", visualDescription: "charcoal double pleated wide wool trousers" },
    ],
  },
  {
    slug: "post-4",
    file: "seed-images/posts/post-4.jpg",
    creator_handle: "@sara.bouchard",
    caption: "Mile End espresso run — vermilion merino, raw indigo & vintage saddle leather.",
    fallbackPins: [
      { label: "Vermilion Merino Cardigan", category: "knitwear", x: 0.27, y: 0.24, listingSlug: "listing-14", visualDescription: "vermilion red ribbed fine merino cardigan" },
      { label: "Espresso Saddle Bag", category: "bag", x: 0.73, y: 0.24, listingSlug: "listing-04", visualDescription: "espresso brown vintage leather saddle crossbody bag" },
      { label: "Indigo Selvedge Denim", category: "pants", x: 0.50, y: 0.72, listingSlug: "listing-03", visualDescription: "wide leg raw dark indigo denim jeans" },
    ],
  },
  {
    slug: "post-3",
    file: "seed-images/posts/post-3.jpg",
    creator_handle: "@naomi.alvarez",
    caption: "Autumn studio capsule — brushed forest mohair, stone canvas & woven cognac leather.",
    fallbackPins: [
      { label: "Forest Mohair Crewneck", category: "knitwear", x: 0.27, y: 0.24, listingSlug: "listing-11", visualDescription: "brushed deep forest green mohair crewneck sweater" },
      { label: "Woven Cognac Leather Tote", category: "bag", x: 0.73, y: 0.24, listingSlug: "listing-10", visualDescription: "woven cognac tan leather tote bag" },
      { label: "Stone Carpenter Pants", category: "pants", x: 0.50, y: 0.72, listingSlug: "listing-12", visualDescription: "stone beige duck canvas carpenter pants" },
    ],
  },
  {
    slug: "post-2",
    file: "seed-images/posts/post-2.jpg",
    creator_handle: "@devon.park",
    caption: "Gallery opening uniform — cropped lambskin, crisp poplin and glossy loafers.",
    fallbackPins: [
      { label: "Cropped Black Moto Jacket", category: "jacket", x: 0.50, y: 0.41, listingSlug: "listing-05", visualDescription: "cropped boxy black leather biker moto jacket" },
      { label: "White Poplin Shirt", category: "top", x: 0.48, y: 0.39, listingSlug: "listing-09", visualDescription: "crisp white tailored cotton poplin button down shirt" },
      { label: "Charcoal Pleated Trousers", category: "pants", x: 0.50, y: 0.67, listingSlug: "listing-06", visualDescription: "charcoal grey double pleated wide wool trousers" },
      { label: "Square-Toe Penny Loafers", category: "shoes", x: 0.49, y: 0.89, listingSlug: "listing-07", visualDescription: "glossy black square toe leather penny loafers" },
    ],
  },
  {
    slug: "post-1",
    file: "seed-images/posts/post-1.jpg",
    creator_handle: "@mira.chen",
    caption: "Rainy Ossington morning in vintage wool & raw selvedge.",
    fallbackPins: [
      { label: "Camel Wool Trench", category: "jacket", x: 0.42, y: 0.42, listingSlug: "listing-01", visualDescription: "camel double breasted wool trench coat" },
      { label: "Cream Ribbed Turtleneck", category: "knitwear", x: 0.50, y: 0.34, listingSlug: "listing-02", visualDescription: "chunky cream ribbed turtleneck sweater" },
      { label: "Espresso Saddle Bag", category: "bag", x: 0.41, y: 0.50, listingSlug: "listing-04", visualDescription: "dark espresso brown leather crossbody saddle bag" },
      { label: "Indigo Selvedge Jeans", category: "pants", x: 0.50, y: 0.72, listingSlug: "listing-03", visualDescription: "wide leg dark indigo denim jeans" },
      { label: "Espresso Ankle Boots", category: "shoes", x: 0.47, y: 0.92, listingSlug: "listing-08", visualDescription: "espresso brown burnished leather ankle boots" },
    ],
  },
];

async function uploadToStorage(localRelPath: string, storagePath: string): Promise<string> {
  const fullPath = path.resolve(process.cwd(), localRelPath);
  const bytes = await fs.readFile(fullPath);

  const { error } = await supabase.storage.from(BUCKET).upload(storagePath, bytes, {
    contentType: "image/jpeg",
    upsert: true,
  });
  if (error) {
    throw new Error(`Storage upload failed for ${storagePath}: ${error.message}`);
  }

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(storagePath);
  return data.publicUrl;
}

async function cropBboxToBase64(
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

async function main() {
  console.log("Clearing previous seeded data...");
  await supabase.from("orders").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  await supabase.from("pins").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  await supabase.from("posts").delete().eq("is_seeded", true);
  await supabase.from("listings").delete().eq("is_seeded", true);

  console.log(`Seeding ${SEED_LISTINGS.length} listings with gemini-embedding-2 (768 dims)...`);
  const listingIdBySlug = new Map<string, string>();

  for (const item of SEED_LISTINGS) {
    const fullPath = path.resolve(process.cwd(), item.file);
    const bytes = await fs.readFile(fullPath);
    const imageUrl = await uploadToStorage(item.file, `seed/listings/${item.slug}.jpg`);

    const embedding = await embedVisualItem({
      imageBase64: bytes.toString("base64"),
      mimeType: "image/jpeg",
      text: `${item.title} by ${item.brand}. Category: ${item.category}. ${item.description}`,
    });

    const { data, error } = await supabase
      .from("listings")
      .insert({
        title: item.title,
        brand: item.brand,
        category: item.category,
        size: item.size,
        condition: item.condition,
        price_cents: item.price_cents,
        currency: "cad",
        image_url: imageUrl,
        description: item.description,
        status: "active",
        is_seeded: true,
        embedding: vectorToPgString(embedding),
      })
      .select("id")
      .single();

    if (error || !data) {
      throw new Error(`Failed inserting listing ${item.slug}: ${error?.message}`);
    }

    listingIdBySlug.set(item.slug, data.id);
    console.log(`  ✓ ${item.title} ($${item.price_cents / 100} CAD)`);
  }

  console.log(`Seeding ${SEED_POSTS.length} outfit posts with gemini-3.8-flash pin detection...`);
  for (const post of SEED_POSTS) {
    const fullPath = path.resolve(process.cwd(), post.file);
    const bytes = await fs.readFile(fullPath);
    const imageUrl = await uploadToStorage(post.file, `seed/posts/${post.slug}.jpg`);
    const meta = await sharp(bytes).metadata();
    const aspectRatio = meta.width && meta.height ? Number((meta.width / meta.height).toFixed(3)) : 0.75;

    const { data: postRow, error: postErr } = await supabase
      .from("posts")
      .insert({
        image_url: imageUrl,
        caption: post.caption,
        creator_handle: post.creator_handle,
        aspect_ratio: aspectRatio,
        is_seeded: true,
      })
      .select("id")
      .single();

    if (postErr || !postRow) {
      throw new Error(`Failed inserting post ${post.slug}: ${postErr?.message}`);
    }

    // Run real gemini-3.8-flash garment detection on the outfit photo!
    let detected;
    try {
      detected = await detectGarmentsInPhoto(bytes.toString("base64"), "image/jpeg");
      console.log(`  ✓ ${post.slug} (${post.creator_handle}): Gemini detected ${detected.length} items`);
    } catch (err) {
      console.warn(`  ! Detection fallback for ${post.slug}:`, err);
      detected = post.fallbackPins.map((fp) => ({
        label: fp.label,
        category: fp.category,
        visualDescription: fp.visualDescription,
        x: fp.x,
        y: fp.y,
        bbox: {
          x1: Math.max(0.05, fp.x - 0.16),
          y1: Math.max(0.05, fp.y - 0.14),
          x2: Math.min(0.95, fp.x + 0.16),
          y2: Math.min(0.95, fp.y + 0.14),
        },
      }));
    }

    for (const pin of detected) {
      const cropBase64 = await cropBboxToBase64(bytes, pin.bbox);
      const pinEmbedding = await embedVisualItem({
        imageBase64: cropBase64,
        mimeType: "image/jpeg",
        text: `${pin.label}. Category: ${pin.category}. ${pin.visualDescription}`,
      });

      const { error: pinErr } = await supabase.from("pins").insert({
        post_id: postRow.id,
        label: pin.label,
        category: pin.category,
        x: pin.x,
        y: pin.y,
        bbox: pin.bbox,
        embedding: vectorToPgString(pinEmbedding),
      });

      if (pinErr) {
        throw new Error(`Failed inserting pin ${pin.label}: ${pinErr.message}`);
      }
      console.log(`    • Pin "${pin.label}" (${pin.category}) @ (${pin.x}, ${pin.y})`);
    }
  }

  console.log("\n✅ Seed complete! 6 posts, 15 listings, all with real 768-dim pgvector embeddings.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
