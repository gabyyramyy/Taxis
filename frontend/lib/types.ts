export type OrgRole = "PASTOR" | "OPERATIONS" | "LEADER" | "MEMBER";
export type OrgType = "CHURCH" | "NGO" | "MINISTRY" | "OTHER";
export type GroupRole = "LEADER" | "MEMBER";
export type GroupStatus = "PENDING" | "APPROVED" | "REJECTED";
export type HouseholdRelationship = "HEAD" | "SPOUSE" | "CHILD" | "OTHER";

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  createdAt: string;
}

export interface UserSummary {
  id: string;
  firstName: string;
  lastName: string;
  email?: string | null;
  avatarUrl?: string | null;
}

export interface OrganizationSummary {
  id: string;
  name: string;
  slug: string;
  type: OrgType;
  description?: string | null;
}

export interface OrganizationDetail extends OrganizationSummary {
  description: string | null;
  createdAt: string;
  myRole: OrgRole;
  memberCount: number;
  groupCount: number;
}

export interface Membership {
  role: OrgRole;
  joinedAt: string;
  organization: OrganizationSummary;
}

export interface AuthResponse {
  token: string;
  user: User;
  memberships: Membership[];
}

export interface MeResponse {
  user: User;
  memberships: Membership[];
}

export interface CreateOrgResponse {
  organization: OrganizationSummary & {
    description: string | null;
    createdAt: string;
  };
  role: OrgRole;
}

export interface InvitePreview {
  code: string;
  role: OrgRole;
  expiresAt: string | null;
  organization: OrganizationSummary;
  households?: Array<{ id: string; name: string }>;
}

export interface AcceptInviteResponse {
  role: OrgRole;
  organization: OrganizationSummary;
}

export interface OrgStats {
  scope?: "ORG" | "LEADER" | "MEMBER";
  members: number;
  roleCounts: Record<OrgRole, number>;
  groups: number;
  pendingRequests: number;
  approvedMemberships: number;
  upcomingEvents: number;
  attendanceLast30Days: number;
  households: number;
}

export interface OrgMember {
  id: string;
  email: string | null;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  faceEnrolledAt?: string | null;
  role: OrgRole;
  joinedAt: string;
}

export interface GroupMyMembership {
  id: string;
  role: GroupRole;
  status: GroupStatus;
}

export interface OrgGroup {
  id: string;
  organizationId: string;
  name: string;
  description: string | null;
  createdAt: string;
  approvedCount: number;
  pendingCount: number;
  canViewRoster?: boolean;
  leaders: Array<{
    id: string;
    firstName: string;
    lastName: string;
  }>;
  myMembership: GroupMyMembership | null;
}

export interface GroupMember {
  id: string;
  groupId: string;
  userId: string;
  role: GroupRole;
  status: GroupStatus;
  createdAt: string;
  updatedAt: string;
  user: {
    id: string;
    email: string | null;
    firstName: string;
    lastName: string;
    avatarUrl: string | null;
  };
}

export interface JoinRequestItem {
  id: string;
  groupId: string;
  groupName: string;
  role: GroupRole;
  status: GroupStatus;
  createdAt: string;
  updatedAt: string;
  user: {
    id: string;
    email: string | null;
    firstName: string;
    lastName: string;
    avatarUrl: string | null;
  };
}

export interface JoinGroupResponse {
  id: string;
  groupId: string;
  userId: string;
  role: GroupRole;
  status: GroupStatus;
  reapplied?: boolean;
}

export interface OrgEvent {
  id: string;
  organizationId: string;
  groupId: string | null;
  createdById: string;
  title: string;
  description: string | null;
  location: string | null;
  startsAt: string;
  endsAt: string | null;
  createdAt: string;
  group: { id: string; name: string } | null;
  createdBy: { id: string; firstName: string; lastName: string } | null;
  attendanceCount: number | null;
  myCheckedInAt: string | null;
  canManage?: boolean;
}

export interface CheckinResponse {
  checkedIn: string[];
  alreadyCheckedIn: string[];
}

export interface EventAttendanceRecord {
  id: string;
  eventId?: string;
  userId: string;
  checkedInAt: string;
  user: {
    id: string;
    email: string | null;
    firstName: string;
    lastName: string;
    avatarUrl: string | null;
  };
  checkedInBy: {
    id: string;
    firstName: string;
    lastName: string;
  } | null;
}

export interface Announcement {
  id: string;
  organizationId?: string;
  groupId: string | null;
  authorId?: string;
  title: string;
  body: string;
  publishedAt: string;
  group: { id: string; name: string } | null;
  author: { id: string; firstName: string; lastName: string } | null;
}

export interface HouseholdMember {
  id: string;
  householdId?: string;
  userId: string;
  relationship: HouseholdRelationship;
  createdAt?: string;
  user: {
    id: string;
    email: string | null;
    firstName: string;
    lastName: string;
    avatarUrl: string | null;
  };
}

export interface Household {
  id: string;
  organizationId?: string;
  name: string;
  createdAt: string;
  members: HouseholdMember[];
}

export interface OrgInvite {
  id: string;
  organizationId?: string;
  createdById?: string;
  code: string;
  role: OrgRole;
  expiresAt: string | null;
  maxUses: number | null;
  uses: number;
  createdAt: string;
  createdBy?: {
    id: string;
    firstName: string;
    lastName: string;
  } | null;
}

export interface ApiErrorDetail {
  field: string;
  message: string;
}

export interface ApiErrorPayload {
  error?: string;
  details?: ApiErrorDetail[];
}

export interface OrgTrends {
  attendanceByEvent: Array<{
    id: string;
    label: string;
    title: string;
    date: string;
    attendees: number;
  }>;
  ministryHealth: Array<{
    id: string;
    name: string;
    approved: number;
    pending: number;
  }>;
}

export interface AiStatus {
  configured: boolean;
  model: string;
  mode: "gemini" | "demo";
}

export interface AiChatMessage {
  role: "user" | "assistant";
  text: string;
}

export interface AiChatResponse {
  reply: string;
  mode: "gemini" | "demo";
  model: string;
}

export interface AiDraftResponse {
  title: string;
  body: string;
  mode: "gemini" | "demo";
  model: string;
}

export interface AiParsedEvent {
  title: string;
  description: string;
  location: string;
  startsAt: string;
  endsAt: string;
  mode: "gemini" | "demo";
  model: string;
}

export interface EnrolledFace {
  userId: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  descriptor: number[];
  faceEnrolledAt: string;
}
