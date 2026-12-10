import type { PinBbox } from "@/types/pinthread";

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const DETECT_MODEL = "gemini-3.8-flash";
const EMBED_MODEL = "gemini-embedding-2";
export const EMBEDDING_DIMENSIONS = 768;

export interface DetectedGarment {
  label: string;
  category: string;
  visualDescription: string;
  x: number;
  y: number;
  bbox: PinBbox;
}

function getGeminiKey(): string {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error("Missing GEMINI_API_KEY");
  }
  return key;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return Math.max(0.06, Math.min(0.94, value));
}

/**
 * Detect wearable fashion items in an outfit photo using gemini-3.8-flash.
 * Returns normalized (0..1) pin coordinates and bounding boxes.
 */
export async function detectGarmentsInPhoto(
  imageBase64: string,
  mimeType: string
): Promise<DetectedGarment[]> {
  const apiKey = getGeminiKey();
  const prompt = `Identify 3 to 5 distinct, shoppable fashion garments or accessories clearly visible in this outfit photo (e.g., coat, jacket, sweater, top, shirt, jeans, trousers, skirt, dress, sneakers, boots, loafers, tote bag, handbag, sunglasses, beanie).

Return ONLY valid JSON with this exact shape:
{
  "items": [
    {
      "label": "Short 2-4 word garment name like Camel Wool Trench",
      "category": "one of: jacket, top, knitwear, pants, dress, skirt, shoes, bag, accessory",
      "visualDescription": "Concise visual description of color, material, silhouette, and style for visual search",
      "box_2d": [ymin, xmin, ymax, xmax]
    }
  ]
}

Coordinates in box_2d MUST be integers normalized to 0..1000 where [0,0] is top-left and [1000,1000] is bottom-right. Ensure items do not duplicate the same garment and centers are well-separated.`;

  const res = await fetch(`${GEMINI_BASE}/${DETECT_MODEL}:generateContent?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [
            { inline_data: { mime_type: mimeType, data: imageBase64 } },
            { text: prompt },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.2,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini detection failed (${res.status}): ${errText.slice(0, 300)}`);
  }

  const data = await res.json();
  const rawText: string | undefined = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error("Gemini detection returned empty content");
  }

  const parsed = JSON.parse(rawText) as {
    items?: Array<{
      label?: string;
      category?: string;
      visualDescription?: string;
      box_2d?: [number, number, number, number];
    }>;
  };

  const items = Array.isArray(parsed.items) ? parsed.items : [];
  return items.slice(0, 6).map((item, idx) => {
    const box = Array.isArray(item.box_2d) && item.box_2d.length === 4
      ? item.box_2d
      : [200 + idx * 140, 300, 450 + idx * 140, 700];

    const y1 = Math.max(0, Math.min(1, Number(box[0]) / 1000));
    const x1 = Math.max(0, Math.min(1, Number(box[1]) / 1000));
    const y2 = Math.max(y1 + 0.04, Math.min(1, Number(box[2]) / 1000));
    const x2 = Math.max(x1 + 0.04, Math.min(1, Number(box[3]) / 1000));

    return {
      label: (item.label || "Featured Piece").trim().slice(0, 48),
      category: (item.category || "accessory").trim().toLowerCase(),
      visualDescription: (item.visualDescription || item.label || "fashion item").trim(),
      x: Number(clamp01((x1 + x2) / 2).toFixed(4)),
      y: Number(clamp01((y1 + y2) / 2).toFixed(4)),
      bbox: {
        x1: Number(x1.toFixed(4)),
        y1: Number(y1.toFixed(4)),
        x2: Number(x2.toFixed(4)),
        y2: Number(y2.toFixed(4)),
      },
    };
  });
}

/**
 * Generate a 768-dimensional multimodal embedding via gemini-embedding-2.
 * Supports image bytes + optional text description so cropped garment pins and product listings live in the same vector space.
 */
export async function embedVisualItem(params: {
  text?: string;
  imageBase64?: string;
  mimeType?: string;
}): Promise<number[]> {
  const apiKey = getGeminiKey();
  const parts: Array<Record<string, unknown>> = [];

  if (params.imageBase64 && params.mimeType) {
    parts.push({
      inline_data: {
        mime_type: params.mimeType,
        data: params.imageBase64,
      },
    });
  }
  if (params.text) {
    parts.push({ text: params.text });
  }
  if (parts.length === 0) {
    throw new Error("embedVisualItem requires imageBase64 and/or text");
  }

  const res = await fetch(`${GEMINI_BASE}/${EMBED_MODEL}:embedContent?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      content: { parts },
      outputDimensionality: EMBEDDING_DIMENSIONS,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini embedding failed (${res.status}): ${errText.slice(0, 300)}`);
  }

  const data = await res.json();
  const values: number[] | undefined = data?.embedding?.values;
  if (!Array.isArray(values) || values.length !== EMBEDDING_DIMENSIONS) {
    throw new Error(`Expected ${EMBEDDING_DIMENSIONS}-dim embedding, got ${values?.length ?? 0}`);
  }

  // L2 normalize for crisp cosine similarity
  const norm = Math.sqrt(values.reduce((sum, v) => sum + v * v, 0)) || 1;
  return values.map((v) => Number((v / norm).toFixed(6)));
}

export function vectorToPgString(vec: number[]): string {
  return `[${vec.join(",")}]`;
}
