export function getInitials(firstName: string, lastName: string): string {
  const first = firstName.trim().charAt(0).toUpperCase();
  const last = lastName.trim().charAt(0).toUpperCase();
  return `${first}${last}` || '?';
}

export function formatEventDateParts(iso: string): {
  month: string;
  day: string;
  weekday: string;
} {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return { month: 'TBD', day: '--', weekday: '' };
  }
  const month = date.toLocaleDateString(undefined, { month: 'short' }).toUpperCase();
  const day = String(date.getDate());
  const weekday = date.toLocaleDateString(undefined, { weekday: 'short' });
  return { month, day, weekday };
}

export function formatEventTimeRange(startsAt: string, endsAt: string | null): string {
  const start = new Date(startsAt);
  if (Number.isNaN(start.getTime())) return 'Time TBD';

  const dateLabel = start.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  const startTime = start.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });

  if (!endsAt) {
    return `${dateLabel} • ${startTime}`;
  }

  const end = new Date(endsAt);
  if (Number.isNaN(end.getTime())) {
    return `${dateLabel} • ${startTime}`;
  }

  const endTime = end.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `${dateLabel} • ${startTime} – ${endTime}`;
}

export function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';

  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffHr = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHr / 24);

  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHr < 24) return `${diffHr}h ago`;
  if (diffDay < 7) return `${diffDay}d ago`;

  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
  });
}

export function formatOrgType(type: string): string {
  switch (type.toUpperCase()) {
    case 'CHURCH':
      return 'Church';
    case 'NGO':
      return 'NGO';
    case 'MINISTRY':
      return 'Ministry';
    default:
      return 'Organization';
  }
}
