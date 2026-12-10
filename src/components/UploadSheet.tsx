"use client";

import React, { useRef, useState } from "react";
import { X, Upload, Sparkles, Loader2, AlertCircle, Camera } from "lucide-react";
import type { PostWithPins } from "@/types/pinthread";

interface UploadSheetProps {
  open: boolean;
  onClose: () => void;
  getToken: () => Promise<string | null>;
  onPostCreated: (post: PostWithPins) => void;
}

export function UploadSheet({
  open,
  onClose,
  getToken,
  onPostCreated,
}: UploadSheetProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [handle, setHandle] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [stage, setStage] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleFilePick = (picked: File | null) => {
    setError(null);
    if (!picked) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(picked.type)) {
      setError("Please choose a JPEG, PNG, or WebP outfit photo.");
      return;
    }
    if (picked.size > 8 * 1024 * 1024) {
      setError("Photo must be under 8 MB.");
      return;
    }
    setFile(picked);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(picked));
  };

  const resetAndClose = () => {
    if (submitting) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl(null);
    setCaption("");
    setHandle("");
    setError(null);
    setStage("");
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || submitting) return;

    setSubmitting(true);
    setError(null);
    setStage("Verifying anonymous session…");

    try {
      const token = await getToken();
      if (!token) {
        throw new Error("Could not initialize your session. Please refresh and try again.");
      }

      setStage("Gemini 3.8 Flash detecting garments & embedding pins…");
      const formData = new FormData();
      formData.append("file", file);
      if (caption.trim()) formData.append("caption", caption.trim());
      if (handle.trim()) formData.append("handle", handle.trim());

      const res = await fetch("/api/posts/analyze", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Upload failed");
      }

      onPostCreated(json.post);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setFile(null);
      setPreviewUrl(null);
      setCaption("");
      setHandle("");
      setStage("");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed pinning photo");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px]"
      onClick={resetAndClose}
      role="dialog"
      aria-modal="true"
      aria-label="Pin a look"
    >
      <div
        className="animate-sheet-up flex max-h-[88dvh] w-full max-w-[540px] flex-col rounded-t-[26px] bg-canvas shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center pt-3 pb-1">
          <div className="h-1 w-10 rounded-full bg-ink/20" />
        </div>

        <div className="flex items-start justify-between border-b border-line px-5 pb-3.5 pt-1">
          <div>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-accent">
              <Sparkles className="h-3 w-3" />
              Gemini 3.8 Flash + Embedding 2
            </span>
            <h2 className="mt-0.5 font-display text-[26px] leading-tight text-ink">
              Pin your outfit photo
            </h2>
          </div>

          <button
            type="button"
            onClick={resetAndClose}
            disabled={submitting}
            aria-label="Close upload sheet"
            className="rounded-full border border-line bg-surface p-2 text-ink transition hover:bg-ink hover:text-canvas disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex-1 space-y-4 overflow-y-auto px-5 py-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]"
        >
          {/* Photo Picker */}
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => handleFilePick(e.target.files?.[0] ?? null)}
              className="hidden"
            />
            {previewUrl ? (
              <div className="relative overflow-hidden rounded-2xl border border-line bg-[#ECE7DE]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewUrl}
                  alt="Selected outfit preview"
                  className="max-h-72 w-full object-cover"
                />
                {!submitting && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="absolute bottom-3 right-3 rounded-full bg-ink/85 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-sm hover:bg-accent"
                  >
                    Change photo
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-line bg-surface px-6 py-10 text-center transition hover:border-accent"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-accent-soft text-accent">
                  <Camera className="h-5 w-5" />
                </div>
                <p className="mt-3 text-sm font-semibold text-ink">
                  Tap to choose an outfit photo
                </p>
                <p className="mt-1 text-xs text-muted">
                  AI detects each garment and drops shoppable pins automatically (JPEG, PNG, WebP · max 8 MB)
                </p>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">
                Handle (optional)
              </label>
              <input
                type="text"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                placeholder="@yourhandle"
                maxLength={28}
                disabled={submitting}
                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/60 focus:border-accent focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">
                Caption (optional)
              </label>
              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Sunday thrift fit"
                maxLength={140}
                disabled={submitting}
                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/60 focus:border-accent focus:outline-none"
              />
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-accent/30 bg-accent-soft px-3.5 py-2.5 text-xs font-medium text-accent-dark">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {submitting && stage && (
            <div className="flex items-center gap-2.5 rounded-xl border border-line bg-surface px-3.5 py-3 text-xs font-medium text-ink">
              <Loader2 className="h-4 w-4 animate-spin text-accent" />
              <span>{stage}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={!file || submitting}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-accent px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-accent-dark active:scale-[0.99] disabled:opacity-45"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Pinning garments…</span>
              </>
            ) : (
              <>
                <Upload className="h-4 w-4" />
                <span>Detect &amp; Drop Pins</span>
              </>
            )}
          </button>

          <p className="text-center text-[11px] text-muted">
            No sign-up needed · Protected by anonymous session &amp; rate limits
          </p>
        </form>
      </div>
    </div>
  );
}
