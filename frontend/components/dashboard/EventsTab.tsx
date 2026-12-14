"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Calendar,
  Camera,
  CheckCircle2,
  ClipboardList,
  Clock,
  Home,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  ScanFace,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { PhotoCheckInPanel } from "./PhotoCheckInPanel";
import type {
  EventAttendanceRecord,
  Household,
  OrgEvent,
  OrgGroup,
  OrgMember,
  OrgRole,
} from "@/lib/types";
import {
  Avatar,
  CalendarDateBlock,
  CardGridSkeleton,
  Drawer,
  EmptyState,
  ErrorBanner,
  Modal,
  formatDateTime,
  fromDatetimeLocal,
  toDatetimeLocal,
} from "@/components/ui";

interface EventsTabProps {
  slug: string;
  myRole: OrgRole;
  currentUserId: string;
  refreshKey: number;
  onDataMutated?: () => void;
}

export function EventsTab({
  slug,
  myRole,
  currentUserId,
  refreshKey,
  onDataMutated,
}: EventsTabProps) {
  const isManager = myRole === "PASTOR" || myRole === "OPERATIONS";

  const [scope, setScope] = useState<"upcoming" | "all">("upcoming");
  const [events, setEvents] = useState<OrgEvent[]>([]);
  const [groups, setGroups] = useState<OrgGroup[]>([]);
  const [users, setUsers] = useState<OrgMember[]>([]);
  const [households, setHouseholds] = useState<Household[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [checkinBusyId, setCheckinBusyId] = useState<string | null>(null);

  // Create / Edit Event Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<OrgEvent | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [groupId, setGroupId] = useState("");
  const [formSaving, setFormSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [aiEventPrompt, setAiEventPrompt] = useState("");
  const [aiParsing, setAiParsing] = useState(false);

  // Delete confirmation
  const [eventToDelete, setEventToDelete] = useState<OrgEvent | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Attendance Roster Drawer
  const [attendanceEvent, setAttendanceEvent] = useState<OrgEvent | null>(null);
  const [attendanceMode, setAttendanceMode] = useState<"roster" | "photo">(
    "roster"
  );
  const [attendanceList, setAttendanceList] = useState<EventAttendanceRecord[]>(
    []
  );
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [attendanceError, setAttendanceError] = useState<string | null>(null);
  const [attendanceNotice, setAttendanceNotice] = useState<string | null>(null);
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [selectedHouseholdId, setSelectedHouseholdId] = useState("");
  const [rosterActionBusy, setRosterActionBusy] = useState(false);

  const ledGroups = useMemo(
    () =>
      groups.filter(
        (g) =>
          g.myMembership?.role === "LEADER" &&
          g.myMembership?.status === "APPROVED"
      ),
    [groups]
  );

  const ledGroupIds = useMemo(
    () => new Set(ledGroups.map((g) => g.id)),
    [ledGroups]
  );

  const canCreateEvents = isManager || (myRole === "LEADER" && ledGroups.length > 0);

  const canManageEvent = useCallback(
    (ev: OrgEvent) => {
      if (isManager) return true;
      if (ev.groupId && ledGroupIds.has(ev.groupId)) return true;
      return false;
    },
    [isManager, ledGroupIds]
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [eventsData, groupsData, usersData, householdsData] =
        await Promise.all([
          api.getEvents(slug, { upcoming: scope === "upcoming" }),
          api.getGroups(slug),
          myRole !== "MEMBER"
            ? api.getUsers(slug)
            : Promise.resolve<OrgMember[]>([]),
          api.getHouseholds(slug),
        ]);
      setEvents(eventsData);
      setGroups(groupsData);
      setUsers(usersData);
      setHouseholds(householdsData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load events.");
    } finally {
      setLoading(false);
    }
  }, [slug, scope, myRole]);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      try {
        const [eventsData, groupsData, usersData, householdsData] =
          await Promise.all([
            api.getEvents(slug, { upcoming: scope === "upcoming" }),
            api.getGroups(slug),
            myRole !== "MEMBER"
              ? api.getUsers(slug)
              : Promise.resolve<OrgMember[]>([]),
            api.getHouseholds(slug),
          ]);
        if (cancelled) return;
        setEvents(eventsData);
        setGroups(groupsData);
        setUsers(usersData);
        setHouseholds(householdsData);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load events.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    run();
    return () => {
      cancelled = true;
    };
  }, [slug, scope, myRole, refreshKey]);

  function openCreateModal() {
    setEditingEvent(null);
    setTitle("");
    setDescription("");
    setLocation("");
    const nextHour = new Date(Date.now() + 60 * 60 * 1000);
    nextHour.setMinutes(0, 0, 0);
    const twoHoursLater = new Date(nextHour.getTime() + 2 * 60 * 60 * 1000);
    setStartsAt(toDatetimeLocal(nextHour.toISOString()));
    setEndsAt(toDatetimeLocal(twoHoursLater.toISOString()));
    setGroupId(isManager ? "" : ledGroups[0]?.id ?? "");
    setAiEventPrompt("");
    setFormError(null);
    setFormOpen(true);
  }

  async function handleAiParseEvent() {
    if (!aiEventPrompt.trim() || aiParsing) return;
    setAiParsing(true);
    setFormError(null);
    try {
      const parsed = await api.aiParseEvent(slug, {
        prompt: aiEventPrompt.trim(),
      });
      setTitle(parsed.title);
      if (parsed.description) setDescription(parsed.description);
      if (parsed.location) setLocation(parsed.location);
      if (parsed.startsAt) setStartsAt(toDatetimeLocal(parsed.startsAt));
      if (parsed.endsAt) setEndsAt(toDatetimeLocal(parsed.endsAt));
      toast.success(
        parsed.mode === "gemini"
          ? "Event details filled by Gemini AI"
          : "Event details filled (Live preview — add free Gemini key for full NLP)"
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not parse event with AI."
      );
    } finally {
      setAiParsing(false);
    }
  }

  function openEditModal(ev: OrgEvent) {
    setEditingEvent(ev);
    setTitle(ev.title);
    setDescription(ev.description ?? "");
    setLocation(ev.location ?? "");
    setStartsAt(toDatetimeLocal(ev.startsAt));
    setEndsAt(toDatetimeLocal(ev.endsAt));
    setGroupId(ev.groupId ?? "");
    setFormError(null);
    setFormOpen(true);
  }

  async function handleSaveEvent(e: React.FormEvent) {
    e.preventDefault();
    if (!startsAt) {
      setFormError("Start date and time are required.");
      return;
    }
    if (!isManager && !groupId) {
      setFormError("Leaders must select a group they lead.");
      return;
    }

    setFormSaving(true);
    setFormError(null);
    try {
      const startsIso = fromDatetimeLocal(startsAt);
      const endsIso = endsAt ? fromDatetimeLocal(endsAt) : undefined;

      if (editingEvent) {
        await api.updateEvent(slug, editingEvent.id, {
          title: title.trim(),
          description: description.trim() || null,
          location: location.trim() || null,
          startsAt: startsIso,
          endsAt: endsIso ?? null,
          groupId: groupId || null,
        });
      } else {
        await api.createEvent(slug, {
          title: title.trim(),
          description: description.trim() || undefined,
          location: location.trim() || undefined,
          startsAt: startsIso,
          endsAt: endsIso,
          groupId: groupId || null,
        });
      }
      setFormOpen(false);
      await loadData();
      onDataMutated?.();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to save event."
      );
    } finally {
      setFormSaving(false);
    }
  }

  async function handleDeleteEvent() {
    if (!eventToDelete) return;
    setDeleting(true);
    setActionError(null);
    try {
      await api.deleteEvent(slug, eventToDelete.id);
      if (attendanceEvent?.id === eventToDelete.id) {
        setAttendanceEvent(null);
      }
      setEventToDelete(null);
      await loadData();
      onDataMutated?.();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to delete event."
      );
      setEventToDelete(null);
    } finally {
      setDeleting(false);
    }
  }

  async function handleToggleSelfCheckin(ev: OrgEvent) {
    setCheckinBusyId(ev.id);
    setActionError(null);
    try {
      if (ev.myCheckedInAt) {
        await api.undoCheckInEvent(slug, ev.id, currentUserId);
      } else {
        await api.checkInEvent(slug, ev.id, {});
      }
      await loadData();
      onDataMutated?.();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to update check-in."
      );
    } finally {
      setCheckinBusyId(null);
    }
  }

  const openAttendanceModal = useCallback(
    async (ev: OrgEvent) => {
      setAttendanceEvent(ev);
      setAttendanceLoading(true);
      setAttendanceError(null);
      setAttendanceNotice(null);
      setSelectedMemberId("");
      setSelectedHouseholdId("");
      try {
        const list = await api.getEventAttendance(slug, ev.id);
        setAttendanceList(list);
      } catch (err) {
        setAttendanceError(
          err instanceof Error
            ? err.message
            : "Failed to load attendance roster."
        );
      } finally {
        setAttendanceLoading(false);
      }
    },
    [slug]
  );

  async function refreshAttendance(ev: OrgEvent) {
    const [list, refreshedEvents] = await Promise.all([
      api.getEventAttendance(slug, ev.id),
      api.getEvents(slug, { upcoming: scope === "upcoming" }),
    ]);
    setAttendanceList(list);
    setEvents(refreshedEvents);
    const updated = refreshedEvents.find((item) => item.id === ev.id);
    if (updated) setAttendanceEvent(updated);
    onDataMutated?.();
  }

  async function handleMarkMemberPresent() {
    if (!attendanceEvent || !selectedMemberId) return;
    setRosterActionBusy(true);
    setAttendanceError(null);
    setAttendanceNotice(null);
    try {
      const res = await api.checkInEvent(slug, attendanceEvent.id, {
        userId: selectedMemberId,
      });
      setSelectedMemberId("");
      if (res.checkedIn.length > 0) {
        setAttendanceNotice("Member marked present.");
      } else {
        setAttendanceNotice("Member was already checked in.");
      }
      await refreshAttendance(attendanceEvent);
    } catch (err) {
      setAttendanceError(
        err instanceof Error ? err.message : "Failed to mark member present."
      );
    } finally {
      setRosterActionBusy(false);
    }
  }

  async function handleCheckInHousehold() {
    if (!attendanceEvent || !selectedHouseholdId) return;
    setRosterActionBusy(true);
    setAttendanceError(null);
    setAttendanceNotice(null);
    try {
      const res = await api.checkInEvent(slug, attendanceEvent.id, {
        householdId: selectedHouseholdId,
      });
      setSelectedHouseholdId("");
      setAttendanceNotice(
        `Checked in ${res.checkedIn.length} member${
          res.checkedIn.length === 1 ? "" : "s"
        }${
          res.alreadyCheckedIn.length > 0
            ? ` (${res.alreadyCheckedIn.length} already checked in)`
            : ""
        }.`
      );
      await refreshAttendance(attendanceEvent);
    } catch (err) {
      setAttendanceError(
        err instanceof Error ? err.message : "Failed to check in household."
      );
    } finally {
      setRosterActionBusy(false);
    }
  }

  async function handleRemoveAttendee(userId: string) {
    if (!attendanceEvent) return;
    setRosterActionBusy(true);
    setAttendanceError(null);
    setAttendanceNotice(null);
    try {
      await api.undoCheckInEvent(slug, attendanceEvent.id, userId);
      await refreshAttendance(attendanceEvent);
    } catch (err) {
      setAttendanceError(
        err instanceof Error ? err.message : "Failed to remove check-in."
      );
    } finally {
      setRosterActionBusy(false);
    }
  }

  const checkedInIds = useMemo(
    () => new Set(attendanceList.map((a) => a.userId)),
    [attendanceList]
  );

  const availableGroupOptions = isManager ? groups : ledGroups;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-ink">Events &amp; Check-In</h2>
          <p className="text-xs text-ink-muted mt-0.5">
            Schedule services and ministry gatherings, and track live attendance
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="inline-flex rounded-control bg-subtle p-1 border border-line">
            <button
              type="button"
              onClick={() => setScope("upcoming")}
              className={`px-3 py-1 rounded-control text-xs font-semibold transition cursor-pointer ${
                scope === "upcoming"
                  ? "bg-surface text-ink shadow-card"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              Upcoming
            </button>
            <button
              type="button"
              onClick={() => setScope("all")}
              className={`px-3 py-1 rounded-control text-xs font-semibold transition cursor-pointer ${
                scope === "all"
                  ? "bg-surface text-ink shadow-card"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              All Events
            </button>
          </div>

          {canCreateEvents && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-control bg-brand text-ink-inverse text-xs font-semibold hover:opacity-95 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Create Event
            </button>
          )}
        </div>
      </div>

      {actionError && (
        <ErrorBanner title="Action failed" message={actionError} />
      )}

      {error ? (
        <ErrorBanner
          title="Could not load events"
          message={error}
          onRetry={loadData}
        />
      ) : loading ? (
        <CardGridSkeleton count={3} />
      ) : events.length === 0 ? (
        <EmptyState
          icon={<Calendar className="w-5 h-5" />}
          title={
            scope === "upcoming" ? "No upcoming events" : "No events found"
          }
          description={
            scope === "upcoming"
              ? "Switch to All Events to view past gatherings, or create a new event."
              : "Create your first event to start tracking attendance."
          }
          action={
            canCreateEvents && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-control bg-brand text-ink-inverse text-xs font-semibold hover:opacity-95 transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Create Event
              </button>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {events.map((ev) => {
            const manageable = canManageEvent(ev);
            const busy = checkinBusyId === ev.id;
            const checkedIn = Boolean(ev.myCheckedInAt);

            return (
              <div
                key={ev.id}
                className="bg-surface rounded-panel border border-line p-5 shadow-card hover:shadow-card-hover hover:-translate-y-0.5 transition duration-200 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <CalendarDateBlock iso={ev.startsAt} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          {ev.group ? (
                            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-brand-soft text-brand-ink">
                              {ev.group.name}
                            </span>
                          ) : (
                            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-subtle text-ink-secondary">
                              Org-wide
                            </span>
                          )}
                          {ev.attendanceCount !== null && (
                            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-success-soft text-success inline-flex items-center gap-1 tabular-nums">
                              <Users className="w-3 h-3" />
                              {ev.attendanceCount} checked in
                            </span>
                          )}
                        </div>
                        <h3 className="mt-1.5 text-base font-bold text-ink">
                          {ev.title}
                        </h3>
                      </div>
                    </div>

                    {manageable && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          title="Edit event"
                          onClick={() => openEditModal(ev)}
                          className="p-1.5 rounded-control text-ink-muted hover:text-ink hover:bg-subtle transition cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Delete event"
                          onClick={() => setEventToDelete(ev)}
                          className="p-1.5 rounded-control text-ink-muted hover:text-danger hover:bg-danger-soft transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {ev.description && (
                    <p className="mt-2 text-xs text-ink-secondary leading-relaxed">
                      {ev.description}
                    </p>
                  )}

                  <div className="mt-3 space-y-1.5 text-xs text-ink-muted">
                    <p className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {formatDateTime(ev.startsAt)}
                        {ev.endsAt ? ` — ${formatDateTime(ev.endsAt)}` : ""}
                      </span>
                    </p>
                    {ev.location && (
                      <p className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        <span>{ev.location}</span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="pt-4 border-t border-line-subtle flex items-center justify-between gap-2 flex-wrap">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleToggleSelfCheckin(ev)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-control text-xs font-semibold transition disabled:opacity-50 cursor-pointer ${
                      checkedIn
                        ? "bg-success-soft text-success border border-success/20 hover:bg-danger-soft hover:text-danger hover:border-danger/20"
                        : "bg-brand text-ink-inverse hover:opacity-95"
                    }`}
                  >
                    {busy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    {checkedIn ? "Checked in ✓ (Undo)" : "Check in"}
                  </button>

                  {manageable && (
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => {
                          setAttendanceMode("photo");
                          openAttendanceModal(ev);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-control border border-brand/25 bg-brand-soft/80 text-xs font-semibold text-brand-ink hover:bg-brand-soft transition cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5 text-brand" />
                        Photo Check-In
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAttendanceMode("roster");
                          openAttendanceModal(ev);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-control border border-line bg-page text-xs font-semibold text-ink-secondary hover:bg-subtle transition cursor-pointer"
                      >
                        <ClipboardList className="w-3.5 h-3.5" />
                        Roster
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Event Modal */}
      <Modal
        open={formOpen}
        onClose={() => !formSaving && setFormOpen(false)}
        title={editingEvent ? `Edit ${editingEvent.title}` : "Create Event"}
        subtitle="Set the schedule, location, and optional ministry scope."
      >
        <form onSubmit={handleSaveEvent} className="space-y-4">
          {formError && (
            <ErrorBanner title="Could not save event" message={formError} />
          )}

          {!editingEvent && (
            <div className="p-3 rounded-card bg-brand-soft/60 border border-brand/20 space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-brand-ink">
                <Sparkles className="w-3.5 h-3.5 text-brand" />
                <span>Quick fill with AI (English or Arabic)</span>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  dir="auto"
                  value={aiEventPrompt}
                  onChange={(e) => setAiEventPrompt(e.target.value)}
                  placeholder="e.g. Youth Praise Night Friday at 7pm in Youth Hall"
                  className="flex-1 min-w-0 px-3 py-1.5 bg-surface border border-line rounded-control text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-brand/30"
                />
                <button
                  type="button"
                  disabled={aiParsing || !aiEventPrompt.trim()}
                  onClick={handleAiParseEvent}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-control bg-brand hover:bg-brand-hover text-ink-inverse text-xs font-semibold transition disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {aiParsing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  Fill
                </button>
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="ev-title"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              Event title
            </label>
            <input
              id="ev-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Sunday Liturgy"
              className="w-full px-3 py-2 bg-page border border-line rounded-control text-sm text-ink placeholder:text-ink-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </div>

          <div>
            <label
              htmlFor="ev-group"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              Ministry / Scope
            </label>
            <select
              id="ev-group"
              value={groupId}
              required={!isManager}
              onChange={(e) => setGroupId(e.target.value)}
              className="w-full px-3 py-2 bg-page border border-line rounded-control text-sm text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
            >
              {isManager && <option value="">Organization-wide</option>}
              {availableGroupOptions.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="ev-start"
                className="block text-xs font-semibold text-ink-secondary mb-1.5"
              >
                Starts at
              </label>
              <input
                id="ev-start"
                type="datetime-local"
                required
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
                className="w-full px-3 py-2 bg-page border border-line rounded-control text-sm text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
              />
            </div>

            <div>
              <label
                htmlFor="ev-end"
                className="block text-xs font-semibold text-ink-secondary mb-1.5"
              >
                Ends at{" "}
                <span className="font-normal text-ink-muted">(optional)</span>
              </label>
              <input
                id="ev-end"
                type="datetime-local"
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
                className="w-full px-3 py-2 bg-page border border-line rounded-control text-sm text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="ev-loc"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              Location{" "}
              <span className="font-normal text-ink-muted">(optional)</span>
            </label>
            <input
              id="ev-loc"
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Main Sanctuary"
              className="w-full px-3 py-2 bg-page border border-line rounded-control text-sm text-ink placeholder:text-ink-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </div>

          <div>
            <label
              htmlFor="ev-desc"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              Description{" "}
              <span className="font-normal text-ink-muted">(optional)</span>
            </label>
            <textarea
              id="ev-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Details for attendees..."
              className="w-full px-3 py-2 bg-page border border-line rounded-control text-sm text-ink placeholder:text-ink-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </div>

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
              {editingEvent ? "Save changes" : "Create event"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(eventToDelete)}
        onClose={() => !deleting && setEventToDelete(null)}
        title="Delete event"
        subtitle="This removes the event and all check-in records."
      >
        {eventToDelete && (
          <div className="space-y-5">
            <p className="text-sm text-ink-secondary">
              Delete{" "}
              <span className="font-bold text-ink">{eventToDelete.title}</span>?
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setEventToDelete(null)}
                className="px-4 py-2 rounded-control border border-line bg-surface text-xs font-semibold text-ink-secondary hover:bg-subtle transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteEvent}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-control bg-danger text-ink-inverse text-xs font-semibold hover:opacity-90 transition disabled:opacity-50 cursor-pointer"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Delete event
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Attendance Roster Slide-over Drawer */}
      <Drawer
        open={Boolean(attendanceEvent)}
        onClose={() => setAttendanceEvent(null)}
        title={
          attendanceEvent
            ? `${attendanceEvent.title} — Attendance`
            : "Attendance Roster"
        }
        subtitle={
          attendanceEvent
            ? `${formatDateTime(attendanceEvent.startsAt)} · ${attendanceList.length} checked in`
            : undefined
        }
        widthClass="max-w-xl"
      >
        <div className="space-y-5">
          {/* Segmented Mode Switcher: Manual Roster vs Group Photo Face Check-In */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-control bg-subtle border border-line">
            <button
              type="button"
              onClick={() => setAttendanceMode("roster")}
              className={`py-1.5 px-3 rounded-control text-xs font-semibold transition inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                attendanceMode === "roster"
                  ? "bg-surface text-ink shadow-card"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              Manual Roster
            </button>
            <button
              type="button"
              onClick={() => setAttendanceMode("photo")}
              className={`py-1.5 px-3 rounded-control text-xs font-semibold transition inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                attendanceMode === "photo"
                  ? "bg-surface text-brand-ink shadow-card"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              <ScanFace className="w-3.5 h-3.5" />
              Group Photo Check-In
            </button>
          </div>

          {attendanceMode === "photo" && attendanceEvent ? (
            <PhotoCheckInPanel
              slug={slug}
              eventId={attendanceEvent.id}
              eventTitle={attendanceEvent.title}
              checkedInIds={checkedInIds}
              totalOrgUsers={users.length}
              onCheckedIn={async () => {
                await refreshAttendance(attendanceEvent);
              }}
            />
          ) : (
            <>
              {attendanceError && (
                <ErrorBanner
                  title="Attendance error"
                  message={attendanceError}
                />
              )}

          {attendanceNotice && (
            <div className="rounded-card bg-success-soft border border-success/20 px-3.5 py-2.5 text-xs font-semibold text-success flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{attendanceNotice}</span>
            </div>
          )}

          {/* Quick Check-In Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-card bg-page border border-line">
            <div className="space-y-2">
              <label
                htmlFor="checkin-member"
                className="text-xs font-semibold text-ink-secondary flex items-center gap-1.5"
              >
                <UserPlus className="w-3.5 h-3.5 text-brand" />
                Mark Member Present
              </label>
              <div className="flex gap-2">
                <select
                  id="checkin-member"
                  value={selectedMemberId}
                  onChange={(e) => setSelectedMemberId(e.target.value)}
                  className="flex-1 min-w-0 px-2.5 py-1.5 bg-surface border border-line rounded-control text-xs text-ink focus:outline-none focus:ring-2 focus:ring-brand"
                >
                  <option value="">Select member...</option>
                  {users
                    .filter((u) => !checkedInIds.has(u.id))
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.firstName} {u.lastName}
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  disabled={!selectedMemberId || rosterActionBusy}
                  onClick={handleMarkMemberPresent}
                  className="px-3 py-1.5 rounded-control bg-brand text-ink-inverse text-xs font-semibold hover:opacity-95 transition disabled:opacity-50 cursor-pointer shrink-0"
                >
                  Check in
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="checkin-household"
                className="text-xs font-semibold text-ink-secondary flex items-center gap-1.5"
              >
                <Home className="w-3.5 h-3.5 text-brand" />
                Check In Household
              </label>
              <div className="flex gap-2">
                <select
                  id="checkin-household"
                  value={selectedHouseholdId}
                  onChange={(e) => setSelectedHouseholdId(e.target.value)}
                  className="flex-1 min-w-0 px-2.5 py-1.5 bg-surface border border-line rounded-control text-xs text-ink focus:outline-none focus:ring-2 focus:ring-brand"
                >
                  <option value="">Select household...</option>
                  {households.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} ({h.members.length})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!selectedHouseholdId || rosterActionBusy}
                  onClick={handleCheckInHousehold}
                  className="px-3 py-1.5 rounded-control bg-brand text-ink-inverse text-xs font-semibold hover:opacity-95 transition disabled:opacity-50 cursor-pointer shrink-0"
                >
                  Check in
                </button>
              </div>
            </div>
          </div>

          {/* Attendee List */}
          {attendanceLoading ? (
            <div className="py-10 flex items-center justify-center">
              <Loader2 className="w-5 h-5 animate-spin text-brand" />
            </div>
          ) : attendanceList.length === 0 ? (
            <EmptyState
              icon={<UserCheck className="w-5 h-5" />}
              title="No check-ins recorded yet"
              description="Use the controls above to check in individual members or whole households."
            />
          ) : (
            <div className="divide-y divide-line-subtle border border-line rounded-card overflow-hidden">
              {attendanceList.map((record) => (
                <div
                  key={record.id}
                  className="p-3.5 flex items-center justify-between gap-3 bg-surface"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      firstName={record.user.firstName}
                      lastName={record.user.lastName}
                      avatarUrl={record.user.avatarUrl}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink truncate">
                        {record.user.firstName} {record.user.lastName}
                      </p>
                      <p className="text-[11px] text-ink-muted">
                        Checked in {formatDateTime(record.checkedInAt)}
                        {record.checkedInBy
                          ? ` · by ${record.checkedInBy.firstName} ${record.checkedInBy.lastName}`
                          : ""}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={rosterActionBusy}
                    title="Undo check-in"
                    onClick={() => handleRemoveAttendee(record.userId)}
                    className="p-1.5 rounded-control text-ink-muted hover:text-danger hover:bg-danger-soft transition disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
            </>
          )}
        </div>
      </Drawer>
    </div>
  );
}
