"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Filter,
  Loader2,
  ScanFace,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { api } from "@/lib/api";
import type { OrgMember, OrgRole } from "@/lib/types";
import { FaceEnrollModal } from "./FaceEnrollModal";
import {
  Avatar,
  EmptyState,
  ErrorBanner,
  Modal,
  RoleBadge,
  TableSkeleton,
  formatDate,
} from "@/components/ui";

const ROLE_FILTERS: Array<"ALL" | OrgRole> = [
  "ALL",
  "PASTOR",
  "OPERATIONS",
  "LEADER",
  "MEMBER",
];

const ASSIGNABLE_ROLES: OrgRole[] = ["PASTOR", "OPERATIONS", "LEADER", "MEMBER"];

interface MembersTabProps {
  slug: string;
  myRole: OrgRole;
  currentUserId: string;
  refreshKey: number;
  onDataMutated?: () => void;
  onSelfRemoved?: () => void;
}

export function MembersTab({
  slug,
  myRole,
  currentUserId,
  refreshKey,
  onDataMutated,
  onSelfRemoved,
}: MembersTabProps) {
  const isPastor = myRole === "PASTOR";
  const canRemoveOthers = myRole === "PASTOR" || myRole === "OPERATIONS";
  const canEnrollScopedFaces = canRemoveOthers || myRole === "LEADER";

  const [members, setMembers] = useState<OrgMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [faceEnrollMember, setFaceEnrollMember] = useState<OrgMember | null>(
    null
  );

  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<"ALL" | OrgRole>("ALL");
  const [updatingRoleId, setUpdatingRoleId] = useState<string | null>(null);

  const [memberToRemove, setMemberToRemove] = useState<OrgMember | null>(null);
  const [removing, setRemoving] = useState(false);

  const [attempt, setAttempt] = useState(0);

  const loadMembers = useCallback(() => {
    setLoading(true);
    setError(null);
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      try {
        const data = await api.getUsers(slug);
        if (cancelled) return;
        setMembers(data);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load members directory."
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    run();
    return () => {
      cancelled = true;
    };
  }, [slug, refreshKey, attempt]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return members.filter((member) => {
      const matchesRole = roleFilter === "ALL" || member.role === roleFilter;
      if (!matchesRole) return false;
      if (!q) return true;
      const fullName = `${member.firstName} ${member.lastName}`.toLowerCase();
      const email = (member.email ?? "").toLowerCase();
      return (
        fullName.includes(q) ||
        email.includes(q) ||
        member.role.toLowerCase().includes(q)
      );
    });
  }, [members, searchQuery, roleFilter]);

  async function handleRoleChange(member: OrgMember, newRole: OrgRole) {
    if (member.role === newRole) return;
    setActionError(null);
    setUpdatingRoleId(member.id);
    try {
      await api.updateMemberRole(slug, member.id, newRole);
      setMembers((prev) =>
        prev.map((m) => (m.id === member.id ? { ...m, role: newRole } : m))
      );
      onDataMutated?.();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to update role."
      );
    } finally {
      setUpdatingRoleId(null);
    }
  }

  function canRemoveMember(member: OrgMember): boolean {
    if (member.id === currentUserId) return false;
    if (myRole === "PASTOR") return true;
    if (myRole === "OPERATIONS") return member.role !== "PASTOR";
    return false;
  }

  async function confirmRemove() {
    if (!memberToRemove) return;
    setRemoving(true);
    setActionError(null);
    try {
      await api.removeMember(slug, memberToRemove.id);
      const removedSelf = memberToRemove.id === currentUserId;
      setMembers((prev) => prev.filter((m) => m.id !== memberToRemove.id));
      setMemberToRemove(null);
      if (removedSelf) {
        onSelfRemoved?.();
      } else {
        onDataMutated?.();
      }
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to remove member."
      );
      setMemberToRemove(null);
    } finally {
      setRemoving(false);
    }
  }

  return (
    <div className="space-y-6">
      {myRole === "LEADER" && (
        <div className="px-4 py-2.5 rounded-card bg-brand-soft/70 border border-brand/25 text-xs text-brand-ink flex items-center gap-2">
          <Users className="w-4 h-4 text-brand shrink-0" />
          <span>
            <strong>Ministry-scoped directory:</strong> You are only seeing members belonging to the ministries you coordinate.
          </span>
        </div>
      )}
      {/* Header & Controls */}
      <div className="bg-surface rounded-card p-4 sm:p-5 border border-line shadow-card flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="relative w-full lg:w-80">
          <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by name, email, or role..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-page border border-line rounded-control text-sm text-ink placeholder:text-ink-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-ink-muted font-medium mr-1 inline-flex items-center gap-1">
            <Filter className="w-3.5 h-3.5" />
            Role:
          </span>
          {ROLE_FILTERS.map((role) => (
            <button
              key={role}
              type="button"
              onClick={() => setRoleFilter(role)}
              className={`text-xs px-3 py-1.5 rounded-control font-semibold transition cursor-pointer ${
                roleFilter === role
                  ? "bg-brand text-ink-inverse"
                  : "bg-subtle text-ink-secondary hover:bg-brand-soft hover:text-brand-ink"
              }`}
            >
              {role === "ALL" ? "All Roles" : role}
            </button>
          ))}
        </div>
      </div>

      {actionError && (
        <ErrorBanner title="Action failed" message={actionError} />
      )}

      {error ? (
        <ErrorBanner
          title="Could not load members"
          message={error}
          onRetry={loadMembers}
        />
      ) : loading ? (
        <TableSkeleton rows={5} />
      ) : filteredMembers.length === 0 ? (
        <EmptyState
          icon={<Users className="w-5 h-5" />}
          title="No matching members"
          description={
            searchQuery || roleFilter !== "ALL"
              ? "Try adjusting your search query or selected role filter."
              : "No members have joined this organization yet."
          }
        />
      ) : (
        <div className="bg-surface rounded-card border border-line shadow-card overflow-x-auto">
          <table className="min-w-full divide-y divide-line text-left">
            <thead className="bg-subtle text-xs font-bold text-ink-secondary uppercase tracking-wider">
              <tr>
                <th className="py-3.5 px-6">Member</th>
                <th className="py-3.5 px-6">Organization Role</th>
                <th className="py-3.5 px-6">Email Address</th>
                <th className="py-3.5 px-6">Face Check-In</th>
                <th className="py-3.5 px-6">Joined</th>
                {canRemoveOthers && (
                  <th className="py-3.5 px-6 text-right">Actions</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-line-subtle text-sm">
              {filteredMembers.map((member) => {
                const isSelf = member.id === currentUserId;
                const roleBusy = updatingRoleId === member.id;
                const removable = canRemoveMember(member);

                return (
                  <tr key={member.id} className="hover:bg-page/60 transition">
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-3">
                        <Avatar
                          firstName={member.firstName}
                          lastName={member.lastName}
                          avatarUrl={member.avatarUrl}
                          role={member.role}
                        />
                        <div>
                          <p className="font-semibold text-ink">
                            {member.firstName} {member.lastName}
                            {isSelf && (
                              <span className="ml-2 text-[11px] font-medium px-1.5 py-0.5 rounded-control bg-brand-soft text-brand-ink">
                                You
                              </span>
                            )}
                          </p>
                          <span className="text-xs text-ink-muted font-mono">
                            {member.id.slice(0, 8)}
                          </span>
                        </div>
                      </div>
                    </td>

                    <td className="py-4 px-6">
                      {isPastor ? (
                        <div className="inline-flex items-center gap-2">
                          <select
                            aria-label={`Change role for ${member.firstName} ${member.lastName}`}
                            value={member.role}
                            disabled={roleBusy}
                            onChange={(e) =>
                              handleRoleChange(
                                member,
                                e.target.value as OrgRole
                              )
                            }
                            className="px-2.5 py-1.5 rounded-control border border-line bg-page text-xs font-semibold text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand cursor-pointer disabled:opacity-50"
                          >
                            {ASSIGNABLE_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                          {roleBusy && (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-brand" />
                          )}
                        </div>
                      ) : (
                        <RoleBadge role={member.role} />
                      )}
                    </td>

                    <td className="py-4 px-6 text-xs">
                      {member.email ? (
                        <span className="font-mono text-ink-secondary">
                          {member.email}
                        </span>
                      ) : (
                        <span className="italic text-ink-muted">Hidden</span>
                      )}
                    </td>

                    <td className="py-4 px-6 text-xs whitespace-nowrap">
                      {canEnrollScopedFaces || isSelf ? (
                        <button
                          type="button"
                          onClick={() => setFaceEnrollMember(member)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-control text-xs font-semibold transition cursor-pointer ${
                            member.faceEnrolledAt
                              ? "bg-success-soft text-success ring-1 ring-inset ring-success/20 hover:opacity-90"
                              : "bg-page border border-line text-ink-secondary hover:border-brand/40 hover:text-brand"
                          }`}
                        >
                          {member.faceEnrolledAt ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Enrolled
                            </>
                          ) : (
                            <>
                              <Camera className="w-3.5 h-3.5" />
                              Enroll Face
                            </>
                          )}
                        </button>
                      ) : member.faceEnrolledAt ? (
                        <span className="inline-flex items-center gap-1 text-success font-semibold">
                          <ScanFace className="w-3.5 h-3.5" />
                          Enrolled
                        </span>
                      ) : (
                        <span className="text-ink-muted">—</span>
                      )}
                    </td>

                    <td className="py-4 px-6 text-xs text-ink-muted whitespace-nowrap">
                      {formatDate(member.joinedAt)}
                    </td>

                    {canRemoveOthers && (
                      <td className="py-4 px-6 text-right whitespace-nowrap">
                        {removable ? (
                          <button
                            type="button"
                            onClick={() => setMemberToRemove(member)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-control text-xs font-semibold text-danger bg-danger-soft hover:bg-danger hover:text-ink-inverse transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remove
                          </button>
                        ) : (
                          <span className="text-xs text-ink-muted">—</span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Face Recognition Enrollment Modal */}
      <FaceEnrollModal
        key={faceEnrollMember?.id ?? "closed"}
        slug={slug}
        member={faceEnrollMember}
        onClose={() => setFaceEnrollMember(null)}
        onUpdated={async () => {
          await loadMembers();
          onDataMutated?.();
        }}
      />

      {/* Remove Member Confirmation Modal */}
      <Modal
        open={Boolean(memberToRemove)}
        onClose={() => !removing && setMemberToRemove(null)}
        title="Remove member"
        subtitle="This will remove the user from this organization and its ministries."
      >
        {memberToRemove && (
          <div className="space-y-5">
            <p className="text-sm text-ink-secondary">
              Are you sure you want to remove{" "}
              <span className="font-bold text-ink">
                {memberToRemove.firstName} {memberToRemove.lastName}
              </span>{" "}
              ({memberToRemove.role}) from this organization?
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={removing}
                onClick={() => setMemberToRemove(null)}
                className="px-4 py-2 rounded-control border border-line bg-surface text-xs font-semibold text-ink-secondary hover:bg-subtle transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={removing}
                onClick={confirmRemove}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-control bg-danger text-ink-inverse text-xs font-semibold hover:opacity-90 transition disabled:opacity-50 cursor-pointer"
              >
                {removing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Remove member
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
