"use client";

import React, { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, RefreshCw, X } from "lucide-react";
import type {
  GroupRole,
  GroupStatus,
  HouseholdRelationship,
  OrgRole,
} from "@/lib/types";

export const ROLE_BADGE_CLASSES: Record<OrgRole, string> = {
  PASTOR: "bg-pastor-soft text-pastor ring-1 ring-inset ring-pastor/15",
  OPERATIONS: "bg-ops-soft text-ops ring-1 ring-inset ring-ops/15",
  LEADER: "bg-leader-soft text-leader ring-1 ring-inset ring-leader/15",
  MEMBER: "bg-subtle text-ink-secondary ring-1 ring-inset ring-line",
};

export const STATUS_BADGE_CLASSES: Record<GroupStatus, string> = {
  APPROVED: "bg-success-soft text-success ring-1 ring-inset ring-success/15",
  PENDING: "bg-gold-soft text-gold ring-1 ring-inset ring-gold/20",
  REJECTED: "bg-danger-soft text-danger ring-1 ring-inset ring-danger/15",
};

export const GROUP_ROLE_BADGE_CLASSES: Record<GroupRole, string> = {
  LEADER: "bg-leader-soft text-leader ring-1 ring-inset ring-leader/15",
  MEMBER: "bg-subtle text-ink-secondary ring-1 ring-inset ring-line",
};

export const RELATIONSHIP_BADGE_CLASSES: Record<HouseholdRelationship, string> = {
  HEAD: "bg-pastor-soft text-pastor ring-1 ring-inset ring-pastor/15",
  SPOUSE: "bg-brand-soft text-brand-ink ring-1 ring-inset ring-brand/15",
  CHILD: "bg-ops-soft text-ops ring-1 ring-inset ring-ops/15",
  OTHER: "bg-subtle text-ink-secondary ring-1 ring-inset ring-line",
};

export function RoleBadge({
  role,
  className = "",
}: {
  role: OrgRole;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wide ${ROLE_BADGE_CLASSES[role]} ${className}`}
    >
      {role}
    </span>
  );
}

export function StatusBadge({
  status,
  className = "",
}: {
  status: GroupStatus;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wide ${STATUS_BADGE_CLASSES[status]} ${className}`}
    >
      {status}
    </span>
  );
}

export function GroupRoleBadge({
  role,
  className = "",
}: {
  role: GroupRole;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${GROUP_ROLE_BADGE_CLASSES[role]} ${className}`}
    >
      {role}
    </span>
  );
}

export function RelationshipBadge({
  relationship,
}: {
  relationship: HouseholdRelationship;
}) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${RELATIONSHIP_BADGE_CLASSES[relationship]}`}
    >
      {relationship}
    </span>
  );
}

export function Avatar({
  firstName,
  lastName,
  avatarUrl,
  role,
  size = "md",
}: {
  firstName: string;
  lastName: string;
  avatarUrl?: string | null;
  role?: OrgRole;
  size?: "sm" | "md" | "lg";
}) {
  const initials =
    `${firstName?.[0] ?? ""}${lastName?.[0] ?? ""}`.toUpperCase() || "?";
  const colorClasses = role
    ? ROLE_BADGE_CLASSES[role]
    : "bg-brand-soft text-brand-ink ring-1 ring-inset ring-brand/15";
  const sizeClasses =
    size === "sm"
      ? "w-8 h-8 text-xs"
      : size === "lg"
        ? "w-11 h-11 text-sm"
        : "w-9 h-9 text-xs";

  if (avatarUrl) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={avatarUrl}
        alt={`${firstName} ${lastName}`}
        className={`${sizeClasses} rounded-full object-cover ring-1 ring-line shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${sizeClasses} ${colorClasses} rounded-full flex items-center justify-center font-bold shrink-0`}
    >
      {initials}
    </div>
  );
}

export function CalendarDateBlock({ iso }: { iso: string }) {
  const d = new Date(iso);
  const month = d
    .toLocaleDateString(undefined, { month: "short" })
    .toUpperCase();
  const day = d.getDate();

  return (
    <div className="w-12 h-12 rounded-control bg-surface border border-line shadow-xs flex flex-col items-center justify-center shrink-0 leading-none">
      <span className="text-[10px] font-bold tracking-wider text-brand">
        {month}
      </span>
      <span className="mt-0.5 text-lg font-extrabold text-ink tabular-nums">
        {day}
      </span>
    </div>
  );
}

export function ErrorBanner({
  title = "Something went wrong",
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="rounded-card bg-danger-soft p-4 border border-danger/20 flex items-start gap-3 text-danger shadow-card"
    >
      <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
      <div className="flex-1 text-sm">
        <p className="font-semibold">{title}</p>
        <p className="mt-0.5 text-danger/90">{message}</p>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 bg-danger text-ink-inverse font-semibold rounded-control hover:opacity-90 transition shrink-0 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-panel bg-surface border border-dashed border-line p-10 text-center flex flex-col items-center">
      {icon && (
        <div className="w-12 h-12 rounded-card bg-page border border-line text-ink-muted flex items-center justify-center mb-3.5">
          {icon}
        </div>
      )}
      <h3 className="text-sm font-bold text-ink">{title}</h3>
      {description && (
        <p className="mt-1 text-xs text-ink-muted max-w-md leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = "max-w-lg",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-hero/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidth} bg-surface rounded-panel border border-line shadow-panel overflow-hidden max-h-[90vh] flex flex-col`}
      >
        <div className="px-6 py-4 bg-page/60 border-b border-line-subtle flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-ink truncate">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-ink-muted">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-control text-ink-muted hover:text-ink hover:bg-subtle transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

/**
 * Linear / Attio style slide-over detail drawer with spring motion.
 */
export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  badge,
  children,
  widthClass = "max-w-lg",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  children: React.ReactNode;
  widthClass?: string;
}) {
  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 bg-hero/35 backdrop-blur-[2px]"
            onClick={onClose}
          />
          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 32, stiffness: 360 }}
            className={`relative z-10 w-full ${widthClass} bg-surface border-l border-line shadow-panel h-full flex flex-col`}
          >
            <div className="px-6 py-4 border-b border-line flex items-start justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-[15px] font-semibold text-ink truncate">
                    {title}
                  </h2>
                  {badge}
                </div>
                {subtitle && (
                  <p className="mt-0.5 text-xs text-ink-muted">{subtitle}</p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close panel"
                className="p-1.5 rounded-control text-ink-muted hover:text-ink hover:bg-subtle transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6">{children}</div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}

export function CardGridSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="h-44 rounded-panel bg-surface border border-line shadow-card p-5 animate-pulse flex flex-col justify-between"
        >
          <div className="space-y-3">
            <div className="h-4 w-2/5 rounded-control bg-subtle" />
            <div className="h-3 w-full rounded-control bg-subtle" />
            <div className="h-3 w-4/5 rounded-control bg-subtle" />
          </div>
          <div className="h-9 w-full rounded-control bg-subtle" />
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="rounded-panel bg-surface border border-line shadow-card overflow-hidden">
      <div className="h-11 bg-page border-b border-line" />
      <div className="divide-y divide-line-subtle">
        {Array.from({ length: rows }).map((_, idx) => (
          <div
            key={idx}
            className="px-6 py-4 flex items-center justify-between gap-4 animate-pulse"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-subtle" />
              <div className="space-y-2">
                <div className="h-3.5 w-32 rounded-control bg-subtle" />
                <div className="h-2.5 w-24 rounded-control bg-subtle" />
              </div>
            </div>
            <div className="h-6 w-20 rounded-full bg-subtle" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function toDatetimeLocal(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function fromDatetimeLocal(value: string): string {
  return new Date(value).toISOString();
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
}
