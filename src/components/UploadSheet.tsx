"use client";

import React, { useRef, useState } from "react";
import { X, Upload, Loader2, AlertCircle, Camera } from "lucide-react";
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

      setStage("Gemini 3.8 Flash detecting garments & embedding 768d vectors…");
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
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/25 backdrop-blur-[2px] md:items-center md:p-6"
      onClick={resetAndClose}
      role="dialog"
      aria-modal="true"
      aria-label="Upload look"
    >
      <div
        className="animate-sheet-up flex max-h-[90dvh] w-full max-w-[540px] flex-col rounded-none border-t border-ink bg-canvas md:border"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-line px-6 py-5">
          <div>
            <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-accent">
              GEMINI 3.8 FLASH · EMBEDDING 2 (768D)
            </p>
            <h2 className="mt-1 font-display text-[30px] leading-none text-ink">
              Upload Editorial Look
            </h2>
          </div>

          <button
            type="button"
            onClick={resetAndClose}
            disabled={submitting}
            aria-label="Close upload modal"
            className="rounded-none border border-line bg-surface p-2 text-ink transition-colors hover:border-ink hover:bg-ink hover:text-white disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex-1 space-y-5 overflow-y-auto px-6 py-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))]"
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
              <div className="relative overflow-hidden border border-line bg-[#F0EEE9]">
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
                    className="absolute bottom-3 right-3 rounded-none border border-ink bg-surface px-3 py-1.5 text-[10px] font-medium uppercase tracking-[0.18em] text-ink transition-colors hover:bg-ink hover:text-white"
                  >
                    REPLACE PHOTO
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full flex-col items-center justify-center rounded-none border border-dashed border-ink/35 bg-surface px-6 py-12 text-center transition-colors hover:border-ink"
              >
                <Camera className="h-5 w-5 stroke-[1.5] text-accent" />
                <p className="mt-3 text-[11px] font-medium uppercase tracking-[0.18em] text-ink">
                  SELECT AN OUTFIT PHOTO
                </p>
                <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-muted">
                  AI detects wearable pieces, places precision hotspot pins, and indexes 768-dim vectors automatically.
                </p>
                <p className="mt-2 font-mono text-[10px] uppercase tracking-wider text-muted">
                  JPEG · PNG · WEBP — MAX 8 MB
                </p>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-[10px] font-medium uppercase tracking-[0.18em] text-muted">
                HANDLE (OPTIONAL)
              </label>
              <input
                type="text"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                placeholder="@yourhandle"
                maxLength={28}
                disabled={submitting}
                className="w-full rounded-none border border-line bg-surface px-3 py-2.5 text-sm text-ink placeholder:text-muted/50 focus:border-ink focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[10px] font-medium uppercase tracking-[0.18em] text-muted">
                EDITORIAL NOTE (OPTIONAL)
              </label>
              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Autumn tailoring study"
                maxLength={140}
                disabled={submitting}
                className="w-full rounded-none border border-line bg-surface px-3 py-2.5 text-sm text-ink placeholder:text-muted/50 focus:border-ink focus:outline-none"
              />
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2.5 rounded-none border border-accent bg-accent-soft px-3.5 py-3 text-xs text-accent">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {submitting && stage && (
            <div className="flex items-center gap-2.5 rounded-none border border-ink bg-surface px-3.5 py-3 text-xs text-ink">
              <Loader2 className="h-4 w-4 animate-spin text-accent" />
              <span>{stage}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={!file || submitting}
            className="flex w-full items-center justify-center gap-2 rounded-none bg-ink px-5 py-3.5 text-xs font-medium uppercase tracking-[0.18em] text-white transition-colors hover:bg-accent disabled:opacity-40"
          >
            {submitting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>DETECTING GARMENTS…</span>
              </>
            ) : (
              <>
                <Upload className="h-3.5 w-3.5" />
                <span>DETECT &amp; DROP HOTSPOT PINS</span>
              </>
            )}
          </button>

          <p className="text-center text-[10px] uppercase tracking-[0.16em] text-muted">
            Anonymous session active · Protected by hourly &amp; global daily rate limits
          </p>
        </form>
      </div>
    </div>
  );
}
