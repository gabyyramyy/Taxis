"use client";

import { useCallback, useEffect, useState } from "react";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000";
const ORG_SLUG = "st-mark"; // Hardcoded until authentication exists

type User = {
  id: string;
  firstName: string;
  lastName: string;
  role: string;
};

const roleStyles: Record<string, string> = {
  PASTOR: "bg-purple-50 text-purple-700 ring-purple-600/20",
  LEADER: "bg-blue-50 text-blue-700 ring-blue-600/20",
  OPERATIONS: "bg-amber-50 text-amber-700 ring-amber-600/20",
  MEMBER: "bg-gray-50 text-gray-600 ring-gray-500/20",
};

import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function MembersPage() {
  const [users, setUsers] = useState<User[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0); // bump to re-run the fetch

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        const res = await fetch(`${API_URL}/api/orgs/${ORG_SLUG}/users`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          throw new Error(body?.error ?? `Request failed with status ${res.status}`);
        }
        setUsers(await res.json());
      } catch (err) {
        if (controller.signal.aborted) return; // component unmounted or retrying
        setError(
          err instanceof TypeError
            ? `Could not reach the server at ${API_URL}. Is the backend running?`
            : err instanceof Error
              ? err.message
              : "Something went wrong"
        );
      }
    }

    load();
    return () => controller.abort();
  }, [attempt]);

  const retry = useCallback(() => {
    setError(null);
    setUsers(null);
    setAttempt((n) => n + 1);
  }, []);

  const loading = users === null && error === null;

  return (
    <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-6">
        <Link
          href="/"
          className="inline-flex items-center text-xs font-semibold text-indigo-600 hover:text-indigo-800 transition"
        >
          <ArrowLeft className="w-3.5 h-3.5 mr-1" />
          <span>Back to St. Mark Dashboard</span>
        </Link>
      </div>

      <h1 className="text-3xl font-bold tracking-tight text-gray-900">Members Directory</h1>
      <p className="mt-1 text-sm text-gray-500">Everyone in the St. Mark Church organization.</p>

      <div className="mt-8 overflow-hidden rounded-lg bg-white shadow ring-1 ring-black/5">
        {error ? (
          <div role="alert" className="p-6 text-center">
            <p className="text-sm font-medium text-red-700">{error}</p>
            <button
              type="button"
              onClick={retry}
              className="mt-4 rounded-md bg-indigo-600 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500"
            >
              Try again
            </button>
          </div>
        ) : (
          <table className="min-w-full divide-y divide-gray-300">
            <thead className="bg-gray-50">
              <tr>
                <th scope="col" className="py-3.5 pl-4 pr-3 text-left text-sm font-semibold text-gray-900 sm:pl-6">
                  First Name
                </th>
                <th scope="col" className="px-3 py-3.5 text-left text-sm font-semibold text-gray-900">
                  Last Name
                </th>
                <th scope="col" className="px-3 py-3.5 text-left text-sm font-semibold text-gray-900">
                  Role
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 bg-white" aria-busy={loading}>
              {loading &&
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i} aria-hidden="true">
                    {[0, 1, 2].map((c) => (
                      <td key={c} className="px-3 py-4 first:pl-4 sm:first:pl-6">
                        <div className="h-4 w-24 animate-pulse rounded bg-gray-200" />
                      </td>
                    ))}
                  </tr>
                ))}

              {users?.map((user) => (
                <tr key={user.id}>
                  <td className="whitespace-nowrap py-4 pl-4 pr-3 text-sm font-medium text-gray-900 sm:pl-6">
                    {user.firstName}
                  </td>
                  <td className="whitespace-nowrap px-3 py-4 text-sm text-gray-900">{user.lastName}</td>
                  <td className="whitespace-nowrap px-3 py-4 text-sm">
                    <span
                      className={`inline-flex items-center rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset ${
                        roleStyles[user.role] ?? roleStyles.MEMBER
                      }`}
                    >
                      {user.role}
                    </span>
                  </td>
                </tr>
              ))}

              {users?.length === 0 && (
                <tr>
                  <td colSpan={3} className="py-6 text-center text-sm text-gray-500">
                    No members found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>
    </main>
  );
}

