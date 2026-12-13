"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  Check,
  CheckCircle2,
  Loader2,
  ScanFace,
  Upload,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import {
  loadImageFromDataUrl,
  loadImageFromFile,
  scanGroupPhoto,
  type GroupPhotoScanResult,
} from "@/lib/face-recognition";
import type { EnrolledFace } from "@/lib/types";
import { Avatar, ErrorBanner } from "@/components/ui";

interface PhotoCheckInPanelProps {
  slug: string;
  eventId: string;
  eventTitle: string;
  checkedInIds: Set<string>;
  totalOrgUsers: number;
  onCheckedIn: () => Promise<void>;
}

export function PhotoCheckInPanel({
  slug,
  eventId,
  eventTitle,
  checkedInIds,
  totalOrgUsers,
  onCheckedIn,
}: PhotoCheckInPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [enrolledFaces, setEnrolledFaces] = useState<EnrolledFace[]>([]);
  const [loadingFaces, setLoadingFaces] = useState(true);
  const [cameraActive, setCameraActive] = useState(false);

  const [sourceImage, setSourceImage] = useState<HTMLImageElement | null>(null);
  const [threshold, setThreshold] = useState<number>(0.56);
  const [scanning, setScanning] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<GroupPhotoScanResult | null>(
    null
  );
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }

  useEffect(() => {
    let cancelled = false;
    api
      .getEnrolledFaces(slug)
      .then((list) => {
        if (!cancelled) setEnrolledFaces(list);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not load enrolled member faces."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingFaces(false);
      });
    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [slug]);

  // Draw annotated bounding boxes onto the canvas whenever image or scanResult changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !sourceImage || !scanResult) return;

    const maxW = 720;
    const scale =
      sourceImage.naturalWidth > maxW ? maxW / sourceImage.naturalWidth : 1;
    canvas.width = Math.round(sourceImage.naturalWidth * scale);
    canvas.height = Math.round(sourceImage.naturalHeight * scale);

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(sourceImage, 0, 0, canvas.width, canvas.height);

    for (const face of scanResult.faces) {
      const x = face.box.x * scale;
      const y = face.box.y * scale;
      const w = face.box.width * scale;
      const h = face.box.height * scale;

      const isMatched = Boolean(face.matchedUser);
      ctx.save();
      ctx.lineWidth = 2.5;
      if (isMatched) {
        ctx.strokeStyle = "#059669";
      } else {
        ctx.strokeStyle = "#d97706";
        ctx.setLineDash([6, 4]);
      }
      ctx.strokeRect(x, y, w, h);
      ctx.restore();

      const label = face.matchedUser
        ? `${face.matchedUser.firstName} (${face.confidencePct}%)`
        : "Unknown";

      ctx.font = "600 12px system-ui, -apple-system, sans-serif";
      const textWidth = ctx.measureText(label).width;
      const padX = 6;
      const pillH = 20;
      const pillY = y >= pillH + 4 ? y - pillH - 2 : y + h + 2;

      ctx.fillStyle = isMatched ? "#059669" : "#d97706";
      ctx.fillRect(x, pillY, textWidth + padX * 2, pillH);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(label, x + padX, pillY + 14);
    }
  }, [sourceImage, scanResult]);

  async function runScan(img: HTMLImageElement, nextThreshold = threshold) {
    setScanning(true);
    setError(null);
    setSourceImage(img);
    try {
      const result = await scanGroupPhoto(
        img,
        enrolledFaces,
        nextThreshold,
        (msg) => setStatusMsg(msg)
      );
      setScanResult(result);

      const preSelected = new Set<string>();
      for (const f of result.faces) {
        if (f.matchedUser && !checkedInIds.has(f.matchedUser.userId)) {
          preSelected.add(f.matchedUser.userId);
        }
      }
      setSelectedIds(preSelected);

      if (result.faces.length === 0) {
        toast.info("No faces were detected in that photo.");
      } else {
        const matchedCount = result.faces.filter((f) => f.matchedUser).length;
        toast.success(
          `Detected ${result.faces.length} face(s) — matched ${matchedCount} enrolled member(s).`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not scan photo.");
    } finally {
      setScanning(false);
      setStatusMsg(null);
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    stopCamera();
    try {
      const img = await loadImageFromFile(file);
      await runScan(img);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read photo.");
    }
  }

  async function startCamera() {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "environment",
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) videoRef.current.srcObject = stream;
      });
    } catch {
      setError(
        "Could not access camera. Use Upload Group Photo to pick a photo from your device."
      );
    }
  }

  async function snapGroupPhoto() {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
    stopCamera();
    try {
      const img = await loadImageFromDataUrl(dataUrl);
      await runScan(img);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not process photo.");
    }
  }

  function toggleSelection(userId: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  }

  async function handleConfirmCheckIn() {
    const ids = [...selectedIds];
    if (ids.length === 0) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.batchCheckInEvent(slug, eventId, ids);
      toast.success(
        `Checked in ${res.checkedIn.length} member${
          res.checkedIn.length === 1 ? "" : "s"
        } to ${eventTitle}!`
      );
      setSelectedIds(new Set());
      await onCheckedIn();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save photo check-in."
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loadingFaces) {
    return (
      <div className="py-10 flex items-center justify-center gap-2 text-xs text-ink-muted">
        <Loader2 className="w-4 h-4 animate-spin text-brand" />
        <span>Loading enrolled member faces…</span>
      </div>
    );
  }

  const matchedFaces = (scanResult?.faces ?? []).filter((f) => f.matchedUser);
  const unknownCount =
    (scanResult?.faces.length ?? 0) - matchedFaces.length;

  return (
    <div className="space-y-4">
      {error && <ErrorBanner title="Photo check-in error" message={error} />}

      {/* Enrollment Coverage Header */}
      <div className="p-3.5 rounded-card bg-page border border-line flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-control bg-brand-soft text-brand flex items-center justify-center shrink-0">
            <ScanFace className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-ink">
              {enrolledFaces.length} of {totalOrgUsers} members enrolled
            </p>
            <p className="text-[11px] text-ink-muted">
              {enrolledFaces.length === 0
                ? "Enroll member photos in the Members tab first so faces can match."
                : "Snap or upload a group photo to auto-match attendees locally."}
            </p>
          </div>
        </div>
      </div>

      {/* Camera View */}
      {cameraActive && (
        <div className="rounded-card overflow-hidden border border-line bg-hero">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-full max-h-72 object-cover"
          />
          <div className="p-3 bg-surface border-t border-line flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={stopCamera}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-control border border-line text-xs font-medium text-ink-secondary hover:bg-subtle cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Cancel
            </button>
            <button
              type="button"
              onClick={snapGroupPhoto}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-control bg-brand text-ink-inverse text-xs font-semibold hover:bg-brand-hover cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              Capture &amp; Scan Faces
            </button>
          </div>
        </div>
      )}

      {/* Upload / Camera Controls */}
      {!cameraActive && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileSelect}
            className="hidden"
          />
          <button
            type="button"
            disabled={scanning}
            onClick={() => fileInputRef.current?.click()}
            className="p-4 rounded-card border border-dashed border-line hover:border-brand hover:bg-brand-soft/40 transition flex flex-col items-center justify-center gap-1.5 text-xs font-semibold text-ink cursor-pointer disabled:opacity-50"
          >
            <Upload className="w-5 h-5 text-brand" />
            <span>Upload Group Photo</span>
            <span className="text-[11px] font-normal text-ink-muted">
              Detects multiple faces at once
            </span>
          </button>

          <button
            type="button"
            disabled={scanning}
            onClick={startCamera}
            className="p-4 rounded-card border border-dashed border-line hover:border-brand hover:bg-brand-soft/40 transition flex flex-col items-center justify-center gap-1.5 text-xs font-semibold text-ink cursor-pointer disabled:opacity-50"
          >
            <Camera className="w-5 h-5 text-brand" />
            <span>Take Live Group Photo</span>
            <span className="text-[11px] font-normal text-ink-muted">
              Use camera &amp; scan right away
            </span>
          </button>
        </div>
      )}

      {/* Scanning Status */}
      {scanning && (
        <div className="p-4 rounded-card bg-brand-soft/60 border border-brand/20 flex items-center gap-3 text-xs font-medium text-brand-ink">
          <Loader2 className="w-4 h-4 animate-spin text-brand shrink-0" />
          <span>{statusMsg || "Scanning group photo…"}</span>
        </div>
      )}

      {/* Annotated Group Photo Canvas + Match Sensitivity */}
      {scanResult && sourceImage && !scanning && (
        <div className="space-y-4">
          <div className="rounded-card border border-line overflow-hidden bg-page">
            <canvas ref={canvasRef} className="w-full h-auto block" />
            <div className="px-3.5 py-2.5 bg-surface border-t border-line flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-3">
                <span className="font-semibold text-ink inline-flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 text-brand" />
                  {scanResult.faces.length} detected
                </span>
                <span className="font-semibold text-success">
                  {matchedFaces.length} matched
                </span>
                {unknownCount > 0 && (
                  <span className="font-semibold text-warning">
                    {unknownCount} unknown
                  </span>
                )}
              </div>

              <label className="inline-flex items-center gap-2 text-ink-muted">
                <span>Match tolerance:</span>
                <input
                  type="range"
                  min={0.44}
                  max={0.66}
                  step={0.02}
                  value={threshold}
                  onChange={(e) => {
                    const next = parseFloat(e.target.value);
                    setThreshold(next);
                    runScan(sourceImage, next);
                  }}
                  className="w-20 accent-brand cursor-pointer"
                />
              </label>
            </div>
          </div>

          {/* Review & Confirm Checklist */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                Review Matched Attendees
              </h4>
              <span className="text-[11px] font-mono text-ink-muted">
                {selectedIds.size} selected to check in
              </span>
            </div>

            {matchedFaces.length === 0 ? (
              <p className="p-4 rounded-card bg-page border border-line text-xs text-ink-muted text-center">
                No enrolled members matched in this photo. Make sure attendees
                enrolled their face in the Members tab or raise match tolerance
                slightly.
              </p>
            ) : (
              <div className="divide-y divide-line-subtle border border-line rounded-card overflow-hidden">
                {matchedFaces.map((face) => {
                  const u = face.matchedUser!;
                  const alreadyIn = checkedInIds.has(u.userId);
                  const checked = selectedIds.has(u.userId);
                  return (
                    <label
                      key={u.userId}
                      className={`p-3 flex items-center justify-between gap-3 bg-surface transition ${
                        alreadyIn
                          ? "opacity-75"
                          : "hover:bg-page cursor-pointer"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          disabled={alreadyIn}
                          checked={alreadyIn || checked}
                          onChange={() => toggleSelection(u.userId)}
                          className="w-4 h-4 rounded accent-brand cursor-pointer"
                        />
                        <Avatar
                          firstName={u.firstName}
                          lastName={u.lastName}
                          avatarUrl={u.avatarUrl}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-ink truncate">
                            {u.firstName} {u.lastName}
                          </p>
                          <p className="text-[11px] text-ink-muted">
                            {face.confidencePct}% match confidence
                          </p>
                        </div>
                      </div>

                      {alreadyIn ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-success-soft text-success text-[11px] font-semibold shrink-0">
                          <CheckCircle2 className="w-3 h-3" />
                          Already in
                        </span>
                      ) : checked ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-brand-soft text-brand-ink text-[11px] font-semibold shrink-0">
                          <Check className="w-3 h-3" />
                          Will check in
                        </span>
                      ) : (
                        <span className="text-[11px] text-ink-muted shrink-0">
                          Skipped
                        </span>
                      )}
                    </label>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              disabled={selectedIds.size === 0 || submitting}
              onClick={handleConfirmCheckIn}
              className="w-full py-2.5 px-4 rounded-control bg-brand hover:bg-brand-hover text-ink-inverse text-xs font-semibold transition flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              Confirm &amp; Check In ({selectedIds.size}{" "}
              {selectedIds.size === 1 ? "member" : "members"})
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
