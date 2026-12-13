import type {
  AcceptInviteResponse,
  AiChatMessage,
  AiChatResponse,
  AiDraftResponse,
  AiParsedEvent,
  AiStatus,
  Announcement,
  ApiErrorDetail,
  ApiErrorPayload,
  AuthResponse,
  CheckinResponse,
  CreateOrgResponse,
  EnrolledFace,
  EventAttendanceRecord,
  GroupMember,
  GroupRole,
  GroupStatus,
  Household,
  HouseholdRelationship,
  InvitePreview,
  JoinGroupResponse,
  JoinRequestItem,
  MeResponse,
  OrgEvent,
  OrgGroup,
  OrgInvite,
  OrgMember,
  OrgRole,
  OrgStats,
  OrgTrends,
  OrgType,
  OrganizationDetail,
} from "./types";

export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000";

export class ApiError extends Error {
  status: number;
  details?: ApiErrorDetail[];

  constructor(message: string, status: number, details?: ApiErrorDetail[]) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

let currentToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function setApiToken(token: string | null): void {
  currentToken = token;
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

interface FetchOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  token?: string | null;
  skipAuth?: boolean;
  skipUnauthorizedHandler?: boolean;
  signal?: AbortSignal;
}

export async function apiFetch<T>(
  path: string,
  options: FetchOptions = {}
): Promise<T> {
  const {
    method = "GET",
    body,
    token,
    skipAuth = false,
    skipUnauthorizedHandler = false,
    signal,
  } = options;

  const headers: Record<string, string> = {};
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const resolvedToken = token !== undefined ? token : currentToken;
  if (!skipAuth && resolvedToken) {
    headers["Authorization"] = `Bearer ${resolvedToken}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    throw new ApiError(
      `Cannot connect to backend at ${API_BASE}. Make sure the API server is running.`,
      0
    );
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!res.ok) {
    const payload = (parsed ?? {}) as ApiErrorPayload;
    const message =
      payload.error ||
      (payload.details?.length
        ? payload.details.map((d) => `${d.field}: ${d.message}`).join(", ")
        : `Request failed with status ${res.status}`);

    if (res.status === 401 && !skipUnauthorizedHandler && unauthorizedHandler) {
      unauthorizedHandler();
    }

    throw new ApiError(message, res.status, payload.details);
  }

  return parsed as T;
}

function orgPath(slug: string, subPath = ""): string {
  return `/api/orgs/${encodeURIComponent(slug)}${subPath}`;
}

export const api = {
  // Auth
  login: (payload: { email: string; password: string }) =>
    apiFetch<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: payload,
      skipAuth: true,
      skipUnauthorizedHandler: true,
    }),

  register: (payload: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    inviteCode?: string;
    householdId?: string;
    householdName?: string;
    householdRelationship?: HouseholdRelationship;
  }) =>
    apiFetch<AuthResponse>("/api/auth/register", {
      method: "POST",
      body: payload,
      skipAuth: true,
      skipUnauthorizedHandler: true,
    }),

  me: (token?: string) =>
    apiFetch<MeResponse>("/api/auth/me", {
      token,
      skipUnauthorizedHandler: true,
    }),

  // Organizations & public invites
  createOrganization: (payload: {
    name: string;
    slug: string;
    type?: OrgType;
    description?: string;
  }) =>
    apiFetch<CreateOrgResponse>("/api/organizations", {
      method: "POST",
      body: payload,
    }),

  previewInvite: (code: string) =>
    apiFetch<InvitePreview>(`/api/invites/${encodeURIComponent(code.trim())}`, {
      skipAuth: true,
      skipUnauthorizedHandler: true,
    }),

  acceptInvite: (code: string) =>
    apiFetch<AcceptInviteResponse>(
      `/api/invites/${encodeURIComponent(code.trim())}/accept`,
      { method: "POST" }
    ),

  // Org overview & settings
  getOrg: (slug: string) => apiFetch<OrganizationDetail>(orgPath(slug)),

  updateOrg: (
    slug: string,
    payload: { name?: string; type?: OrgType; description?: string | null }
  ) =>
    apiFetch<OrganizationDetail>(orgPath(slug), {
      method: "PATCH",
      body: payload,
    }),

  getStats: (slug: string) => apiFetch<OrgStats>(orgPath(slug, "/stats")),

  getStatsTrends: (slug: string) =>
    apiFetch<OrgTrends>(orgPath(slug, "/stats/trends")),

  // AI (Gemini / live preview)
  getAiStatus: (slug: string) => apiFetch<AiStatus>(orgPath(slug, "/ai/status")),

  aiChat: (
    slug: string,
    payload: { message: string; history?: AiChatMessage[] }
  ) =>
    apiFetch<AiChatResponse>(orgPath(slug, "/ai/chat"), {
      method: "POST",
      body: payload,
    }),

  aiDraftAnnouncement: (
    slug: string,
    payload: {
      prompt: string;
      tone?: "warm" | "formal" | "youth";
      language?: "en" | "ar";
      groupName?: string;
    }
  ) =>
    apiFetch<AiDraftResponse>(orgPath(slug, "/ai/draft-announcement"), {
      method: "POST",
      body: payload,
    }),

  aiParseEvent: (slug: string, payload: { prompt: string }) =>
    apiFetch<AiParsedEvent>(orgPath(slug, "/ai/parse-event"), {
      method: "POST",
      body: payload,
    }),

  // Members
  getUsers: (slug: string) => apiFetch<OrgMember[]>(orgPath(slug, "/users")),

  updateMemberRole: (slug: string, userId: string, role: OrgRole) =>
    apiFetch<{ userId: string; role: OrgRole }>(
      orgPath(slug, `/members/${encodeURIComponent(userId)}/role`),
      { method: "PATCH", body: { role } }
    ),

  removeMember: (slug: string, userId: string) =>
    apiFetch<void>(orgPath(slug, `/members/${encodeURIComponent(userId)}`), {
      method: "DELETE",
    }),

  // Face Recognition Enrollment & Roster
  enrollFace: (
    slug: string,
    userId: string,
    payload: { descriptor: number[]; avatarUrl?: string }
  ) =>
    apiFetch<{ userId: string; faceEnrolledAt: string; avatarUrl: string | null }>(
      orgPath(slug, `/members/${encodeURIComponent(userId)}/face`),
      { method: "POST", body: payload }
    ),

  deleteFace: (slug: string, userId: string) =>
    apiFetch<void>(
      orgPath(slug, `/members/${encodeURIComponent(userId)}/face`),
      { method: "DELETE" }
    ),

  getEnrolledFaces: (slug: string) =>
    apiFetch<EnrolledFace[]>(orgPath(slug, "/faces")),

  // Join requests queue
  getJoinRequests: (slug: string, status: GroupStatus = "PENDING") =>
    apiFetch<JoinRequestItem[]>(
      orgPath(slug, `/join-requests?status=${encodeURIComponent(status)}`)
    ),

  // Invites
  getInvites: (slug: string) =>
    apiFetch<OrgInvite[]>(orgPath(slug, "/invites")),

  createInvite: (
    slug: string,
    payload: { role?: OrgRole; expiresInDays?: number; maxUses?: number }
  ) =>
    apiFetch<OrgInvite>(orgPath(slug, "/invites"), {
      method: "POST",
      body: payload,
    }),

  deleteInvite: (slug: string, inviteId: string) =>
    apiFetch<void>(orgPath(slug, `/invites/${encodeURIComponent(inviteId)}`), {
      method: "DELETE",
    }),

  // Groups
  getGroups: (slug: string) => apiFetch<OrgGroup[]>(orgPath(slug, "/groups")),

  createGroup: (
    slug: string,
    payload: { name: string; description?: string; leaderUserId?: string }
  ) =>
    apiFetch<OrgGroup>(orgPath(slug, "/groups"), {
      method: "POST",
      body: payload,
    }),

  updateGroup: (
    slug: string,
    groupId: string,
    payload: { name?: string; description?: string | null }
  ) =>
    apiFetch<OrgGroup>(orgPath(slug, `/groups/${encodeURIComponent(groupId)}`), {
      method: "PATCH",
      body: payload,
    }),

  deleteGroup: (slug: string, groupId: string) =>
    apiFetch<void>(orgPath(slug, `/groups/${encodeURIComponent(groupId)}`), {
      method: "DELETE",
    }),

  getGroupMembers: (slug: string, groupId: string) =>
    apiFetch<GroupMember[]>(
      orgPath(slug, `/groups/${encodeURIComponent(groupId)}/members`)
    ),

  joinGroup: (slug: string, groupId: string) =>
    apiFetch<JoinGroupResponse>(
      orgPath(slug, `/groups/${encodeURIComponent(groupId)}/join`),
      { method: "POST" }
    ),

  updateGroupMember: (
    slug: string,
    groupId: string,
    memberId: string,
    payload: { status?: "APPROVED" | "REJECTED"; role?: GroupRole }
  ) =>
    apiFetch<GroupMember>(
      orgPath(
        slug,
        `/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(memberId)}`
      ),
      { method: "PATCH", body: payload }
    ),

  removeGroupMember: (slug: string, groupId: string, memberId: string) =>
    apiFetch<void>(
      orgPath(
        slug,
        `/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(memberId)}`
      ),
      { method: "DELETE" }
    ),

  // Events & check-in
  getEvents: (slug: string, params?: { upcoming?: boolean; groupId?: string }) => {
    const qs = new URLSearchParams();
    if (params?.upcoming) qs.set("upcoming", "true");
    if (params?.groupId) qs.set("groupId", params.groupId);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return apiFetch<OrgEvent[]>(orgPath(slug, `/events${suffix}`));
  },

  createEvent: (
    slug: string,
    payload: {
      title: string;
      description?: string;
      location?: string;
      startsAt: string;
      endsAt?: string;
      groupId?: string | null;
    }
  ) =>
    apiFetch<OrgEvent>(orgPath(slug, "/events"), {
      method: "POST",
      body: payload,
    }),

  updateEvent: (
    slug: string,
    eventId: string,
    payload: {
      title?: string;
      description?: string | null;
      location?: string | null;
      startsAt?: string;
      endsAt?: string | null;
      groupId?: string | null;
    }
  ) =>
    apiFetch<OrgEvent>(orgPath(slug, `/events/${encodeURIComponent(eventId)}`), {
      method: "PATCH",
      body: payload,
    }),

  deleteEvent: (slug: string, eventId: string) =>
    apiFetch<void>(orgPath(slug, `/events/${encodeURIComponent(eventId)}`), {
      method: "DELETE",
    }),

  checkInEvent: (
    slug: string,
    eventId: string,
    payload: { userId?: string; householdId?: string } = {}
  ) =>
    apiFetch<CheckinResponse>(
      orgPath(slug, `/events/${encodeURIComponent(eventId)}/checkin`),
      { method: "POST", body: payload }
    ),

  batchCheckInEvent: (slug: string, eventId: string, userIds: string[]) =>
    apiFetch<CheckinResponse>(
      orgPath(slug, `/events/${encodeURIComponent(eventId)}/checkin/batch`),
      { method: "POST", body: { userIds } }
    ),

  undoCheckInEvent: (slug: string, eventId: string, userId: string) =>
    apiFetch<void>(
      orgPath(
        slug,
        `/events/${encodeURIComponent(eventId)}/checkin/${encodeURIComponent(userId)}`
      ),
      { method: "DELETE" }
    ),

  getEventAttendance: (slug: string, eventId: string) =>
    apiFetch<EventAttendanceRecord[]>(
      orgPath(slug, `/events/${encodeURIComponent(eventId)}/attendance`)
    ),

  // Announcements
  getAnnouncements: (slug: string, groupId?: string) => {
    const suffix = groupId ? `?groupId=${encodeURIComponent(groupId)}` : "";
    return apiFetch<Announcement[]>(orgPath(slug, `/announcements${suffix}`));
  },

  createAnnouncement: (
    slug: string,
    payload: { title: string; body: string; groupId?: string | null }
  ) =>
    apiFetch<Announcement>(orgPath(slug, "/announcements"), {
      method: "POST",
      body: payload,
    }),

  deleteAnnouncement: (slug: string, announcementId: string) =>
    apiFetch<void>(
      orgPath(slug, `/announcements/${encodeURIComponent(announcementId)}`),
      { method: "DELETE" }
    ),

  // Households
  getHouseholds: (slug: string) =>
    apiFetch<Household[]>(orgPath(slug, "/households")),

  createHousehold: (
    slug: string,
    payload: {
      name: string;
      members?: Array<{ userId: string; relationship?: HouseholdRelationship }>;
    }
  ) =>
    apiFetch<Household>(orgPath(slug, "/households"), {
      method: "POST",
      body: payload,
    }),

  updateHousehold: (slug: string, householdId: string, payload: { name: string }) =>
    apiFetch<Household>(
      orgPath(slug, `/households/${encodeURIComponent(householdId)}`),
      { method: "PATCH", body: payload }
    ),

  deleteHousehold: (slug: string, householdId: string) =>
    apiFetch<void>(
      orgPath(slug, `/households/${encodeURIComponent(householdId)}`),
      { method: "DELETE" }
    ),

  addHouseholdMember: (
    slug: string,
    householdId: string,
    payload: { userId: string; relationship?: HouseholdRelationship }
  ) =>
    apiFetch<Household>(
      orgPath(slug, `/households/${encodeURIComponent(householdId)}/members`),
      { method: "POST", body: payload }
    ),

  updateHouseholdMember: (
    slug: string,
    householdId: string,
    userId: string,
    payload: { relationship: HouseholdRelationship }
  ) =>
    apiFetch<Household>(
      orgPath(
        slug,
        `/households/${encodeURIComponent(householdId)}/members/${encodeURIComponent(userId)}`
      ),
      { method: "PATCH", body: payload }
    ),

  removeHouseholdMember: (slug: string, householdId: string, userId: string) =>
    apiFetch<void>(
      orgPath(
        slug,
        `/households/${encodeURIComponent(householdId)}/members/${encodeURIComponent(userId)}`
      ),
      { method: "DELETE" }
    ),
};
