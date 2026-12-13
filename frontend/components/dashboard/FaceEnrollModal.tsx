"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Loader2,
  ScanFace,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import {
  extractSingleFace,
  loadImageFromDataUrl,
  loadImageFromFile,
  type ExtractedFace,
} from "@/lib/face-recognition";
import type { OrgMember } from "@/lib/types";
import { Avatar, ErrorBanner, Modal } from "@/components/ui";

interface FaceEnrollModalProps {
  slug: string;
  member: OrgMember | null;
  onClose: () => void;
  onUpdated: () => Promise<void> | void;
}

export function FaceEnrollModal({
  slug,
  member,
  onClose,
  onUpdated,
}: FaceEnrollModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [extracted, setExtracted] = useState<ExtractedFace | null>(null);

  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

  async function startCamera() {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      });
    } catch {
      setError("Could not access camera. You can upload a portrait photo instead.");
    }
  }

  async function handleSnapFromCamera() {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
    stopCamera();
    await processImage(loadImageFromDataUrl(dataUrl));
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    stopCamera();
    await processImage(loadImageFromFile(file));
  }

  async function processImage(imgPromise: Promise<HTMLImageElement>) {
    setProcessing(true);
    setError(null);
    setExtracted(null);
    try {
      const img = await imgPromise;
      const result = await extractSingleFace(img, (msg) => setStatusMsg(msg));
      setExtracted(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Face detection failed.");
    } finally {
      setProcessing(false);
      setStatusMsg(null);
    }
  }

  async function handleSave() {
    if (!member || !extracted) return;
    setSaving(true);
    setError(null);
    try {
      await api.enrollFace(slug, member.id, {
        descriptor: extracted.descriptor,
        avatarUrl: extracted.avatarUrl || undefined,
      });
      toast.success(`Face enrolled for ${member.firstName} ${member.lastName}`);
      await onUpdated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save face data.");
    } finally {
      setSaving(false);
    }
  }

  async function handleRemove() {
    if (!member) return;
    setRemoving(true);
    setError(null);
    try {
      await api.deleteFace(slug, member.id);
      toast.success(`Removed face data for ${member.firstName}`);
      await onUpdated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove face data.");
    } finally {
      setRemoving(false);
    }
  }

  return (
    <Modal
      open={Boolean(member)}
      onClose={() => {
        if (!saving && !removing) {
          stopCamera();
          onClose();
        }
      }}
      title={
        member
          ? `Face Check-In Setup — ${member.firstName} ${member.lastName}`
          : "Face Check-In Setup"
      }
      subtitle="Enroll a clear front-facing photo so group photo attendance recognizes this member."
    >
      {member && (
        <div className="space-y-4">
          {error && <ErrorBanner title="Face scan issue" message={error} />}

          {/* Current Enrollment Status */}
          <div className="p-3.5 rounded-card bg-page border border-line flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Avatar
                firstName={member.firstName}
                lastName={member.lastName}
                avatarUrl={extracted?.avatarUrl ?? member.avatarUrl}
                role={member.role}
                size="lg"
              />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink truncate">
                  {member.firstName} {member.lastName}
                </p>
                <p className="text-xs text-ink-muted">
                  {member.faceEnrolledAt
                    ? "Face enrolled and ready for group photo check-in"
                    : "Not yet enrolled for photo attendance"}
                </p>
              </div>
            </div>
            {member.faceEnrolledAt && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-success-soft text-success text-[11px] font-semibold shrink-0">
                <CheckCircle2 className="w-3 h-3" />
                Active
              </span>
            )}
          </div>

          {/* Live Camera Preview */}
          {cameraActive && (
            <div className="rounded-card overflow-hidden border border-line bg-hero relative">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full max-h-64 object-cover"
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
                  onClick={handleSnapFromCamera}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-control bg-brand text-ink-inverse text-xs font-semibold hover:bg-brand-hover cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  Capture Photo
                </button>
              </div>
            </div>
          )}

          {/* Upload / Camera Trigger Buttons */}
          {!cameraActive && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                disabled={processing}
                onClick={() => fileInputRef.current?.click()}
                className="p-4 rounded-card border border-dashed border-line hover:border-brand hover:bg-brand-soft/40 transition flex flex-col items-center justify-center gap-1.5 text-xs font-semibold text-ink cursor-pointer disabled:opacity-50"
              >
                <Upload className="w-5 h-5 text-brand" />
                <span>Upload Portrait Photo</span>
                <span className="text-[11px] font-normal text-ink-muted">
                  JPG, PNG or WebP
                </span>
              </button>

              <button
                type="button"
                disabled={processing}
                onClick={startCamera}
                className="p-4 rounded-card border border-dashed border-line hover:border-brand hover:bg-brand-soft/40 transition flex flex-col items-center justify-center gap-1.5 text-xs font-semibold text-ink cursor-pointer disabled:opacity-50"
              >
                <Camera className="w-5 h-5 text-brand" />
                <span>Take Photo with Camera</span>
                <span className="text-[11px] font-normal text-ink-muted">
                  Webcam or phone camera
                </span>
              </button>
            </div>
          )}

          {/* Processing Indicator */}
          {processing && (
            <div className="p-4 rounded-card bg-brand-soft/60 border border-brand/20 flex items-center gap-3 text-xs font-medium text-brand-ink">
              <Loader2 className="w-4 h-4 animate-spin text-brand shrink-0" />
              <span>{statusMsg || "Analyzing face locally in browser…"}</span>
            </div>
          )}

          {/* Ready to Save Preview */}
          {extracted && !processing && (
            <div className="p-4 rounded-card bg-success-soft border border-success/20 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={extracted.avatarUrl}
                  alt="Detected face crop"
                  className="w-12 h-12 rounded-full object-cover ring-2 ring-success/40"
                />
                <div>
                  <p className="text-xs font-bold text-success flex items-center gap-1">
                    <ScanFace className="w-3.5 h-3.5" />
                    Face detected ({Math.round(extracted.score * 100)}% clarity)
                  </p>
                  <p className="text-[11px] text-ink-secondary">
                    128-point mathematical vector ready to save.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Privacy & Consent Note */}
          <p className="text-[11px] text-ink-muted flex items-start gap-1.5 leading-relaxed">
            <ShieldCheck className="w-3.5 h-3.5 text-ink-muted shrink-0 mt-0.5" />
            <span>
              Runs 100% locally in your browser (no paid third-party API). Only
              an opt-in 128-number face descriptor and small thumbnail are saved,
              and can be deleted anytime.
            </span>
          </p>

          {/* Footer Actions */}
          <div className="pt-2 border-t border-line-subtle flex items-center justify-between gap-2">
            {member.faceEnrolledAt ? (
              <button
                type="button"
                disabled={removing || saving}
                onClick={handleRemove}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-control text-xs font-semibold text-danger hover:bg-danger-soft transition disabled:opacity-50 cursor-pointer"
              >
                {removing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                Remove face data
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={saving || removing}
                onClick={() => {
                  stopCamera();
                  onClose();
                }}
                className="px-3.5 py-2 rounded-control border border-line bg-surface text-xs font-semibold text-ink-secondary hover:bg-subtle transition cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                disabled={!extracted || saving || processing}
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-control bg-brand hover:bg-brand-hover text-ink-inverse text-xs font-semibold transition disabled:opacity-50 cursor-pointer"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save Face Profile
              </button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
