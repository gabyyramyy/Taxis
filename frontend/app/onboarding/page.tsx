"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Church,
  Loader2,
  LogOut,
  PlusCircle,
  Ticket,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { RoleBadge, slugify } from "@/components/ui";
import { api } from "@/lib/api";
import type { InvitePreview, OrgType } from "@/lib/types";

const ORG_TYPES: OrgType[] = ["CHURCH", "NGO", "MINISTRY", "OTHER"];
const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export default function OnboardingPage() {
  const router = useRouter();
  const { ready, user, memberships, logout, refreshMe, setActiveSlug } =
    useAuth();

  const [mode, setMode] = useState<"create" | "join">("create");

  // Create org form
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [type, setType] = useState<OrgType>("CHURCH");
  const [description, setDescription] = useState("");
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Join with invite form
  const [inviteCode, setInviteCode] = useState("");
  const [invitePreview, setInvitePreview] = useState<InvitePreview | null>(
    null
  );
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [joinSubmitting, setJoinSubmitting] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  useEffect(() => {
    if (ready && !user) {
      router.replace("/login");
    }
  }, [ready, user, router]);

  function handleNameChange(value: string) {
    setName(value);
    if (!slugTouched) {
      setSlug(slugify(value));
    }
  }

  async function handleCreateOrg(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);

    const normalizedSlug = slug.trim().toLowerCase();
    if (normalizedSlug.length < 3 || normalizedSlug.length > 50) {
      setCreateError("Slug must be between 3 and 50 characters.");
      return;
    }
    if (!SLUG_REGEX.test(normalizedSlug)) {
      setCreateError(
        "Slug must contain only lowercase letters, numbers, and single hyphens."
      );
      return;
    }

    setCreateSubmitting(true);
    try {
      const res = await api.createOrganization({
        name: name.trim(),
        slug: normalizedSlug,
        type,
        description: description.trim() || undefined,
      });
      await refreshMe(res.organization.slug);
      setActiveSlug(res.organization.slug);
      router.replace("/");
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : "Failed to create organization."
      );
    } finally {
      setCreateSubmitting(false);
    }
  }

  async function handleLookupInvite(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const trimmed = inviteCode.trim();
    if (!trimmed) return;

    setPreviewLoading(true);
    setPreviewError(null);
    setJoinError(null);
    try {
      const preview = await api.previewInvite(trimmed);
      setInvitePreview(preview);
    } catch (err) {
      setInvitePreview(null);
      setPreviewError(
        err instanceof Error ? err.message : "Invite code not found or expired."
      );
    } finally {
      setPreviewLoading(false);
    }
  }

  async function handleAcceptInvite() {
    const trimmed = inviteCode.trim();
    if (!trimmed) return;

    setJoinSubmitting(true);
    setJoinError(null);
    try {
      const res = await api.acceptInvite(trimmed);
      await refreshMe(res.organization.slug);
      setActiveSlug(res.organization.slug);
      router.replace("/");
    } catch (err) {
      setJoinError(
        err instanceof Error ? err.message : "Failed to join organization."
      );
    } finally {
      setJoinSubmitting(false);
    }
  }

  if (!ready || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-page">
        <Loader2 className="w-6 h-6 animate-spin text-brand" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-page flex flex-col">
      {/* Top Bar */}
      <header className="bg-surface border-b border-line">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-card bg-brand text-ink-inverse flex items-center justify-center">
              <Church className="w-5 h-5" />
            </div>
            <div>
              <span className="text-base font-bold text-ink">Taxis</span>
              <span className="ml-2 text-xs text-ink-muted">
                Workspace Setup
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {memberships.length > 0 && (
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand hover:text-brand-ink transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to dashboard
              </Link>
            )}
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-control border border-line text-xs font-semibold text-ink-secondary hover:bg-subtle transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-10">
        <div className="mb-8">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
            Welcome, {user.firstName}
          </h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            Create a new church or ministry workspace, or join an existing one
            using an invite code.
          </p>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="grid grid-cols-2 gap-3 mb-6">
          <button
            type="button"
            onClick={() => setMode("create")}
            className={`p-4 rounded-card border text-left transition cursor-pointer ${
              mode === "create"
                ? "bg-brand-soft border-brand text-brand-ink"
                : "bg-surface border-line text-ink-secondary hover:bg-subtle"
            }`}
          >
            <div className="flex items-center gap-2 font-bold text-sm">
              <PlusCircle className="w-4 h-4" />
              Create Organization
            </div>
            <p className="mt-1 text-xs text-ink-muted">
              Start a new workspace as Pastor
            </p>
          </button>

          <button
            type="button"
            onClick={() => setMode("join")}
            className={`p-4 rounded-card border text-left transition cursor-pointer ${
              mode === "join"
                ? "bg-brand-soft border-brand text-brand-ink"
                : "bg-surface border-line text-ink-secondary hover:bg-subtle"
            }`}
          >
            <div className="flex items-center gap-2 font-bold text-sm">
              <Ticket className="w-4 h-4" />
              Join with Invite Code
            </div>
            <p className="mt-1 text-xs text-ink-muted">
              Enter a code shared by your church
            </p>
          </button>
        </div>

        {/* Create Organization Card */}
        {mode === "create" && (
          <div className="bg-surface rounded-panel border border-line p-6 sm:p-8 shadow-card">
            <h2 className="text-lg font-bold text-ink">
              Create a new organization
            </h2>
            <p className="mt-1 text-xs text-ink-muted">
              You will be assigned the PASTOR role and can invite staff and
              members right away.
            </p>

            {createError && (
              <div
                role="alert"
                className="mt-4 rounded-card bg-danger-soft border border-danger/20 px-4 py-3 text-sm text-danger flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{createError}</span>
              </div>
            )}

            <form onSubmit={handleCreateOrg} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="org-name"
                  className="block text-xs font-semibold text-ink-secondary mb-1.5"
                >
                  Organization name
                </label>
                <input
                  id="org-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="St. Mary Orthodox Church"
                  className="w-full px-3 py-2.5 bg-page border border-line rounded-control text-sm text-ink placeholder:text-ink-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="org-slug"
                    className="block text-xs font-semibold text-ink-secondary mb-1.5"
                  >
                    Workspace slug
                  </label>
                  <input
                    id="org-slug"
                    type="text"
                    required
                    value={slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setSlug(e.target.value.toLowerCase());
                    }}
                    placeholder="st-mary-church"
                    pattern="^[a-z0-9]+(?:-[a-z0-9]+)*$"
                    className="w-full px-3 py-2.5 bg-page border border-line rounded-control text-sm font-mono text-ink placeholder:text-ink-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                  <p className="mt-1 text-[11px] text-ink-muted">
                    Lowercase letters, digits, hyphens (3–50 chars)
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="org-type"
                    className="block text-xs font-semibold text-ink-secondary mb-1.5"
                  >
                    Organization type
                  </label>
                  <select
                    id="org-type"
                    value={type}
                    onChange={(e) => setType(e.target.value as OrgType)}
                    className="w-full px-3 py-2.5 bg-page border border-line rounded-control text-sm text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
                  >
                    {ORG_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="org-desc"
                  className="block text-xs font-semibold text-ink-secondary mb-1.5"
                >
                  Description{" "}
                  <span className="font-normal text-ink-muted">(optional)</span>
                </label>
                <textarea
                  id="org-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Briefly describe your community or mission..."
                  className="w-full px-3 py-2.5 bg-page border border-line rounded-control text-sm text-ink placeholder:text-ink-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
                />
              </div>

              <button
                type="submit"
                disabled={createSubmitting}
                className="w-full py-2.5 px-4 rounded-control bg-brand text-ink-inverse font-semibold text-sm hover:opacity-95 transition flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {createSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Creating workspace...
                  </>
                ) : (
                  <>
                    Create organization
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          </div>
        )}

        {/* Join with Invite Code Card */}
        {mode === "join" && (
          <div className="bg-surface rounded-panel border border-line p-6 sm:p-8 shadow-card">
            <h2 className="text-lg font-bold text-ink">
              Join an organization with an invite code
            </h2>
            <p className="mt-1 text-xs text-ink-muted">
              Enter the code from your pastor or operations team (demo code:{" "}
              <code className="font-mono text-ink-secondary bg-subtle px-1.5 py-0.5 rounded-control">
                STMARK26
              </code>
              ).
            </p>

            <form onSubmit={handleLookupInvite} className="mt-5 flex gap-2">
              <input
                type="text"
                required
                value={inviteCode}
                onChange={(e) => {
                  setInviteCode(e.target.value);
                  setInvitePreview(null);
                  setPreviewError(null);
                  setJoinError(null);
                }}
                placeholder="Enter invite code (e.g. STMARK26)"
                className="flex-1 px-3 py-2.5 bg-page border border-line rounded-control text-sm font-mono text-ink placeholder:text-ink-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
              />
              <button
                type="submit"
                disabled={previewLoading || !inviteCode.trim()}
                className="px-4 py-2.5 rounded-control bg-subtle border border-line text-sm font-semibold text-ink hover:bg-brand-soft hover:text-brand-ink transition disabled:opacity-50 cursor-pointer"
              >
                {previewLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  "Preview"
                )}
              </button>
            </form>

            {previewError && (
              <div
                role="alert"
                className="mt-4 rounded-card bg-danger-soft border border-danger/20 px-4 py-3 text-sm text-danger flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{previewError}</span>
              </div>
            )}

            {joinError && (
              <div
                role="alert"
                className="mt-4 rounded-card bg-danger-soft border border-danger/20 px-4 py-3 text-sm text-danger flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{joinError}</span>
              </div>
            )}

            {invitePreview && (
              <div className="mt-5 p-5 rounded-card bg-page border border-line space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-card bg-brand-soft text-brand flex items-center justify-center shrink-0">
                      <Building2 className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-ink">
                          {invitePreview.organization.name}
                        </h3>
                        <CheckCircle2 className="w-4 h-4 text-success" />
                      </div>
                      <p className="text-xs text-ink-muted mt-0.5">
                        {invitePreview.organization.type} ·{" "}
                        <span className="font-mono">
                          /{invitePreview.organization.slug}
                        </span>
                      </p>
                    </div>
                  </div>
                  <RoleBadge role={invitePreview.role} />
                </div>

                <button
                  type="button"
                  onClick={handleAcceptInvite}
                  disabled={joinSubmitting}
                  className="w-full py-2.5 px-4 rounded-control bg-brand text-ink-inverse font-semibold text-sm hover:opacity-95 transition flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  {joinSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Joining workspace...
                    </>
                  ) : (
                    <>
                      Join {invitePreview.organization.name}
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
