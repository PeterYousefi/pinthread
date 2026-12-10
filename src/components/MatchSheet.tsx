"use client";

import React, { useEffect, useMemo } from "react";
import { X, AlertCircle } from "lucide-react";
import { MatchCard } from "@/components/MatchCard";
import type { ListingRecord, PinRecord } from "@/types/pinthread";

interface MatchSheetProps {
  pin: PinRecord | null;
  matches: ListingRecord[];
  loading: boolean;
  liveListingsById: Record<string, ListingRecord>;
  recentlySoldIds: Set<string>;
  buyingListingId: string | null;
  checkoutError: string | null;
  onClose: () => void;
  onBuy: (listing: ListingRecord) => void;
}

export function MatchSheet({
  pin,
  matches,
  loading,
  liveListingsById,
  recentlySoldIds,
  buyingListingId,
  checkoutError,
  onClose,
  onBuy,
}: MatchSheetProps) {
  useEffect(() => {
    if (!pin) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pin, onClose]);

  const mergedMatches = useMemo(() => {
    return matches.map((match) => {
      const live = liveListingsById[match.id];
      return live ? { ...match, ...live, similarity: match.similarity } : match;
    });
  }, [matches, liveListingsById]);

  if (!pin) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/25 backdrop-blur-[2px] md:items-stretch md:justify-end"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Shop ${pin.label}`}
    >
      {/*
        MOBILE (< 768px): Bottom 55% slide-up sheet (`h-[55dvh]`, `rounded-none`, 1px top border) so outfit photo stays visible above
        DESKTOP (>= 768px): Sleek right-hand slide-over Quick-Shop Drawer (`w-full max-w-[480px] h-dvh`, `rounded-none`, 1px left border)
      */}
      <div
        className="animate-sheet-up md:animate-drawer-in flex h-[55dvh] w-full flex-col rounded-none border-t border-ink bg-canvas md:h-dvh md:max-w-[480px] md:border-l md:border-t-0"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sheet / Drawer Header */}
        <div className="flex items-start justify-between border-b border-line bg-surface px-5 py-4">
          <div className="min-w-0 pr-3">
            <div className="flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.18em]">
              <span className="text-accent">{pin.category}</span>
              <span aria-hidden="true" className="text-ink/25">/</span>
              <span className="text-muted">PGVECTOR 768D MATCH</span>
            </div>
            <h2 className="mt-1 truncate font-display text-[26px] leading-none text-ink">
              {pin.label}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick-shop drawer"
            className="shrink-0 rounded-none border border-line bg-canvas p-2 text-ink transition-colors hover:border-ink hover:bg-ink hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Checkout error banner */}
        {checkoutError && (
          <div className="mx-5 mt-3 flex items-center gap-2 rounded-none border border-accent bg-accent-soft px-3.5 py-2.5 text-xs text-accent">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{checkoutError}</span>
          </div>
        )}

        {/* Matches Scroll Area */}
        <div
          key={pin.id}
          className="flex-1 overflow-y-auto px-4 py-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] md:px-5"
        >
          {loading && mergedMatches.length === 0 && (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="flex animate-pulse gap-3.5 border border-line bg-surface p-3.5"
                >
                  <div className="h-24 w-20 shrink-0 bg-[#ECEAE4]" />
                  <div className="flex-1 space-y-2 py-1">
                    <div className="h-2.5 w-20 bg-[#ECEAE4]" />
                    <div className="h-4 w-40 bg-[#ECEAE4]" />
                    <div className="h-3 w-28 bg-[#ECEAE4]" />
                    <div className="h-8 w-full bg-[#ECEAE4]" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {!loading && mergedMatches.length === 0 && (
            <div className="border border-line bg-surface p-8 text-center text-xs uppercase tracking-[0.16em] text-muted">
              No matching pieces found yet.
            </div>
          )}

          {mergedMatches.length > 0 && (
            <div className="space-y-3.5">
              {mergedMatches.map((item, idx) => (
                <MatchCard
                  key={item.id}
                  item={item}
                  index={idx}
                  compact
                  justSold={recentlySoldIds.has(item.id)}
                  isBuying={buyingListingId === item.id}
                  anyBuying={buyingListingId !== null}
                  onBuy={onBuy}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
