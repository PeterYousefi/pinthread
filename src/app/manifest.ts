import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Pinthread — Tap it. Buy it.",
    short_name: "Pinthread",
    description:
      "Tap anything in an outfit photo, match visually with pgvector, and buy live.",
    start_url: "/",
    display: "standalone",
    background_color: "#FAF9F6",
    theme_color: "#C83E2B",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
