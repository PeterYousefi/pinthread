export type ListingStatus = "active" | "reserved" | "sold";

export interface PinBbox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface PinRecord {
  id: string;
  post_id: string;
  label: string;
  category: string;
  x: number;
  y: number;
  bbox: PinBbox | null;
  primary_listing_id: string | null;
  created_at: string;
}

export interface PostWithPins {
  id: string;
  author_id: string | null;
  image_url: string;
  caption: string;
  creator_handle: string;
  aspect_ratio: number;
  is_seeded: boolean;
  created_at: string;
  pins: PinRecord[];
}

export interface ListingRecord {
  id: string;
  title: string;
  brand: string;
  category: string;
  size: string;
  condition: string;
  price_cents: number;
  currency: string;
  image_url: string;
  description: string;
  status: ListingStatus;
  reserved_until: string | null;
  sold_at: string | null;
  similarity?: number;
}

export function formatCAD(priceCents: number): string {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: "CAD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(priceCents / 100);
}
