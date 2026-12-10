import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

async function cropSquare(
  srcPath: string,
  destPath: string,
  region: { leftPct: number; topPct: number; widthPct: number; heightPct: number }
) {
  const buf = await fs.readFile(srcPath);
  const meta = await sharp(buf).metadata();
  const w = meta.width ?? 1000;
  const h = meta.height ?? 1333;

  const left = Math.max(0, Math.round(region.leftPct * w));
  const top = Math.max(0, Math.round(region.topPct * h));
  const width = Math.min(w - left, Math.round(region.widthPct * w));
  const height = Math.min(h - top, Math.round(region.heightPct * h));

  const out = await sharp(buf)
    .extract({ left, top, width, height })
    .resize(800, 800, { fit: "cover", position: "centre" })
    .jpeg({ quality: 88, mozjpeg: true })
    .toBuffer();

  await fs.writeFile(destPath, out);
  console.log(`✓ Created ${destPath}`);
}

async function createEditorialBoard(
  destPath: string,
  items: { topLeft: string; topRight: string; bottom: string }
) {
  const W = 960;
  const H = 1280;
  const pad = 34;
  const gap = 22;

  const halfW = Math.floor((W - pad * 2 - gap) / 2); // 435
  const topH = 540;
  const botW = W - pad * 2; // 892
  const botH = H - pad * 2 - topH - gap; // 650

  const [imgTL, imgTR, imgB] = await Promise.all([
    sharp(items.topLeft)
      .resize(halfW, topH, { fit: "cover", position: "centre" })
      .jpeg({ quality: 90 })
      .toBuffer(),
    sharp(items.topRight)
      .resize(halfW, topH, { fit: "cover", position: "centre" })
      .jpeg({ quality: 90 })
      .toBuffer(),
    sharp(items.bottom)
      .resize(botW, botH, { fit: "cover", position: "centre" })
      .jpeg({ quality: 90 })
      .toBuffer(),
  ]);

  const board = await sharp({
    create: {
      width: W,
      height: H,
      channels: 3,
      background: { r: 243, g: 239, b: 231 },
    },
  })
    .composite([
      { input: imgTL, left: pad, top: pad },
      { input: imgTR, left: pad + halfW + gap, top: pad },
      { input: imgB, left: pad, top: pad + topH + gap },
    ])
    .jpeg({ quality: 88, mozjpeg: true })
    .toBuffer();

  await fs.writeFile(destPath, board);
  console.log(`✓ Created editorial board ${destPath}`);
}

async function main() {
  const root = process.cwd();
  const post1 = path.join(root, "seed-images/posts/post-1.jpg");
  const post2 = path.join(root, "seed-images/posts/post-2.jpg");

  // 1. Create the 4 remaining studio/editorial listings cleanly from our original generated images
  // listing-07: Glossy black square-toe penny loafers from post-2
  await cropSquare(post2, path.join(root, "seed-images/listings/listing-07.jpg"), {
    leftPct: 0.34,
    topPct: 0.77,
    widthPct: 0.34,
    heightPct: 0.21,
  });

  // listing-08: Espresso distressed leather ankle boots from post-1
  await cropSquare(post1, path.join(root, "seed-images/listings/listing-08.jpg"), {
    leftPct: 0.34,
    topPct: 0.76,
    widthPct: 0.32,
    heightPct: 0.22,
  });

  // listing-09: Crisp white tailored poplin shirt from post-2
  await cropSquare(post2, path.join(root, "seed-images/listings/listing-09.jpg"), {
    leftPct: 0.38,
    topPct: 0.31,
    widthPct: 0.22,
    heightPct: 0.22,
  });

  // listing-13: Washed olive French chore field jacket (warm olive studio re-grade of listing-15)
  const choreBuf = await fs.readFile(path.join(root, "seed-images/listings/listing-15.jpg"));
  const oliveChore = await sharp(choreBuf)
    .modulate({ hue: 225, saturation: 0.72, brightness: 1.06 })
    .resize(800, 800, { fit: "cover" })
    .jpeg({ quality: 88, mozjpeg: true })
    .toBuffer();
  await fs.writeFile(path.join(root, "seed-images/listings/listing-13.jpg"), oliveChore);
  console.log("✓ Created seed-images/listings/listing-13.jpg");

  // 2. Create 4 editorial capsule lookbook boards (post-3 through post-6)
  await createEditorialBoard(path.join(root, "seed-images/posts/post-3.jpg"), {
    topLeft: path.join(root, "seed-images/listings/listing-11.jpg"), // Forest Mohair Crewneck
    topRight: path.join(root, "seed-images/listings/listing-10.jpg"), // Woven Cognac Tote
    bottom: path.join(root, "seed-images/listings/listing-12.jpg"), // Stone Carpenter Pants
  });

  await createEditorialBoard(path.join(root, "seed-images/posts/post-4.jpg"), {
    topLeft: path.join(root, "seed-images/listings/listing-14.jpg"), // Vermilion Merino Cardigan
    topRight: path.join(root, "seed-images/listings/listing-04.jpg"), // Espresso Saddle Bag
    bottom: path.join(root, "seed-images/listings/listing-03.jpg"), // Raw Indigo Selvedge Jeans
  });

  await createEditorialBoard(path.join(root, "seed-images/posts/post-5.jpg"), {
    topLeft: path.join(root, "seed-images/listings/listing-15.jpg"), // Navy Waxed Chore Coat
    topRight: path.join(root, "seed-images/listings/listing-02.jpg"), // Cream Ribbed Turtleneck
    bottom: path.join(root, "seed-images/listings/listing-06.jpg"), // Charcoal Wool Trousers
  });

  await createEditorialBoard(path.join(root, "seed-images/posts/post-6.jpg"), {
    topLeft: path.join(root, "seed-images/listings/listing-13.jpg"), // Washed Olive Field Jacket
    topRight: path.join(root, "seed-images/listings/listing-07.jpg"), // Square-Toe Penny Loafers
    bottom: path.join(root, "seed-images/listings/listing-03.jpg"), // Raw Indigo Selvedge Jeans
  });

  console.log("✅ All 6 posts and 15 listings are ready in /seed-images!");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
