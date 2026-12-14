"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Church,
  KeyRound,
  Loader2,
  Mail,
  Shield,
  Sparkles,
  Users,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { RoleBadge } from "@/components/ui";
import type { OrgRole } from "@/lib/types";

interface DemoAccount {
  label: string;
  name: string;
  email: string;
  role: OrgRole;
  note: string;
}

const DEMO_PASSWORD = "Password123!";

const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    label: "القسيس",
    name: "Fr. Bishoy Gerges",
    email: "pastor@stmark.com",
    role: "PASTOR",
    note: "منسق اجتماع الكنيسة العام والشمامسة",
  },
  {
    label: "Operation Team",
    name: "Mariam Nassif",
    email: "ops@stmark.com",
    role: "OPERATIONS",
    note: "منسقة لجنة الـ Operation Team",
  },
  {
    label: "ثانوي وجامعة",
    name: "Waleed Nabil",
    email: "waleed@stmark.com",
    role: "LEADER",
    note: "منسق ثانوي وجامعة (الجمعة 12 ظ)",
  },
  {
    label: "إعدادي",
    name: "Danny Sameh",
    email: "danny@stmark.com",
    role: "LEADER",
    note: "منسق إعدادي (الخميس 7:30 م)",
  },
  {
    label: "مدارس الأحد",
    name: "Baher Adel",
    email: "baher@stmark.com",
    role: "LEADER",
    note: "منسق مدارس الأحد (السبت 6:30 م)",
  },
  {
    label: "عضو / عائلة",
    name: "Mina Fahmy",
    email: "member@stmark.com",
    role: "MEMBER",
    note: "عائلة فهمي (HEAD)",
  },
];

export default function LoginPage() {
  const router = useRouter();
  const { ready, user, memberships, login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (ready && user) {
      router.replace(memberships.length > 0 ? "/" : "/onboarding");
    }
  }, [ready, user, memberships.length, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await login(email, password);
      router.replace(res.memberships.length > 0 ? "/" : "/onboarding");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to sign in.");
    } finally {
      setSubmitting(false);
    }
  }

  function fillDemo(account: DemoAccount) {
    setEmail(account.email);
    setPassword(DEMO_PASSWORD);
    setError(null);
  }

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-page">
        <Loader2 className="w-6 h-6 animate-spin text-brand" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-page grid grid-cols-1 lg:grid-cols-12">
      {/* Left Editorial Brand Panel */}
      <aside className="hidden lg:flex lg:col-span-5 hero-sanctuary text-ink-inverse p-12 flex-col justify-between">
        <Link href="/welcome" className="flex items-center gap-3 group">
          <div className="w-10 h-10 rounded-full brand-emblem text-brand flex items-center justify-center">
            <Church className="w-5 h-5" />
          </div>
          <div className="leading-tight">
            <span className="block text-lg font-semibold tracking-[0.18em] uppercase text-ink-inverse">
              TAXIS
            </span>
            <span className="block text-[10px] font-bold tracking-[0.14em] uppercase text-brand">
              St. Mark Church
            </span>
          </div>
        </Link>

        <div className="space-y-6 max-w-md">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-gold/20 text-gold-soft text-[11px] font-bold tracking-wide border border-gold/30">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Multi-Tenant Parish Platform</span>
          </div>
          <h2 className="font-display text-4xl sm:text-[44px] leading-[1.08] tracking-tight">
            Bringing order, clarity, and <span className="italic text-gold-soft">warmth</span> to ministry operations.
          </h2>
          <p className="text-sm text-ink-inverse/75 leading-relaxed">
            Unify congregation directories, ministry approvals, household care,
            gatherings, and check-ins across every parish you serve.
          </p>

          <div className="pt-2 space-y-3">
            {[
              {
                icon: Shield,
                title: "Role-Based Ministry Workflows",
                desc: "Pastors, Operations, and Leaders manage their own rosters cleanly.",
              },
              {
                icon: Calendar,
                title: "Live Events & Family Check-in",
                desc: "Track attendance by individual or check in entire households in one tap.",
              },
              {
                icon: Users,
                title: "Multi-Church Workspaces",
                desc: "Switch seamlessly between local parishes and diocese ministries.",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-start gap-3 p-3.5 rounded-card bg-surface/6 border border-ink-inverse/10"
                >
                  <div className="p-2 rounded-control bg-brand/30 text-gold-soft shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-ink-inverse">
                      {item.title}
                    </p>
                    <p className="text-xs text-ink-inverse/65 mt-0.5 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <p className="text-xs text-ink-inverse/50 font-mono">
          Taxis · Powered by Supabase PostgreSQL &amp; Express
        </p>
      </aside>

      {/* Right Sign-in & Demo Panel */}
      <main className="lg:col-span-7 flex flex-col justify-center py-10 px-4 sm:px-8 lg:px-14">
        <div className="max-w-xl w-full mx-auto space-y-6">
          {/* Mobile Brand Header */}
          <div className="flex lg:hidden items-center gap-3">
            <div className="w-10 h-10 rounded-card brand-emblem text-ink-inverse flex items-center justify-center">
              <Church className="w-5 h-5" />
            </div>
            <div>
              <span className="block text-lg font-extrabold text-ink">
                Taxis
              </span>
              <span className="block text-[10px] font-bold tracking-[0.12em] uppercase text-gold">
                Church Operations
              </span>
            </div>
          </div>

          {/* Sign In Card */}
          <div className="bg-surface rounded-panel border border-line p-6 sm:p-8 shadow-card">
            <div className="mb-6 flex items-start justify-between gap-3">
              <div>
                <h1 className="font-display text-3xl font-semibold text-ink tracking-tight">
                  Sign in to your workspace
                </h1>
                <p className="text-xs text-ink-muted mt-1">
                  Enter your credentials or pick a seeded demo account below.
                </p>
              </div>
              <Link
                href="/welcome"
                className="text-xs font-medium text-brand-ink hover:text-brand transition shrink-0 mt-1"
              >
                ← Church Home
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
              <div>
                <label
                  htmlFor="email"
                  className="block text-xs font-semibold text-ink-secondary mb-1.5"
                >
                  Email address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="pastor@stmark.com"
                    className="w-full pl-10 pr-3.5 py-2.5 bg-page border border-line rounded-control text-sm text-ink placeholder:text-ink-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand transition"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="block text-xs font-semibold text-ink-secondary mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="password"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full pl-10 pr-3.5 py-2.5 bg-page border border-line rounded-control text-sm text-ink placeholder:text-ink-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand transition"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-control gold-button text-ink-inverse font-semibold text-sm transition flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Signing in...
                  </>
                ) : (
                  <>
                    Sign in
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-line-subtle flex items-center justify-between text-xs text-ink-muted">
              <span>New to Taxis or have an invite code?</span>
              <Link
                href="/register"
                className="font-semibold text-brand hover:text-brand-ink transition"
              >
                Create account →
              </Link>
            </div>
          </div>

          {/* Demo Accounts Quick-Fill Grid */}
          <div className="bg-surface rounded-panel border border-line p-5 shadow-card">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-gold" />
                <h2 className="text-xs font-bold uppercase tracking-wider text-ink">
                  Quick-Fill Demo Accounts
                </h2>
              </div>
              <code className="text-[11px] font-mono text-ink-secondary bg-page border border-line px-2 py-0.5 rounded-control">
                {DEMO_PASSWORD}
              </code>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((acct) => {
                const selected = email.toLowerCase() === acct.email;
                return (
                  <button
                    key={acct.email}
                    type="button"
                    onClick={() => fillDemo(acct)}
                    className={`text-left p-3 rounded-card border transition cursor-pointer ${
                      selected
                        ? "bg-brand-soft border-brand ring-1 ring-brand/20"
                        : "bg-page border-line-subtle hover:border-brand/35 hover:bg-surface"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-bold text-ink truncate">
                        {acct.name}
                      </span>
                      <RoleBadge role={acct.role} />
                    </div>
                    <p className="mt-1 text-[11px] text-ink-muted truncate">
                      {acct.note}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
