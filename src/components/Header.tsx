"use client";

import React from "react";
import { Plus, Radio } from "lucide-react";

interface HeaderProps {
  activeCount: number;
  soldCount: number;
  realtimeConnected: boolean;
  onOpenUpload: () => void;
}

export function Header({
  activeCount,
  soldCount,
  realtimeConnected,
  onOpenUpload,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-canvas/92 backdrop-blur-md">
      <div className="mx-auto flex max-w-[520px] items-center justify-between px-4 py-3">
        <div className="min-w-0">
          <div className="flex items-baseline gap-2.5">
            <h1 className="font-display text-[28px] leading-none tracking-[-0.02em] text-ink">
              Pinthread
            </h1>
            <span className="font-display text-[17px] italic leading-none text-accent">
              Tap it. Buy it.
            </span>
          </div>
          <div className="mt-1 flex items-center gap-2 text-[11px] font-medium tracking-wide text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  realtimeConnected ? "bg-emerald-600" : "bg-amber-500"
                }`}
              />
              <Radio className="h-3 w-3 opacity-70" />
              {realtimeConnected ? "Live" : "Connecting"}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[11px]">
              {activeCount} active
              {soldCount > 0 ? ` / ${soldCount} sold` : ""}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenUpload}
          className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3.5 py-2 text-xs font-semibold tracking-wide text-canvas transition active:scale-95 hover:bg-accent"
        >
          <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
          <span>Pin a Look</span>
        </button>
      </div>
    </header>
  );
}
