"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Users,
  Shield,
  Layers,
  Clock,
  CheckCircle2,
  AlertCircle,
  Plus,
  RefreshCw,
  Search,
  Church,
  ChevronRight,
  UserCheck,
  Building2,
  ArrowRight,
  X,
  Filter,
  Sparkles,
} from "lucide-react";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000";
const ORG_SLUG = "st-mark";

interface ChurchUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  role: "PASTOR" | "LEADER" | "OPERATIONS" | "MEMBER";
  joinedAt: string;
}

interface ChurchGroup {
  id: string;
  organizationId: string;
  name: string;
  description: string | null;
  createdAt: string;
  approvedCount: number;
  pendingCount: number;
}

export default function ChurchDashboard() {
  const [users, setUsers] = useState<ChurchUser[]>([]);
  const [groups, setGroups] = useState<ChurchGroup[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  // Filter & Search states
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedRoleFilter, setSelectedRoleFilter] = useState<string>("ALL");
  const [activeTab, setActiveTab] = useState<"overview" | "members" | "groups">("overview");

  // Join Group Modal State
  const [isJoinModalOpen, setIsJoinModalOpen] = useState<boolean>(false);
  const [selectedGroupToJoin, setSelectedGroupToJoin] = useState<string>("");
  const [selectedUserToJoin, setSelectedUserToJoin] = useState<string>("");
  const [joinSubmitting, setJoinSubmitting] = useState<boolean>(false);
  const [joinFeedback, setJoinFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Active Simulated User
  const [simulatedUserId, setSimulatedUserId] = useState<string>("");

  const fetchData = useCallback(async () => {
    try {
      setRefreshing(true);
      setError(null);

      const [usersRes, groupsRes] = await Promise.all([
        fetch(`${API_BASE}/api/orgs/${ORG_SLUG}/users`),
        fetch(`${API_BASE}/api/orgs/${ORG_SLUG}/groups`),
      ]);

      if (!usersRes.ok || !groupsRes.ok) {
        throw new Error("Unable to fetch data from backend. Please ensure server.js is running.");
      }

      const usersData: ChurchUser[] = await usersRes.json();
      const groupsData: ChurchGroup[] = await groupsRes.json();

      setUsers(usersData);
      setGroups(groupsData);

      // Default simulated user to first user if not set
      if (!simulatedUserId && usersData.length > 0) {
        setSimulatedUserId(usersData[0].id);
      }
    } catch (err) {
      setError(
        err instanceof TypeError
          ? `Cannot connect to backend at ${API_BASE}. Make sure 'node server.js' is running.`
          : err instanceof Error
          ? err.message
          : "Unexpected error"
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [simulatedUserId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Handle Join Group
  const handleJoinGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroupToJoin || !selectedUserToJoin) return;

    setJoinSubmitting(true);
    setJoinFeedback(null);

    try {
      const res = await fetch(`${API_BASE}/api/orgs/${ORG_SLUG}/groups/${selectedGroupToJoin}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: selectedUserToJoin }),
      });

      const data = await res.json();

      if (!res.ok) {
        setJoinFeedback({
          type: "error",
          message: data.error || `Error ${res.status}: Request could not be completed.`,
        });
      } else {
        const joinedUser = users.find((u) => u.id === selectedUserToJoin);
        const groupObj = groups.find((g) => g.id === selectedGroupToJoin);
        setJoinFeedback({
          type: "success",
          message: `Success! ${joinedUser?.firstName || "User"} requested to join ${groupObj?.name || "group"} (Status: PENDING).`,
        });
        // Refresh groups data to update counts
        fetchData();
      }
    } catch (err) {
      setJoinFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Network error trying to join group.",
      });
    } finally {
      setJoinSubmitting(false);
    }
  };

  // Filtered members
  const filteredUsers = useMemo(() => {
    return users.filter((user) => {
      const matchesSearch =
        `${user.firstName} ${user.lastName}`.toLowerCase().includes(searchQuery.toLowerCase()) ||
        user.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
        user.role.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesRole = selectedRoleFilter === "ALL" || user.role === selectedRoleFilter;
      return matchesSearch && matchesRole;
    });
  }, [users, searchQuery, selectedRoleFilter]);

  // Derived counts
  const stats = useMemo(() => {
    const totalMembers = users.length;
    const pastors = users.filter((u) => u.role === "PASTOR").length;
    const leaders = users.filter((u) => u.role === "LEADER").length;
    const membersOnly = users.filter((u) => u.role === "MEMBER").length;
    const totalGroups = groups.length;
    const totalPendingRequests = groups.reduce((acc, g) => acc + (g.pendingCount || 0), 0);
    const totalApprovedMemberships = groups.reduce((acc, g) => acc + (g.approvedCount || 0), 0);

    return {
      totalMembers,
      pastors,
      leaders,
      membersOnly,
      totalGroups,
      totalPendingRequests,
      totalApprovedMemberships,
    };
  }, [users, groups]);

  const activeUserObj = users.find((u) => u.id === simulatedUserId);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            {/* Church Brand & Logo */}
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center text-white shadow-md shadow-indigo-500/20 ring-2 ring-indigo-600/20">
                <Church className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center space-x-2">
                  <h1 className="text-lg font-bold text-slate-900 tracking-tight">Taxis</h1>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-50 font-semibold text-indigo-700 border border-indigo-200/60">
                    St. Mark Church
                  </span>
                </div>
                <p className="text-xs text-slate-500 font-medium">Multi-Tenant Church Operations</p>
              </div>
            </div>

            {/* Quick Actions & User Switcher */}
            <div className="flex items-center space-x-3">
              {/* Simulated User Selector */}
              {users.length > 0 && (
                <div className="hidden sm:flex items-center space-x-2 bg-slate-100/80 px-3 py-1.5 rounded-lg border border-slate-200/80">
                  <span className="text-xs text-slate-500 font-medium">Acting As:</span>
                  <select
                    value={simulatedUserId}
                    onChange={(e) => setSimulatedUserId(e.target.value)}
                    className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none cursor-pointer"
                  >
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.firstName} {u.lastName} ({u.role})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Action: Join Group Modal Trigger */}
              <button
                onClick={() => {
                  if (groups.length > 0) setSelectedGroupToJoin(groups[0].id);
                  if (users.length > 0) setSelectedUserToJoin(simulatedUserId || users[0].id);
                  setJoinFeedback(null);
                  setIsJoinModalOpen(true);
                }}
                className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-all focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Join Ministry</span>
              </button>

              {/* Refresh Button */}
              <button
                onClick={fetchData}
                disabled={refreshing}
                title="Refresh live data"
                className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors border border-slate-200/80"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin text-indigo-600" : ""}`} />
              </button>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 border-t border-slate-100">
          <nav className="flex space-x-6 text-sm font-medium">
            <button
              onClick={() => setActiveTab("overview")}
              className={`py-3 border-b-2 transition-colors flex items-center space-x-2 ${
                activeTab === "overview"
                  ? "border-indigo-600 text-indigo-600 font-semibold"
                  : "border-transparent text-slate-500 hover:text-slate-700"
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>Overview</span>
            </button>
            <button
              onClick={() => setActiveTab("members")}
              className={`py-3 border-b-2 transition-colors flex items-center space-x-2 ${
                activeTab === "members"
                  ? "border-indigo-600 text-indigo-600 font-semibold"
                  : "border-transparent text-slate-500 hover:text-slate-700"
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Members Directory</span>
              <span className="text-xs px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 font-bold">
                {users.length}
              </span>
            </button>
            <button
              onClick={() => setActiveTab("groups")}
              className={`py-3 border-b-2 transition-colors flex items-center space-x-2 ${
                activeTab === "groups"
                  ? "border-indigo-600 text-indigo-600 font-semibold"
                  : "border-transparent text-slate-500 hover:text-slate-700"
              }`}
            >
              <Shield className="w-4 h-4" />
              <span>Ministries & Groups</span>
              <span className="text-xs px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 font-bold">
                {groups.length}
              </span>
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Error Notification Banner */}
        {error && (
          <div className="mb-6 rounded-xl bg-red-50 p-4 border border-red-200 flex items-start space-x-3 text-red-800">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div className="flex-1 text-sm">
              <p className="font-semibold">Backend Connection Issue</p>
              <p className="mt-1 text-red-700">{error}</p>
            </div>
            <button
              onClick={fetchData}
              className="text-xs px-3 py-1.5 bg-red-600 text-white font-medium rounded-md hover:bg-red-700 transition"
            >
              Retry
            </button>
          </div>
        )}

        {/* Loading Skeleton */}
        {loading && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-28 bg-white rounded-xl border border-slate-200/80 p-5 animate-pulse" />
              ))}
            </div>
            <div className="h-72 bg-white rounded-xl border border-slate-200/80 p-6 animate-pulse" />
          </div>
        )}

        {!loading && (
          <>
            {/* OVERVIEW TAB */}
            {activeTab === "overview" && (
              <div className="space-y-8">
                {/* Hero / Greeting Bar */}
                <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-2xl p-6 sm:p-8 text-white shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-6 border border-slate-800">
                  <div>
                    <div className="inline-flex items-center space-x-2 px-2.5 py-1 rounded-full bg-indigo-500/20 text-indigo-300 text-xs font-medium mb-3 border border-indigo-400/20">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Live Tenant: st-mark</span>
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                      St. Mark Church Dashboard
                    </h2>
                    <p className="mt-2 text-slate-300 text-sm max-w-xl leading-relaxed">
                      Real-time leadership hierarchy, members database, and ministry approval queues running directly on SQLite and Express.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 bg-white/5 p-4 rounded-xl border border-white/10 backdrop-blur-sm">
                    <div className="text-left pr-4 border-r border-white/10">
                      <span className="block text-xs text-slate-400 font-medium">Tenant Type</span>
                      <span className="text-sm font-bold text-white">CHURCH</span>
                    </div>
                    <div className="text-left pr-4 border-r border-white/10">
                      <span className="block text-xs text-slate-400 font-medium">Database</span>
                      <span className="text-sm font-bold text-emerald-400 flex items-center space-x-1">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block animate-ping mr-1"></span>
                        SQLite
                      </span>
                    </div>
                    <div className="text-left">
                      <span className="block text-xs text-slate-400 font-medium">Pending Approvals</span>
                      <span className="text-sm font-bold text-amber-400">{stats.totalPendingRequests}</span>
                    </div>
                  </div>
                </div>

                {/* Key Metric Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {/* Card 1: Total Members */}
                  <div className="bg-white rounded-xl p-5 border border-slate-200/80 shadow-xs hover:border-indigo-200 transition">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Total Users
                      </span>
                      <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600">
                        <Users className="w-5 h-5" />
                      </div>
                    </div>
                    <div className="mt-3">
                      <span className="text-3xl font-extrabold text-slate-900">{stats.totalMembers}</span>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 font-medium">
                          {stats.pastors} Pastor
                        </span>
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-medium">
                          {stats.leaders} Leader
                        </span>
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium">
                          {stats.membersOnly} Member
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Card 2: Ministries / Groups */}
                  <div className="bg-white rounded-xl p-5 border border-slate-200/80 shadow-xs hover:border-indigo-200 transition">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Active Groups
                      </span>
                      <div className="p-2 rounded-lg bg-emerald-50 text-emerald-600">
                        <Shield className="w-5 h-5" />
                      </div>
                    </div>
                    <div className="mt-3">
                      <span className="text-3xl font-extrabold text-slate-900">{stats.totalGroups}</span>
                      <p className="mt-2 text-xs text-slate-500 font-medium flex items-center">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 mr-1" />
                        {stats.totalApprovedMemberships} approved group member(s)
                      </p>
                    </div>
                  </div>

                  {/* Card 3: Pending Queue */}
                  <div className="bg-white rounded-xl p-5 border border-slate-200/80 shadow-xs hover:border-amber-200 transition">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Pending Requests
                      </span>
                      <div className="p-2 rounded-lg bg-amber-50 text-amber-600">
                        <Clock className="w-5 h-5" />
                      </div>
                    </div>
                    <div className="mt-3">
                      <div className="flex items-baseline space-x-2">
                        <span className="text-3xl font-extrabold text-slate-900">{stats.totalPendingRequests}</span>
                        {stats.totalPendingRequests > 0 && (
                          <span className="text-xs font-semibold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full">
                            Needs Review
                          </span>
                        )}
                      </div>
                      <p className="mt-2 text-xs text-slate-500 font-medium">
                        Waiting for group leader approval
                      </p>
                    </div>
                  </div>

                  {/* Card 4: Architecture & Backend */}
                  <div className="bg-white rounded-xl p-5 border border-slate-200/80 shadow-xs hover:border-indigo-200 transition">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Backend API
                      </span>
                      <div className="p-2 rounded-lg bg-sky-50 text-sky-600">
                        <Building2 className="w-5 h-5" />
                      </div>
                    </div>
                    <div className="mt-3">
                      <div className="flex items-center space-x-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                        <span className="text-base font-bold text-slate-900">Express :5000</span>
                      </div>
                      <p className="mt-2 text-xs text-slate-500 font-medium">
                        Strict multi-tenant organization isolation
                      </p>
                    </div>
                  </div>
                </div>

                {/* Two-Column Layout: Groups & Member Spotlight */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                  {/* Left (2 cols): Ministries & Interactive Join */}
                  <div className="lg:col-span-2 space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-lg font-bold text-slate-900">Church Ministries</h3>
                        <p className="text-xs text-slate-500 font-medium">
                          Active ministries and group membership status
                        </p>
                      </div>
                      <button
                        onClick={() => {
                          if (groups.length > 0) setSelectedGroupToJoin(groups[0].id);
                          if (users.length > 0) setSelectedUserToJoin(simulatedUserId || users[0].id);
                          setJoinFeedback(null);
                          setIsJoinModalOpen(true);
                        }}
                        className="inline-flex items-center space-x-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800"
                      >
                        <span>Request to Join</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {groups.map((group) => (
                        <div
                          key={group.id}
                          className="bg-white rounded-xl p-5 border border-slate-200/80 shadow-xs hover:shadow-md transition flex flex-col justify-between"
                        >
                          <div>
                            <div className="flex items-start justify-between">
                              <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold text-sm">
                                {group.name.slice(0, 2).toUpperCase()}
                              </div>
                              <span className="text-[11px] font-semibold text-slate-400">
                                Created {new Date(group.createdAt).toLocaleDateString()}
                              </span>
                            </div>
                            <h4 className="mt-3 font-bold text-slate-900 text-base">{group.name}</h4>
                            <p className="mt-1 text-xs text-slate-600 line-clamp-2">
                              {group.description || "No description provided."}
                            </p>
                          </div>

                          <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between">
                            <div className="flex items-center space-x-2">
                              <span className="inline-flex items-center text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md">
                                <UserCheck className="w-3.5 h-3.5 mr-1" />
                                {group.approvedCount} Approved
                              </span>
                              {group.pendingCount > 0 && (
                                <span className="inline-flex items-center text-xs font-semibold text-amber-700 bg-amber-50 px-2 py-1 rounded-md">
                                  <Clock className="w-3.5 h-3.5 mr-1" />
                                  {group.pendingCount} Pending
                                </span>
                              )}
                            </div>

                            <button
                              onClick={() => {
                                setSelectedGroupToJoin(group.id);
                                if (users.length > 0) setSelectedUserToJoin(simulatedUserId || users[0].id);
                                setJoinFeedback(null);
                                setIsJoinModalOpen(true);
                              }}
                              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center space-x-1"
                            >
                              <span>Join</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}

                      {groups.length === 0 && (
                        <div className="col-span-2 p-8 text-center bg-white rounded-xl border border-dashed border-slate-300">
                          <p className="text-sm text-slate-500">No ministries found.</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right (1 col): Leadership & Quick User Overview */}
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-lg font-bold text-slate-900">Leadership Roster</h3>
                        <p className="text-xs text-slate-500 font-medium">St. Mark primary roles</p>
                      </div>
                      <button
                        onClick={() => setActiveTab("members")}
                        className="text-xs font-semibold text-indigo-600 hover:text-indigo-800"
                      >
                        View All
                      </button>
                    </div>

                    <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs divide-y divide-slate-100 overflow-hidden">
                      {users.map((user) => (
                        <div key={user.id} className="p-4 flex items-center justify-between hover:bg-slate-50/80 transition">
                          <div className="flex items-center space-x-3">
                            <div
                              className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs ${
                                user.role === "PASTOR"
                                  ? "bg-purple-100 text-purple-700"
                                  : user.role === "LEADER"
                                  ? "bg-blue-100 text-blue-700"
                                  : "bg-slate-100 text-slate-700"
                              }`}
                            >
                              {user.firstName[0]}
                              {user.lastName[0]}
                            </div>
                            <div>
                              <p className="text-sm font-semibold text-slate-900 leading-tight">
                                {user.firstName} {user.lastName}
                              </p>
                              <p className="text-xs text-slate-500 font-mono mt-0.5">{user.email}</p>
                            </div>
                          </div>
                          <span
                            className={`text-[11px] font-bold px-2 py-0.5 rounded-full ring-1 ring-inset ${
                              user.role === "PASTOR"
                                ? "bg-purple-50 text-purple-700 ring-purple-600/20"
                                : user.role === "LEADER"
                                ? "bg-blue-50 text-blue-700 ring-blue-600/20"
                                : "bg-slate-50 text-slate-600 ring-slate-500/20"
                            }`}
                          >
                            {user.role}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* MEMBERS DIRECTORY TAB */}
            {activeTab === "members" && (
              <div className="space-y-6">
                {/* Search & Filter Header */}
                <div className="bg-white rounded-xl p-4 sm:p-5 border border-slate-200/80 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
                  {/* Search Bar */}
                  <div className="relative w-full sm:w-80">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search member by name or email..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  {/* Role Filter Pills */}
                  <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
                    <span className="text-xs text-slate-500 font-medium mr-1 flex items-center">
                      <Filter className="w-3.5 h-3.5 mr-1" /> Filter:
                    </span>
                    {["ALL", "PASTOR", "LEADER", "MEMBER"].map((role) => (
                      <button
                        key={role}
                        onClick={() => setSelectedRoleFilter(role)}
                        className={`text-xs px-3 py-1.5 rounded-lg font-semibold transition ${
                          selectedRoleFilter === role
                            ? "bg-indigo-600 text-white shadow-xs"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200/80"
                        }`}
                      >
                        {role === "ALL" ? "All Roles" : role}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Members Table */}
                <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
                  <table className="min-w-full divide-y divide-slate-200 text-left">
                    <thead className="bg-slate-50/80 text-xs font-bold text-slate-600 uppercase tracking-wider">
                      <tr>
                        <th className="py-3.5 px-6">Member</th>
                        <th className="py-3.5 px-6">Organization Role</th>
                        <th className="py-3.5 px-6">Email Address</th>
                        <th className="py-3.5 px-6">Member Since</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {filteredUsers.map((user) => (
                        <tr key={user.id} className="hover:bg-slate-50/60 transition">
                          <td className="py-4 px-6">
                            <div className="flex items-center space-x-3">
                              <div
                                className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs ${
                                  user.role === "PASTOR"
                                    ? "bg-purple-100 text-purple-700"
                                    : user.role === "LEADER"
                                    ? "bg-blue-100 text-blue-700"
                                    : "bg-slate-100 text-slate-700"
                                }`}
                              >
                                {user.firstName[0]}
                                {user.lastName[0]}
                              </div>
                              <div>
                                <p className="font-semibold text-slate-900">
                                  {user.firstName} {user.lastName}
                                </p>
                                <span className="text-xs text-slate-400 font-mono">ID: {user.id.slice(0, 8)}...</span>
                              </div>
                            </div>
                          </td>
                          <td className="py-4 px-6">
                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold ring-1 ring-inset ${
                                user.role === "PASTOR"
                                  ? "bg-purple-50 text-purple-700 ring-purple-600/20"
                                  : user.role === "LEADER"
                                  ? "bg-blue-50 text-blue-700 ring-blue-600/20"
                                  : "bg-slate-50 text-slate-600 ring-slate-500/20"
                              }`}
                            >
                              {user.role}
                            </span>
                          </td>
                          <td className="py-4 px-6 text-slate-600 font-mono text-xs">{user.email}</td>
                          <td className="py-4 px-6 text-slate-500 text-xs">
                            {new Date(user.joinedAt).toLocaleDateString(undefined, {
                              year: "numeric",
                              month: "short",
                              day: "numeric",
                            })}
                          </td>
                        </tr>
                      ))}

                      {filteredUsers.length === 0 && (
                        <tr>
                          <td colSpan={4} className="py-12 text-center text-slate-500 text-sm">
                            No members found matching &quot;{searchQuery}&quot;.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* MINISTRIES & GROUPS TAB */}
            {activeTab === "groups" && (
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-xl font-bold text-slate-900">Ministries & Activity Groups</h3>
                    <p className="text-xs text-slate-500 font-medium">
                      Manage ministry rosters and handle incoming join requests
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      if (groups.length > 0) setSelectedGroupToJoin(groups[0].id);
                      if (users.length > 0) setSelectedUserToJoin(simulatedUserId || users[0].id);
                      setJoinFeedback(null);
                      setIsJoinModalOpen(true);
                    }}
                    className="inline-flex items-center space-x-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold shadow-xs transition"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Submit Join Request</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {groups.map((group) => (
                    <div
                      key={group.id}
                      className="bg-white rounded-xl border border-slate-200/80 p-6 shadow-xs flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-mono font-semibold text-slate-400">
                            ID: {group.id.slice(0, 8)}...
                          </span>
                          <span className="text-xs text-slate-400 font-medium">
                            {new Date(group.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                        <h4 className="mt-3 text-lg font-bold text-slate-900">{group.name}</h4>
                        <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                          {group.description || "No description provided for this group."}
                        </p>
                      </div>

                      <div className="mt-6 pt-4 border-t border-slate-100">
                        <div className="grid grid-cols-2 gap-3 mb-4">
                          <div className="bg-emerald-50/70 p-3 rounded-lg border border-emerald-100">
                            <span className="text-[11px] font-semibold text-emerald-800 uppercase tracking-wide block">
                              Approved
                            </span>
                            <span className="text-xl font-black text-emerald-900 mt-1 block">
                              {group.approvedCount}
                            </span>
                          </div>
                          <div className="bg-amber-50/70 p-3 rounded-lg border border-amber-100">
                            <span className="text-[11px] font-semibold text-amber-800 uppercase tracking-wide block">
                              Pending
                            </span>
                            <span className="text-xl font-black text-amber-900 mt-1 block">
                              {group.pendingCount}
                            </span>
                          </div>
                        </div>

                        <button
                          onClick={() => {
                            setSelectedGroupToJoin(group.id);
                            if (users.length > 0) setSelectedUserToJoin(simulatedUserId || users[0].id);
                            setJoinFeedback(null);
                            setIsJoinModalOpen(true);
                          }}
                          className="w-full py-2 bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 rounded-lg text-xs font-bold transition flex items-center justify-center space-x-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Request to Join Group</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* MODAL: Request to Join a Group */}
      {isJoinModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200/80 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Request to Join Ministry</h3>
                <p className="text-xs text-slate-500">Creates a PENDING GroupMember record in SQLite</p>
              </div>
              <button
                onClick={() => setIsJoinModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleJoinGroup} className="p-6 space-y-4">
              {joinFeedback && (
                <div
                  className={`p-3 rounded-lg text-xs font-medium border flex items-start space-x-2 ${
                    joinFeedback.type === "success"
                      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                      : "bg-red-50 text-red-800 border-red-200"
                  }`}
                >
                  {joinFeedback.type === "success" ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  )}
                  <span>{joinFeedback.message}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                  Target Ministry / Group
                </label>
                <select
                  value={selectedGroupToJoin}
                  onChange={(e) => setSelectedGroupToJoin(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                >
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                  Requesting Member
                </label>
                <select
                  value={selectedUserToJoin}
                  onChange={(e) => setSelectedUserToJoin(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                >
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.firstName} {u.lastName} ({u.role} - {u.email})
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-slate-500">
                  Calls <code className="bg-slate-100 px-1 py-0.5 rounded text-indigo-700">POST /api/orgs/st-mark/groups/:groupId/join</code>
                </p>
              </div>

              <div className="pt-3 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsJoinModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg transition"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={joinSubmitting}
                  className="px-4 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg shadow-xs transition flex items-center space-x-1.5 disabled:opacity-50"
                >
                  {joinSubmitting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Submitting...</span>
                    </>
                  ) : (
                    <span>Submit Request</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
