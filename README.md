# Pinthread — *Tap it. Buy it.*

**LIVE DEMO: [https://pinthread-ten.vercel.app](https://pinthread-ten.vercel.app)**

> Tap anything in an outfit photo, discover visually matched pieces via 768-dimensional `pgvector` search, pay in CAD with Stripe Checkout (zero sign-up required), and watch the piece flip to **SOLD** live on every open screen.

---

## Screenshots

### Mobile-First Experience (`390 × 844`)

| Edge-to-Edge Lookbook & Pulsing Pins | `pgvector` Visual Match Sheet + CAD Checkout | Gemini 3.8 Flash AI Auto-Pinning |
| :---: | :---: | :---: |
| ![Pinthread Mobile Feed](docs/screenshots/mobile-feed.png) | ![Pinthread Visual Match Sheet](docs/screenshots/mobile-match-sheet.png) | ![Pinthread AI Upload Sheet](docs/screenshots/mobile-upload-sheet.png) |

### Desktop Editorial Feed with Garment Tags (`1280 × 800`)

![Pinthread Desktop Feed](docs/screenshots/desktop-feed.png)

---

## Try It Live (Zero Sign-Up)

1. Open **[https://pinthread-ten.vercel.app](https://pinthread-ten.vercel.app)** — you are signed in automatically via **Supabase Anonymous Auth**.
2. **Tap any pulsing pin** on an outfit photo to open the bottom sheet ranked by **768-dim `pgvector` cosine similarity** (`gemini-embedding-2`).
3. Tap **Buy** and use the Stripe test card shown right next to the button (**Demo:** `4242 4242 4242 4242`, any future expiry, any 3-digit CVC).
4. Open Pinthread in a **second tab or phone** — the moment Stripe's signature-verified webhook processes the payment, the listing flips to **`SOLD`** live via **Supabase Realtime**.
5. Tap **+ Pin a Look** to upload any outfit photo — **Gemini 3.8 Flash** detects garments and drops shoppable pins automatically.

---

## Architecture

```mermaid
flowchart LR
  U[Mobile / Desktop Browser<br/>Supabase Anonymous Auth] -->|Tap pin| M[/api/pins/:id/matches]
  M -->|pgvector HNSW cosine| DB[(Supabase Postgres + pgvector 768d)]
  U -->|Tap Buy| C[/api/checkout]
  C -->|reserve_listing_atomic| DB
  C -->|CAD price from DB| S[Stripe Hosted Checkout]
  S -->|checkout.session.completed / expired| EF[Supabase Edge Function<br/>stripe-webhook HMAC-SHA256]
  EF -->|complete_order / release_order| DB
  DB -->|Supabase Realtime UPDATE| U
  U -->|Upload outfit photo| A[/api/posts/analyze<br/>Auth + Hourly/Daily Cap]
  A -->|Detect garments| G1[Gemini 3.8 Flash]
  A -->|Embed garment crops 768d| G2[Gemini Embedding 2]
  A -->|Store media + pins| DB
```

### Stack
- **Frontend & API:** Next.js 15 (App Router, TypeScript), Tailwind CSS v4, Shopify Stiletto–inspired luxury editorial system (`#FAF9F6` warm alabaster, `#FFFFFF` crisp white, `#111111` ink, `#C83E2B` terracotta vermilion accent, `Cormorant Garamond` display serif + `Inter` + `JetBrains Mono`, `rounded-none` hairline geometry, 12-col desktop split-screen spreads + 55% mobile bottom sheet)
- **Database, Auth, Storage, Vector Search & Realtime:** Supabase (Postgres 17, Anonymous Auth, `pinthread-media` Storage bucket, `pgvector` HNSW 768-dim cosine index, Realtime on `public.listings`)
- **Payments & Webhooks:** Stripe Hosted Checkout (Test Mode, **CAD**) + signature-verified **Supabase Edge Function** (`supabase/functions/stripe-webhook`)
- **Vision & Multimodal Embeddings:** Google Gemini **`gemini-3.8-flash`** (garment detection + bounding boxes) & **`gemini-embedding-2`** (768-dim multimodal crop + text embeddings)
- **Hosting:** Vercel (`https://pinthread-ten.vercel.app`)

---

## Security & Integrity Guarantees

Every rule is enforced at the database and server boundary—never in the browser:

- **Strict Row-Level Security (RLS) on every table** (`posts`, `listings`, `pins`, `orders`, `ai_upload_usage`). Direct browser `INSERT`/`UPDATE`/`DELETE` on `orders`, listing prices, or listing status is blocked by Postgres RLS.
- **Database-authoritative pricing:** `/api/checkout` reads `price_cents` and `currency` strictly from Postgres. Client payloads only supply `listingId`.
- **Atomic race-proof reservations:** `public.reserve_listing_atomic` (`service_role` only) atomically locks an `active` listing into `reserved` before creating the Stripe Checkout Session, returning `409 Conflict` to concurrent buyers.
- **Webhook-only `SOLD` & automatic release:** Only the cryptographic HMAC-SHA256 verified Supabase Edge Function (`stripe-webhook`) marks a listing `sold` on `checkout.session.completed`, or releases the reservation back to `active` on `checkout.session.expired`.
- **Protected AI upload pipeline:** `/api/posts/analyze` requires a valid Supabase session (`401` if unauthenticated) and enforces both a per-user hourly limit and a global daily cap stored in `public.ai_upload_usage` (`429` when exceeded).

---

## Local Development & Scripts

### 1. Configure Environment
```bash
cp .env.example .env.local
# Fill in NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
# SUPABASE_SERVICE_ROLE_KEY, STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, GEMINI_API_KEY
```

### 2. Install & Run
```bash
npm install
npm run dev
```

### 3. Seed Catalog (`/seed-images` → Supabase Storage + `pgvector`)
Uploads all 6 editorial outfit photos and 15 original studio product listings from `/seed-images/`, detects garment pins via `gemini-3.8-flash`, and computes 768-dim `gemini-embedding-2` vectors:
```bash
npm run seed
```

### 4. Reset Demo (Restore Bought Items Back to Active)
After voters purchase seeded items during a live demo, restore all 15 seeded listings back to `active` (broadcasting live via Realtime):
```bash
npm run reset-demo

# Optional flags:
# npx tsx -r dotenv/config scripts/reset-demo.ts --clean-uploads --reset-quota
```

### 5. Automated Security & Live E2E Verification
```bash
npm run test:security   # Verifies RLS write blocks, RPC lockdown, pgvector similarity, and concurrent atomic reservation
npm run test:e2e        # Verifies live SSR, /api/health, /api/feed, pgvector matches, 401 gates, and Stripe Checkout flow
```

---

## Project Structure

```text
├── seed-images/
│   ├── posts/               # 6 original editorial lookbook photos
│   └── listings/            # 15 original studio product photos
├── supabase/
│   ├── migrations/          # Schema, RLS policies, pgvector HNSW index, atomic RPCs, Realtime
│   └── functions/
│       └── stripe-webhook/  # Signature-verified Stripe webhook Edge Function
├── scripts/
│   ├── seed.ts              # Idempotent seeder (Storage + Gemini 3.8 Flash + 768d embeddings)
│   ├── reset-demo.ts        # Restores seeded listings to active after demo purchases
│   ├── verify-security-and-flow.ts
│   └── test-live-e2e.ts
└── src/
    ├── app/
    │   ├── page.tsx                 # SSR editorial lookbook feed
    │   └── api/
    │       ├── feed/route.ts        # Posts, pins, and normalized listing statuses
    │       ├── pins/[id]/matches/   # pgvector 768d cosine similarity search
    │       ├── checkout/route.ts    # Atomic reservation + Stripe CAD Checkout
    │       ├── posts/analyze/       # Authenticated, rate-limited Gemini auto-pinning
    │       └── health/route.ts      # Live DB & catalog telemetry
    ├── components/
    │   ├── AuthProvider.tsx         # Zero-signup Supabase Anonymous Auth
    │   ├── Header.tsx               # "Pinthread · Tap it. Buy it." + Live status
    │   ├── PostCard.tsx             # Edge-to-edge photos + collision-aware pulsing pins
    │   ├── MatchSheet.tsx           # Visual match bottom sheet + 4242 demo pill + SOLD live state
    │   ├── UploadSheet.tsx          # AI outfit photo uploader
    │   └── FeedClient.tsx           # Supabase Realtime subscription + live SOLD toasts
    └── lib/
        ├── gemini.ts                # gemini-3.8-flash + gemini-embedding-2 (768d)
        ├── rate-limit.ts            # Per-user hourly + global daily AI upload cap
        ├── stripe.ts                # Stripe CAD client
        └── supabase/                # Browser, server, and admin clients
```
