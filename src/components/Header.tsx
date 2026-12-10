"use client";

import React from "react";
import { Plus } from "lucide-react";

interface HeaderProps {
  activeCount: number;
  reservedCount: number;
  soldCount: number;
  realtimeConnected: boolean;
  onOpenUpload: () => void;
}

export function Header({
  activeCount,
  reservedCount,
  soldCount,
  realtimeConnected,
  onOpenUpload,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 h-14 border-b border-ink/15 bg-canvas/90 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between px-4 md:px-8">
        {/* Left: Wordmark + One-line editorial display headline */}
        <div className="flex min-w-0 items-baseline gap-3 md:gap-4">
          <h1 className="text-[12px] font-semibold uppercase tracking-[0.24em] text-ink">
            PINTHREAD
          </h1>
          <span
            aria-hidden="true"
            className="hidden h-3.5 w-px bg-ink/20 sm:inline-block"
          />
          <p className="truncate font-display text-[20px] italic leading-none text-ink md:text-[23px]">
            Tap it. Buy it.
          </p>
        </div>

        {/* Right: Minimal live telemetry + Upload CTA */}
        <div className="flex items-center gap-4 md:gap-6">
          <div className="hidden items-center gap-2 text-[10.5px] font-medium uppercase tracking-[0.18em] text-muted md:flex">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                realtimeConnected ? "bg-accent" : "bg-ink/30"
              }`}
            />
            <span>{realtimeConnected ? "LIVE" : "SYNCING"}</span>
            <span aria-hidden="true">/</span>
            <span className="font-mono text-ink">
              {activeCount} ACTIVE
              {reservedCount > 0 ? ` · ${reservedCount} RESERVED` : ""}
              {soldCount > 0 ? ` · ${soldCount} SOLD` : ""}
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex items-center gap-1.5 rounded-none border border-ink px-3.5 py-1.5 text-[11px] font-medium uppercase tracking-[0.16em] text-ink transition-colors hover:bg-ink hover:text-white md:px-4"
          >
            <Plus className="h-3 w-3 stroke-[2]" />
            <span>UPLOAD LOOK</span>
          </button>
        </div>
      </div>
    </header>
  );
}
