"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Plus,
  Ticket,
  Trash2,
} from "lucide-react";
import { api } from "@/lib/api";
import type {
  OrgInvite,
  OrgRole,
  OrgType,
  OrganizationDetail,
} from "@/lib/types";
import {
  EmptyState,
  ErrorBanner,
  RoleBadge,
  formatDate,
} from "@/components/ui";

const ORG_TYPES: OrgType[] = ["CHURCH", "NGO", "MINISTRY", "OTHER"];
const ALL_ROLES: OrgRole[] = ["MEMBER", "LEADER", "OPERATIONS", "PASTOR"];

interface SettingsTabProps {
  slug: string;
  myRole: OrgRole;
  refreshKey: number;
  onOrgUpdated: () => Promise<void>;
}

export function SettingsTab({
  slug,
  myRole,
  refreshKey,
  onOrgUpdated,
}: SettingsTabProps) {
  const isPastor = myRole === "PASTOR";
  const inviteRoles: OrgRole[] = isPastor ? ALL_ROLES : ["MEMBER"];

  const [org, setOrg] = useState<OrganizationDetail | null>(null);
  const [invites, setInvites] = useState<OrgInvite[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Org profile form
  const [name, setName] = useState("");
  const [type, setType] = useState<OrgType>("CHURCH");
  const [description, setDescription] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSaved, setProfileSaved] = useState(false);

  // Invite creation form
  const [inviteRole, setInviteRole] = useState<OrgRole>("MEMBER");
  const [expiresInDays, setExpiresInDays] = useState("");
  const [maxUses, setMaxUses] = useState("");
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [deletingInviteId, setDeletingInviteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [orgData, invitesData] = await Promise.all([
        api.getOrg(slug),
        api.getInvites(slug),
      ]);
      setOrg(orgData);
      setName(orgData.name);
      setType(orgData.type);
      setDescription(orgData.description ?? "");
      setInvites(invitesData);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load organization settings."
      );
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      try {
        const [orgData, invitesData] = await Promise.all([
          api.getOrg(slug),
          api.getInvites(slug),
        ]);
        if (cancelled) return;
        setOrg(orgData);
        setName(orgData.name);
        setType(orgData.type);
        setDescription(orgData.description ?? "");
        setInvites(invitesData);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load organization settings."
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    run();
    return () => {
      cancelled = true;
    };
  }, [slug, refreshKey]);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setProfileSaving(true);
    setProfileError(null);
    setProfileSaved(false);
    try {
      const updated = await api.updateOrg(slug, {
        name: name.trim(),
        type,
        description: description.trim() || null,
      });
      setOrg(updated);
      setProfileSaved(true);
      await onOrgUpdated();
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : "Failed to update organization."
      );
    } finally {
      setProfileSaving(false);
    }
  }

  async function handleCreateInvite(e: React.FormEvent) {
    e.preventDefault();
    setCreatingInvite(true);
    setInviteError(null);
    try {
      const payload: {
        role?: OrgRole;
        expiresInDays?: number;
        maxUses?: number;
      } = { role: isPastor ? inviteRole : "MEMBER" };

      if (expiresInDays.trim()) {
        const parsed = Number(expiresInDays);
        if (!Number.isInteger(parsed) || parsed <= 0) {
          setInviteError("Expires in days must be a positive whole number.");
          setCreatingInvite(false);
          return;
        }
        payload.expiresInDays = parsed;
      }
      if (maxUses.trim()) {
        const parsed = Number(maxUses);
        if (!Number.isInteger(parsed) || parsed <= 0) {
          setInviteError("Max uses must be a positive whole number.");
          setCreatingInvite(false);
          return;
        }
        payload.maxUses = parsed;
      }

      const created = await api.createInvite(slug, payload);
      setInvites((prev) => [created, ...prev]);
      setExpiresInDays("");
      setMaxUses("");
      setInviteRole("MEMBER");
    } catch (err) {
      setInviteError(
        err instanceof Error ? err.message : "Failed to create invite."
      );
    } finally {
      setCreatingInvite(false);
    }
  }

  async function handleDeleteInvite(inviteId: string) {
    setDeletingInviteId(inviteId);
    setInviteError(null);
    try {
      await api.deleteInvite(slug, inviteId);
      setInvites((prev) => prev.filter((item) => item.id !== inviteId));
    } catch (err) {
      setInviteError(
        err instanceof Error ? err.message : "Failed to revoke invite."
      );
    } finally {
      setDeletingInviteId(null);
    }
  }

  async function handleCopyLink(invite: OrgInvite) {
    const link = `${window.location.origin}/register?invite=${encodeURIComponent(
      invite.code
    )}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopiedId(invite.id);
      setTimeout(() => {
        setCopiedId((current) => (current === invite.id ? null : current));
      }, 2000);
    } catch {
      // Fallback if clipboard is unavailable
      window.prompt("Copy this invite link:", link);
    }
  }

  if (loading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="h-80 rounded-card bg-surface border border-line animate-pulse" />
        <div className="h-80 rounded-card bg-surface border border-line animate-pulse" />
      </div>
    );
  }

  if (error || !org) {
    return (
      <ErrorBanner
        title="Could not load settings"
        message={error ?? "Organization details unavailable."}
        onRetry={loadData}
      />
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
      {/* Organization Profile */}
      <section className="lg:col-span-2 bg-surface rounded-card border border-line p-6 shadow-card space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-control bg-brand-soft text-brand flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-ink">
              Organization Profile
            </h2>
            <p className="text-xs text-ink-muted font-mono">/{org.slug}</p>
          </div>
        </div>

        {profileError && (
          <ErrorBanner title="Save failed" message={profileError} />
        )}

        {profileSaved && (
          <div className="rounded-card bg-success-soft border border-success/20 px-3.5 py-2.5 text-xs font-semibold text-success flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            Organization profile updated.
          </div>
        )}

        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div>
            <label
              htmlFor="set-name"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              Organization name
            </label>
            <input
              id="set-name"
              type="text"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setProfileSaved(false);
              }}
              className="w-full px-3 py-2 bg-page border border-line rounded-control text-sm text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </div>

          <div>
            <label
              htmlFor="set-type"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              Organization type
            </label>
            <select
              id="set-type"
              value={type}
              onChange={(e) => {
                setType(e.target.value as OrgType);
                setProfileSaved(false);
              }}
              className="w-full px-3 py-2 bg-page border border-line rounded-control text-sm text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
            >
              {ORG_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="set-desc"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              Description
            </label>
            <textarea
              id="set-desc"
              rows={4}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                setProfileSaved(false);
              }}
              placeholder="Describe your parish or ministry..."
              className="w-full px-3 py-2 bg-page border border-line rounded-control text-sm text-ink placeholder:text-ink-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </div>

          <button
            type="submit"
            disabled={profileSaving}
            className="w-full py-2.5 px-4 rounded-control bg-brand text-ink-inverse text-xs font-semibold hover:opacity-95 transition flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            {profileSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Save Profile
          </button>
        </form>
      </section>

      {/* Invites Management */}
      <section className="lg:col-span-3 bg-surface rounded-card border border-line p-6 shadow-card space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-control bg-brand-soft text-brand flex items-center justify-center shrink-0">
            <Ticket className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-ink">
              Organization Invites
            </h2>
            <p className="text-xs text-ink-muted">
              Generate invite codes and share registration links
              {!isPastor ? " (Operations may create MEMBER invites)" : ""}
            </p>
          </div>
        </div>

        {inviteError && (
          <ErrorBanner title="Invite error" message={inviteError} />
        )}

        {/* Create Invite Form */}
        <form
          onSubmit={handleCreateInvite}
          className="p-4 rounded-card bg-page border border-line grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
        >
          <div>
            <label
              htmlFor="inv-role"
              className="block text-[11px] font-semibold text-ink-secondary mb-1"
            >
              Role granted
            </label>
            <select
              id="inv-role"
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as OrgRole)}
              className="w-full px-2.5 py-2 bg-surface border border-line rounded-control text-xs font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-brand"
            >
              {inviteRoles.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="inv-days"
              className="block text-[11px] font-semibold text-ink-secondary mb-1"
            >
              Expires (days)
            </label>
            <input
              id="inv-days"
              type="number"
              min={1}
              placeholder="Never"
              value={expiresInDays}
              onChange={(e) => setExpiresInDays(e.target.value)}
              className="w-full px-2.5 py-2 bg-surface border border-line rounded-control text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </div>

          <div>
            <label
              htmlFor="inv-max"
              className="block text-[11px] font-semibold text-ink-secondary mb-1"
            >
              Max uses
            </label>
            <input
              id="inv-max"
              type="number"
              min={1}
              placeholder="Unlimited"
              value={maxUses}
              onChange={(e) => setMaxUses(e.target.value)}
              className="w-full px-2.5 py-2 bg-surface border border-line rounded-control text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </div>

          <button
            type="submit"
            disabled={creatingInvite}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-control bg-brand text-ink-inverse text-xs font-semibold hover:opacity-95 transition disabled:opacity-50 cursor-pointer"
          >
            {creatingInvite ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Plus className="w-3.5 h-3.5" />
            )}
            Create Invite
          </button>
        </form>

        {/* Active Invites List */}
        {invites.length === 0 ? (
          <EmptyState
            icon={<Ticket className="w-5 h-5" />}
            title="No active invites"
            description="Create an invite code above to onboard members or staff."
          />
        ) : (
          <div className="divide-y divide-line-subtle border border-line rounded-card overflow-hidden">
            {invites.map((inv) => {
              const copied = copiedId === inv.id;
              const deleting = deletingInviteId === inv.id;

              return (
                <div
                  key={inv.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <code className="text-sm font-mono font-bold text-ink bg-subtle px-2 py-0.5 rounded-control">
                        {inv.code}
                      </code>
                      <RoleBadge role={inv.role} />
                    </div>
                    <p className="text-xs text-ink-muted">
                      Used {inv.uses}
                      {inv.maxUses !== null ? ` / ${inv.maxUses}` : ""} times ·{" "}
                      {inv.expiresAt
                        ? `Expires ${formatDate(inv.expiresAt)}`
                        : "Never expires"}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopyLink(inv)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-control text-xs font-semibold border transition cursor-pointer ${
                        copied
                          ? "bg-success-soft text-success border-success/20"
                          : "bg-page text-ink-secondary border-line hover:bg-brand-soft hover:text-brand-ink"
                      }`}
                    >
                      {copied ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Copied!
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy Invite Link
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={deleting}
                      title="Delete invite"
                      onClick={() => handleDeleteInvite(inv.id)}
                      className="p-1.5 rounded-control text-ink-muted hover:text-danger hover:bg-danger-soft transition disabled:opacity-50 cursor-pointer"
                    >
                      {deleting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
