"use client";

import React, { useEffect, useMemo, useState, useCallback } from "react";
import { CheckCircle2, XCircle, Sparkles, Zap, X } from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/AuthProvider";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { PostCard } from "@/components/PostCard";
import { MatchSheet } from "@/components/MatchSheet";
import { UploadSheet } from "@/components/UploadSheet";
import {
  formatCAD,
  type ListingRecord,
  type PinRecord,
  type PostWithPins,
} from "@/types/pinthread";

interface FeedClientProps {
  initialPosts: PostWithPins[];
  initialListings: ListingRecord[];
}

type FeedFilter = "all" | "curated" | "community";

export function FeedClient({ initialPosts, initialListings }: FeedClientProps) {
  const { ensureSession } = useAuth();
  const [posts, setPosts] = useState<PostWithPins[]>(initialPosts);
  const [listingsById, setListingsById] = useState<Record<string, ListingRecord>>(() => {
    const map: Record<string, ListingRecord> = {};
    for (const item of initialListings) {
      map[item.id] = item;
    }
    return map;
  });

  const [filter, setFilter] = useState<FeedFilter>("all");
  const [selectedPin, setSelectedPin] = useState<PinRecord | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [buyingListingId, setBuyingListingId] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [recentlySoldIds, setRecentlySoldIds] = useState<Set<string>>(new Set());
  const [liveToast, setLiveToast] = useState<string | null>(null);
  const [checkoutBanner, setCheckoutBanner] = useState<{
    type: "success" | "cancelled";
    message: string;
  } | null>(null);

  // Check URL return params from Stripe Checkout (?checkout=success or cancelled)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get("checkout");
    if (status === "success") {
      setCheckoutBanner({
        type: "success",
        message:
          "Payment succeeded! The Stripe webhook is flipping your piece to SOLD live across every screen.",
      });
      window.history.replaceState({}, "", window.location.pathname);
    } else if (status === "cancelled") {
      setCheckoutBanner({
        type: "cancelled",
        message:
          "Checkout cancelled. Your temporary hold releases automatically when the session expires.",
      });
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  // Subscribe to Supabase Realtime updates on public.listings
  useEffect(() => {
    const supabase = getSupabaseBrowserClient();

    const channel = supabase
      .channel("pinthread-listings-live")
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "listings",
        },
        (payload: { new: Record<string, unknown>; old?: Record<string, unknown> }) => {
          const updated = payload.new as unknown as ListingRecord;
          if (!updated?.id) return;

          setListingsById((prev) => {
            const prior = prev[updated.id];
            const flippedToSold = prior?.status !== "sold" && updated.status === "sold";

            if (flippedToSold) {
              setRecentlySoldIds((s) => {
                const next = new Set(s);
                next.add(updated.id);
                return next;
              });
              setLiveToast(
                `SOLD LIVE · ${updated.title} (${formatCAD(updated.price_cents)} CAD)`
              );
              setTimeout(() => {
                setLiveToast((current) =>
                  current?.includes(updated.title) ? null : current
                );
              }, 5500);
            }

            return {
              ...prev,
              [updated.id]: {
                ...(prior ?? {}),
                ...updated,
              },
            };
          });
        }
      )
      .subscribe((status: string) => {
        setRealtimeConnected(status === "SUBSCRIBED");
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const listingValues = useMemo(() => Object.values(listingsById), [listingsById]);
  const activeCount = useMemo(
    () => listingValues.filter((l) => l.status === "active").length,
    [listingValues]
  );
  const soldCount = useMemo(
    () => listingValues.filter((l) => l.status === "sold").length,
    [listingValues]
  );

  const filteredPosts = useMemo(() => {
    if (filter === "curated") return posts.filter((p) => p.is_seeded);
    if (filter === "community") return posts.filter((p) => !p.is_seeded);
    return posts;
  }, [posts, filter]);

  const handleBuy = useCallback(
    async (listing: ListingRecord) => {
      setCheckoutError(null);
      setBuyingListingId(listing.id);

      try {
        const token = await ensureSession();
        if (!token) {
          throw new Error("Could not create an anonymous session. Please refresh.");
        }

        const res = await fetch("/api/checkout", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ listingId: listing.id }),
        });

        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.error || "Could not start checkout");
        }

        if (json.checkoutUrl) {
          window.location.href = json.checkoutUrl;
        } else {
          throw new Error("Stripe Checkout URL missing");
        }
      } catch (err) {
        setCheckoutError(err instanceof Error ? err.message : "Checkout failed");
        setBuyingListingId(null);
      }
    },
    [ensureSession]
  );

  const handlePostCreated = useCallback((newPost: PostWithPins) => {
    setPosts((prev) => [newPost, ...prev]);
    setFilter("all");
    if (newPost.pins.length > 0) {
      setSelectedPin(newPost.pins[0]);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const communityCount = useMemo(
    () => posts.filter((p) => !p.is_seeded).length,
    [posts]
  );

  return (
    <div className="min-h-dvh bg-canvas pb-16">
      <Header
        activeCount={activeCount}
        soldCount={soldCount}
        realtimeConnected={realtimeConnected}
        onOpenUpload={() => setUploadOpen(true)}
      />

      {/* Live SOLD Realtime Toast */}
      {liveToast && (
        <div className="fixed left-1/2 top-[70px] z-40 w-[calc(100%-2rem)] max-w-[480px] -translate-x-1/2">
          <div className="flex items-center justify-between gap-2 rounded-full bg-ink px-4 py-2.5 text-xs font-semibold text-white shadow-xl">
            <span className="flex items-center gap-2 truncate">
              <Zap className="h-3.5 w-3.5 shrink-0 text-accent" />
              <span className="truncate">{liveToast}</span>
            </span>
            <button
              type="button"
              onClick={() => setLiveToast(null)}
              className="text-white/70 hover:text-white"
              aria-label="Dismiss toast"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-[520px]">
        {/* Checkout return banner */}
        {checkoutBanner && (
          <div className="px-4 pt-3">
            <div
              className={`flex items-start justify-between gap-2.5 rounded-2xl border px-4 py-3 text-xs font-medium ${
                checkoutBanner.type === "success"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-950"
                  : "border-line bg-surface text-ink"
              }`}
            >
              <div className="flex items-start gap-2">
                {checkoutBanner.type === "success" ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
                )}
                <span>{checkoutBanner.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutBanner(null)}
                aria-label="Dismiss banner"
                className="opacity-60 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Filter bar */}
        <div className="flex items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: "all", label: `All Looks (${posts.length})` },
                { id: "curated", label: "Lookbook" },
                ...(communityCount > 0
                  ? [{ id: "community", label: `AI Pinned (${communityCount})` }]
                  : []),
              ] as Array<{ id: FeedFilter; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  filter === tab.id
                    ? "bg-ink text-canvas"
                    : "border border-line bg-surface text-muted hover:text-ink"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <span className="hidden items-center gap-1 text-[11px] text-muted sm:inline-flex">
            <Sparkles className="h-3 w-3 text-accent" />
            CAD · Demo checkout
          </span>
        </div>

        {/* Feed */}
        {filteredPosts.length === 0 ? (
          <div className="mx-4 mt-6 rounded-2xl border border-line bg-surface p-8 text-center">
            <p className="font-display text-2xl text-ink">No looks here yet.</p>
            <p className="mt-1 text-xs text-muted">
              Upload an outfit photo and Gemini will drop shoppable pins automatically.
            </p>
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="mt-4 rounded-full bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent-dark"
            >
              Pin a Look
            </button>
          </div>
        ) : (
          <div>
            {filteredPosts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                selectedPinId={selectedPin?.id ?? null}
                onSelectPin={(pin) => {
                  setCheckoutError(null);
                  setSelectedPin(pin);
                }}
              />
            ))}
          </div>
        )}
      </main>

      <Footer
        totalListings={listingValues.length}
        activeCount={activeCount}
        soldCount={soldCount}
      />

      {/* Bottom Sheet: Visual Matches & Checkout */}
      <MatchSheet
        pin={selectedPin}
        liveListingsById={listingsById}
        recentlySoldIds={recentlySoldIds}
        buyingListingId={buyingListingId}
        checkoutError={checkoutError}
        onClose={() => {
          setSelectedPin(null);
          setCheckoutError(null);
        }}
        onBuy={handleBuy}
      />

      {/* Bottom Sheet: AI Photo Upload */}
      <UploadSheet
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        getToken={ensureSession}
        onPostCreated={handlePostCreated}
      />
    </div>
  );
}
