"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Clock, Plus, RefreshCw, Users } from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000";
const ORG_SLUG = "st-mark"; // Hardcoded until authentication exists

type User = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: string;
};

type Group = {
  id: string;
  name: string;
  description: string | null;
  approvedCount: number;
  pendingCount: number;
};

// What we know about the selected user's membership in a group.
// The backend has no "my memberships" endpoint yet, so this is learned from
// join responses (201 = PENDING, 409 = tells us the existing status).
type JoinState = "idle" | "submitting" | "PENDING" | "APPROVED" | "REJECTED";

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${API_URL}${path}`);
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error ?? `Request failed with status ${res.status}`);
  }
  return res.json();
}

export default function GroupsPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  // Keyed by `${userId}:${groupId}` so switching users shows their own state
  const [joinStates, setJoinStates] = useState<Record<string, JoinState>>({});

  useEffect(() => {
    let cancelled = false;

    Promise.all([
      getJson<User[]>(`/api/orgs/${ORG_SLUG}/users`),
      getJson<Group[]>(`/api/orgs/${ORG_SLUG}/groups`),
    ])
      .then(([usersData, groupsData]) => {
        if (cancelled) return;
        setUsers(usersData);
        setGroups(groupsData);
        // Default to the seeded regular MEMBER, otherwise the first user
        setSelectedUserId(
          (current) =>
            current ||
            (usersData.find((u) => u.role === "MEMBER") ?? usersData[0])?.id ||
            ""
        );
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof TypeError
            ? `Could not reach the server at ${API_URL}. Is the backend running?`
            : err instanceof Error
              ? err.message
              : "Something went wrong"
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [attempt]);

  function retry() {
    setError(null);
    setLoading(true);
    setAttempt((n) => n + 1);
  }

  function setJoinState(groupId: string, state: JoinState) {
    setJoinStates((prev) => ({ ...prev, [`${selectedUserId}:${groupId}`]: state }));
  }

  async function requestToJoin(group: Group) {
    if (!selectedUserId) return;
    setJoinState(group.id, "submitting");

    try {
      const res = await fetch(`${API_URL}/api/orgs/${ORG_SLUG}/groups/${group.id}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: selectedUserId }),
      });
      const body = await res.json().catch(() => null);

      if (res.status === 201) {
        setJoinState(group.id, "PENDING");
        // Reflect the new pending request in the card's counter
        setGroups((prev) =>
          prev.map((g) => (g.id === group.id ? { ...g, pendingCount: g.pendingCount + 1 } : g))
        );
        return;
      }

      if (res.status === 409) {
        // e.g. "User already has a PENDING membership in this group"
        const existing = /(PENDING|APPROVED|REJECTED)/.exec(body?.error ?? "")?.[1] as
          | JoinState
          | undefined;
        setJoinState(group.id, existing ?? "PENDING");
        alert(body?.error ?? "You have already requested to join this group.");
        return;
      }

      setJoinState(group.id, "idle");
      alert(body?.error ?? `Request failed with status ${res.status}`);
    } catch {
      setJoinState(group.id, "idle");
      alert(`Could not reach the server at ${API_URL}. Is the backend running?`);
    }
  }

  const selectedUser = users.find((u) => u.id === selectedUserId);

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <Link
        href="/"
        className="inline-flex items-center text-xs font-semibold text-indigo-600 hover:text-indigo-800"
      >
        <ArrowLeft className="mr-1 h-3.5 w-3.5" />
        Back to dashboard
      </Link>

      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Groups</h1>
          <p className="mt-1 text-sm text-slate-500">Ministries and groups at St. Mark Church.</p>
        </div>

        {/* Simulated login */}
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <label htmlFor="acting-as" className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
            Acting as
          </label>
          <select
            id="acting-as"
            value={selectedUserId}
            onChange={(e) => setSelectedUserId(e.target.value)}
            disabled={users.length === 0}
            className="mt-1 w-64 rounded-md border border-slate-300 bg-slate-50 px-2 py-1.5 text-sm font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.firstName} {u.lastName} ({u.role})
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div role="alert" className="mt-8 rounded-xl border border-red-200 bg-red-50 p-6 text-center">
          <p className="text-sm font-medium text-red-700">{error}</p>
          <button
            type="button"
            onClick={retry}
            className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-2 text-sm font-semibold text-white hover:bg-red-700"
          >
            <RefreshCw className="h-4 w-4" />
            Try again
          </button>
        </div>
      )}

      {loading && !error && (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-48 animate-pulse rounded-xl border border-slate-200 bg-white p-6">
              <div className="h-5 w-1/2 rounded bg-slate-200" />
              <div className="mt-4 h-3 w-full rounded bg-slate-100" />
              <div className="mt-2 h-3 w-4/5 rounded bg-slate-100" />
            </div>
          ))}
        </div>
      )}

      {!loading && !error && groups.length === 0 && (
        <p className="mt-8 rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          This church has no groups yet.
        </p>
      )}

      {!loading && !error && groups.length > 0 && (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {groups.map((group) => {
            const state = joinStates[`${selectedUserId}:${group.id}`] ?? "idle";
            return (
              <div
                key={group.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 shadow-sm transition hover:shadow-md"
              >
                <div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-sm font-bold text-indigo-700">
                    {group.name.slice(0, 2).toUpperCase()}
                  </div>
                  <h2 className="mt-4 text-lg font-semibold text-slate-900">{group.name}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {group.description || "No description provided."}
                  </p>
                  <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
                    <Users className="h-3.5 w-3.5" />
                    {group.approvedCount} member{group.approvedCount === 1 ? "" : "s"}
                    {group.pendingCount > 0 && ` · ${group.pendingCount} pending`}
                  </p>
                </div>

                <JoinButton
                  state={state}
                  disabled={!selectedUser}
                  onClick={() => requestToJoin(group)}
                />
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}

function JoinButton({
  state,
  disabled,
  onClick,
}: {
  state: JoinState;
  disabled: boolean;
  onClick: () => void;
}) {
  const base =
    "mt-6 inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition";

  if (state === "PENDING") {
    return (
      <button type="button" disabled className={`${base} cursor-default bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20`}>
        <Clock className="h-4 w-4" />
        Pending Approval
      </button>
    );
  }
  if (state === "APPROVED") {
    return (
      <button type="button" disabled className={`${base} cursor-default bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20`}>
        <Check className="h-4 w-4" />
        Member
      </button>
    );
  }
  if (state === "REJECTED") {
    return (
      <button type="button" disabled className={`${base} cursor-default bg-slate-100 text-slate-500`}>
        Request Declined
      </button>
    );
  }

  const submitting = state === "submitting";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || submitting}
      className={`${base} bg-indigo-600 text-white shadow-sm hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60`}
    >
      {submitting ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
      {submitting ? "Sending..." : "Request to Join"}
    </button>
  );
}

