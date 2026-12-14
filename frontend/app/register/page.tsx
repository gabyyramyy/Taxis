"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Church,
  Home,
  Loader2,
  Ticket,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { RoleBadge } from "@/components/ui";
import { api } from "@/lib/api";
import type { HouseholdRelationship, InvitePreview } from "@/lib/types";

function RegisterFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { ready, user, memberships, register } = useAuth();

  const initialInvite = searchParams.get("invite") ?? "";

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [inviteCode, setInviteCode] = useState(initialInvite);

  const [invitePreview, setInvitePreview] = useState<InvitePreview | null>(
    null
  );
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);

  // Optional family / household registration (collected during sign-up)
  const [familyMode, setFamilyMode] = useState<"none" | "existing" | "new">(
    "none"
  );
  const [householdId, setHouseholdId] = useState("");
  const [householdName, setHouseholdName] = useState("");
  const [householdRelationship, setHouseholdRelationship] =
    useState<HouseholdRelationship>("HEAD");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (ready && user) {
      router.replace(memberships.length > 0 ? "/" : "/onboarding");
    }
  }, [ready, user, memberships.length, router]);

  useEffect(() => {
    const trimmed = inviteCode.trim();
    if (!trimmed) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setInviteLoading(true);
      setInviteError(null);
      try {
        const preview = await api.previewInvite(trimmed);
        if (!cancelled) {
          setInvitePreview(preview);
          setInviteError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setInvitePreview(null);
          setInviteError(
            err instanceof Error ? err.message : "Invalid invite code."
          );
        }
      } finally {
        if (!cancelled) setInviteLoading(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [inviteCode]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await register({
        firstName,
        lastName,
        email,
        password,
        inviteCode: inviteCode.trim() || undefined,
        householdId:
          invitePreview && familyMode === "existing" && householdId
            ? householdId
            : undefined,
        householdName:
          invitePreview && familyMode === "new" && householdName.trim()
            ? householdName.trim()
            : undefined,
        householdRelationship:
          invitePreview && familyMode !== "none"
            ? householdRelationship
            : undefined,
      });
      router.replace(res.memberships.length > 0 ? "/" : "/onboarding");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create account."
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-page">
        <Loader2 className="w-6 h-6 animate-spin text-brand" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-page flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-lg w-full mx-auto bg-surface rounded-panel border border-line p-6 sm:p-8 shadow-card">
        <div className="flex items-center justify-between gap-3 mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full brand-emblem text-brand flex items-center justify-center shrink-0">
              <Church className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-semibold text-ink tracking-tight">
                Create your Taxis account
              </h1>
              <p className="text-xs text-ink-muted">
                Join your church with an invite code or start a new workspace
              </p>
            </div>
          </div>
          <Link
            href="/welcome"
            className="text-xs font-medium text-brand-ink hover:text-brand transition shrink-0"
          >
            ← Home
          </Link>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-5 rounded-card bg-danger-soft border border-danger/20 px-4 py-3 text-sm text-danger flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="firstName"
                className="block text-xs font-semibold text-ink-secondary mb-1.5"
              >
                First name
              </label>
              <input
                id="firstName"
                type="text"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="David"
                className="w-full px-3 py-2.5 bg-page border border-line rounded-control text-sm text-ink placeholder:text-ink-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
              />
            </div>

            <div>
              <label
                htmlFor="lastName"
                className="block text-xs font-semibold text-ink-secondary mb-1.5"
              >
                Last name
              </label>
              <input
                id="lastName"
                type="text"
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Samuel"
                className="w-full px-3 py-2.5 bg-page border border-line rounded-control text-sm text-ink placeholder:text-ink-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="email"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              Email address
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="david@example.com"
              className="w-full px-3 py-2.5 bg-page border border-line rounded-control text-sm text-ink placeholder:text-ink-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              Password{" "}
              <span className="font-normal text-ink-muted">(8+ characters)</span>
            </label>
            <input
              id="password"
              type="password"
              required
              minLength={8}
              maxLength={72}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              className="w-full px-3 py-2.5 bg-page border border-line rounded-control text-sm text-ink placeholder:text-ink-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </div>

          <div>
            <label
              htmlFor="inviteCode"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              Invite code{" "}
              <span className="font-normal text-ink-muted">(optional)</span>
            </label>
            <div className="relative">
              <Ticket className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="inviteCode"
                type="text"
                value={inviteCode}
                onChange={(e) => {
                  const val = e.target.value;
                  setInviteCode(val);
                  if (!val.trim()) {
                    setInvitePreview(null);
                    setInviteError(null);
                    setInviteLoading(false);
                  }
                }}
                placeholder="e.g. STMARK26"
                className="w-full pl-9 pr-9 py-2.5 bg-page border border-line rounded-control text-sm font-mono text-ink placeholder:text-ink-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
              />
              {inviteLoading && (
                <Loader2 className="w-4 h-4 text-brand animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
              )}
            </div>

            {invitePreview && (
              <div className="mt-2.5 space-y-3">
                <div className="p-3 rounded-card bg-success-soft border border-success/20 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Building2 className="w-4 h-4 text-success shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-success truncate flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        Joining {invitePreview.organization.name}
                      </p>
                      <p className="text-[11px] text-ink-secondary">
                        {invitePreview.organization.type} · /
                        {invitePreview.organization.slug}
                      </p>
                    </div>
                  </div>
                  <RoleBadge role={invitePreview.role} />
                </div>

                {/* Family / Household Sign-Up Collector */}
                <div className="p-4 rounded-card bg-page border border-line space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-ink flex items-center gap-1.5">
                      <Home className="w-3.5 h-3.5 text-brand" />
                      Family / Household (العائلة — Optional)
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ["none", "Skip"],
                        ["existing", "Join Family"],
                        ["new", "New Family"],
                      ] as const
                    ).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setFamilyMode(mode)}
                        className={`py-1.5 px-2 rounded-control text-xs font-semibold border transition cursor-pointer ${
                          familyMode === mode
                            ? "bg-brand text-ink-inverse border-brand"
                            : "bg-surface text-ink-secondary border-line hover:bg-subtle"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {familyMode === "existing" && (
                    <div className="space-y-2.5">
                      <div>
                        <label
                          htmlFor="reg-household-id"
                          className="block text-[11px] font-semibold text-ink-secondary mb-1"
                        >
                          Select your family
                        </label>
                        <select
                          id="reg-household-id"
                          value={householdId}
                          onChange={(e) => setHouseholdId(e.target.value)}
                          className="w-full px-3 py-2 bg-surface border border-line rounded-control text-xs text-ink focus:outline-none focus:ring-2 focus:ring-brand"
                        >
                          <option value="">Choose a family...</option>
                          {(invitePreview.households ?? []).map((h) => (
                            <option key={h.id} value={h.id}>
                              {h.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}

                  {familyMode === "new" && (
                    <div>
                      <label
                        htmlFor="reg-household-name"
                        className="block text-[11px] font-semibold text-ink-secondary mb-1"
                      >
                        Family name
                      </label>
                      <input
                        id="reg-household-name"
                        type="text"
                        dir="auto"
                        value={householdName}
                        onChange={(e) => setHouseholdName(e.target.value)}
                        placeholder="e.g. عائلة هاني / The Hany Family"
                        className="w-full px-3 py-2 bg-surface border border-line rounded-control text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-brand"
                      />
                    </div>
                  )}

                  {familyMode !== "none" && (
                    <div>
                      <label
                        htmlFor="reg-household-rel"
                        className="block text-[11px] font-semibold text-ink-secondary mb-1"
                      >
                        Your role in the family
                      </label>
                      <select
                        id="reg-household-rel"
                        value={householdRelationship}
                        onChange={(e) =>
                          setHouseholdRelationship(
                            e.target.value as HouseholdRelationship
                          )
                        }
                        className="w-full px-3 py-2 bg-surface border border-line rounded-control text-xs text-ink focus:outline-none focus:ring-2 focus:ring-brand"
                      >
                        <option value="HEAD">Head (الأب / ولي الأمر)</option>
                        <option value="SPOUSE">Spouse (الأم / الزوجة)</option>
                        <option value="CHILD">Child (ابن / ابنة)</option>
                        <option value="OTHER">Other (أخرى)</option>
                      </select>
                    </div>
                  )}
                </div>
              </div>
            )}

            {inviteError && (
              <p className="mt-2 text-xs text-danger flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {inviteError}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-control gold-button text-ink-inverse font-semibold text-sm transition flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Creating account...
              </>
            ) : (
              <>
                Create account
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-line-subtle flex items-center justify-between text-xs text-ink-muted">
          <span>Already have an account?</span>
          <Link
            href="/login"
            className="font-semibold text-brand hover:text-brand-ink transition"
          >
            Sign in
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-page">
          <Loader2 className="w-6 h-6 animate-spin text-brand" />
        </div>
      }
    >
      <RegisterFormContent />
    </Suspense>
  );
}
