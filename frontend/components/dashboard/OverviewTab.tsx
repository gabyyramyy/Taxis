"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowUpRight,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  Megaphone,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type {
  Announcement,
  JoinRequestItem,
  OrgEvent,
  OrgRole,
  OrgStats,
  OrgTrends,
  OrganizationDetail,
} from "@/lib/types";
import {
  Avatar,
  CalendarDateBlock,
  ErrorBanner,
  formatDate,
  formatDateTime,
} from "@/components/ui";

export type DashboardTab =
  | "overview"
  | "members"
  | "groups"
  | "events"
  | "announcements"
  | "households"
  | "settings";

interface OverviewTabProps {
  slug: string;
  myRole: OrgRole;
  currentUserId: string;
  userFirstName: string;
  refreshKey: number;
  onNavigateTab: (tab: DashboardTab) => void;
  onOpenAi?: () => void;
  onDataMutated?: () => void;
}

export function OverviewTab({
  slug,
  myRole,
  currentUserId,
  userFirstName,
  refreshKey,
  onNavigateTab,
  onOpenAi,
  onDataMutated,
}: OverviewTabProps) {
  const canReviewRequests = myRole !== "MEMBER";
  const isManager = myRole === "PASTOR" || myRole === "OPERATIONS";
  const isLeader = myRole === "LEADER";
  const isMember = myRole === "MEMBER";

  const scopeBadgeLabel =
    myRole === "PASTOR"
      ? "Pastor · Full Parish Access"
      : myRole === "OPERATIONS"
        ? "Operations · Church Logistics"
        : myRole === "LEADER"
          ? "Coordinator · Scoped to Your Ministries"
          : "Member · Personal & Family View";

  const [org, setOrg] = useState<OrganizationDetail | null>(null);
  const [stats, setStats] = useState<OrgStats | null>(null);
  const [trends, setTrends] = useState<OrgTrends | null>(null);
  const [joinRequests, setJoinRequests] = useState<JoinRequestItem[]>([]);
  const [upcomingEvents, setUpcomingEvents] = useState<OrgEvent[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [checkinBusyId, setCheckinBusyId] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const loadData = useCallback(() => {
    setLoading(true);
    setError(null);
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      try {
        const [
          orgData,
          statsData,
          trendsData,
          eventsData,
          announcementsData,
          requestsData,
        ] = await Promise.all([
          api.getOrg(slug),
          api.getStats(slug),
          canReviewRequests
            ? api.getStatsTrends(slug)
            : Promise.resolve<OrgTrends>({
                attendanceByEvent: [],
                ministryHealth: [],
              }),
          api.getEvents(slug, { upcoming: true }),
          api.getAnnouncements(slug),
          canReviewRequests
            ? api.getJoinRequests(slug, "PENDING")
            : Promise.resolve<JoinRequestItem[]>([]),
        ]);
        if (cancelled) return;
        setOrg(orgData);
        setStats(statsData);
        setTrends(trendsData);
        setUpcomingEvents(eventsData);
        setAnnouncements(announcementsData);
        setJoinRequests(requestsData);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : "Failed to load overview data."
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    run();
    return () => {
      cancelled = true;
    };
  }, [slug, canReviewRequests, refreshKey, attempt]);

  async function handleReviewRequest(
    req: JoinRequestItem,
    decision: "APPROVED" | "REJECTED"
  ) {
    setActionBusyId(req.id);
    try {
      await api.updateGroupMember(slug, req.groupId, req.id, {
        status: decision,
      });
      setJoinRequests((prev) => prev.filter((item) => item.id !== req.id));
      const [updatedStats, updatedTrends] = await Promise.all([
        api.getStats(slug),
        api.getStatsTrends(slug),
      ]);
      setStats(updatedStats);
      setTrends(updatedTrends);
      toast.success(
        decision === "APPROVED"
          ? `Approved ${req.user.firstName} ${req.user.lastName} for ${req.groupName}`
          : `Rejected ${req.user.firstName}'s request for ${req.groupName}`
      );
      onDataMutated?.();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update join request."
      );
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleQuickCheckin(ev: OrgEvent) {
    setCheckinBusyId(ev.id);
    try {
      const wasChecked = Boolean(ev.myCheckedInAt);
      if (wasChecked) {
        await api.undoCheckInEvent(slug, ev.id, currentUserId);
      } else {
        await api.checkInEvent(slug, ev.id, {});
      }
      const [eventsData, statsData, trendsData] = await Promise.all([
        api.getEvents(slug, { upcoming: true }),
        api.getStats(slug),
        canReviewRequests
          ? api.getStatsTrends(slug)
          : Promise.resolve<OrgTrends>({
              attendanceByEvent: [],
              ministryHealth: [],
            }),
      ]);
      setUpcomingEvents(eventsData);
      setStats(statsData);
      setTrends(trendsData);
      toast.success(
        wasChecked
          ? `Removed check-in for ${ev.title}`
          : `Checked in to ${ev.title}`
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not update check-in."
      );
    } finally {
      setCheckinBusyId(null);
    }
  }

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="h-14 rounded-card bg-surface border border-line animate-pulse" />
        <div className="h-28 rounded-panel bg-surface border border-line animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 h-72 rounded-panel bg-surface border border-line animate-pulse" />
          <div className="lg:col-span-5 h-72 rounded-panel bg-surface border border-line animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !org || !stats) {
    return (
      <ErrorBanner
        title="Unable to load dashboard overview"
        message={error ?? "Missing organization statistics."}
        onRetry={loadData}
      />
    );
  }

  const attendanceSeries = trends?.attendanceByEvent ?? [];
  const ministrySeries = trends?.ministryHealth ?? [];
  const totalGroupRecs = stats.approvedMemberships + stats.pendingRequests;
  const approvedPct =
    totalGroupRecs > 0
      ? Math.round((stats.approvedMemberships / totalGroupRecs) * 100)
      : 100;

  return (
    <div className="space-y-6">
      {/* Clean Stripe / Linear Page Header (no bulky dark hero banner) */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center flex-wrap gap-2 text-xs text-ink-muted">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-success" />
              Live · Supabase PostgreSQL
            </span>
            <span>·</span>
            <span className="px-2 py-0.5 rounded-full bg-brand-soft text-brand-ink text-[11px] font-semibold border border-brand/20">
              {scopeBadgeLabel}
            </span>
          </div>
          <h2 className="mt-1 font-display text-3xl font-semibold tracking-tight text-ink">
            Good to see you, {userFirstName}
          </h2>
          <p className="text-xs text-ink-muted mt-0.5">
            {isMember
              ? `Your personal ministries, family household, and upcoming gatherings at ${org.name}.`
              : isLeader
                ? `Scoped view showing only the ministries, rosters, events, and families you coordinate.`
                : org.description ||
                  `Here is what is happening across ${org.name} today.`}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {onOpenAi && (
            <button
              type="button"
              onClick={onOpenAi}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-control bg-surface border border-line hover:border-brand/40 text-xs font-medium text-ink transition cursor-pointer shadow-card"
            >
              <Sparkles className="w-3.5 h-3.5 text-brand" />
              <span>Ask Taxis AI</span>
            </button>
          )}
          {!isMember && (
            <>
              <button
                type="button"
                onClick={() => onNavigateTab("announcements")}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-control bg-surface border border-line hover:bg-subtle text-xs font-medium text-ink transition cursor-pointer shadow-card"
              >
                <Megaphone className="w-3.5 h-3.5 text-ink-muted" />
                <span>New update</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab("events")}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-control gold-button text-ink-inverse text-xs font-semibold transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New event</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Unified Role-Scoped 4-Column Metric Strip */}
      <section className="bg-surface rounded-panel border border-line shadow-card grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-line-subtle overflow-hidden">
        <button
          type="button"
          onClick={() => onNavigateTab(isMember ? "households" : "members")}
          className="p-5 text-left hover:bg-page/70 transition cursor-pointer group"
        >
          <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
            <span>
              {isMember
                ? "My family members"
                : isLeader
                  ? "My ministry members"
                  : "Total members"}
            </span>
            <ArrowUpRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition text-ink" />
          </div>
          <div className="mt-2 flex items-baseline gap-2.5">
            <span className="text-2xl font-semibold tracking-tight text-ink tabular-nums">
              {stats.members}
            </span>
            <span className="text-[11px] font-medium text-ink-muted">
              {stats.households}{" "}
              {stats.households === 1 ? "household" : "households"}
            </span>
          </div>
          {isManager ? (
            <div className="mt-3 flex items-center gap-2 text-[11px] text-ink-muted">
              <span className="text-pastor font-medium">
                {stats.roleCounts.PASTOR ?? 0} Pastor
              </span>
              <span>·</span>
              <span className="text-ops font-medium">
                {stats.roleCounts.OPERATIONS ?? 0} Ops
              </span>
              <span>·</span>
              <span className="text-leader font-medium">
                {stats.roleCounts.LEADER ?? 0} Leader
              </span>
            </div>
          ) : (
            <p className="mt-3 text-[11px] text-ink-muted">
              {isMember
                ? "Connected in your household"
                : "Approved & pending in your led services"}
            </p>
          )}
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab("groups")}
          className="p-5 text-left hover:bg-page/70 transition cursor-pointer group"
        >
          <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
            <span>
              {isMember
                ? "My ministries"
                : isLeader
                  ? "Led ministries"
                  : "Active ministries"}
            </span>
            <ArrowUpRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition text-ink" />
          </div>
          <div className="mt-2 flex items-baseline gap-2.5">
            <span className="text-2xl font-semibold tracking-tight text-ink tabular-nums">
              {stats.groups}
            </span>
            {!isMember && (
              <span className="text-[11px] font-medium text-success bg-success-soft px-1.5 py-0.5 rounded-full tabular-nums">
                {approvedPct}% approved
              </span>
            )}
          </div>
          <p className="mt-3 text-[11px] text-ink-muted">
            {isMember
              ? "Active ministry memberships"
              : `${stats.approvedMemberships} approved memberships`}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab("groups")}
          className="p-5 text-left hover:bg-page/70 transition cursor-pointer group"
        >
          <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
            <span>
              {isMember
                ? "My join requests"
                : isLeader
                  ? "My approval inbox"
                  : "Approval inbox"}
            </span>
            <ArrowUpRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition text-ink" />
          </div>
          <div className="mt-2 flex items-baseline gap-2.5">
            <span className="text-2xl font-semibold tracking-tight text-ink tabular-nums">
              {stats.pendingRequests}
            </span>
            {stats.pendingRequests > 0 ? (
              <span className="text-[11px] font-medium text-warning bg-warning-soft px-1.5 py-0.5 rounded-full">
                {isMember ? "Awaiting leader" : "Needs review"}
              </span>
            ) : (
              <span className="text-[11px] font-medium text-success bg-success-soft px-1.5 py-0.5 rounded-full">
                {isMember ? "All approved" : "Inbox zero"}
              </span>
            )}
          </div>
          <p className="mt-3 text-[11px] text-ink-muted">
            {isMember
              ? "Your pending ministry applications"
              : isLeader
                ? "Requests for ministries you coordinate"
                : "Waiting for leader or pastor decision"}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab("events")}
          className="p-5 text-left hover:bg-page/70 transition cursor-pointer group"
        >
          <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
            <span>
              {isMember
                ? "My 30-day check-ins"
                : isLeader
                  ? "30-day service check-ins"
                  : "30-day check-ins"}
            </span>
            <ArrowUpRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition text-ink" />
          </div>
          <div className="mt-2 flex items-baseline gap-2.5">
            <span className="text-2xl font-semibold tracking-tight text-ink tabular-nums">
              {stats.attendanceLast30Days}
            </span>
            <span className="text-[11px] font-medium text-brand bg-brand-soft px-1.5 py-0.5 rounded-full tabular-nums">
              {stats.upcomingEvents} upcoming
            </span>
          </div>
          <p className="mt-3 text-[11px] text-ink-muted">
            {isMember
              ? "Your recorded meeting attendance"
              : "Self, roster, photo & household check-ins"}
          </p>
        </button>
      </section>

      {/* Interactive Recharts Analytics Row (Pastor, Operations, and Leader-scoped ONLY) */}
      {canReviewRequests && (
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Area Chart: Attendance Across Gatherings */}
        <div className="lg:col-span-7 bg-surface rounded-panel border border-line shadow-card p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-ink">
                Gathering attendance
              </h3>
              <p className="text-xs text-ink-muted mt-0.5">
                Live check-ins across scheduled and recent parish events
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab("events")}
              className="text-xs font-medium text-ink-muted hover:text-ink transition cursor-pointer"
            >
              Details →
            </button>
          </div>

          <div className="h-52 w-full">
            {attendanceSeries.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-ink-muted">
                Create events and record check-ins to visualize attendance.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={attendanceSeries}
                  margin={{ top: 8, right: 12, left: -22, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="taxisAttend" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#132238" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#b89146" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#e4e1d8"
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: "#6c7a8e" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: "#6c7a8e" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#ffffff",
                      border: "1px solid #e4e1d8",
                      borderRadius: "10px",
                      fontSize: "12px",
                      boxShadow: "0 12px 28px -10px rgba(19,34,56,0.16)",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="attendees"
                    name="Checked in"
                    stroke="#132238"
                    strokeWidth={2.25}
                    fill="url(#taxisAttend)"
                    activeDot={{ r: 5, fill: "#b89146", stroke: "#ffffff", strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Bar Chart: Ministry Roster Health */}
        <div className="lg:col-span-5 bg-surface rounded-panel border border-line shadow-card p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-ink">
                Ministry rosters
              </h3>
              <p className="text-xs text-ink-muted mt-0.5">
                Approved vs pending members per group
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-ink-muted">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-xs bg-navy" />
                Approved
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-xs bg-brand" />
                Pending
              </span>
            </div>
          </div>

          <div className="h-52 w-full">
            {ministrySeries.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-ink-muted">
                No ministries created yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={ministrySeries}
                  margin={{ top: 8, right: 8, left: -24, bottom: 0 }}
                  barGap={6}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#e4e1d8"
                  />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: "#6c7a8e" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: "#6c7a8e" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "#f7f6f2" }}
                    contentStyle={{
                      backgroundColor: "#ffffff",
                      border: "1px solid #e4e1d8",
                      borderRadius: "10px",
                      fontSize: "12px",
                      boxShadow: "0 12px 28px -10px rgba(19,34,56,0.16)",
                    }}
                  />
                  <Bar
                    dataKey="approved"
                    name="Approved"
                    fill="#132238"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={32}
                  />
                  <Bar
                    dataKey="pending"
                    name="Pending"
                    fill="#b89146"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={32}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </section>
      )}

      {/* Actionable Two-Column Workspace: Approval Inbox + Upcoming Gatherings */}
      <section className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {canReviewRequests && (
          <div className="bg-surface rounded-panel border border-line shadow-card overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-line-subtle flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-ink">
                  Approval inbox
                </h3>
                <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-subtle text-ink-secondary tabular-nums">
                  {joinRequests.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab("groups")}
                className="text-xs font-medium text-ink-muted hover:text-ink transition cursor-pointer"
              >
                All ministries →
              </button>
            </div>

            {joinRequests.length === 0 ? (
              <div className="p-10 text-center flex flex-col items-center justify-center flex-1">
                <CheckCircle2 className="w-6 h-6 text-success mb-2" />
                <p className="text-sm font-semibold text-ink">Inbox zero</p>
                <p className="text-xs text-ink-muted mt-0.5">
                  Every ministry join request has been reviewed.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-line-subtle">
                <AnimatePresence initial={false}>
                  {joinRequests.map((req) => {
                    const busy = actionBusyId === req.id;
                    return (
                      <motion.div
                        key={req.id}
                        layout
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, x: 24, height: 0 }}
                        transition={{ duration: 0.2 }}
                        className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-page/60 transition"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar
                            firstName={req.user.firstName}
                            lastName={req.user.lastName}
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-ink truncate">
                              {req.user.firstName} {req.user.lastName}
                            </p>
                            <p className="text-xs text-ink-muted truncate">
                              Requested{" "}
                              <span className="font-medium text-ink-secondary">
                                {req.groupName}
                              </span>{" "}
                              · {formatDate(req.createdAt)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleReviewRequest(req, "APPROVED")}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-control bg-hero hover:bg-hero-elevated text-ink-inverse text-xs font-medium transition disabled:opacity-50 cursor-pointer"
                          >
                            {busy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Check className="w-3.5 h-3.5" />
                            )}
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleReviewRequest(req, "REJECTED")}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-control bg-surface border border-line text-ink-secondary hover:text-danger hover:border-danger/30 text-xs font-medium transition disabled:opacity-50 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            Reject
                          </button>
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>
            )}
          </div>
        )}

        {/* Upcoming Gatherings */}
        <div
          className={`bg-surface rounded-panel border border-line shadow-card overflow-hidden flex flex-col ${
            canReviewRequests ? "" : "xl:col-span-2"
          }`}
        >
          <div className="px-5 py-4 border-b border-line-subtle flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-ink">
                Upcoming gatherings
              </h3>
              <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-subtle text-ink-secondary tabular-nums">
                {upcomingEvents.length}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab("events")}
              className="text-xs font-medium text-ink-muted hover:text-ink transition cursor-pointer"
            >
              Calendar →
            </button>
          </div>

          {upcomingEvents.length === 0 ? (
            <div className="p-10 text-center flex flex-col items-center justify-center flex-1">
              <Calendar className="w-6 h-6 text-ink-muted mb-2" />
              <p className="text-sm font-semibold text-ink">
                No upcoming gatherings
              </p>
              <p className="text-xs text-ink-muted mt-0.5">
                Schedule a liturgy or ministry meeting to enable check-in.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-line-subtle">
              {upcomingEvents.slice(0, 4).map((ev) => {
                const busy = checkinBusyId === ev.id;
                const checked = Boolean(ev.myCheckedInAt);
                return (
                  <div
                    key={ev.id}
                    className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-page/60 transition"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <CalendarDateBlock iso={ev.startsAt} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-medium text-ink truncate">
                            {ev.title}
                          </p>
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-subtle text-ink-secondary">
                            {ev.group ? ev.group.name : "Org-wide"}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-ink-muted">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {formatDateTime(ev.startsAt)}
                          </span>
                          {ev.location && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3 h-3" />
                              {ev.location}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0 self-end sm:self-center">
                      {ev.attendanceCount !== null && (
                        <span className="text-[11px] font-mono text-ink-muted tabular-nums">
                          {ev.attendanceCount} in
                        </span>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleQuickCheckin(ev)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-control text-xs font-medium transition cursor-pointer disabled:opacity-50 ${
                          checked
                            ? "bg-success-soft text-success ring-1 ring-inset ring-success/20 hover:bg-danger-soft hover:text-danger"
                            : "bg-surface border border-line text-ink hover:bg-subtle"
                        }`}
                      >
                        {busy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : checked ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5 text-ink-muted" />
                        )}
                        {checked ? "Checked in" : "Check in"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Latest Announcements Feed */}
      <section className="bg-surface rounded-panel border border-line shadow-card overflow-hidden">
        <div className="px-5 py-4 border-b border-line-subtle flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-ink">
            Recent announcements
          </h3>
          <button
            type="button"
            onClick={() => onNavigateTab("announcements")}
            className="text-xs font-medium text-ink-muted hover:text-ink transition cursor-pointer"
          >
            View all →
          </button>
        </div>

        {announcements.length === 0 ? (
          <div className="p-8 text-center text-xs text-ink-muted">
            No announcements published yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-line-subtle">
            {announcements.slice(0, 4).map((post) => (
              <article
                key={post.id}
                className="p-5 flex flex-col justify-between gap-3 hover:bg-page/50 transition"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-ink truncate">
                      {post.title}
                    </h4>
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-subtle text-ink-secondary shrink-0">
                      {post.group ? post.group.name : "Org-wide"}
                    </span>
                  </div>
                  <p className="text-xs text-ink-secondary line-clamp-2 leading-relaxed">
                    {post.body}
                  </p>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-ink-muted">
                  <Avatar
                    firstName={post.author?.firstName ?? "P"}
                    lastName={post.author?.lastName ?? "S"}
                    size="sm"
                  />
                  <span className="font-medium text-ink-secondary">
                    {post.author
                      ? `${post.author.firstName} ${post.author.lastName}`
                      : "Parish Staff"}
                  </span>
                  <span>·</span>
                  <span>{formatDate(post.publishedAt)}</span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
