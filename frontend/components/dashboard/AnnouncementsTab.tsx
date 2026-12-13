"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Megaphone, Plus, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { Announcement, OrgGroup, OrgRole } from "@/lib/types";
import {
  CardGridSkeleton,
  EmptyState,
  ErrorBanner,
  Modal,
  formatDateTime,
} from "@/components/ui";

interface AnnouncementsTabProps {
  slug: string;
  myRole: OrgRole;
  currentUserId: string;
  refreshKey: number;
  onDataMutated?: () => void;
}

export function AnnouncementsTab({
  slug,
  myRole,
  currentUserId,
  refreshKey,
  onDataMutated,
}: AnnouncementsTabProps) {
  const isManager = myRole === "PASTOR" || myRole === "OPERATIONS";

  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [groups, setGroups] = useState<OrgGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Compose modal
  const [composeOpen, setComposeOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [groupId, setGroupId] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [aiBrief, setAiBrief] = useState("");
  const [aiTone, setAiTone] = useState<"warm" | "formal" | "youth">("warm");
  const [aiDrafting, setAiDrafting] = useState(false);

  async function handleAiDraft() {
    if (!aiBrief.trim() || aiDrafting) return;
    setAiDrafting(true);
    setFormError(null);
    try {
      const selectedGroup = groups.find((g) => g.id === groupId);
      const res = await api.aiDraftAnnouncement(slug, {
        prompt: aiBrief.trim(),
        tone: aiTone,
        groupName: selectedGroup?.name,
      });
      setTitle(res.title);
      setBody(res.body);
      toast.success(
        res.mode === "gemini"
          ? "Announcement drafted by Gemini AI"
          : "Draft ready (Live preview — add free Gemini key for full AI writing)"
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not draft announcement."
      );
    } finally {
      setAiDrafting(false);
    }
  }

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

  const canCompose = isManager || (myRole === "LEADER" && ledGroups.length > 0);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [posts, groupsData] = await Promise.all([
        api.getAnnouncements(slug),
        api.getGroups(slug),
      ]);
      setAnnouncements(posts);
      setGroups(groupsData);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load announcements."
      );
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      try {
        const [posts, groupsData] = await Promise.all([
          api.getAnnouncements(slug),
          api.getGroups(slug),
        ]);
        if (cancelled) return;
        setAnnouncements(posts);
        setGroups(groupsData);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : "Failed to load announcements."
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    run();
    return () => {
      cancelled = true;
    };
  }, [slug, refreshKey]);

  function openCompose() {
    setTitle("");
    setBody("");
    setGroupId(isManager ? "" : ledGroups[0]?.id ?? "");
    setFormError(null);
    setComposeOpen(true);
  }

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    if (!isManager && !groupId) {
      setFormError("Leaders must select a group they lead.");
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      await api.createAnnouncement(slug, {
        title: title.trim(),
        body: body.trim(),
        groupId: groupId || null,
      });
      setComposeOpen(false);
      await loadData();
      onDataMutated?.();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to publish announcement."
      );
    } finally {
      setSaving(false);
    }
  }

  function canDeletePost(post: Announcement): boolean {
    if (isManager) return true;
    if (post.author?.id === currentUserId || post.authorId === currentUserId) {
      return true;
    }
    if (post.groupId && ledGroupIds.has(post.groupId)) return true;
    return false;
  }

  async function handleDelete(post: Announcement) {
    setDeletingId(post.id);
    setActionError(null);
    try {
      await api.deleteAnnouncement(slug, post.id);
      setAnnouncements((prev) => prev.filter((item) => item.id !== post.id));
      onDataMutated?.();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to delete announcement."
      );
    } finally {
      setDeletingId(null);
    }
  }

  const groupOptions = isManager ? groups : ledGroups;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-ink">Announcements</h2>
          <p className="text-xs text-ink-muted mt-0.5">
            Organization-wide updates and ministry announcements
          </p>
        </div>

        {canCompose && (
          <button
            type="button"
            onClick={openCompose}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-control bg-brand text-ink-inverse text-xs font-semibold hover:opacity-95 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Announcement
          </button>
        )}
      </div>

      {actionError && (
        <ErrorBanner title="Action failed" message={actionError} />
      )}

      {error ? (
        <ErrorBanner
          title="Could not load announcements"
          message={error}
          onRetry={loadData}
        />
      ) : loading ? (
        <CardGridSkeleton count={3} />
      ) : announcements.length === 0 ? (
        <EmptyState
          icon={<Megaphone className="w-5 h-5" />}
          title="No announcements yet"
          description="Share important news with the whole church or a specific ministry."
          action={
            canCompose && (
              <button
                type="button"
                onClick={openCompose}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-control bg-brand text-ink-inverse text-xs font-semibold hover:opacity-95 transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                New Announcement
              </button>
            )
          }
        />
      ) : (
        <div className="space-y-4">
          {announcements.map((post) => {
            const deletable = canDeletePost(post);
            const busy = deletingId === post.id;

            return (
              <article
                key={post.id}
                className="bg-surface rounded-card border border-line p-5 sm:p-6 shadow-card space-y-3"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      {post.group ? (
                        <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-brand-soft text-brand-ink">
                          {post.group.name}
                        </span>
                      ) : (
                        <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-subtle text-ink-secondary">
                          Org-wide
                        </span>
                      )}
                      <span className="text-xs text-ink-muted">
                        {formatDateTime(post.publishedAt)}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-ink">
                      {post.title}
                    </h3>
                  </div>

                  {deletable && (
                    <button
                      type="button"
                      disabled={busy}
                      title="Delete announcement"
                      onClick={() => handleDelete(post)}
                      className="p-2 rounded-control text-ink-muted hover:text-danger hover:bg-danger-soft transition disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      {busy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </button>
                  )}
                </div>

                <p className="text-sm text-ink-secondary whitespace-pre-line leading-relaxed">
                  {post.body}
                </p>

                <div className="pt-3 border-t border-line-subtle text-xs text-ink-muted">
                  Posted by{" "}
                  <span className="font-semibold text-ink-secondary">
                    {post.author
                      ? `${post.author.firstName} ${post.author.lastName}`
                      : "Staff"}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Compose Announcement Modal */}
      <Modal
        open={composeOpen}
        onClose={() => !saving && setComposeOpen(false)}
        title="New Announcement"
        subtitle="Publish an update to your church or a specific ministry."
      >
        <form onSubmit={handlePublish} className="space-y-4">
          {formError && (
            <ErrorBanner
              title="Could not publish announcement"
              message={formError}
            />
          )}

          <div>
            <label
              htmlFor="ann-scope"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              Audience
            </label>
            <select
              id="ann-scope"
              value={groupId}
              required={!isManager}
              onChange={(e) => setGroupId(e.target.value)}
              className="w-full px-3 py-2 bg-page border border-line rounded-control text-sm text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
            >
              {isManager && <option value="">Everyone (Org-wide)</option>}
              {groupOptions.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>

          <div className="p-3 rounded-card bg-brand-soft/60 border border-brand/20 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-brand-ink">
                <Sparkles className="w-3.5 h-3.5 text-brand" />
                Draft with AI (English or Arabic)
              </span>
              <div className="flex items-center gap-1">
                {(["warm", "formal", "youth"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setAiTone(t)}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize transition cursor-pointer ${
                      aiTone === t
                        ? "bg-brand text-ink-inverse"
                        : "bg-surface text-ink-muted hover:text-ink border border-line"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                dir="auto"
                value={aiBrief}
                onChange={(e) => setAiBrief(e.target.value)}
                placeholder="e.g. اجتماع شباب الجمعة الساعة 7 or Spring retreat sign-ups"
                className="flex-1 min-w-0 px-3 py-1.5 bg-surface border border-line rounded-control text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-brand/30"
              />
              <button
                type="button"
                disabled={aiDrafting || !aiBrief.trim()}
                onClick={handleAiDraft}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-control bg-brand hover:bg-brand-hover text-ink-inverse text-xs font-semibold transition disabled:opacity-50 cursor-pointer shrink-0"
              >
                {aiDrafting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                Draft
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="ann-title"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              Title
            </label>
            <input
              id="ann-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Spring retreat registration"
              className="w-full px-3 py-2 bg-page border border-line rounded-control text-sm text-ink placeholder:text-ink-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </div>

          <div>
            <label
              htmlFor="ann-body"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              Message
            </label>
            <textarea
              id="ann-body"
              rows={5}
              required
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write your announcement..."
              className="w-full px-3 py-2 bg-page border border-line rounded-control text-sm text-ink placeholder:text-ink-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setComposeOpen(false)}
              className="px-4 py-2 rounded-control border border-line bg-surface text-xs font-semibold text-ink-secondary hover:bg-subtle transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-control bg-brand text-ink-inverse text-xs font-semibold hover:opacity-95 transition disabled:opacity-50 cursor-pointer"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Publish
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
