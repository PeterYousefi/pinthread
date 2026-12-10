"use client";

import React from "react";

interface FooterProps {
  totalListings: number;
  activeCount: number;
  soldCount: number;
}

export function Footer({ totalListings, activeCount, soldCount }: FooterProps) {
  return (
    <footer className="mx-auto mt-8 max-w-[520px] border-t border-line px-4 py-8 text-center">
      <p className="font-display text-2xl text-ink">
        Pinthread <span className="italic text-accent">· Tap it. Buy it.</span>
      </p>
      <p className="mt-1.5 text-xs text-muted">
        {totalListings} curated pieces ({activeCount} available · {soldCount} sold live) ·
        Stripe Test Mode CAD · Demo card{" "}
        <span className="font-mono text-ink">4242 4242 4242 4242</span>
      </p>
      <p className="mt-2 font-mono text-[10.5px] uppercase tracking-wider text-muted/80">
        Next.js · Supabase RLS + Realtime + pgvector · Gemini 3.8 Flash · Stripe
      </p>
    </footer>
  );
}
