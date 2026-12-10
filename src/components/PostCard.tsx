"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, AlertCircle } from "lucide-react";
import { MatchCard } from "@/components/MatchCard";
import type { ListingRecord, PinRecord, PostWithPins } from "@/types/pinthread";

interface PostCardProps {
  post: PostWithPins;
  lookNumber: number;
  layoutMode: "editorial" | "grid";
  liveListingsById: Record<string, ListingRecord>;
  matchesByPinId: Record<string, ListingRecord[]>;
  loadingPinIds: Set<string>;
  recentlySoldIds: Set<string>;
  buyingListingId: string | null;
  checkoutError: string | null;
  activeDrawerPinId: string | null;
  onEnsurePinMatches: (pinId: string) => void;
  onOpenQuickShop: (pin: PinRecord, post: PostWithPins) => void;
  onBuy: (listing: ListingRecord) => void;
}

function formatIndex(i: number): string {
  return String(i + 1).padStart(2, "0");
}

export function PostCard({
  post,
  lookNumber,
  layoutMode,
  liveListingsById,
  matchesByPinId,
  loadingPinIds,
  recentlySoldIds,
  buyingListingId,
  checkoutError,
  activeDrawerPinId,
  onEnsurePinMatches,
  onOpenQuickShop,
  onBuy,
}: PostCardProps) {
  // Desktop editorial spread defaults to the first pin on load so right column is never empty
  const [selectedPinId, setSelectedPinId] = useState<string | null>(
    post.pins[0]?.id ?? null
  );
  const [panelHighlight, setPanelHighlight] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const activePin = useMemo(() => {
    return (
      post.pins.find((p) => p.id === selectedPinId) ??
      post.pins[0] ??
      null
    );
  }, [post.pins, selectedPinId]);

  const activePinIndex = useMemo(() => {
    if (!activePin) return 0;
    return Math.max(0, post.pins.findIndex((p) => p.id === activePin.id));
  }, [post.pins, activePin]);

  // Preload pgvector matches for the active pin in editorial mode so desktop spreads populate live on load
  useEffect(() => {
    if (layoutMode === "editorial" && activePin?.id) {
      onEnsurePinMatches(activePin.id);
    }
  }, [layoutMode, activePin?.id, onEnsurePinMatches]);

  // Collision-aware pin positioning so hotspots and floating tooltips stay crisp
  const layoutPins = useMemo(() => {
    const pts = post.pins.map((pin, idx) => ({
      pin,
      idx,
      dx: pin.x,
      dy: pin.y,
      alignRight: pin.x > 0.58,
    }));

    for (let iter = 0; iter < 4; iter++) {
      for (let i = 0; i < pts.length; i++) {
        for (let j = i + 1; j < pts.length; j++) {
          const rx = pts[j].dx - pts[i].dx;
          const ry = pts[j].dy - pts[i].dy;
          const dist = Math.hypot(rx, ry);
          const minDist = 0.095;
          if (dist < minDist) {
            const angle =
              dist > 0.001 ? Math.atan2(ry, rx) : i % 2 === 0 ? 0.65 : -0.65;
            const push = (minDist - dist) / 2;
            pts[i].dx = Math.max(0.08, Math.min(0.92, pts[i].dx - Math.cos(angle) * push));
            pts[i].dy = Math.max(0.08, Math.min(0.92, pts[i].dy - Math.sin(angle) * push));
            pts[j].dx = Math.max(0.08, Math.min(0.92, pts[j].dx + Math.cos(angle) * push));
            pts[j].dy = Math.max(0.08, Math.min(0.92, pts[j].dy + Math.sin(angle) * push));
          }
        }
      }
    }

    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        if (
          Math.abs(pts[i].dy - pts[j].dy) < 0.085 &&
          pts[i].alignRight === pts[j].alignRight
        ) {
          if (pts[i].dx <= pts[j].dx) {
            pts[i].alignRight = true;
            pts[j].alignRight = false;
          } else {
            pts[j].alignRight = true;
            pts[i].alignRight = false;
          }
        }
      }
    }

    return pts;
  }, [post.pins]);

  const handlePinInteract = (pin: PinRecord) => {
    setSelectedPinId(pin.id);
    onEnsurePinMatches(pin.id);

    const isMobileViewport =
      typeof window !== "undefined" && window.innerWidth < 768;

    if (isMobileViewport || layoutMode === "grid") {
      onOpenQuickShop(pin, post);
      return;
    }

    // Desktop editorial split-screen: highlight & focus right-hand merchandising panel
    setPanelHighlight(true);
    setTimeout(() => setPanelHighlight(false), 650);
    if (panelRef.current) {
      const rect = panelRef.current.getBoundingClientRect();
      if (rect.top < 64 || rect.top > window.innerHeight * 0.45) {
        panelRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    }
  };

  // Merge live Realtime listing updates into cached pgvector matches
  const activeMatches = useMemo(() => {
    if (!activePin) return [];
    const raw = matchesByPinId[activePin.id] ?? [];
    return raw.map((match) => {
      const live = liveListingsById[match.id];
      return live ? { ...match, ...live, similarity: match.similarity } : match;
    });
  }, [activePin, matchesByPinId, liveListingsById]);

  const isLoadingActive = activePin ? loadingPinIds.has(activePin.id) : false;
  const lookLabel = `LOOK ${formatIndex(lookNumber - 1)}`;

  // Reusable Hotspot Photo Stage (used in both Editorial Spread and Index Grid)
  const photoStage = (
    <div className="group/photo relative aspect-[4/5] w-full select-none overflow-hidden bg-[#ECEAE4]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={post.image_url}
        alt={post.caption || "Shoppable editorial look"}
        className="h-full w-full object-cover transition-transform duration-700 ease-out md:group-hover/photo:scale-[1.02]"
        loading={lookNumber <= 2 ? "eager" : "lazy"}
      />

      {/* Subtle architectural bbox highlight for active pin on desktop */}
      {activePin?.bbox && layoutMode === "editorial" && (
        <div
          className="pointer-events-none absolute hidden border border-white/85 bg-white/[0.04] transition-all duration-300 md:block"
          style={{
            left: `${activePin.bbox.x1 * 100}%`,
            top: `${activePin.bbox.y1 * 100}%`,
            width: `${(activePin.bbox.x2 - activePin.bbox.x1) * 100}%`,
            height: `${(activePin.bbox.y2 - activePin.bbox.y1) * 100}%`,
          }}
        />
      )}

      {/* Precision Stiletto 14px Hotspot Pins */}
      {layoutPins.map(({ pin, idx, dx, dy, alignRight }) => {
        const isPinActive =
          layoutMode === "grid"
            ? activeDrawerPinId === pin.id
            : activePin?.id === pin.id;
        const hasAnyActive =
          layoutMode === "grid"
            ? Boolean(activeDrawerPinId)
            : Boolean(activePin);

        return (
          <button
            key={pin.id}
            type="button"
            onClick={() => handlePinInteract(pin)}
            style={{
              left: `${dx * 100}%`,
              top: `${dy * 100}%`,
            }}
            aria-label={`Shop ${pin.label}`}
            className={`group/pin absolute -translate-x-1/2 -translate-y-1/2 p-4 transition-opacity duration-300 focus:outline-none ${
              hasAnyActive && !isPinActive
                ? "opacity-60 hover:opacity-100"
                : "opacity-100"
            }`}
          >
            {/* Refined concentric radar pulse (2.4s cubic-bezier) */}
            <span
              className={`stiletto-radar pointer-events-none absolute left-1/2 top-1/2 h-[14px] w-[14px] rounded-full ${
                isPinActive ? "bg-ink/55" : "bg-accent/70"
              }`}
            />

            {/* Precision 14px white-bordered hotspot circle */}
            <span
              className={`relative block h-[14px] w-[14px] rounded-full border-2 border-white transition-all duration-200 group-hover/pin:scale-125 group-hover/pin:bg-ink ${
                isPinActive ? "scale-125 bg-ink" : "bg-accent"
              }`}
            />

            {/* Floating desktop editorial tooltip */}
            <span
              className={`pointer-events-none absolute top-1/2 hidden -translate-y-1/2 whitespace-nowrap rounded-none border border-ink bg-ink px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.16em] text-white transition-all duration-200 md:inline-flex md:items-center md:gap-1.5 ${
                alignRight
                  ? "right-[calc(100%-2px)]"
                  : "left-[calc(100%-2px)]"
              } ${
                isPinActive
                  ? "opacity-100"
                  : "opacity-0 group-hover/pin:opacity-100"
              }`}
            >
              <span className="font-mono text-white/65">{formatIndex(idx)}</span>
              <span>/</span>
              <span>{pin.label}</span>
              <span aria-hidden="true">→</span>
            </span>
          </button>
        );
      })}

      {/* Minimal corner editorial index tag */}
      <div className="pointer-events-none absolute bottom-3 left-3 rounded-none bg-ink/80 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.18em] text-white backdrop-blur-xs">
        {lookLabel} · {post.pins.length}{" "}
        {post.pins.length === 1 ? "HOTSPOT" : "HOTSPOTS"}
      </div>
    </div>
  );

  // COMPACT INDEX GRID VIEW (Desktop grid option where tapping any pin opens right-hand slide-over Quick-Shop Drawer)
  if (layoutMode === "grid") {
    return (
      <article className="flex flex-col border border-line bg-surface">
        {photoStage}
        <div className="flex flex-1 flex-col justify-between p-4">
          <div>
            <div className="flex items-center justify-between text-[10px] font-medium uppercase tracking-[0.18em] text-muted">
              <span>{post.creator_handle}</span>
              <span>{post.is_seeded ? "LOOKBOOK" : "AI PINNED"}</span>
            </div>
            <p className="mt-2 font-display text-[21px] leading-snug text-ink">
              {post.caption}
            </p>
          </div>

          <div className="mt-4 flex flex-wrap gap-1.5 border-t border-line pt-3">
            {post.pins.map((pin, idx) => (
              <button
                key={pin.id}
                type="button"
                onClick={() => onOpenQuickShop(pin, post)}
                className="rounded-none border border-line bg-canvas px-2 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-ink transition-colors hover:border-ink hover:bg-ink hover:text-white"
              >
                <span className="mr-1 font-mono text-accent">{formatIndex(idx)}</span>
                {pin.label}
              </button>
            ))}
          </div>
        </div>
      </article>
    );
  }

  // DEFAULT DYNAMIC LAYOUT:
  // - Mobile (< 768px): Full-bleed edge-to-edge photo + bottom pin bar -> taps open 55% slide-up sheet
  // - Desktop (>= 768px): Asymmetric 12-col Editorial Spread (7-col photo + 5-col sticky Shop the Look panel)
  return (
    <article className="border-b border-line pb-8 pt-6 md:grid md:grid-cols-12 md:gap-10 md:py-12 lg:gap-14">
      {/* Mobile-only look header above full-bleed photo */}
      <div className="flex items-baseline justify-between px-4 pb-3 md:hidden">
        <div className="flex items-baseline gap-2.5">
          <span className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-accent">
            {lookLabel}
          </span>
          <span className="text-[11px] font-medium uppercase tracking-[0.16em] text-ink">
            {post.creator_handle}
          </span>
        </div>
        <span className="text-[10px] uppercase tracking-[0.16em] text-muted">
          {post.is_seeded ? "ARCHIVE" : "AI PINNED"}
        </span>
      </div>

      {/* LEFT / MAIN COLUMN (7 cols desktop, edge-to-edge w-full mobile) */}
      <div className="w-full md:col-span-7">
        {photoStage}

        {/* Mobile-only caption + crisp tap chips below full-bleed photo */}
        <div className="px-4 pt-4 md:hidden">
          <p className="font-display text-[24px] leading-[1.2] text-ink">
            {post.caption}
          </p>
          <p className="mt-2 text-[10px] font-medium uppercase tracking-[0.18em] text-muted">
            TAP A HOTSPOT TO SHOP MATCHES
          </p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {post.pins.map((pin, idx) => (
              <button
                key={pin.id}
                type="button"
                onClick={() => handlePinInteract(pin)}
                className="inline-flex items-center gap-1.5 rounded-none border border-line bg-surface px-2.5 py-1.5 text-[10.5px] font-medium uppercase tracking-[0.14em] text-ink transition-colors active:border-ink active:bg-ink active:text-white"
              >
                <span className="font-mono text-accent">{formatIndex(idx)}</span>
                <span>{pin.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* RIGHT COLUMN (Desktop >= 768px ONLY): Sticky "Shop the Look" Merchandising Panel */}
      <div
        ref={panelRef}
        className={`hidden md:col-span-5 md:block md:sticky md:top-20 md:self-start transition-colors duration-300 ${
          panelHighlight ? "ring-1 ring-ink ring-offset-4 ring-offset-canvas" : ""
        }`}
      >
        {/* Editorial look title block */}
        <div className="border-b border-line pb-5">
          <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-[0.18em]">
            <span className="text-accent">
              {lookLabel} · COMPLETE THE LOOK
            </span>
            <span className="text-muted">{post.creator_handle}</span>
          </div>

          <h2 className="mt-2.5 font-display text-[30px] leading-[1.12] text-ink lg:text-[34px]">
            {post.caption}
          </h2>

          {/* Numbered hotspot pin switcher */}
          <div className="mt-5 flex flex-wrap gap-1.5">
            {post.pins.map((pin, idx) => {
              const isSelected = activePin?.id === pin.id;
              return (
                <button
                  key={pin.id}
                  type="button"
                  onClick={() => handlePinInteract(pin)}
                  className={`inline-flex items-center gap-1.5 rounded-none border px-2.5 py-1.5 text-[10.5px] font-medium uppercase tracking-[0.15em] transition-colors ${
                    isSelected
                      ? "border-ink bg-ink text-white"
                      : "border-line bg-surface text-ink hover:border-ink"
                  }`}
                >
                  <span
                    className={`font-mono ${
                      isSelected ? "text-white/75" : "text-accent"
                    }`}
                  >
                    {formatIndex(idx)}
                  </span>
                  <span>{pin.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Pin Merchandising Header */}
        {activePin && (
          <div className="flex items-center justify-between py-4">
            <div>
              <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-muted">
                HOTSPOT {formatIndex(activePinIndex)} · Similar pieces
              </p>
              <h3 className="mt-0.5 font-display text-[22px] leading-tight text-ink">
                {activePin.label}
              </h3>
            </div>

            <button
              type="button"
              onClick={() => onOpenQuickShop(activePin, post)}
              className="inline-flex items-center gap-1 text-[10.5px] font-medium uppercase tracking-[0.16em] text-ink underline-offset-4 transition-colors hover:text-accent hover:underline"
            >
              <span>ALL MATCHES</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        )}

        {/* Checkout error banner if triggered from this spread */}
        {checkoutError && (
          <div className="mb-3 flex items-center gap-2 rounded-none border border-accent bg-accent-soft px-3 py-2.5 text-xs text-accent">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{checkoutError}</span>
          </div>
        )}

        {/* Live pgvector matched listing cards (keyed by activePin.id so staggered fade-up replays smoothly) */}
        <div key={activePin?.id ?? "none"} className="space-y-3.5">
          {isLoadingActive && activeMatches.length === 0 && (
            <div className="space-y-3.5">
              {[0, 1].map((n) => (
                <div
                  key={n}
                  className="flex animate-pulse gap-4 border border-line bg-surface p-4"
                >
                  <div className="h-28 w-24 shrink-0 bg-[#ECEAE4]" />
                  <div className="flex-1 space-y-2.5 py-1">
                    <div className="h-2.5 w-20 bg-[#ECEAE4]" />
                    <div className="h-4 w-44 bg-[#ECEAE4]" />
                    <div className="h-3 w-28 bg-[#ECEAE4]" />
                    <div className="h-8 w-full bg-[#ECEAE4]" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {!isLoadingActive && activeMatches.length === 0 && (
            <div className="border border-line bg-surface p-6 text-center text-xs uppercase tracking-[0.16em] text-muted">
              Select a hotspot pin to view matches
            </div>
          )}

          {activeMatches.slice(0, 3).map((item, idx) => (
            <MatchCard
              key={item.id}
              item={item}
              index={idx}
              justSold={recentlySoldIds.has(item.id)}
              isBuying={buyingListingId === item.id}
              anyBuying={buyingListingId !== null}
              onBuy={onBuy}
            />
          ))}

          {activePin && activeMatches.length > 3 && (
            <button
              type="button"
              onClick={() => onOpenQuickShop(activePin, post)}
              className="flex w-full items-center justify-between rounded-none border border-ink bg-surface px-4 py-3 text-[11px] font-medium uppercase tracking-[0.18em] text-ink transition-colors hover:bg-ink hover:text-white"
            >
              <span>VIEW ALL {activeMatches.length} VISUAL MATCHES</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
