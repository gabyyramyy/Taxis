export type OrgRole = 'PASTOR' | 'OPERATIONS' | 'LEADER' | 'MEMBER';
export type GroupRole = 'LEADER' | 'MEMBER';
export type GroupMemberStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type HouseholdRelationship = 'HEAD' | 'SPOUSE' | 'CHILD' | 'OTHER';

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  createdAt: string;
}

export interface OrganizationSummary {
  id: string;
  name: string;
  slug: string;
  type: string;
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

export interface InvitePreview {
  code: string;
  role: OrgRole;
  expiresAt: string | null;
  organization: OrganizationSummary;
}

export interface AcceptInviteResponse {
  role: OrgRole;
  organization: OrganizationSummary;
}

export interface GroupLeader {
  id: string;
  firstName: string;
  lastName: string;
}

export interface MyGroupMembership {
  id: string;
  role: GroupRole;
  status: GroupMemberStatus;
}

export interface GroupItem {
  id: string;
  organizationId: string;
  name: string;
  description: string | null;
  createdAt: string;
  approvedCount: number;
  pendingCount: number;
  leaders: GroupLeader[];
  myMembership: MyGroupMembership | null;
}

export interface JoinGroupResponse {
  id: string;
  groupId: string;
  userId: string;
  role: GroupRole;
  status: GroupMemberStatus;
  reapplied?: boolean;
}

export interface JoinRequestItem {
  id: string;
  groupId: string;
  groupName: string;
  role: GroupRole;
  status: GroupMemberStatus;
  createdAt: string;
  updatedAt: string;
  user: {
    id: string;
    email?: string | null;
    firstName: string;
    lastName: string;
    avatarUrl?: string | null;
  };
}

export interface EventItem {
  id: string;
  organizationId: string;
  groupId: string | null;
  createdById: string | null;
  title: string;
  description: string | null;
  location: string | null;
  startsAt: string;
  endsAt: string | null;
  createdAt: string;
  group: { id: string; name: string } | null;
  createdBy: { id: string; firstName: string; lastName: string } | null;
  attendanceCount: number;
  myCheckedInAt: string | null;
}

export interface CheckinResponse {
  checkedIn: string[];
  alreadyCheckedIn: string[];
}

export interface AnnouncementItem {
  id: string;
  title: string;
  body: string;
  groupId: string | null;
  publishedAt: string;
  group: { id: string; name: string } | null;
  author: { id: string; firstName: string; lastName: string } | null;
}

export interface HouseholdMember {
  id: string;
  userId: string;
  relationship: HouseholdRelationship;
  user: {
    id: string;
    firstName: string;
    lastName: string;
    email?: string | null;
    avatarUrl?: string | null;
  };
}

export interface HouseholdItem {
  id: string;
  name: string;
  createdAt: string;
  members: HouseholdMember[];
}

export interface ApiErrorDetail {
  field: string;
  message: string;
}
