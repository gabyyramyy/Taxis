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
};
