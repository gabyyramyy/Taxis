"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Check,
  Clock,
  Crown,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Shield,
  Trash2,
  UserCheck,
  UserMinus,
  Users,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import type { GroupMember, OrgGroup, OrgMember, OrgRole } from "@/lib/types";
import {
  Avatar,
  CardGridSkeleton,
  Drawer,
  EmptyState,
  ErrorBanner,
  GroupRoleBadge,
  Modal,
  StatusBadge,
  formatDate,
} from "@/components/ui";

interface GroupsTabProps {
  slug: string;
  myRole: OrgRole;
  currentUserId: string;
  refreshKey: number;
  onDataMutated?: () => void;
}

export function GroupsTab({
  slug,
  myRole,
  currentUserId,
  refreshKey,
  onDataMutated,
}: GroupsTabProps) {
  const isManager = myRole === "PASTOR" || myRole === "OPERATIONS";

  const [groups, setGroups] = useState<OrgGroup[]>([]);
  const [orgUsers, setOrgUsers] = useState<OrgMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyGroupId, setBusyGroupId] = useState<string | null>(null);

  // Create / Edit Group modal
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<OrgGroup | null>(null);
  const [groupName, setGroupName] = useState("");
  const [groupDesc, setGroupDesc] = useState("");
  const [leaderUserId, setLeaderUserId] = useState("");
  const [formSaving, setFormSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Delete confirmation
  const [groupToDelete, setGroupToDelete] = useState<OrgGroup | null>(null);
  const [deletingGroup, setDeletingGroup] = useState(false);

  // Group Roster Drawer / Modal
  const [rosterGroup, setRosterGroup] = useState<OrgGroup | null>(null);
  const [rosterMembers, setRosterMembers] = useState<GroupMember[]>([]);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [rosterError, setRosterError] = useState<string | null>(null);
  const [rosterBusyId, setRosterBusyId] = useState<string | null>(null);

  const loadGroups = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [groupsData, usersData] = await Promise.all([
        api.getGroups(slug),
        isManager ? api.getUsers(slug) : Promise.resolve<OrgMember[]>([]),
      ]);
      setGroups(groupsData);
      setOrgUsers(usersData);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load ministries."
      );
    } finally {
      setLoading(false);
    }
  }, [slug, isManager]);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      try {
        const [groupsData, usersData] = await Promise.all([
          api.getGroups(slug),
          isManager ? api.getUsers(slug) : Promise.resolve<OrgMember[]>([]),
        ]);
        if (cancelled) return;
        setGroups(groupsData);
        setOrgUsers(usersData);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : "Failed to load ministries."
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    run();
    return () => {
      cancelled = true;
    };
  }, [slug, isManager, refreshKey]);

  const loadRoster = useCallback(
    async (group: OrgGroup) => {
      setRosterGroup(group);
      setRosterLoading(true);
      setRosterError(null);
      try {
        const list = await api.getGroupMembers(slug, group.id);
        setRosterMembers(list);
      } catch (err) {
        setRosterError(
          err instanceof Error ? err.message : "Failed to load group members."
        );
      } finally {
        setRosterLoading(false);
      }
    },
    [slug]
  );

  function isGroupLeader(group: OrgGroup): boolean {
    return (
      group.myMembership?.role === "LEADER" &&
      group.myMembership?.status === "APPROVED"
    );
  }

  function openCreateModal() {
    setEditingGroup(null);
    setGroupName("");
    setGroupDesc("");
    setLeaderUserId("");
    setFormError(null);
    setFormModalOpen(true);
  }

  function openEditModal(group: OrgGroup) {
    setEditingGroup(group);
    setGroupName(group.name);
    setGroupDesc(group.description ?? "");
    setLeaderUserId("");
    setFormError(null);
    setFormModalOpen(true);
  }

  async function handleSaveGroup(e: React.FormEvent) {
    e.preventDefault();
    setFormSaving(true);
    setFormError(null);
    try {
      if (editingGroup) {
        await api.updateGroup(slug, editingGroup.id, {
          name: groupName.trim(),
          description: groupDesc.trim() || null,
        });
      } else {
        await api.createGroup(slug, {
          name: groupName.trim(),
          description: groupDesc.trim() || undefined,
          leaderUserId: leaderUserId || undefined,
        });
      }
      setFormModalOpen(false);
      await loadGroups();
      onDataMutated?.();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to save group."
      );
    } finally {
      setFormSaving(false);
    }
  }

  async function handleDeleteGroup() {
    if (!groupToDelete) return;
    setDeletingGroup(true);
    setActionError(null);
    try {
      await api.deleteGroup(slug, groupToDelete.id);
      if (rosterGroup?.id === groupToDelete.id) {
        setRosterGroup(null);
      }
      setGroupToDelete(null);
      await loadGroups();
      onDataMutated?.();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to delete group."
      );
      setGroupToDelete(null);
    } finally {
      setDeletingGroup(false);
    }
  }

  async function handleJoinOrReapply(group: OrgGroup) {
    setBusyGroupId(group.id);
    setActionError(null);
    try {
      await api.joinGroup(slug, group.id);
      await loadGroups();
      onDataMutated?.();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to submit join request."
      );
    } finally {
      setBusyGroupId(null);
    }
  }

  async function handleLeaveOrCancel(group: OrgGroup) {
    if (!group.myMembership) return;
    setBusyGroupId(group.id);
    setActionError(null);
    try {
      await api.removeGroupMember(slug, group.id, group.myMembership.id);
      await loadGroups();
      onDataMutated?.();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to leave group."
      );
    } finally {
      setBusyGroupId(null);
    }
  }

  async function handleRosterUpdate(
    member: GroupMember,
    payload: { status?: "APPROVED" | "REJECTED"; role?: "LEADER" | "MEMBER" }
  ) {
    if (!rosterGroup) return;
    setRosterBusyId(member.id);
    setRosterError(null);
    try {
      await api.updateGroupMember(slug, rosterGroup.id, member.id, payload);
      const [updatedRoster, updatedGroups] = await Promise.all([
        api.getGroupMembers(slug, rosterGroup.id),
        api.getGroups(slug),
      ]);
      setRosterMembers(updatedRoster);
      setGroups(updatedGroups);
      const refreshedGroup = updatedGroups.find((g) => g.id === rosterGroup.id);
      if (refreshedGroup) setRosterGroup(refreshedGroup);
      onDataMutated?.();
    } catch (err) {
      setRosterError(
        err instanceof Error ? err.message : "Failed to update group member."
      );
    } finally {
      setRosterBusyId(null);
    }
  }

  async function handleRosterRemove(member: GroupMember) {
    if (!rosterGroup) return;
    setRosterBusyId(member.id);
    setRosterError(null);
    try {
      await api.removeGroupMember(slug, rosterGroup.id, member.id);
      const [updatedRoster, updatedGroups] = await Promise.all([
        api.getGroupMembers(slug, rosterGroup.id),
        api.getGroups(slug),
      ]);
      setRosterMembers(updatedRoster);
      setGroups(updatedGroups);
      const refreshedGroup = updatedGroups.find((g) => g.id === rosterGroup.id);
      if (refreshedGroup) setRosterGroup(refreshedGroup);
      onDataMutated?.();
    } catch (err) {
      setRosterError(
        err instanceof Error ? err.message : "Failed to remove group member."
      );
    } finally {
      setRosterBusyId(null);
    }
  }

  const canManageRoster =
    rosterGroup !== null && (isManager || isGroupLeader(rosterGroup));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-ink">Ministries &amp; Groups</h2>
          <p className="text-xs text-ink-muted mt-0.5">
            Join ministries, inspect rosters, and manage group leadership
          </p>
        </div>

        {isManager && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-control bg-brand text-ink-inverse text-xs font-semibold hover:opacity-95 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Create Group
          </button>
        )}
      </div>

      {actionError && (
        <ErrorBanner title="Action failed" message={actionError} />
      )}

      {error ? (
        <ErrorBanner
          title="Could not load ministries"
          message={error}
          onRetry={loadGroups}
        />
      ) : loading ? (
        <CardGridSkeleton count={3} />
      ) : groups.length === 0 ? (
        <EmptyState
          icon={<Shield className="w-5 h-5" />}
          title="No ministries yet"
          description="Create your first ministry or group so members can request to join."
          action={
            isManager && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-control bg-brand text-ink-inverse text-xs font-semibold hover:opacity-95 transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Create Group
              </button>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {groups.map((group, idx) => {
            const busy = busyGroupId === group.id;
            const myM = group.myMembership;
            const canEdit = isManager || isGroupLeader(group);
            const canViewRoster = group.canViewRoster ?? (canEdit || myM?.status === "APPROVED");
            const accents = [
              { bar: "bg-brand", badge: "bg-brand-soft text-brand-ink" },
              { bar: "bg-ops", badge: "bg-ops-soft text-ops" },
              { bar: "bg-gold", badge: "bg-gold-soft text-gold" },
              { bar: "bg-pastor", badge: "bg-pastor-soft text-pastor" },
            ];
            const accent = accents[idx % accents.length];

            return (
              <div
                key={group.id}
                className="bg-surface rounded-panel border border-line shadow-card hover:shadow-card-hover hover:-translate-y-0.5 transition duration-200 overflow-hidden flex flex-col justify-between"
              >
                <div className={`h-1.5 w-full ${accent.bar}`} />
                <div className="p-5 flex-1 flex flex-col justify-between gap-5">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      disabled={!canViewRoster}
                      onClick={() => canViewRoster && loadRoster(group)}
                      className={`flex items-center gap-3 text-left group/title min-w-0 ${
                        canViewRoster ? "cursor-pointer" : "cursor-default"
                      }`}
                    >
                      <div className={`w-10 h-10 rounded-control ${accent.badge} flex items-center justify-center font-bold text-xs shrink-0`}>
                        {group.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-base font-bold text-ink group-hover/title:text-brand transition truncate">
                          {group.name}
                        </h3>
                        <p className="text-[11px] text-ink-muted">
                          Created {formatDate(group.createdAt)}
                        </p>
                      </div>
                    </button>

                    {(canEdit || isManager) && (
                      <div className="flex items-center gap-1 shrink-0">
                        {canEdit && (
                          <button
                            type="button"
                            title="Edit group"
                            onClick={() => openEditModal(group)}
                            className="p-1.5 rounded-control text-ink-muted hover:text-ink hover:bg-subtle transition cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {isManager && (
                          <button
                            type="button"
                            title="Delete group"
                            onClick={() => setGroupToDelete(group)}
                            className="p-1.5 rounded-control text-ink-muted hover:text-danger hover:bg-danger-soft transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <p className="mt-3 text-xs text-ink-secondary leading-relaxed">
                    {group.description || "No description provided."}
                  </p>

                  {/* Leaders */}
                  <div className="mt-3 flex items-center flex-wrap gap-1.5">
                    <span className="text-[11px] font-medium text-ink-muted inline-flex items-center gap-1">
                      <Crown className="w-3 h-3 text-leader" />
                      Leaders:
                    </span>
                    {group.leaders.length === 0 ? (
                      <span className="text-[11px] text-ink-muted italic">
                        Unassigned
                      </span>
                    ) : (
                      group.leaders.map((leader) => (
                        <span
                          key={leader.id}
                          className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-leader-soft text-leader"
                        >
                          {leader.firstName} {leader.lastName}
                        </span>
                      ))
                    )}
                  </div>
                </div>

                <div className="pt-4 border-t border-line-subtle space-y-3">
                  {/* Counts & Roster Trigger (only shown when caller is authorized for this ministry) */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      {canViewRoster ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-control bg-success-soft text-success">
                          <UserCheck className="w-3.5 h-3.5" />
                          {group.approvedCount} Approved
                        </span>
                      ) : (
                        <span className="text-[11px] font-medium text-ink-muted">
                          Join to view ministry roster
                        </span>
                      )}
                      {canEdit && group.pendingCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-control bg-warning-soft text-warning">
                          <Clock className="w-3.5 h-3.5" />
                          {group.pendingCount} Pending
                        </span>
                      )}
                    </div>

                    {canViewRoster && (
                      <button
                        type="button"
                        onClick={() => loadRoster(group)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:text-brand-ink transition cursor-pointer shrink-0"
                      >
                        <Users className="w-3.5 h-3.5" />
                        Roster
                      </button>
                    )}
                  </div>

                  {/* Persisted myMembership state */}
                  {!myM && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleJoinOrReapply(group)}
                      className="w-full py-2 px-3 rounded-control bg-brand text-ink-inverse text-xs font-semibold hover:opacity-95 transition flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      {busy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Plus className="w-3.5 h-3.5" />
                      )}
                      Request to Join
                    </button>
                  )}

                  {myM?.status === "PENDING" && (
                    <div className="flex items-center gap-2">
                      <div className="flex-1 py-2 px-3 rounded-control bg-warning-soft text-warning text-xs font-semibold flex items-center justify-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" />
                        Pending Approval
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleLeaveOrCancel(group)}
                        className="py-2 px-3 rounded-control border border-line bg-surface text-xs font-semibold text-ink-secondary hover:bg-danger-soft hover:text-danger transition disabled:opacity-50 cursor-pointer"
                      >
                        {busy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          "Cancel"
                        )}
                      </button>
                    </div>
                  )}

                  {myM?.status === "APPROVED" && (
                    <div className="flex items-center gap-2">
                      <div className="flex-1 py-2 px-3 rounded-control bg-success-soft text-success text-xs font-semibold flex items-center justify-center gap-1.5">
                        <Check className="w-3.5 h-3.5" />
                        {myM.role === "LEADER" ? "Leader" : "Approved"}
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleLeaveOrCancel(group)}
                        className="py-2 px-3 rounded-control border border-line bg-surface text-xs font-semibold text-ink-secondary hover:bg-danger-soft hover:text-danger transition disabled:opacity-50 cursor-pointer"
                      >
                        {busy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          "Leave"
                        )}
                      </button>
                    </div>
                  )}

                  {myM?.status === "REJECTED" && (
                    <div className="flex items-center gap-2">
                      <div className="flex-1 py-2 px-3 rounded-control bg-danger-soft text-danger text-xs font-semibold flex items-center justify-center gap-1.5">
                        <X className="w-3.5 h-3.5" />
                        Rejected
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleJoinOrReapply(group)}
                        className="inline-flex items-center gap-1 py-2 px-3 rounded-control bg-brand text-ink-inverse text-xs font-semibold hover:opacity-95 transition disabled:opacity-50 cursor-pointer"
                      >
                        {busy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="w-3.5 h-3.5" />
                        )}
                        Re-apply
                      </button>
                    </div>
                  )}
                </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Group Modal */}
      <Modal
        open={formModalOpen}
        onClose={() => !formSaving && setFormModalOpen(false)}
        title={editingGroup ? `Edit ${editingGroup.name}` : "Create Group"}
        subtitle={
          editingGroup
            ? "Update ministry name or description."
            : "Add a new ministry or small group to your organization."
        }
      >
        <form onSubmit={handleSaveGroup} className="space-y-4">
          {formError && (
            <ErrorBanner title="Could not save group" message={formError} />
          )}

          <div>
            <label
              htmlFor="group-name"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              Group name
            </label>
            <input
              id="group-name"
              type="text"
              required
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="e.g. Choir & Worship"
              className="w-full px-3 py-2 bg-page border border-line rounded-control text-sm text-ink placeholder:text-ink-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </div>

          <div>
            <label
              htmlFor="group-desc"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              Description
            </label>
            <textarea
              id="group-desc"
              rows={3}
              value={groupDesc}
              onChange={(e) => setGroupDesc(e.target.value)}
              placeholder="What does this ministry focus on?"
              className="w-full px-3 py-2 bg-page border border-line rounded-control text-sm text-ink placeholder:text-ink-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </div>

          {!editingGroup && isManager && (
            <div>
              <label
                htmlFor="group-leader"
                className="block text-xs font-semibold text-ink-secondary mb-1.5"
              >
                Initial group leader{" "}
                <span className="font-normal text-ink-muted">(optional)</span>
              </label>
              <select
                id="group-leader"
                value={leaderUserId}
                onChange={(e) => setLeaderUserId(e.target.value)}
                className="w-full px-3 py-2 bg-page border border-line rounded-control text-sm text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
              >
                <option value="">No initial leader</option>
                {orgUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.firstName} {u.lastName} ({u.role})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={formSaving}
              onClick={() => setFormModalOpen(false)}
              className="px-4 py-2 rounded-control border border-line bg-surface text-xs font-semibold text-ink-secondary hover:bg-subtle transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={formSaving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-control bg-brand text-ink-inverse text-xs font-semibold hover:opacity-95 transition disabled:opacity-50 cursor-pointer"
            >
              {formSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {editingGroup ? "Save changes" : "Create group"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Group Confirmation Modal */}
      <Modal
        open={Boolean(groupToDelete)}
        onClose={() => !deletingGroup && setGroupToDelete(null)}
        title="Delete group"
        subtitle="This permanently removes the group and its membership records."
      >
        {groupToDelete && (
          <div className="space-y-5">
            <p className="text-sm text-ink-secondary">
              Delete{" "}
              <span className="font-bold text-ink">{groupToDelete.name}</span>?
              This action cannot be undone.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deletingGroup}
                onClick={() => setGroupToDelete(null)}
                className="px-4 py-2 rounded-control border border-line bg-surface text-xs font-semibold text-ink-secondary hover:bg-subtle transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingGroup}
                onClick={handleDeleteGroup}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-control bg-danger text-ink-inverse text-xs font-semibold hover:opacity-90 transition disabled:opacity-50 cursor-pointer"
              >
                {deletingGroup && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                Delete group
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Group Members Slide-over Drawer */}
      <Drawer
        open={Boolean(rosterGroup)}
        onClose={() => setRosterGroup(null)}
        title={rosterGroup ? `${rosterGroup.name} — Roster` : "Group Roster"}
        subtitle={
          rosterGroup
            ? `${rosterGroup.approvedCount} approved · ${rosterGroup.pendingCount} pending`
            : undefined
        }
        widthClass="max-w-xl"
      >
        <div className="space-y-4">
          {rosterError && (
            <ErrorBanner
              title="Roster error"
              message={rosterError}
              onRetry={() => rosterGroup && loadRoster(rosterGroup)}
            />
          )}

          {rosterLoading ? (
            <div className="py-10 flex items-center justify-center">
              <Loader2 className="w-5 h-5 animate-spin text-brand" />
            </div>
          ) : rosterMembers.length === 0 ? (
            <EmptyState
              icon={<Users className="w-5 h-5" />}
              title="No members in this group yet"
              description="Members who join or are approved will appear here."
            />
          ) : (
            <div className="divide-y divide-line-subtle border border-line rounded-card overflow-hidden">
              {rosterMembers.map((member) => {
                const busy = rosterBusyId === member.id;
                const isSelf = member.userId === currentUserId;
                const canReviewThisMember =
                  canManageRoster &&
                  (isManager || (!isSelf && member.role !== "LEADER"));

                return (
                  <div
                    key={member.id}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar
                        firstName={member.user.firstName}
                        lastName={member.user.lastName}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-ink">
                            {member.user.firstName} {member.user.lastName}
                          </span>
                          <GroupRoleBadge role={member.role} />
                          <StatusBadge status={member.status} />
                        </div>
                        <p className="text-xs text-ink-muted font-mono truncate">
                          {member.user.email ?? "Email hidden"}
                        </p>
                      </div>
                    </div>

                    {canManageRoster && (
                      <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                        {member.status === "PENDING" && canReviewThisMember && (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                handleRosterUpdate(member, {
                                  status: "APPROVED",
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-control bg-success text-ink-inverse text-xs font-semibold hover:opacity-90 transition disabled:opacity-50 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                handleRosterUpdate(member, {
                                  status: "REJECTED",
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-control bg-danger-soft text-danger text-xs font-semibold hover:bg-danger hover:text-ink-inverse transition disabled:opacity-50 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              Reject
                            </button>
                          </>
                        )}

                        {member.status === "REJECTED" && canReviewThisMember && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              handleRosterUpdate(member, { status: "APPROVED" })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-control bg-success-soft text-success text-xs font-semibold hover:bg-success hover:text-ink-inverse transition disabled:opacity-50 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Approve
                          </button>
                        )}

                        {isManager && member.status === "APPROVED" && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              handleRosterUpdate(member, {
                                role:
                                  member.role === "LEADER"
                                    ? "MEMBER"
                                    : "LEADER",
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-control bg-leader-soft text-leader text-xs font-semibold hover:bg-leader hover:text-ink-inverse transition disabled:opacity-50 cursor-pointer"
                          >
                            {member.role === "LEADER" ? (
                              <>
                                <ArrowDownCircle className="w-3.5 h-3.5" />
                                Demote
                              </>
                            ) : (
                              <>
                                <ArrowUpCircle className="w-3.5 h-3.5" />
                                Make Leader
                              </>
                            )}
                          </button>
                        )}

                        {(isManager || isSelf || canReviewThisMember) && (
                          <button
                            type="button"
                            disabled={busy}
                            title="Remove from group"
                            onClick={() => handleRosterRemove(member)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-control text-xs font-semibold text-danger hover:bg-danger-soft transition disabled:opacity-50 cursor-pointer"
                          >
                            {busy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <UserMinus className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Drawer>
    </div>
  );
}
