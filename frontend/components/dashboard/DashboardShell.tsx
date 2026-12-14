"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Calendar,
  Check,
  ChevronsUpDown,
  Church,
  Command,
  Globe,
  Home,
  Layers,
  Loader2,
  LogOut,
  Megaphone,
  Menu,
  PlusCircle,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Sparkles,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/components/AuthProvider";
import type { OrgRole } from "@/lib/types";
import { Avatar, RoleBadge } from "@/components/ui";
import { LandingPage } from "@/components/LandingPage";
import { AiAssistantDrawer } from "./AiAssistantDrawer";
import { OverviewTab, type DashboardTab } from "./OverviewTab";
import { MembersTab } from "./MembersTab";
import { GroupsTab } from "./GroupsTab";
import { EventsTab } from "./EventsTab";
import { AnnouncementsTab } from "./AnnouncementsTab";
import { HouseholdsTab } from "./HouseholdsTab";
import { SettingsTab } from "./SettingsTab";

const VALID_TABS: DashboardTab[] = [
  "overview",
  "members",
  "groups",
  "events",
  "announcements",
  "households",
  "settings",
];

interface NavItem {
  id: DashboardTab;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  section: "WORKSPACE" | "OPERATIONS" | "ADMIN";
  allowedRoles?: OrgRole[];
}

const NAV_ITEMS: NavItem[] = [
  {
    id: "overview",
    label: "Overview",
    description: "Live metrics, schedule & updates",
    icon: Layers,
    section: "WORKSPACE",
  },
  {
    id: "members",
    label: "Members",
    description: "Authorized congregation & ministry roster",
    icon: Users,
    section: "WORKSPACE",
    allowedRoles: ["PASTOR", "OPERATIONS", "LEADER"],
  },
  {
    id: "groups",
    label: "Ministries",
    description: "Ministry teams, leaders & join requests",
    icon: Shield,
    section: "WORKSPACE",
  },
  {
    id: "events",
    label: "Events",
    description: "Gatherings, check-ins & attendance rosters",
    icon: Calendar,
    section: "OPERATIONS",
  },
  {
    id: "announcements",
    label: "Announcements",
    description: "Parish & ministry updates",
    icon: Megaphone,
    section: "OPERATIONS",
  },
  {
    id: "households",
    label: "Households",
    description: "Family units for pastoral care & check-in",
    icon: Home,
    section: "OPERATIONS",
  },
  {
    id: "settings",
    label: "Settings",
    description: "Organization profile & invite links",
    icon: Settings,
    section: "ADMIN",
    allowedRoles: ["PASTOR", "OPERATIONS"],
  },
];

const NAV_SECTIONS: NavItem["section"][] = [
  "WORKSPACE",
  "OPERATIONS",
  "ADMIN",
];

export function DashboardShell() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    ready,
    user,
    memberships,
    activeMembership,
    logout,
    refreshMe,
    setActiveSlug,
  } = useAuth();

  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState("");
  const [aiOpen, setAiOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [pendingCount, setPendingCount] = useState<number>(0);
  const switcherRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!ready) return;
    if (user && memberships.length === 0) {
      router.replace("/onboarding");
    }
  }, [ready, user, memberships.length, router]);

  useEffect(() => {
    if (!user) return;
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
        setCommandQuery("");
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setAiOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setCommandOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [user]);

  useEffect(() => {
    if (!switcherOpen) return;
    function onDocClick(e: MouseEvent) {
      if (
        switcherRef.current &&
        !switcherRef.current.contains(e.target as Node)
      ) {
        setSwitcherOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setSwitcherOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      window.removeEventListener("keydown", onKey);
    };
  }, [switcherOpen]);

  const myRole = activeMembership?.role ?? "MEMBER";
  const canManage = myRole === "PASTOR" || myRole === "OPERATIONS";
  const canReview = myRole !== "MEMBER";
  const activeSlug = activeMembership?.organization.slug ?? "";

  useEffect(() => {
    if (!ready || !user || !activeSlug || !canReview) {
      return;
    }
    let cancelled = false;
    api
      .getJoinRequests(activeSlug, "PENDING")
      .then((list) => {
        if (!cancelled) setPendingCount(list.length);
      })
      .catch(() => {
        if (!cancelled) setPendingCount(0);
      });
    return () => {
      cancelled = true;
    };
  }, [ready, user, activeSlug, canReview, refreshKey]);

  const displayedPendingCount = canReview ? pendingCount : 0;

  const visibleNavItems = useMemo(
    () =>
      NAV_ITEMS.filter(
        (item) => !item.allowedRoles || item.allowedRoles.includes(myRole)
      ).map((item) => {
        if (myRole === "MEMBER" && item.id === "households") {
          return { ...item, label: "My Family" };
        }
        if (myRole === "LEADER" && item.id === "members") {
          return { ...item, label: "My Members" };
        }
        if (myRole === "LEADER" && item.id === "groups") {
          return { ...item, label: "My Ministries" };
        }
        return item;
      }),
    [myRole]
  );

  const visibleTabIds = useMemo(
    () => new Set(visibleNavItems.map((i) => i.id)),
    [visibleNavItems]
  );

  const rawTab = searchParams.get("tab") as DashboardTab | null;
  const activeTab: DashboardTab = useMemo(() => {
    if (!rawTab || !VALID_TABS.includes(rawTab)) return "overview";
    if (!visibleTabIds.has(rawTab)) return "overview";
    return rawTab;
  }, [rawTab, visibleTabIds]);

  const activeNavMeta =
    visibleNavItems.find((i) => i.id === activeTab) ?? visibleNavItems[0];

  const navigateTab = useCallback(
    (tab: DashboardTab) => {
      const nextTab = visibleTabIds.has(tab) ? tab : "overview";
      const params = new URLSearchParams(searchParams.toString());
      if (nextTab === "overview") {
        params.delete("tab");
      } else {
        params.set("tab", nextTab);
      }
      const query = params.toString();
      setMobileNavOpen(false);
      router.push(query ? `/?${query}` : "/", { scroll: false });
    },
    [visibleTabIds, router, searchParams]
  );

  const handleSwitchWorkspace = useCallback(
    (slug: string) => {
      setActiveSlug(slug);
      setSwitcherOpen(false);
      setMobileNavOpen(false);
      setRefreshKey((k) => k + 1);
    },
    [setActiveSlug]
  );

  const handleManualRefresh = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  const handleOrgUpdated = useCallback(async () => {
    await refreshMe(activeMembership?.organization.slug);
    setRefreshKey((k) => k + 1);
  }, [refreshMe, activeMembership?.organization.slug]);

  const handleSelfRemoved = useCallback(async () => {
    const remaining = await refreshMe();
    if (remaining.length === 0) {
      router.replace("/onboarding");
    }
  }, [refreshMe, router]);

  if (ready && !user) {
    return <LandingPage />;
  }

  if (!ready || !user || !activeMembership) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-page">
        <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-card bg-surface border border-line shadow-card text-xs font-medium text-ink-muted">
          <Loader2 className="w-4 h-4 animate-spin text-brand" />
          <span>Loading workspace…</span>
        </div>
      </div>
    );
  }

  const org = activeMembership.organization;

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full justify-between px-3 py-4 gap-4 text-ink-inverse">
      <div className="space-y-4">
        {/* Imperial Navy Workspace Switcher Header */}
        <div className="flex items-center justify-between gap-1">
          <div className="relative flex-1 min-w-0" ref={switcherRef}>
            <button
              type="button"
              onClick={() => setSwitcherOpen((open) => !open)}
              aria-expanded={switcherOpen}
              aria-haspopup="listbox"
              className="w-full px-2 py-1.5 rounded-control hover:bg-hero-elevated/80 transition flex items-center justify-between gap-2 text-left cursor-pointer"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-full brand-emblem text-brand flex items-center justify-center shrink-0">
                  <Church className="w-4 h-4" />
                </span>
                <span className="min-w-0 leading-tight">
                  <span className="block text-[13px] font-semibold text-ink-inverse truncate">
                    {org.name}
                  </span>
                  <span className="block text-[10px] font-mono text-brand/85 truncate">
                    taxis / {org.slug}
                  </span>
                </span>
              </span>
              <ChevronsUpDown className="w-3.5 h-3.5 text-ink-inverse/55 shrink-0" />
            </button>

            {switcherOpen && (
              <div
                role="listbox"
                className="absolute left-0 right-0 mt-1.5 bg-surface text-ink rounded-card border border-line shadow-panel py-1.5 z-50"
              >
                <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                  Workspaces
                </div>
                <div className="max-h-60 overflow-y-auto divide-y divide-line-subtle">
                  {memberships.map((m) => {
                    const selected = m.organization.slug === org.slug;
                    return (
                      <button
                        key={m.organization.id}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() =>
                          handleSwitchWorkspace(m.organization.slug)
                        }
                        className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 transition cursor-pointer ${
                          selected ? "bg-subtle/70" : "hover:bg-page"
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-ink truncate flex items-center gap-1.5">
                            {selected && (
                              <Check className="w-3.5 h-3.5 text-brand shrink-0" />
                            )}
                            <span className="truncate">
                              {m.organization.name}
                            </span>
                          </p>
                          <p className="text-[10px] text-ink-muted font-mono truncate">
                            /{m.organization.slug}
                          </p>
                        </div>
                        <RoleBadge role={m.role} className="shrink-0" />
                      </button>
                    );
                  })}
                </div>
                <div className="mt-1 pt-1 border-t border-line-subtle px-1.5">
                  <Link
                    href="/onboarding"
                    onClick={() => {
                      setSwitcherOpen(false);
                      setMobileNavOpen(false);
                    }}
                    className="w-full px-2 py-1.5 rounded-control text-xs font-medium text-brand-ink hover:bg-brand-soft transition flex items-center gap-2"
                  >
                    <PlusCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Create or join church</span>
                  </Link>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close menu"
            className="lg:hidden p-1.5 rounded-control text-ink-inverse/65 hover:text-ink-inverse hover:bg-hero-elevated/80 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quick Search Trigger inside Navy Sidebar */}
        <button
          type="button"
          onClick={() => {
            setCommandQuery("");
            setCommandOpen(true);
            setMobileNavOpen(false);
          }}
          className="w-full px-2.5 py-1.5 rounded-control bg-hero-elevated/70 border border-ink-inverse/15 text-xs text-ink-inverse/70 hover:text-ink-inverse hover:border-brand/50 transition flex items-center justify-between gap-2 cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Search className="w-3.5 h-3.5" />
            <span>Quick jump…</span>
          </span>
          <kbd className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-hero/80 border border-ink-inverse/10 text-[10px] font-mono text-ink-inverse/60">
            <Command className="w-2.5 h-2.5" />K
          </kbd>
        </button>

        {/* Grouped Spring-Animated Navigation */}
        <nav aria-label="Dashboard sections" className="space-y-4">
          {NAV_SECTIONS.map((section) => {
            const items = visibleNavItems.filter((i) => i.section === section);
            if (items.length === 0) return null;
            return (
              <div key={section} className="space-y-0.5">
                <p className="px-2.5 pb-1 text-[10px] font-semibold tracking-[0.14em] uppercase text-ink-inverse/45">
                  {section}
                </p>
                {items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  const showPendingPill =
                    item.id === "groups" && displayedPendingCount > 0;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigateTab(item.id)}
                      className={`relative w-full px-2.5 py-2 rounded-control text-[13px] transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                        isActive
                          ? "text-ink-inverse font-semibold"
                          : "text-ink-inverse/72 font-medium hover:text-ink-inverse hover:bg-hero-elevated/60"
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="active-nav-pill"
                          transition={{
                            type: "spring",
                            stiffness: 420,
                            damping: 32,
                          }}
                          className="absolute inset-0 rounded-control bg-hero-elevated border border-brand/40 shadow-2xs"
                        >
                          <span className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-full bg-brand" />
                        </motion.span>
                      )}
                      <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            isActive ? "text-brand" : "text-ink-inverse/50"
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {showPendingPill && (
                        <span className="relative z-10 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-brand/20 text-brand-soft ring-1 ring-inset ring-brand/40 tabular-nums">
                          {displayedPendingCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>
      </div>

      {/* Bottom: Ask Taxis AI + Landing Link + Profile */}
      <div className="space-y-2.5 pt-3 border-t border-ink-inverse/12">
        <button
          type="button"
          onClick={() => {
            setAiOpen(true);
            setMobileNavOpen(false);
          }}
          className="w-full px-3 py-2 rounded-control gold-button text-ink-inverse text-xs font-semibold transition flex items-center justify-between gap-2 cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Ask Taxis AI</span>
          </span>
          <kbd className="px-1.5 py-0.5 rounded bg-hero/30 text-[10px] font-mono text-ink-inverse/90">
            ⌘J
          </kbd>
        </button>

        <Link
          href="/welcome"
          onClick={() => setMobileNavOpen(false)}
          className="w-full px-2.5 py-1.5 rounded-control text-xs font-medium text-ink-inverse/70 hover:text-ink-inverse hover:bg-hero-elevated/60 transition flex items-center gap-2"
        >
          <Globe className="w-3.5 h-3.5 text-brand/85 shrink-0" />
          <span>Public Church Page</span>
        </Link>

        <div className="px-2 py-2 rounded-control bg-hero-elevated/45 border border-ink-inverse/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar
              firstName={user.firstName}
              lastName={user.lastName}
              role={myRole}
              size="sm"
            />
            <div className="min-w-0 leading-tight">
              <p className="text-xs font-semibold text-ink-inverse truncate">
                {user.firstName} {user.lastName}
              </p>
              <p className="text-[10px] font-semibold text-brand/90 uppercase tracking-wider mt-0.5">
                {myRole}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={logout}
            title="Sign Out"
            aria-label="Sign Out"
            className="p-1.5 rounded-control text-ink-inverse/60 hover:text-ink-inverse hover:bg-danger/30 transition cursor-pointer shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-page text-ink">
      {/* Desktop Left Rail (248px) — Deep Imperial Navy */}
      <aside className="hidden lg:block w-62 shrink-0 bg-sidebar border-r border-ink-inverse/10 sticky top-0 h-screen overflow-y-auto">
        {renderSidebarContent()}
      </aside>

      {/* Mobile / Tablet Drawer */}
      <AnimatePresence>
        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-hero/40 backdrop-blur-[2px]"
              onClick={() => setMobileNavOpen(false)}
            />
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 30, stiffness: 350 }}
              className="relative z-10 w-64 max-w-[82vw] bg-sidebar border-r border-ink-inverse/10 shadow-panel h-full overflow-y-auto"
            >
              {renderSidebarContent()}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Crisp 56px Linear/Vercel Top Header */}
        <header className="sticky top-0 z-30 bg-surface/90 backdrop-blur-md border-b border-line h-14">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-full flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden p-1.5 rounded-control border border-line text-ink-secondary hover:text-ink transition cursor-pointer"
              >
                <Menu className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-2 text-xs min-w-0">
                <span className="hidden sm:inline text-ink-muted font-medium truncate">
                  {org.name}
                </span>
                <span className="hidden sm:inline text-line">/</span>
                <h1 className="text-sm font-semibold text-ink truncate">
                  {activeNavMeta.label}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setAiOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-control bg-brand-soft/80 hover:bg-brand-soft text-brand-ink border border-brand/20 text-xs font-semibold transition cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-brand" />
                <span>Ask AI</span>
              </button>

              {canManage && activeTab !== "settings" && (
                <button
                  type="button"
                  onClick={() => navigateTab("settings")}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-control bg-surface border border-line text-xs font-medium text-ink hover:bg-subtle transition cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5 text-ink-muted" />
                  <span>Invite</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleManualRefresh}
                title="Refresh live data"
                aria-label="Refresh live data"
                className="p-1.5 rounded-control bg-surface border border-line text-ink-muted hover:text-ink hover:bg-subtle transition cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </header>

        {/* Smooth Page View Transition */}
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-7">
          <motion.div
            key={`${org.slug}-${activeTab}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
          >
            {activeTab === "overview" && (
              <OverviewTab
                slug={org.slug}
                myRole={myRole}
                currentUserId={user.id}
                userFirstName={user.firstName}
                refreshKey={refreshKey}
                onNavigateTab={navigateTab}
                onOpenAi={() => setAiOpen(true)}
                onDataMutated={handleManualRefresh}
              />
            )}

            {activeTab === "members" && myRole !== "MEMBER" && (
              <MembersTab
                slug={org.slug}
                myRole={myRole}
                currentUserId={user.id}
                refreshKey={refreshKey}
                onSelfRemoved={handleSelfRemoved}
              />
            )}

            {activeTab === "groups" && (
              <GroupsTab
                slug={org.slug}
                myRole={myRole}
                currentUserId={user.id}
                refreshKey={refreshKey}
                onDataMutated={handleManualRefresh}
              />
            )}

            {activeTab === "events" && (
              <EventsTab
                slug={org.slug}
                myRole={myRole}
                currentUserId={user.id}
                refreshKey={refreshKey}
                onDataMutated={handleManualRefresh}
              />
            )}

            {activeTab === "announcements" && (
              <AnnouncementsTab
                slug={org.slug}
                myRole={myRole}
                currentUserId={user.id}
                refreshKey={refreshKey}
              />
            )}

            {activeTab === "households" && (
              <HouseholdsTab
                slug={org.slug}
                myRole={myRole}
                refreshKey={refreshKey}
              />
            )}

            {activeTab === "settings" && canManage && (
              <SettingsTab
                slug={org.slug}
                myRole={myRole}
                refreshKey={refreshKey}
                onOrgUpdated={handleOrgUpdated}
              />
            )}
          </motion.div>
        </main>
      </div>

      {/* Taxis AI Slide-over Drawer */}
      <AiAssistantDrawer
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        slug={org.slug}
        orgName={org.name}
        myRole={myRole}
      />

      {/* Quick Command Palette (Ctrl+K / Cmd+K) */}
      <AnimatePresence>
        {commandOpen && (
          <div
            className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] px-4"
            role="dialog"
            aria-modal="true"
            aria-label="Quick command palette"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setCommandOpen(false);
            }}
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-hero/35 backdrop-blur-[2px]"
              onClick={() => setCommandOpen(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: -8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: -8 }}
              transition={{ duration: 0.14 }}
              className="relative z-10 w-full max-w-lg bg-surface rounded-panel border border-line shadow-panel overflow-hidden"
            >
              <div className="flex items-center gap-3 px-4 py-3 border-b border-line-subtle">
                <Search className="w-4 h-4 text-ink-muted shrink-0" />
                <input
                  type="text"
                  autoFocus
                  value={commandQuery}
                  onChange={(e) => setCommandQuery(e.target.value)}
                  placeholder="Jump to a page, open Taxis AI, or switch church..."
                  className="flex-1 bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setCommandOpen(false)}
                  className="px-1.5 py-0.5 rounded bg-subtle text-[10px] font-mono text-ink-muted hover:text-ink cursor-pointer"
                >
                  ESC
                </button>
              </div>

              <div className="max-h-80 overflow-y-auto p-2 space-y-3">
                {(() => {
                  const q = commandQuery.trim().toLowerCase();
                  const showAi =
                    !q ||
                    "ask taxis ai assistant gemini chat".includes(q);
                  const navMatches = visibleNavItems.filter(
                    (i) =>
                      !q ||
                      i.label.toLowerCase().includes(q) ||
                      i.description.toLowerCase().includes(q)
                  );
                  const orgMatches = memberships.filter(
                    (m) =>
                      !q ||
                      m.organization.name.toLowerCase().includes(q) ||
                      m.organization.slug.toLowerCase().includes(q)
                  );

                  if (!showAi && navMatches.length === 0 && orgMatches.length === 0) {
                    return (
                      <p className="py-8 text-center text-xs text-ink-muted">
                        No matching commands.
                      </p>
                    );
                  }

                  return (
                    <>
                      {showAi && (
                        <div>
                          <p className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                            AI Assistant
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setCommandOpen(false);
                              setAiOpen(true);
                            }}
                            className="w-full px-3 py-2 rounded-control hover:bg-brand-soft/60 flex items-center justify-between gap-3 text-left transition cursor-pointer group"
                          >
                            <span className="flex items-center gap-2.5">
                              <Sparkles className="w-4 h-4 text-brand" />
                              <span>
                                <span className="block text-xs font-semibold text-ink">
                                  Ask Taxis AI
                                </span>
                                <span className="block text-[11px] text-ink-muted">
                                  Query live church data in English or Arabic
                                </span>
                              </span>
                            </span>
                            <kbd className="text-[10px] font-mono text-brand">
                              ⌘J
                            </kbd>
                          </button>
                        </div>
                      )}

                      {navMatches.length > 0 && (
                        <div>
                          <p className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                            Pages
                          </p>
                          {navMatches.map((item) => {
                            const Icon = item.icon;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                  setCommandOpen(false);
                                  navigateTab(item.id);
                                }}
                                className="w-full px-3 py-2 rounded-control hover:bg-subtle/80 flex items-center justify-between gap-3 text-left transition cursor-pointer group"
                              >
                                <span className="flex items-center gap-2.5 min-w-0">
                                  <Icon className="w-4 h-4 text-ink-muted group-hover:text-brand shrink-0" />
                                  <span className="min-w-0">
                                    <span className="block text-xs font-semibold text-ink">
                                      {item.label}
                                    </span>
                                    <span className="block text-[11px] text-ink-muted truncate">
                                      {item.description}
                                    </span>
                                  </span>
                                </span>
                                <ArrowRight className="w-3.5 h-3.5 text-ink-muted opacity-0 group-hover:opacity-100 transition shrink-0" />
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {orgMatches.length > 0 && (
                        <div>
                          <p className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                            Workspaces
                          </p>
                          {orgMatches.map((m) => (
                            <button
                              key={m.organization.id}
                              type="button"
                              onClick={() => {
                                setCommandOpen(false);
                                handleSwitchWorkspace(m.organization.slug);
                              }}
                              className="w-full px-3 py-2 rounded-control hover:bg-subtle/80 flex items-center justify-between gap-2 text-left transition cursor-pointer"
                            >
                              <span className="min-w-0">
                                <span className="block text-xs font-semibold text-ink truncate">
                                  {m.organization.name}
                                </span>
                                <span className="block text-[11px] font-mono text-ink-muted">
                                  /{m.organization.slug}
                                </span>
                              </span>
                              <RoleBadge role={m.role} />
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
