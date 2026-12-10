"use client";

import React from "react";

interface FooterProps {
  totalListings: number;
  activeCount: number;
  reservedCount: number;
  soldCount: number;
}

export function Footer({
  totalListings,
  activeCount,
  reservedCount,
  soldCount,
}: FooterProps) {
  return (
    <footer className="border-t border-line bg-canvas">
      <div className="mx-auto flex max-w-[1440px] flex-col items-start justify-between gap-4 px-4 py-10 md:flex-row md:items-center md:px-8">
        <div>
          <div className="flex items-baseline gap-3">
            <span className="text-[11px] font-semibold uppercase tracking-[0.24em] text-ink">
              PINTHREAD
            </span>
            <span className="font-display text-xl italic text-ink">
              Tap it. Buy it.
            </span>
          </div>
          <p className="mt-1.5 text-[11px] uppercase tracking-[0.16em] text-muted">
            {totalListings} ARCHIVE PIECES · {activeCount} AVAILABLE · {reservedCount} RESERVED · {soldCount} SOLD
          </p>
        </div>

        <div className="flex flex-col items-start gap-1 text-left md:items-end md:text-right">
          <p className="font-mono text-[11px] text-ink">
            DEMO CARD: 4242 4242 4242 4242 · STRIPE TEST MODE (CAD)
          </p>
          <p className="text-[10px] uppercase tracking-[0.18em] text-muted">
            Next.js · Supabase RLS + Realtime + pgvector · Gemini 3.8 Flash · Stripe
          </p>
        </div>
      </div>
    </footer>
  );
}
