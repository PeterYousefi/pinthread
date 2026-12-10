import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Pinthread — Tap it. Buy it.",
    short_name: "Pinthread",
    description:
      "Tap anything in an outfit photo, match visually with pgvector, and buy live.",
    start_url: "/",
    display: "standalone",
    background_color: "#FAF8F4",
    theme_color: "#E53E1A",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
