"use client";

import React, { useState } from "react";
import { Sparkles, Eye, EyeOff } from "lucide-react";
import type { PinRecord, PostWithPins } from "@/types/pinthread";

interface PostCardProps {
  post: PostWithPins;
  selectedPinId: string | null;
  onSelectPin: (pin: PinRecord, post: PostWithPins) => void;
}

export function PostCard({ post, selectedPinId, onSelectPin }: PostCardProps) {
  const [showLabels, setShowLabels] = useState(false);

  const activePinInPost = post.pins.find((p) => p.id === selectedPinId) ?? null;

  return (
    <article className="border-b border-line bg-surface sm:my-5 sm:overflow-hidden sm:rounded-2xl sm:border sm:shadow-[0_1px_2px_rgba(17,17,16,0.04)]">
      {/* Top editorial attribution bar */}
      <div className="flex items-center justify-between px-4 py-2.5">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-ink text-[11px] font-semibold uppercase text-canvas">
            {post.creator_handle.replace(/^@/, "").slice(0, 2)}
          </div>
          <div className="leading-tight">
            <p className="text-[13px] font-semibold text-ink">{post.creator_handle}</p>
            <p className="text-[11px] text-muted">
              {post.is_seeded ? "Curated Lookbook" : "AI Auto-Pinned"}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowLabels((v) => !v)}
          className="inline-flex items-center gap-1 rounded-full border border-line bg-canvas px-2.5 py-1 text-[11px] font-medium text-ink transition hover:border-ink/40"
          aria-pressed={showLabels}
        >
          {showLabels ? (
            <>
              <EyeOff className="h-3 w-3 text-muted" />
              <span>Hide tags</span>
            </>
          ) : (
            <>
              <Eye className="h-3 w-3 text-accent" />
              <span>{post.pins.length} pins</span>
            </>
          )}
        </button>
      </div>

      {/* Edge-to-edge outfit photo with pulsing pins */}
      <div
        className="relative w-full select-none overflow-hidden bg-[#ECE7DE]"
        style={{ aspectRatio: `${post.aspect_ratio || 0.75}` }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={post.image_url}
          alt={post.caption || "Shoppable outfit look"}
          className="h-full w-full object-cover"
          loading="lazy"
        />

        {/* Subtle editorial gradient at bottom so tap hint stays legible */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/45 via-black/10 to-transparent" />

        {/* Selected garment bbox highlight */}
        {activePinInPost?.bbox && (
          <div
            className="pointer-events-none absolute rounded-lg border-2 border-accent bg-accent/10 transition-all duration-200"
            style={{
              left: `${activePinInPost.bbox.x1 * 100}%`,
              top: `${activePinInPost.bbox.y1 * 100}%`,
              width: `${(activePinInPost.bbox.x2 - activePinInPost.bbox.x1) * 100}%`,
              height: `${(activePinInPost.bbox.y2 - activePinInPost.bbox.y1) * 100}%`,
            }}
          />
        )}

        {/* Interactive Pulsing Pins */}
        {post.pins.map((pin) => {
          const isSelected = pin.id === selectedPinId;
          const alignRight = pin.x > 0.62;
          return (
            <button
              key={pin.id}
              type="button"
              onClick={() => onSelectPin(pin, post)}
              style={{
                left: `${pin.x * 100}%`,
                top: `${pin.y * 100}%`,
              }}
              aria-label={`Shop ${pin.label}`}
              className="group absolute -translate-x-1/2 -translate-y-1/2 p-3 focus:outline-none"
            >
              {/* Pulsing halo */}
              <span
                className={`pin-halo pointer-events-none absolute left-1/2 top-1/2 h-8 w-8 rounded-full ${
                  isSelected ? "bg-accent/65" : "bg-white/75"
                }`}
              />

              {/* Pin core */}
              <span
                className={`relative flex h-6 w-6 items-center justify-center rounded-full border-2 shadow-[0_2px_10px_rgba(0,0,0,0.35)] transition-transform duration-150 group-hover:scale-115 group-active:scale-95 ${
                  isSelected
                    ? "scale-115 border-white bg-accent"
                    : "border-white bg-ink/85 group-hover:bg-accent"
                }`}
              >
                <span className="h-2 w-2 rounded-full bg-white" />
              </span>

              {/* Floating label tag */}
              <span
                className={`pointer-events-none absolute top-1/2 -translate-y-1/2 whitespace-nowrap rounded-full bg-ink/90 px-2.5 py-1 text-[11px] font-medium tracking-tight text-white shadow-md backdrop-blur-sm transition-opacity duration-150 ${
                  alignRight ? "right-[calc(100%-4px)]" : "left-[calc(100%-4px)]"
                } ${
                  showLabels || isSelected
                    ? "opacity-100"
                    : "opacity-0 group-hover:opacity-100"
                }`}
              >
                {pin.label}
              </span>
            </button>
          );
        })}

        {/* Bottom-left tap prompt */}
        <div className="pointer-events-none absolute bottom-3 left-3.5 flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white/95 backdrop-blur-sm">
          <Sparkles className="h-3 w-3 text-[#FF8A6E]" />
          <span>Tap any pin to shop matches</span>
        </div>
      </div>

      {/* Caption & quick pin pills */}
      <div className="px-4 py-3">
        <p className="text-[14px] leading-snug text-ink">{post.caption}</p>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {post.pins.map((pin) => {
            const isSelected = pin.id === selectedPinId;
            return (
              <button
                key={pin.id}
                type="button"
                onClick={() => onSelectPin(pin, post)}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-medium transition ${
                  isSelected
                    ? "bg-accent text-white"
                    : "border border-line bg-canvas text-ink hover:border-accent/60 hover:text-accent"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isSelected ? "bg-white" : "bg-accent"
                  }`}
                />
                {pin.label}
              </button>
            );
          })}
        </div>
      </div>
    </article>
  );
}
