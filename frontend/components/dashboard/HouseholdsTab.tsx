"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Home,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  UserMinus,
  UserPlus,
} from "lucide-react";
import { api } from "@/lib/api";
import type {
  Household,
  HouseholdRelationship,
  OrgMember,
  OrgRole,
} from "@/lib/types";
import {
  Avatar,
  CardGridSkeleton,
  EmptyState,
  ErrorBanner,
  Modal,
  RelationshipBadge,
  formatDate,
} from "@/components/ui";

const RELATIONSHIPS: HouseholdRelationship[] = [
  "HEAD",
  "SPOUSE",
  "CHILD",
  "OTHER",
];

interface HouseholdsTabProps {
  slug: string;
  myRole: OrgRole;
  refreshKey: number;
  onDataMutated?: () => void;
}

export function HouseholdsTab({
  slug,
  myRole,
  refreshKey,
  onDataMutated,
}: HouseholdsTabProps) {
  const isManager = myRole === "PASTOR" || myRole === "OPERATIONS";

  const [households, setHouseholds] = useState<Household[]>([]);
  const [orgUsers, setOrgUsers] = useState<OrgMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Create / Rename modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingHousehold, setEditingHousehold] = useState<Household | null>(
    null
  );
  const [householdName, setHouseholdName] = useState("");
  const [initialHeadId, setInitialHeadId] = useState("");
  const [formSaving, setFormSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Delete confirmation
  const [householdToDelete, setHouseholdToDelete] = useState<Household | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);

  // Per-household add-member inline state
  const [addSelection, setAddSelection] = useState<
    Record<string, { userId: string; relationship: HouseholdRelationship }>
  >({});

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [householdsData, usersData] = await Promise.all([
        api.getHouseholds(slug),
        isManager ? api.getUsers(slug) : Promise.resolve<OrgMember[]>([]),
      ]);
      setHouseholds(householdsData);
      setOrgUsers(usersData);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load households."
      );
    } finally {
      setLoading(false);
    }
  }, [slug, isManager]);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      try {
        const [householdsData, usersData] = await Promise.all([
          api.getHouseholds(slug),
          isManager ? api.getUsers(slug) : Promise.resolve<OrgMember[]>([]),
        ]);
        if (cancelled) return;
        setHouseholds(householdsData);
        setOrgUsers(usersData);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : "Failed to load households."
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

  function openCreateModal() {
    setEditingHousehold(null);
    setHouseholdName("");
    setInitialHeadId("");
    setFormError(null);
    setFormOpen(true);
  }

  function openRenameModal(household: Household) {
    setEditingHousehold(household);
    setHouseholdName(household.name);
    setInitialHeadId("");
    setFormError(null);
    setFormOpen(true);
  }

  async function handleSaveHousehold(e: React.FormEvent) {
    e.preventDefault();
    setFormSaving(true);
    setFormError(null);
    try {
      if (editingHousehold) {
        await api.updateHousehold(slug, editingHousehold.id, {
          name: householdName.trim(),
        });
      } else {
        await api.createHousehold(slug, {
          name: householdName.trim(),
          members: initialHeadId
            ? [{ userId: initialHeadId, relationship: "HEAD" }]
            : undefined,
        });
      }
      setFormOpen(false);
      await loadData();
      onDataMutated?.();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to save household."
      );
    } finally {
      setFormSaving(false);
    }
  }

  async function handleDeleteHousehold() {
    if (!householdToDelete) return;
    setDeleting(true);
    setActionError(null);
    try {
      await api.deleteHousehold(slug, householdToDelete.id);
      setHouseholdToDelete(null);
      await loadData();
      onDataMutated?.();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to delete household."
      );
      setHouseholdToDelete(null);
    } finally {
      setDeleting(false);
    }
  }

  async function handleAddMember(householdId: string) {
    const sel = addSelection[householdId];
    if (!sel?.userId) return;
    setBusyKey(`add:${householdId}`);
    setActionError(null);
    try {
      await api.addHouseholdMember(slug, householdId, {
        userId: sel.userId,
        relationship: sel.relationship || "OTHER",
      });
      setAddSelection((prev) => ({
        ...prev,
        [householdId]: { userId: "", relationship: "OTHER" },
      }));
      await loadData();
      onDataMutated?.();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to add family member."
      );
    } finally {
      setBusyKey(null);
    }
  }

  async function handleChangeRelationship(
    householdId: string,
    userId: string,
    relationship: HouseholdRelationship
  ) {
    setBusyKey(`rel:${householdId}:${userId}`);
    setActionError(null);
    try {
      await api.updateHouseholdMember(slug, householdId, userId, {
        relationship,
      });
      setHouseholds((prev) =>
        prev.map((h) =>
          h.id === householdId
            ? {
                ...h,
                members: h.members.map((m) =>
                  m.userId === userId ? { ...m, relationship } : m
                ),
              }
            : h
        )
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to update relationship."
      );
    } finally {
      setBusyKey(null);
    }
  }

  async function handleRemoveMember(householdId: string, userId: string) {
    setBusyKey(`rem:${householdId}:${userId}`);
    setActionError(null);
    try {
      await api.removeHouseholdMember(slug, householdId, userId);
      await loadData();
      onDataMutated?.();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to remove member."
      );
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-ink">
            {myRole === "MEMBER" ? "My Family" : "Households"}
          </h2>
          <p className="text-xs text-ink-muted mt-0.5">
            {myRole === "MEMBER"
              ? "Your family household and relationships"
              : myRole === "LEADER"
                ? "Families connected to members of the ministries you coordinate"
                : "Organize church families for pastoral care and one-click event check-in"}
          </p>
        </div>

        {isManager && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-control bg-brand text-ink-inverse text-xs font-semibold hover:opacity-95 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Create Household
          </button>
        )}
      </div>

      {actionError && (
        <ErrorBanner title="Action failed" message={actionError} />
      )}

      {error ? (
        <ErrorBanner
          title="Could not load households"
          message={error}
          onRetry={loadData}
        />
      ) : loading ? (
        <CardGridSkeleton count={2} />
      ) : households.length === 0 ? (
        <EmptyState
          icon={<Home className="w-5 h-5" />}
          title="No households found"
          description={
            isManager
              ? "Create a household to group family members together."
              : "You are not currently assigned to a household."
          }
          action={
            isManager && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-control bg-brand text-ink-inverse text-xs font-semibold hover:opacity-95 transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Create Household
              </button>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {households.map((household) => {
            const existingUserIds = new Set(
              household.members.map((m) => m.userId)
            );
            const candidates = orgUsers.filter(
              (u) => !existingUserIds.has(u.id)
            );
            const sel = addSelection[household.id] ?? {
              userId: "",
              relationship: "OTHER" as HouseholdRelationship,
            };
            const addBusy = busyKey === `add:${household.id}`;

            return (
              <div
                key={household.id}
                className="bg-surface rounded-card border border-line p-5 shadow-card flex flex-col justify-between gap-4"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-control bg-brand-soft text-brand flex items-center justify-center shrink-0">
                        <Home className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-base font-bold text-ink truncate">
                          {household.name}
                        </h3>
                        <p className="text-xs text-ink-muted">
                          {household.members.length} member
                          {household.members.length === 1 ? "" : "s"} · Created{" "}
                          {formatDate(household.createdAt)}
                        </p>
                      </div>
                    </div>

                    {isManager && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          title="Rename household"
                          onClick={() => openRenameModal(household)}
                          className="p-1.5 rounded-control text-ink-muted hover:text-ink hover:bg-subtle transition cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Delete household"
                          onClick={() => setHouseholdToDelete(household)}
                          className="p-1.5 rounded-control text-ink-muted hover:text-danger hover:bg-danger-soft transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Family Members */}
                  {household.members.length === 0 ? (
                    <p className="text-xs text-ink-muted italic py-2">
                      No members in this household yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-line-subtle border border-line rounded-card overflow-hidden">
                      {household.members.map((m) => {
                        const relBusy =
                          busyKey === `rel:${household.id}:${m.userId}`;
                        const remBusy =
                          busyKey === `rem:${household.id}:${m.userId}`;

                        return (
                          <div
                            key={m.id}
                            className="p-3 flex items-center justify-between gap-3 bg-page/50"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Avatar
                                firstName={m.user.firstName}
                                lastName={m.user.lastName}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-ink truncate">
                                  {m.user.firstName} {m.user.lastName}
                                </p>
                                {m.user.email && (
                                  <p className="text-[11px] font-mono text-ink-muted truncate">
                                    {m.user.email}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {isManager ? (
                                <>
                                  <select
                                    aria-label={`Relationship for ${m.user.firstName}`}
                                    value={m.relationship}
                                    disabled={relBusy}
                                    onChange={(e) =>
                                      handleChangeRelationship(
                                        household.id,
                                        m.userId,
                                        e.target.value as HouseholdRelationship
                                      )
                                    }
                                    className="px-2 py-1 rounded-control border border-line bg-surface text-xs font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-brand cursor-pointer disabled:opacity-50"
                                  >
                                    {RELATIONSHIPS.map((rel) => (
                                      <option key={rel} value={rel}>
                                        {rel}
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    type="button"
                                    disabled={remBusy}
                                    title="Remove from household"
                                    onClick={() =>
                                      handleRemoveMember(household.id, m.userId)
                                    }
                                    className="p-1.5 rounded-control text-ink-muted hover:text-danger hover:bg-danger-soft transition disabled:opacity-50 cursor-pointer"
                                  >
                                    {remBusy ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <UserMinus className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </>
                              ) : (
                                <RelationshipBadge
                                  relationship={m.relationship}
                                />
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Add Member Bar (PASTOR / OPS) */}
                {isManager && candidates.length > 0 && (
                  <div className="pt-3 border-t border-line-subtle flex flex-col sm:flex-row gap-2">
                    <select
                      aria-label={`Add member to ${household.name}`}
                      value={sel.userId}
                      onChange={(e) =>
                        setAddSelection((prev) => ({
                          ...prev,
                          [household.id]: { ...sel, userId: e.target.value },
                        }))
                      }
                      className="flex-1 min-w-0 px-2.5 py-1.5 bg-page border border-line rounded-control text-xs text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
                    >
                      <option value="">Add member to family...</option>
                      {candidates.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.firstName} {u.lastName}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Relationship"
                      value={sel.relationship}
                      onChange={(e) =>
                        setAddSelection((prev) => ({
                          ...prev,
                          [household.id]: {
                            ...sel,
                            relationship: e.target
                              .value as HouseholdRelationship,
                          },
                        }))
                      }
                      className="px-2.5 py-1.5 bg-page border border-line rounded-control text-xs font-semibold text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
                    >
                      {RELATIONSHIPS.map((rel) => (
                        <option key={rel} value={rel}>
                          {rel}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!sel.userId || addBusy}
                      onClick={() => handleAddMember(household.id)}
                      className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-control bg-brand text-ink-inverse text-xs font-semibold hover:opacity-95 transition disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      {addBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <UserPlus className="w-3.5 h-3.5" />
                      )}
                      Add
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Rename Household Modal */}
      <Modal
        open={formOpen}
        onClose={() => !formSaving && setFormOpen(false)}
        title={
          editingHousehold
            ? `Rename ${editingHousehold.name}`
            : "Create Household"
        }
        subtitle={
          editingHousehold
            ? "Update the display name for this family."
            : "Group family members together for directory care and check-in."
        }
      >
        <form onSubmit={handleSaveHousehold} className="space-y-4">
          {formError && (
            <ErrorBanner title="Could not save household" message={formError} />
          )}

          <div>
            <label
              htmlFor="hh-name"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              Household name
            </label>
            <input
              id="hh-name"
              type="text"
              required
              value={householdName}
              onChange={(e) => setHouseholdName(e.target.value)}
              placeholder="The Gerges Family"
              className="w-full px-3 py-2 bg-page border border-line rounded-control text-sm text-ink placeholder:text-ink-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </div>

          {!editingHousehold && (
            <div>
              <label
                htmlFor="hh-head"
                className="block text-xs font-semibold text-ink-secondary mb-1.5"
              >
                Initial head of household{" "}
                <span className="font-normal text-ink-muted">(optional)</span>
              </label>
              <select
                id="hh-head"
                value={initialHeadId}
                onChange={(e) => setInitialHeadId(e.target.value)}
                className="w-full px-3 py-2 bg-page border border-line rounded-control text-sm text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
              >
                <option value="">None yet</option>
                {orgUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.firstName} {u.lastName}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={formSaving}
              onClick={() => setFormOpen(false)}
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
              {editingHousehold ? "Save name" : "Create household"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Household Modal */}
      <Modal
        open={Boolean(householdToDelete)}
        onClose={() => !deleting && setHouseholdToDelete(null)}
        title="Delete household"
        subtitle="Members remain in the organization, only the family grouping is removed."
      >
        {householdToDelete && (
          <div className="space-y-5">
            <p className="text-sm text-ink-secondary">
              Delete{" "}
              <span className="font-bold text-ink">
                {householdToDelete.name}
              </span>
              ?
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setHouseholdToDelete(null)}
                className="px-4 py-2 rounded-control border border-line bg-surface text-xs font-semibold text-ink-secondary hover:bg-subtle transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteHousehold}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-control bg-danger text-ink-inverse text-xs font-semibold hover:opacity-90 transition disabled:opacity-50 cursor-pointer"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Delete household
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
