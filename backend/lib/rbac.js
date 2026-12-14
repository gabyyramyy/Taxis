// Tenant resolution + Role-Based Access Control (SRS Section 3).
const prisma = require('../prisma/client');
const { HttpError } = require('./http');

const ORG_ROLES = ['PASTOR', 'OPERATIONS', 'LEADER', 'MEMBER'];
const GROUP_ROLES = ['LEADER', 'MEMBER'];
const MANAGER_ROLES = ['PASTOR', 'OPERATIONS'];

const isManager = (role) => MANAGER_ROLES.includes(role);

// Must run after requireAuth. Resolves :slug to req.organization and verifies
// the authenticated user belongs to it (req.membership). Unknown slug -> 404,
// authenticated user outside the tenant -> 403.
async function loadOrgContext(req, res, next) {
  const organization = await prisma.organization.findUnique({ where: { slug: req.params.slug } });
  if (!organization) throw new HttpError(404, 'Organization not found');

  const membership = await prisma.organizationMember.findUnique({
    where: { userId_organizationId: { userId: req.userId, organizationId: organization.id } },
  });
  if (!membership) throw new HttpError(403, 'You are not a member of this organization');

  req.organization = organization;
  req.membership = membership;
  next();
}

// Route guard: only the listed organization roles may continue.
const requireOrgRole = (...roles) => (req, res, next) => {
  if (!roles.includes(req.membership.role)) {
    throw new HttpError(403, `This action requires one of these roles: ${roles.join(', ')}`);
  }
  next();
};

// Finds a group inside the current tenant or throws 404 (never leaks other tenants' groups).
async function findGroupInOrg(req, groupId) {
  const group = await prisma.group.findFirst({ where: { id: groupId, organizationId: req.organization.id } });
  if (!group) throw new HttpError(404, 'Group not found in this organization');
  return group;
}

// True when the current user is an APPROVED LEADER of the given group.
async function isGroupLeader(userId, groupId) {
  const gm = await prisma.groupMember.findUnique({ where: { groupId_userId: { groupId, userId } } });
  return !!gm && gm.role === 'LEADER' && gm.status === 'APPROVED';
}

// PASTOR / OPERATIONS manage every group; a LEADER only manages groups they lead ("Own Group").
async function canManageGroup(req, groupId) {
  if (isManager(req.membership.role)) return true;
  return isGroupLeader(req.userId, groupId);
}

async function assertCanManageGroup(req, groupId) {
  if (!(await canManageGroup(req, groupId))) {
    throw new HttpError(403, 'Only a Pastor, Operations staff, or a leader of this group can do this');
  }
}

// Group IDs the current user leads (used for leader-scoped dashboards).
async function ledGroupIds(userId, organizationId) {
  const rows = await prisma.groupMember.findMany({
    where: { userId, role: 'LEADER', status: 'APPROVED', group: { organizationId } },
    select: { groupId: true },
  });
  return rows.map((r) => r.groupId);
}

// Group IDs where the current user is an APPROVED member (includes groups they lead).
async function approvedGroupIds(userId, organizationId) {
  const rows = await prisma.groupMember.findMany({
    where: { userId, status: 'APPROVED', group: { organizationId } },
    select: { groupId: true },
  });
  return rows.map((r) => r.groupId);
}

// Distinct userIds belonging to (APPROVED or PENDING) any group led by this leader, plus themselves.
async function leaderScopedUserIds(leaderUserId, organizationId) {
  const led = await ledGroupIds(leaderUserId, organizationId);
  const set = new Set([leaderUserId]);
  if (led.length === 0) return [...set];
  const rows = await prisma.groupMember.findMany({
    where: {
      groupId: { in: led },
      status: { in: ['APPROVED', 'PENDING'] },
    },
    select: { userId: true },
  });
  for (const r of rows) set.add(r.userId);
  return [...set];
}

// Distinct userIds in the caller's own household(s), plus themselves (for MEMBER privacy).
async function selfAndHouseholdUserIds(userId, organizationId) {
  const households = await prisma.household.findMany({
    where: { organizationId, members: { some: { userId } } },
    include: { members: { select: { userId: true } } },
  });
  const set = new Set([userId]);
  for (const h of households) {
    for (const m of h.members) set.add(m.userId);
  }
  return [...set];
}

// True if the target user belongs (APPROVED or PENDING) to at least one group led by caller.
async function isUserInLedGroups(leaderUserId, targetUserId, organizationId) {
  const led = await ledGroupIds(leaderUserId, organizationId);
  if (led.length === 0) return false;
  const match = await prisma.groupMember.findFirst({
    where: {
      groupId: { in: led },
      userId: targetUserId,
      status: { in: ['APPROVED', 'PENDING'] },
    },
    select: { id: true },
  });
  return !!match;
}

// Internal leadership/operations committees that regular members should not browse unless already a member.
const INTERNAL_COMMITTEE_PATTERNS = [/operation\s*team/i, /لجنة\s*التشغيل/i, /deacons/i, /الشمامسة/i];
function isInternalCommittee(groupName) {
  return INTERNAL_COMMITTEE_PATTERNS.some((rx) => rx.test(groupName || ''));
}

module.exports = {
  ORG_ROLES,
  GROUP_ROLES,
  MANAGER_ROLES,
  isManager,
  loadOrgContext,
  requireOrgRole,
  findGroupInOrg,
  isGroupLeader,
  canManageGroup,
  assertCanManageGroup,
  ledGroupIds,
  approvedGroupIds,
  leaderScopedUserIds,
  selfAndHouseholdUserIds,
  isUserInLedGroups,
  isInternalCommittee,
};
