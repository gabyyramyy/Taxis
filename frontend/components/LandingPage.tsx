"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Church,
  Clock,
  Home,
  KeyRound,
  Loader2,
  Mail,
  ScanFace,
  Shield,
  Users,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";

const QUICK_ACCOUNTS = [
  { label: "القسيس (Pastor)", email: "pastor@stmark.com" },
  { label: "Operation Team", email: "ops@stmark.com" },
  { label: "وليد (ثانوي وجامعة)", email: "waleed@stmark.com" },
  { label: "داني (إعدادي)", email: "danny@stmark.com" },
  { label: "باهر (مدارس الأحد)", email: "baher@stmark.com" },
  { label: "مينا (عضو)", email: "member@stmark.com" },
];

const DEMO_PASSWORD = "Password123!";

export function LandingPage() {
  const router = useRouter();
  const { user, memberships, login } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleQuickSignIn(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await login(email, password);
      router.push(res.memberships.length > 0 ? "/" : "/onboarding");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-page text-ink flex flex-col">
      {/* ================= TOP NAVY HEADER + ATMOSPHERIC HERO ================= */}
      <section className="relative overflow-hidden bg-hero text-ink-inverse pb-28 sm:pb-32">
        {/* Background Editorial Sanctuary Image with Imperial Navy Veil */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/hero-sanctuary.jpg"
          alt="St. Mark Church sanctuary"
          className="absolute inset-0 w-full h-full object-cover opacity-35 mix-blend-luminosity pointer-events-none"
        />
        <div className="absolute inset-0 hero-navy opacity-90 pointer-events-none" />

        {/* Navigation Bar */}
        <header className="relative z-10 max-w-6xl mx-auto px-5 sm:px-8 h-20 flex items-center justify-between gap-4">
          <Link href="/welcome" className="flex items-center gap-3 group">
            <div className="w-10 h-10 rounded-full border border-brand/70 bg-hero/70 flex items-center justify-center text-brand shadow-card group-hover:border-brand transition">
              <Church className="w-5 h-5" />
            </div>
            <div className="leading-tight">
              <span className="block text-lg font-semibold tracking-[0.2em] uppercase text-ink-inverse">
                TAXIS
              </span>
              <span className="block text-[10px] tracking-[0.14em] uppercase text-brand/90">
                St. Mark Church
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-xs font-medium text-ink-inverse/80">
            <a
              href="#top"
              className="text-ink-inverse border-b border-brand pb-1"
            >
              Home
            </a>
            <a
              href="#ministries"
              className="hover:text-ink-inverse transition pb-1"
            >
              Ministries
            </a>
            <a
              href="#schedule"
              className="hover:text-ink-inverse transition pb-1"
            >
              Schedule
            </a>
            <a
              href="#how-it-works"
              className="hover:text-ink-inverse transition pb-1"
            >
              How It Works
            </a>
            <a
              href="#portal-access"
              className="hover:text-ink-inverse transition pb-1"
            >
              Sign In
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            {user ? (
              <Link
                href="/"
                className="px-4 py-2 rounded-control gold-button text-ink-inverse text-xs font-semibold transition inline-flex items-center gap-1.5"
              >
                Open Dashboard
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  href="/register?invite=STMARK26"
                  className="hidden sm:inline-flex px-3.5 py-2 rounded-control border border-ink-inverse/25 text-ink-inverse/90 hover:bg-surface/10 text-xs font-medium transition"
                >
                  Join St. Mark
                </Link>
                <a
                  href="#portal-access"
                  className="px-4 py-2 rounded-control gold-button text-ink-inverse text-xs font-semibold transition"
                >
                  Sign In
                </a>
              </>
            )}
          </div>
        </header>

        {/* Hero Split Content */}
        <div
          id="top"
          className="relative z-10 max-w-6xl mx-auto px-5 sm:px-8 pt-10 sm:pt-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center"
        >
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-7 space-y-5"
          >
            <h1 className="font-display text-4xl sm:text-5xl lg:text-[56px] font-semibold leading-[1.08] tracking-tight text-ink-inverse">
              Bringing Order, Grace &amp; Clarity to Your Church
            </h1>
            <p className="text-sm sm:text-base text-ink-inverse/75 max-w-lg leading-relaxed">
              One unified portal for St. Mark Church — weekly meetings, ministry
              coordinators, family households, Operation Team committees, and
              instant group-photo attendance.
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-3">
              {user ? (
                <Link
                  href="/"
                  className="px-6 py-3 rounded-control gold-button text-ink-inverse text-xs font-semibold tracking-wide transition inline-flex items-center gap-2"
                >
                  Go to Dashboard ({memberships[0]?.organization.name ?? "Portal"})
                  <ArrowRight className="w-4 h-4" />
                </Link>
              ) : (
                <>
                  <a
                    href="#portal-access"
                    className="px-6 py-3 rounded-control gold-button text-ink-inverse text-xs font-semibold tracking-wide transition inline-flex items-center gap-2"
                  >
                    Enter Church Portal
                    <ArrowRight className="w-4 h-4" />
                  </a>
                  <Link
                    href="/register?invite=STMARK26"
                    className="px-5 py-3 rounded-control bg-surface/10 hover:bg-surface/18 border border-ink-inverse/20 text-ink-inverse text-xs font-semibold transition"
                  >
                    Register Family (STMARK26)
                  </Link>
                </>
              )}
            </div>
          </motion.div>

          {/* 3 Floating Translucent Navy / Burnished Gold Icon Tiles (Prosperum Signature) */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.1 }}
            className="lg:col-span-5 flex items-center justify-start lg:justify-end gap-4"
          >
            <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-card bg-hero-elevated/70 backdrop-blur-md border border-ink-inverse/15 flex flex-col items-center justify-center gap-1.5 shadow-panel">
              <Calendar className="w-8 h-8 text-ink-inverse/90" />
              <span className="text-[10px] font-medium tracking-wide text-ink-inverse/75">
                6 Meetings
              </span>
            </div>
            <div className="w-28 h-28 sm:w-32 sm:h-32 -mt-4 rounded-card gold-button flex flex-col items-center justify-center gap-1.5 shadow-panel">
              <Users className="w-9 h-9 text-ink-inverse" />
              <span className="text-[11px] font-semibold tracking-wide text-ink-inverse">
                Ministries
              </span>
            </div>
            <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-card bg-hero-elevated/70 backdrop-blur-md border border-ink-inverse/15 flex flex-col items-center justify-center gap-1.5 shadow-panel">
              <ScanFace className="w-8 h-8 text-ink-inverse/90" />
              <span className="text-[10px] font-medium tracking-wide text-ink-inverse/75">
                Photo Check-In
              </span>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ================= 3 OVERLAPPING FLOATING FEATURE CARDS ================= */}
      <section
        id="schedule"
        className="relative z-20 max-w-6xl w-full mx-auto px-5 sm:px-8 -mt-16"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              icon: Calendar,
              title: "Weekly & Monthly Schedule",
              desc: "Preparatory (Thu 7:30 PM), High School & Uni (Fri 12 PM), Sunday School (Sat 6:30 PM), Sunday Morning & General (7:30 PM), and Graduates (3rd Fri 2 PM).",
              cta: "View Schedule",
              href: "#ministries",
            },
            {
              icon: Shield,
              title: "Dedicated Coordinators",
              desc: "Clear leadership permissions for the Pastor, Operation Team committee, Deacons, and service coordinators (Waleed, Danny, and Baher).",
              cta: "Meet Coordinators",
              href: "#portal-access",
            },
            {
              icon: ScanFace,
              title: "Families & Photo Attendance",
              desc: "Collect family households during sign-up and take attendance from a single group photo with free in-browser face recognition.",
              cta: "Register Family",
              href: "/register?invite=STMARK26",
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.title}
                className="bg-surface rounded-card p-6 border border-line/80 shadow-card hover:shadow-card-hover hover:-translate-y-0.5 transition duration-200 flex flex-col justify-between gap-5"
              >
                <div className="flex items-start gap-4">
                  <div className="w-11 h-11 rounded-control bg-navy-soft text-navy flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-ink">{card.title}</h3>
                    <p className="mt-1.5 text-xs text-ink-muted leading-relaxed">
                      {card.desc}
                    </p>
                  </div>
                </div>
                <div>
                  <a
                    href={card.href}
                    className="inline-flex items-center px-3.5 py-1.5 rounded-control border border-line bg-surface hover:border-brand hover:text-brand-ink text-[11px] font-semibold text-ink-secondary shadow-2xs transition"
                  >
                    {card.cta}
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ================= MIDDLE SECTION: OUR MINISTRIES (PHOTO CARDS + OVERLAPPING BADGES) ================= */}
      <section
        id="ministries"
        className="max-w-6xl w-full mx-auto px-5 sm:px-8 py-16 sm:py-20 space-y-8"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand">
              St. Mark Parish Life
            </p>
            <h2 className="mt-1 font-display text-3xl sm:text-4xl font-semibold text-ink">
              Our Ministries &amp; Gatherings
            </h2>
          </div>
          <p className="text-xs text-ink-muted max-w-sm">
            Every weekly and monthly church gathering coordinated in one calm,
            role-based workspace.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              image: "/images/ministry-worship.jpg",
              badgeBg: "bg-hero",
              icon: Church,
              title: "General Church & Deacons",
              schedule: "Sundays · 12:00 PM & 7:30 PM",
              desc: "Weekly General Church Meeting (7:30 PM), Sunday Morning gathering (12:00 PM), and the Deacons ministry coordinated by Fr. Bishoy.",
            },
            {
              image: "/images/ministry-youth.jpg",
              badgeBg: "bg-brand",
              icon: Users,
              title: "Youth, Prep & Sunday School",
              schedule: "Thu 7:30 PM · Fri 12 PM · Sat 6:30 PM",
              desc: "High School & University led by Waleed, Preparatory led by Danny, and Sunday School led by Baher — with instant roster approvals.",
            },
            {
              image: "/images/ministry-families.jpg",
              badgeBg: "bg-hero",
              icon: Home,
              title: "Graduates, Families & Ops",
              schedule: "3rd Friday · 2:00 PM Monthly",
              desc: "Graduates & Young Families fellowship, connected household check-in, and the church Operation Team committee.",
            },
          ].map((m) => {
            const Icon = m.icon;
            return (
              <article
                key={m.title}
                className="bg-surface rounded-card border border-line/80 shadow-card hover:shadow-card-hover transition duration-200 overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="relative h-48 bg-hero overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={m.image}
                      alt={m.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="relative px-6 pt-5 pb-6">
                    {/* Overlapping Circular Navy / Gold Icon Badge */}
                    <div
                      className={`absolute -top-7 right-6 w-14 h-14 rounded-full ${m.badgeBg} text-ink-inverse flex items-center justify-center ring-4 ring-surface shadow-card`}
                    >
                      <Icon className="w-6 h-6" />
                    </div>
                    <p className="text-[11px] font-semibold text-brand flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {m.schedule}
                    </p>
                    <h3 className="mt-1.5 font-display text-xl font-semibold text-ink">
                      {m.title}
                    </h3>
                    <p className="mt-2 text-xs text-ink-muted leading-relaxed">
                      {m.desc}
                    </p>
                  </div>
                </div>
                <div className="px-6 pb-6">
                  <a
                    href="#portal-access"
                    className="inline-flex items-center px-4 py-2 rounded-control gold-button text-ink-inverse text-xs font-semibold transition"
                  >
                    Enter Portal
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* ================= BOTTOM SPLIT: HOW WE WORK + DEEP NAVY PORTAL SIGN-IN ================= */}
      <section
        id="how-it-works"
        className="max-w-6xl w-full mx-auto px-5 sm:px-8 pb-20"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          {/* Left: 3-Step Timeline */}
          <div className="lg:col-span-6 space-y-6">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand">
                Simple Parish Onboarding
              </p>
              <h2 className="mt-1 font-display text-3xl font-semibold text-ink">
                How Taxis Works
              </h2>
              <p className="mt-2 text-xs sm:text-sm text-ink-muted leading-relaxed max-w-md">
                Designed so every family, youth member, deacon, and coordinator
                can get started in under a minute.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-2">
              {[
                {
                  icon: Home,
                  step: "1. Family Sign-Up",
                  desc: "Use code STMARK26 to register and join or create your family household.",
                },
                {
                  icon: Shield,
                  step: "2. Ministry Roster",
                  desc: "Request to join your weekly meeting and get approved by your coordinator.",
                },
                {
                  icon: CheckCircle2,
                  step: "3. Smart Check-In",
                  desc: "Check in with one tap, by family, or from a single group photo.",
                },
              ].map((s, idx) => {
                const Icon = s.icon;
                return (
                  <div key={s.step} className="space-y-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${
                          idx === 2
                            ? "bg-brand-soft text-brand border border-brand/30"
                            : "bg-navy-soft text-navy border border-navy/15"
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      {idx < 2 && (
                        <div className="hidden sm:block flex-1 h-px bg-line" />
                      )}
                    </div>
                    <div>
                      <h3 className="text-xs font-bold text-ink">{s.step}</h3>
                      <p className="mt-1 text-[11px] text-ink-muted leading-relaxed">
                        {s.desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Deep Navy Sign-In & Quick-Access Card (Matches Prosperum Bottom-Right Form) */}
          <div
            id="portal-access"
            className="lg:col-span-6 bg-hero text-ink-inverse rounded-panel p-7 sm:p-9 shadow-panel border border-brand/20"
          >
            <div className="mb-6">
              <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-brand">
                St. Mark Church Portal
              </p>
              <h2 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-ink-inverse">
                Sign In to Your Account
              </h2>
              <p className="mt-1.5 text-xs text-ink-inverse/70">
                Sign in with your coordinator or member email, or pick a seeded
                account below (password:{" "}
                <code className="font-mono text-brand-soft">
                  {DEMO_PASSWORD}
                </code>
                ).
              </p>
            </div>

            {error && (
              <div className="mb-4 px-3.5 py-2.5 rounded-control bg-danger/20 border border-danger/40 text-xs text-ink-inverse">
                {error}
              </div>
            )}

            <form onSubmit={handleQuickSignIn} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="relative">
                  <Mail className="w-4 h-4 text-ink-inverse/45 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email address"
                    className="w-full pl-9 pr-3 py-2.5 rounded-control bg-hero-elevated/80 border border-ink-inverse/15 text-xs text-ink-inverse placeholder:text-ink-inverse/45 focus:outline-none focus:border-brand"
                  />
                </div>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-ink-inverse/45 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    className="w-full pl-9 pr-3 py-2.5 rounded-control bg-hero-elevated/80 border border-ink-inverse/15 text-xs text-ink-inverse placeholder:text-ink-inverse/45 focus:outline-none focus:border-brand"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {QUICK_ACCOUNTS.map((acct) => (
                  <button
                    key={acct.email}
                    type="button"
                    onClick={() => {
                      setEmail(acct.email);
                      setPassword(DEMO_PASSWORD);
                      setError(null);
                    }}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition cursor-pointer ${
                      email === acct.email
                        ? "bg-brand text-ink-inverse border-brand"
                        : "bg-hero-elevated/60 text-ink-inverse/80 border-ink-inverse/15 hover:border-brand/60"
                    }`}
                  >
                    {acct.label}
                  </button>
                ))}
              </div>

              <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 rounded-control gold-button text-ink-inverse text-xs font-semibold transition flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      Sign In
                      <ArrowRight className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>

                <Link
                  href="/register?invite=STMARK26"
                  className="text-center text-xs font-medium text-brand-soft hover:text-brand transition"
                >
                  New member? Register with family →
                </Link>
              </div>
            </form>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-line bg-surface py-6">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-ink-muted">
          <span className="font-semibold text-ink">
            TAXIS · St. Mark Church Operations
          </span>
          <span>
            Multi-tenant parish portal · Invite code:{" "}
            <code className="font-mono text-brand-ink">STMARK26</code>
          </span>
        </div>
      </footer>
    </div>
  );
}
