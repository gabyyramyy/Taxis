import { Platform } from 'react-native';

import type {
  AcceptInviteResponse,
  AnnouncementItem,
  ApiErrorDetail,
  AuthResponse,
  CheckinResponse,
  EventItem,
  GroupItem,
  GroupMemberStatus,
  HouseholdItem,
  InvitePreview,
  JoinGroupResponse,
  JoinRequestItem,
  MeResponse,
} from './types';

const DEFAULT_API_URL =
  Platform.OS === 'android' ? 'http://10.0.2.2:5000' : 'http://localhost:5000';

export const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_URL?.trim() || DEFAULT_API_URL
).replace(/\/+$/, '');

export class ApiError extends Error {
  status: number;
  details?: ApiErrorDetail[];

  constructor(message: string, status: number, details?: ApiErrorDetail[]) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

let currentToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function setApiToken(token: string | null) {
  currentToken = token;
}

export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  skipAuth?: boolean;
  tokenOverride?: string | null;
  signal?: AbortSignal;
}

export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, skipAuth = false, tokenOverride, signal } = options;
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const token = tokenOverride !== undefined ? tokenOverride : currentToken;
  if (!skipAuth && token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch {
    throw new ApiError(
      `Could not reach the Taxis API at ${API_BASE_URL}. Check your connection and server status.`,
      0
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const errPayload = parsed as { error?: string; details?: ApiErrorDetail[] } | null;
    const message =
      errPayload?.error ||
      (response.status === 401
        ? 'Your session has expired. Please sign in again.'
        : `Request failed (${response.status})`);

    if (response.status === 401 && !skipAuth && unauthorizedHandler) {
      unauthorizedHandler();
    }

    throw new ApiError(message, response.status, errPayload?.details);
  }

  return parsed as T;
}

export const api = {
  login(email: string, password: string) {
    return apiFetch<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: { email, password },
      skipAuth: true,
    });
  },

  register(payload: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
    inviteCode?: string;
  }) {
    return apiFetch<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: payload,
      skipAuth: true,
    });
  },

  me(tokenOverride?: string) {
    return apiFetch<MeResponse>('/api/auth/me', {
      tokenOverride,
    });
  },

  previewInvite(code: string) {
    return apiFetch<InvitePreview>(`/api/invites/${encodeURIComponent(code.trim())}`, {
      skipAuth: true,
    });
  },

  acceptInvite(code: string) {
    return apiFetch<AcceptInviteResponse>(
      `/api/invites/${encodeURIComponent(code.trim())}/accept`,
      { method: 'POST' }
    );
  },

  getGroups(slug: string) {
    return apiFetch<GroupItem[]>(`/api/orgs/${encodeURIComponent(slug)}/groups`);
  },

  joinGroup(slug: string, groupId: string) {
    return apiFetch<JoinGroupResponse>(
      `/api/orgs/${encodeURIComponent(slug)}/groups/${encodeURIComponent(groupId)}/join`,
      { method: 'POST' }
    );
  },

  leaveOrCancelGroup(slug: string, groupId: string, memberId: string) {
    return apiFetch<void>(
      `/api/orgs/${encodeURIComponent(slug)}/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(memberId)}`,
      { method: 'DELETE' }
    );
  },

  getJoinRequests(slug: string) {
    return apiFetch<JoinRequestItem[]>(
      `/api/orgs/${encodeURIComponent(slug)}/join-requests?status=PENDING`
    );
  },

  reviewJoinRequest(
    slug: string,
    groupId: string,
    memberId: string,
    status: Extract<GroupMemberStatus, 'APPROVED' | 'REJECTED'>
  ) {
    return apiFetch<unknown>(
      `/api/orgs/${encodeURIComponent(slug)}/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(memberId)}`,
      {
        method: 'PATCH',
        body: { status },
      }
    );
  },

  getUpcomingEvents(slug: string) {
    return apiFetch<EventItem[]>(
      `/api/orgs/${encodeURIComponent(slug)}/events?upcoming=true`
    );
  },

  checkinSelf(slug: string, eventId: string) {
    return apiFetch<CheckinResponse>(
      `/api/orgs/${encodeURIComponent(slug)}/events/${encodeURIComponent(eventId)}/checkin`,
      {
        method: 'POST',
        body: {},
      }
    );
  },

  checkinHousehold(slug: string, eventId: string, householdId: string) {
    return apiFetch<CheckinResponse>(
      `/api/orgs/${encodeURIComponent(slug)}/events/${encodeURIComponent(eventId)}/checkin`,
      {
        method: 'POST',
        body: { householdId },
      }
    );
  },

  undoCheckin(slug: string, eventId: string, userId: string) {
    return apiFetch<void>(
      `/api/orgs/${encodeURIComponent(slug)}/events/${encodeURIComponent(eventId)}/checkin/${encodeURIComponent(userId)}`,
      { method: 'DELETE' }
    );
  },

  getHouseholds(slug: string) {
    return apiFetch<HouseholdItem[]>(`/api/orgs/${encodeURIComponent(slug)}/households`);
  },

  getAnnouncements(slug: string) {
    return apiFetch<AnnouncementItem[]>(
      `/api/orgs/${encodeURIComponent(slug)}/announcements`
    );
  },
};
