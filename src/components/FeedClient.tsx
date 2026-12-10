"use client";

import React, { useEffect, useMemo, useState, useCallback, useRef } from "react";
import { CheckCircle2, XCircle, X, LayoutGrid, Columns2 } from "lucide-react";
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
type DesktopViewMode = "editorial" | "grid";

export function FeedClient({ initialPosts, initialListings }: FeedClientProps) {
  const { ensureSession, ready: authReady, accessToken } = useAuth();
  const [posts, setPosts] = useState<PostWithPins[]>(() =>
    [...initialPosts].sort((a, b) => {
      if (a.is_seeded !== b.is_seeded) return a.is_seeded ? -1 : 1;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    })
  );
  const [listingsById, setListingsById] = useState<Record<string, ListingRecord>>(() => {
    const map: Record<string, ListingRecord> = {};
    for (const item of initialListings) {
      map[item.id] = item;
    }
    return map;
  });

  // Shared pgvector matches cache across desktop spreads & mobile sheet / drawer
  const [matchesByPinId, setMatchesByPinId] = useState<Record<string, ListingRecord[]>>({});
  const [loadingPinIds, setLoadingPinIds] = useState<Set<string>>(new Set());
  const requestedPinsRef = useRef<Set<string>>(new Set());

  const [filter, setFilter] = useState<FeedFilter>("all");
  const [desktopView, setDesktopView] = useState<DesktopViewMode>("editorial");
  const [drawerPin, setDrawerPin] = useState<PinRecord | null>(null);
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

  // Fetch pgvector visual matches once per pin and cache them
  const ensurePinMatches = useCallback((pinId: string) => {
    if (requestedPinsRef.current.has(pinId)) return;
    requestedPinsRef.current.add(pinId);

    setLoadingPinIds((prev) => {
      const next = new Set(prev);
      next.add(pinId);
      return next;
    });

    fetch(`/api/pins/${pinId}/matches`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Match search failed");
        setMatchesByPinId((prev) => ({
          ...prev,
          [pinId]: json.matches ?? [],
        }));
      })
      .catch(() => {
        // Allow retry if transient error occurred
        requestedPinsRef.current.delete(pinId);
      })
      .finally(() => {
        setLoadingPinIds((prev) => {
          const next = new Set(prev);
          next.delete(pinId);
          return next;
        });
      });
  }, []);

  // Check URL return params from Stripe Checkout
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get("checkout");
    if (status === "success") {
      setCheckoutBanner({
        type: "success",
        message:
          "PAYMENT CONFIRMED — The Stripe webhook is flipping your piece to SOLD live on every open screen.",
      });
      window.history.replaceState({}, "", window.location.pathname);
    } else if (status === "cancelled") {
      setCheckoutBanner({
        type: "cancelled",
        message:
          "CHECKOUT CANCELLED — Your temporary hold releases automatically when the session expires.",
      });
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  // Subscribe to Supabase Realtime updates on public.listings once auth settles
  useEffect(() => {
    if (!authReady) return;
    const supabase = getSupabaseBrowserClient();
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let activeChannel: ReturnType<typeof supabase.channel> | null = null;

    if (accessToken) {
      supabase.realtime.setAuth(accessToken);
    }

    const subscribeChannel = () => {
      if (cancelled) return;
      if (activeChannel) {
        supabase.removeChannel(activeChannel);
        activeChannel = null;
      }

      const channelName = `pinthread-listings-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const channel = supabase
        .channel(channelName)
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "listings",
          },
          (payload: { new: Record<string, unknown> }) => {
            const raw = payload.new as unknown as ListingRecord;
            if (!raw?.id) return;

            const isExpiredHold =
              raw.status === "reserved" &&
              raw.reserved_until &&
              new Date(raw.reserved_until).getTime() < Date.now();
            const updated: ListingRecord = {
              ...raw,
              status: isExpiredHold ? "active" : raw.status,
            };

            setListingsById((prev) => {
              const prior = prev[updated.id];
              const flippedToSold =
                prior?.status !== "sold" && updated.status === "sold";

              if (flippedToSold) {
                setRecentlySoldIds((s) => {
                  const next = new Set(s);
                  next.add(updated.id);
                  return next;
                });
                setLiveToast(
                  `SOLD LIVE · ${updated.title.toUpperCase()} (${formatCAD(updated.price_cents)})`
                );
                setTimeout(() => {
                  setLiveToast((current) =>
                    current?.includes(updated.title.toUpperCase()) ? null : current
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
          if (cancelled) return;
          if (status === "SUBSCRIBED") {
            setRealtimeConnected(true);
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            setRealtimeConnected(false);
            if (!retryTimer) {
              retryTimer = setTimeout(() => {
                retryTimer = null;
                subscribeChannel();
              }, 2000);
            }
          }
        });

      activeChannel = channel;
    };

    subscribeChannel();

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (activeChannel) supabase.removeChannel(activeChannel);
    };
  }, [authReady, accessToken]);

  const listingValues = useMemo(() => {
    const nowMs = Date.now();
    return Object.values(listingsById).map((l) => {
      const isExpiredHold =
        l.status === "reserved" &&
        l.reserved_until &&
        new Date(l.reserved_until).getTime() < nowMs;
      return isExpiredHold ? { ...l, status: "active" as const } : l;
    });
  }, [listingsById]);

  const activeCount = useMemo(
    () => listingValues.filter((l) => l.status === "active").length,
    [listingValues]
  );
  const reservedCount = useMemo(
    () => listingValues.filter((l) => l.status === "reserved").length,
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

  const communityCount = useMemo(
    () => posts.filter((p) => !p.is_seeded).length,
    [posts]
  );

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

  const handleOpenQuickShop = useCallback(
    (pin: PinRecord) => {
      setCheckoutError(null);
      ensurePinMatches(pin.id);
      setDrawerPin(pin);
    },
    [ensurePinMatches]
  );

  const handlePostCreated = useCallback(
    (newPost: PostWithPins) => {
      setPosts((prev) =>
        [...prev, newPost].sort((a, b) => {
          if (a.is_seeded !== b.is_seeded) return a.is_seeded ? -1 : 1;
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        })
      );
      setFilter("community");
      if (newPost.pins.length > 0) {
        const first = newPost.pins[0];
        ensurePinMatches(first.id);
        if (typeof window !== "undefined" && window.innerWidth < 768) {
          setDrawerPin(first);
        }
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [ensurePinMatches]
  );

  return (
    <div className="min-h-dvh bg-canvas">
      <Header
        activeCount={activeCount}
        reservedCount={reservedCount}
        soldCount={soldCount}
        realtimeConnected={realtimeConnected}
        onOpenUpload={() => setUploadOpen(true)}
      />

      {/* Live Realtime SOLD Toast */}
      {liveToast && (
        <div className="fixed left-1/2 top-[68px] z-40 w-[calc(100%-2rem)] max-w-[540px] -translate-x-1/2">
          <div className="flex items-center justify-between gap-3 rounded-none border border-accent bg-ink px-4 py-3 text-[11px] font-medium uppercase tracking-[0.16em] text-white">
            <span className="flex items-center gap-2.5 truncate">
              <span className="h-2 w-2 shrink-0 rounded-full bg-accent" />
              <span className="truncate font-mono">{liveToast}</span>
            </span>
            <button
              type="button"
              onClick={() => setLiveToast(null)}
              className="text-white/70 transition-colors hover:text-white"
              aria-label="Dismiss sold alert"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Checkout Return Banner */}
      {checkoutBanner && (
        <div className="border-b border-line bg-surface">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-3 md:px-8">
            <div className="flex items-center gap-2.5 text-[11px] font-medium tracking-[0.12em] text-ink">
              {checkoutBanner.type === "success" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-accent" />
              ) : (
                <XCircle className="h-4 w-4 shrink-0 text-muted" />
              )}
              <span>{checkoutBanner.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setCheckoutBanner(null)}
              aria-label="Dismiss checkout notice"
              className="text-muted transition-colors hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Editorial Lookbook Sub-Header / Filter & Desktop Layout Switcher */}
      <section className="border-b border-line bg-canvas">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 py-4 md:px-8 md:py-5">
          {/* Editorial Filter Tabs */}
          <div className="flex items-center gap-5">
            {(
              [
                { id: "all", label: `ALL LOOKS (${posts.length})` },
                { id: "curated", label: "LOOKBOOK" },
                ...(communityCount > 0
                  ? [{ id: "community", label: `AI PINNED (${communityCount})` }]
                  : []),
              ] as Array<{ id: FeedFilter; label: string }>
            ).map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`border-b pb-1 text-[11px] font-medium uppercase tracking-[0.18em] transition-colors ${
                    active
                      ? "border-ink text-ink"
                      : "border-transparent text-muted hover:text-ink"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Right side: Mobile live status + counts & Desktop Editorial/Grid toggle */}
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-muted md:hidden">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  realtimeConnected ? "bg-accent" : "bg-ink/30"
                }`}
              />
              <span>{realtimeConnected ? "LIVE" : "SYNCING"}</span>
              <span aria-hidden="true">/</span>
              <span className="text-ink">
                {activeCount} ACTIVE
                {reservedCount > 0 ? ` · ${reservedCount} RESERVED` : ""}
                {soldCount > 0 ? ` · ${soldCount} SOLD` : ""}
              </span>
            </span>

            <div className="hidden items-center gap-1 border border-line bg-surface p-0.5 md:flex">
              <button
                type="button"
                onClick={() => setDesktopView("editorial")}
                className={`inline-flex items-center gap-1.5 rounded-none px-3 py-1.5 text-[10px] font-medium uppercase tracking-[0.16em] transition-colors ${
                  desktopView === "editorial"
                    ? "bg-ink text-white"
                    : "text-muted hover:text-ink"
                }`}
              >
                <Columns2 className="h-3 w-3" />
                <span>EDITORIAL</span>
              </button>
              <button
                type="button"
                onClick={() => setDesktopView("grid")}
                className={`inline-flex items-center gap-1.5 rounded-none px-3 py-1.5 text-[10px] font-medium uppercase tracking-[0.16em] transition-colors ${
                  desktopView === "grid"
                    ? "bg-ink text-white"
                    : "text-muted hover:text-ink"
                }`}
              >
                <LayoutGrid className="h-3 w-3" />
                <span>INDEX GRID</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Main Dynamic Lookbook Container (Full-bleed mobile, 1440px editorial desktop) */}
      <main className="mx-auto max-w-[1440px] md:px-8">
        {filteredPosts.length === 0 ? (
          <div className="mx-4 my-12 border border-line bg-surface p-12 text-center md:mx-0">
            <p className="font-display text-3xl text-ink">No looks published yet.</p>
            <p className="mt-2 text-xs uppercase tracking-[0.16em] text-muted">
              Upload an outfit photo and Gemini 3.8 Flash will drop shoppable hotspots.
            </p>
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="mt-6 rounded-none bg-ink px-6 py-3 text-xs font-medium uppercase tracking-[0.18em] text-white transition-colors hover:bg-accent"
            >
              + UPLOAD LOOK
            </button>
          </div>
        ) : desktopView === "grid" ? (
          <div className="grid grid-cols-1 gap-6 px-4 py-8 md:grid-cols-2 md:px-0 lg:grid-cols-3">
            {filteredPosts.map((post, idx) => (
              <PostCard
                key={post.id}
                post={post}
                lookNumber={idx + 1}
                layoutMode="grid"
                liveListingsById={listingsById}
                matchesByPinId={matchesByPinId}
                loadingPinIds={loadingPinIds}
                recentlySoldIds={recentlySoldIds}
                buyingListingId={buyingListingId}
                checkoutError={checkoutError}
                activeDrawerPinId={drawerPin?.id ?? null}
                onEnsurePinMatches={ensurePinMatches}
                onOpenQuickShop={handleOpenQuickShop}
                onBuy={handleBuy}
              />
            ))}
          </div>
        ) : (
          <div>
            {filteredPosts.map((post, idx) => (
              <PostCard
                key={post.id}
                post={post}
                lookNumber={idx + 1}
                layoutMode="editorial"
                liveListingsById={listingsById}
                matchesByPinId={matchesByPinId}
                loadingPinIds={loadingPinIds}
                recentlySoldIds={recentlySoldIds}
                buyingListingId={buyingListingId}
                checkoutError={checkoutError}
                activeDrawerPinId={drawerPin?.id ?? null}
                onEnsurePinMatches={ensurePinMatches}
                onOpenQuickShop={handleOpenQuickShop}
                onBuy={handleBuy}
              />
            ))}
          </div>
        )}
      </main>

      <Footer
        totalListings={listingValues.length}
        activeCount={activeCount}
        reservedCount={reservedCount}
        soldCount={soldCount}
      />

      {/* Responsive Quick-Shop Overlay: 55% Bottom Sheet on Mobile, Right Slide-Over Drawer on Desktop */}
      <MatchSheet
        pin={drawerPin}
        matches={drawerPin ? matchesByPinId[drawerPin.id] ?? [] : []}
        loading={drawerPin ? loadingPinIds.has(drawerPin.id) : false}
        liveListingsById={listingsById}
        recentlySoldIds={recentlySoldIds}
        buyingListingId={buyingListingId}
        checkoutError={checkoutError}
        onClose={() => {
          setDrawerPin(null);
          setCheckoutError(null);
        }}
        onBuy={handleBuy}
      />

      {/* Editorial AI Upload Modal */}
      <UploadSheet
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        getToken={ensureSession}
        onPostCreated={handlePostCreated}
      />
    </div>
  );
}
