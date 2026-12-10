"use client";

import React, { useEffect, useState } from "react";
import {
  X,
  Sparkles,
  Check,
  Copy,
  ShoppingBag,
  Clock,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { formatCAD, type ListingRecord, type PinRecord } from "@/types/pinthread";

interface MatchSheetProps {
  pin: PinRecord | null;
  liveListingsById: Record<string, ListingRecord>;
  recentlySoldIds: Set<string>;
  buyingListingId: string | null;
  checkoutError: string | null;
  onClose: () => void;
  onBuy: (listing: ListingRecord) => void;
}

const DEMO_CARD = "4242 4242 4242 4242";

export function MatchSheet({
  pin,
  liveListingsById,
  recentlySoldIds,
  buyingListingId,
  checkoutError,
  onClose,
  onBuy,
}: MatchSheetProps) {
  const [matches, setMatches] = useState<ListingRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!pin) return;
    let cancelled = false;
    setLoading(true);
    setFetchError(null);

    fetch(`/api/pins/${pin.id}/matches`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Failed loading visual matches");
        if (!cancelled) {
          setMatches(json.matches ?? []);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setFetchError(err instanceof Error ? err.message : "Failed loading matches");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [pin]);

  // Close on Escape
  useEffect(() => {
    if (!pin) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pin, onClose]);

  if (!pin) return null;

  const handleCopyCard = async () => {
    try {
      await navigator.clipboard.writeText(DEMO_CARD.replace(/\s+/g, ""));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard blocked in non-HTTPS contexts
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Matches for ${pin.label}`}
    >
      <div
        className="animate-sheet-up flex max-h-[84dvh] w-full max-w-[540px] flex-col rounded-t-[26px] bg-canvas shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle */}
        <div className="flex justify-center pt-3 pb-1">
          <div className="h-1 w-10 rounded-full bg-ink/20" />
        </div>

        {/* Sheet header */}
        <div className="flex items-start justify-between border-b border-line px-5 pb-3.5 pt-1">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-accent">
                {pin.category}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted">
                <Sparkles className="h-3 w-3 text-accent" />
                pgvector 768d visual match
              </span>
            </div>
            <h2 className="mt-1 font-display text-[26px] leading-tight text-ink">
              {pin.label}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close matches sheet"
            className="rounded-full border border-line bg-surface p-2 text-ink transition hover:bg-ink hover:text-canvas"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Checkout error banner if any */}
        {checkoutError && (
          <div className="mx-5 mt-3 flex items-center gap-2 rounded-xl border border-accent/30 bg-accent-soft px-3.5 py-2.5 text-xs font-medium text-accent-dark">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{checkoutError}</span>
          </div>
        )}

        {/* Matches scroll area */}
        <div className="flex-1 overflow-y-auto px-5 py-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          {loading && (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="flex animate-pulse gap-3.5 rounded-2xl border border-line bg-surface p-3"
                >
                  <div className="h-24 w-24 shrink-0 rounded-xl bg-[#EAE4DA]" />
                  <div className="flex-1 space-y-2 py-1">
                    <div className="h-3 w-24 rounded bg-[#EAE4DA]" />
                    <div className="h-4 w-44 rounded bg-[#EAE4DA]" />
                    <div className="h-3 w-32 rounded bg-[#EAE4DA]" />
                    <div className="h-8 w-full rounded-lg bg-[#EAE4DA]" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {fetchError && !loading && (
            <div className="rounded-2xl border border-accent/30 bg-accent-soft p-4 text-sm text-accent-dark">
              {fetchError}
            </div>
          )}

          {!loading && !fetchError && matches.length === 0 && (
            <div className="rounded-2xl border border-line bg-surface p-6 text-center text-sm text-muted">
              No matching listings found yet.
            </div>
          )}

          {!loading && !fetchError && matches.length > 0 && (
            <div className="space-y-3.5">
              {matches.map((match, idx) => {
                // Merge live Realtime listing state over match payload!
                const live = liveListingsById[match.id];
                const item: ListingRecord = live
                  ? { ...match, ...live, similarity: match.similarity }
                  : match;

                const isSold = item.status === "sold";
                const isReserved = item.status === "reserved";
                const isBuying = buyingListingId === item.id;
                const justSold = recentlySoldIds.has(item.id);
                const similarityPct =
                  typeof item.similarity === "number"
                    ? Math.round(Math.min(0.99, Math.max(0.1, item.similarity)) * 100)
                    : null;

                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl border bg-surface p-3.5 transition ${
                      justSold ? "animate-sold-flash border-accent" : "border-line"
                    } ${isSold ? "opacity-80" : ""}`}
                  >
                    <div className="flex gap-3.5">
                      {/* Thumbnail with SOLD overlay */}
                      <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-[#ECE7DE]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.image_url}
                          alt={item.title}
                          className={`h-full w-full object-cover ${
                            isSold ? "grayscale-[75%]" : ""
                          }`}
                        />
                        {isSold && (
                          <div className="absolute inset-0 flex items-center justify-center bg-ink/55">
                            <span className="-rotate-12 rounded border border-white/80 bg-accent px-2 py-0.5 font-mono text-[11px] font-bold tracking-widest text-white shadow">
                              SOLD
                            </span>
                          </div>
                        )}
                        {!isSold && idx === 0 && (
                          <span className="absolute left-1.5 top-1.5 rounded-full bg-ink/85 px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-white">
                            Top Match
                          </span>
                        )}
                      </div>

                      {/* Details */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted">
                              {item.brand || item.category}
                            </p>
                            <h3 className="line-clamp-2 text-[14.5px] font-semibold leading-snug text-ink">
                              {item.title}
                            </h3>
                          </div>
                          <p className="shrink-0 font-mono text-[15px] font-semibold text-ink">
                            {formatCAD(item.price_cents)}
                            <span className="ml-0.5 text-[10px] font-normal text-muted">
                              CAD
                            </span>
                          </p>
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                          <span className="rounded bg-canvas px-1.5 py-0.5 font-medium text-ink">
                            Size {item.size}
                          </span>
                          <span>·</span>
                          <span>{item.condition}</span>
                          {similarityPct !== null && (
                            <>
                              <span>·</span>
                              <span className="font-mono font-semibold text-accent">
                                {similarityPct}% match
                              </span>
                            </>
                          )}
                        </div>

                        <p className="mt-1.5 line-clamp-2 text-[12px] leading-relaxed text-muted">
                          {item.description}
                        </p>
                      </div>
                    </div>

                    {/* Action row: Buy button + Demo test card right beside it */}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line/80 pt-3">
                      {isSold ? (
                        <div className="flex w-full items-center justify-between">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1.5 font-mono text-xs font-bold tracking-wider text-white">
                            SOLD LIVE
                          </span>
                          <span className="text-[11px] text-muted">
                            Verified via Stripe webhook
                          </span>
                        </div>
                      ) : isReserved ? (
                        <div className="flex w-full items-center justify-between">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-900">
                            <Clock className="h-3.5 w-3.5" />
                            Held in checkout
                          </span>
                          <span className="text-[11px] text-muted">
                            Releases automatically if unpaid
                          </span>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => onBuy(item)}
                            disabled={buyingListingId !== null}
                            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-accent px-5 py-2 text-xs font-semibold tracking-wide text-white shadow-sm transition hover:bg-accent-dark active:scale-95 disabled:opacity-60"
                          >
                            {isBuying ? (
                              <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                <span>Reserving…</span>
                              </>
                            ) : (
                              <>
                                <ShoppingBag className="h-3.5 w-3.5" />
                                <span>Buy · {formatCAD(item.price_cents)}</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={handleCopyCard}
                            title="Copy Stripe test card number"
                            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-canvas px-2.5 py-1.5 font-mono text-[11px] text-ink transition hover:border-ink/40"
                          >
                            <span className="rounded bg-ink px-1.5 py-0.5 font-sans text-[9.5px] font-semibold uppercase tracking-wider text-canvas">
                              Demo
                            </span>
                            <span>{DEMO_CARD}</span>
                            {copied ? (
                              <Check className="h-3 w-3 text-emerald-600" />
                            ) : (
                              <Copy className="h-3 w-3 text-muted" />
                            )}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
