"use client";

import React, { useState } from "react";
import { Check, Copy, Clock, Loader2 } from "lucide-react";
import { formatCAD, type ListingRecord } from "@/types/pinthread";

interface MatchCardProps {
  item: ListingRecord;
  index: number;
  justSold: boolean;
  isBuying: boolean;
  anyBuying: boolean;
  compact?: boolean;
  onBuy: (listing: ListingRecord) => void;
}

const DEMO_CARD = "4242 4242 4242 4242";

export function MatchCard({
  item,
  index,
  justSold,
  isBuying,
  anyBuying,
  compact = false,
  onBuy,
}: MatchCardProps) {
  const [copied, setCopied] = useState(false);

  const isSold = item.status === "sold";
  const isReserved = item.status === "reserved";
  const similarityPct =
    typeof item.similarity === "number"
      ? Math.round(Math.min(0.99, Math.max(0.1, item.similarity)) * 100)
      : null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(DEMO_CARD.replace(/\s+/g, ""));
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <div
      style={justSold ? undefined : { animationDelay: `${Math.min(index, 5) * 55}ms` }}
      className={`rounded-none border bg-surface transition-colors ${
        justSold ? "animate-sold-flash border-accent" : "animate-match-fade border-line"
      }`}
    >
      <div className={`flex gap-4 ${compact ? "p-3" : "p-4"}`}>
        {/* Editorial thumbnail */}
        <div
          className={`relative shrink-0 overflow-hidden bg-[#F2F0EC] ${
            compact ? "h-24 w-20" : "h-28 w-24"
          }`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={item.image_url}
            alt={item.title}
            className={`h-full w-full object-cover transition duration-500 ${
              isSold ? "grayscale opacity-65" : ""
            }`}
          />

          {isSold && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/25">
              <span className="rounded-none bg-accent px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-white">
                SOLD
              </span>
            </div>
          )}

          {!isSold && index === 0 && (
            <span className="absolute left-0 top-0 rounded-none bg-ink px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-[0.16em] text-white">
              TOP MATCH
            </span>
          )}
        </div>

        {/* Merchandising metadata */}
        <div className="flex min-w-0 flex-1 flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-2">
              <p className="truncate text-[10px] font-medium uppercase tracking-[0.18em] text-muted">
                {item.brand || item.category}
              </p>
              {similarityPct !== null && (
                <span className="shrink-0 font-mono text-[10px] font-medium tracking-wider text-accent">
                  {similarityPct}% MATCH
                </span>
              )}
            </div>

            <h4 className="mt-1 line-clamp-2 text-[13.5px] font-medium leading-snug text-ink">
              {item.title}
            </h4>

            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted">
              <span className="uppercase tracking-[0.1em] text-ink">
                Size {item.size}
              </span>
              <span aria-hidden="true">/</span>
              <span>{item.condition}</span>
            </div>
          </div>

          <div className="mt-2.5 flex items-baseline justify-between gap-2">
            <p
              className={`font-mono text-[14px] font-semibold tracking-tight ${
                isSold ? "text-ink/40 line-through" : "text-ink"
              }`}
            >
              {formatCAD(item.price_cents)}
            </p>
            {isSold && (
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-accent">
                SOLD LIVE
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Checkout / Status Footer */}
      <div className="border-t border-line bg-canvas/60 px-3.5 py-3">
        {isSold ? (
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center rounded-none bg-accent px-3 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.2em] text-white">
              SOLD
            </span>
            <span className="text-[10.5px] uppercase tracking-[0.14em] text-muted">
              Verified via Stripe Webhook
            </span>
          </div>
        ) : isReserved ? (
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-none border border-ink bg-white px-3 py-1.5 text-[10.5px] font-medium uppercase tracking-[0.16em] text-ink">
              <Clock className="h-3 w-3 text-accent" />
              HELD IN CHECKOUT
            </span>
            <span className="text-[10.5px] text-muted">
              Auto-releases if unpaid
            </span>
          </div>
        ) : (
          <div className="flex items-stretch gap-2">
            {/* Sharp Stiletto BUY button */}
            <button
              type="button"
              onClick={() => onBuy(item)}
              disabled={anyBuying}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-none bg-ink px-4 py-2.5 text-xs font-medium uppercase tracking-[0.16em] text-white transition-colors hover:bg-accent disabled:opacity-55 sm:px-5"
            >
              {isBuying ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>HOLDING…</span>
                </>
              ) : (
                <span>BUY</span>
              )}
            </button>

            {/* Demo test card + copy button right beside Buy */}
            <div className="flex min-w-0 flex-1 items-center justify-between gap-1.5 border border-line bg-surface px-2.5 py-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="shrink-0 rounded-none bg-ink px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-white">
                  DEMO
                </span>
                <span className="truncate font-mono text-[10.5px] tracking-tight text-ink sm:text-[11px]">
                  {DEMO_CARD}
                </span>
              </div>
              <button
                type="button"
                onClick={handleCopy}
                title="Copy demo card 4242 4242 4242 4242"
                aria-label="Copy demo card number"
                className="inline-flex shrink-0 items-center gap-1 border border-line bg-canvas px-2 py-1 text-[10px] font-medium uppercase tracking-[0.12em] text-ink transition-colors hover:border-ink hover:bg-ink hover:text-white"
              >
                {copied ? (
                  <>
                    <Check className="h-3 w-3 text-accent" />
                    <span className="hidden sm:inline">COPIED</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span className="hidden sm:inline">COPY</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
