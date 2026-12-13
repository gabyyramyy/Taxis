// /api/orgs/:slug/groups - ministries, membership requests and approvals (FR-3.x, FR-4.x)
const express = require('express');
const prisma = require('../prisma/client');
const { HttpError, validate } = require('../lib/http');
const { z, optionalText, requiredText, id } = require('../lib/common');
const {
  GROUP_ROLES,
  isManager,
  requireOrgRole,
  findGroupInOrg,
  canManageGroup,
  assertCanManageGroup,
} = require('../lib/rbac');

const router = express.Router({ mergeParams: true });

const userSelect = { id: true, email: true, firstName: true, lastName: true, avatarUrl: true };

const shapeMember = (m, showEmail, viewerId) => ({
  id: m.id,
  groupId: m.groupId,
  userId: m.userId,
  role: m.role,
  status: m.status,
  createdAt: m.createdAt,
  updatedAt: m.updatedAt,
  user: { ...m.user, email: showEmail || m.userId === viewerId ? m.user.email : null },
});

async function assertNameAvailable(organizationId, name, exceptGroupId) {
  const clash = await prisma.group.findFirst({
    where: {
      organizationId,
      name: { equals: name, mode: 'insensitive' },
      ...(exceptGroupId ? { id: { not: exceptGroupId } } : {}),
    },
  });
  if (clash) throw new HttpError(409, `A group named "${clash.name}" already exists`);
}

// GET /groups - all groups with counts, leaders, and the caller's own membership
router.get('/', async (req, res) => {
  const groups = await prisma.group.findMany({
    where: { organizationId: req.organization.id },
    include: {
      members: {
        select: {
          id: true,
          userId: true,
          role: true,
          status: true,
          user: { select: { id: true, firstName: true, lastName: true } },
        },
      },
    },
    orderBy: { name: 'asc' },
  });

  res.json(
    groups.map(({ members, ...group }) => {
      const mine = members.find((m) => m.userId === req.userId);
      return {
        ...group,
        approvedCount: members.filter((m) => m.status === 'APPROVED').length,
        pendingCount: members.filter((m) => m.status === 'PENDING').length,
        leaders: members.filter((m) => m.role === 'LEADER' && m.status === 'APPROVED').map((m) => m.user),
        myMembership: mine ? { id: mine.id, role: mine.role, status: mine.status } : null,
      };
    })
  );
});

const createGroupSchema = z.object({
  name: requiredText(100),
  description: optionalText(500),
  leaderUserId: id().optional(),
});

// POST /groups - PASTOR / OPERATIONS create a group, optionally assigning its first leader
router.post('/', requireOrgRole('PASTOR', 'OPERATIONS'), async (req, res) => {
  const input = validate(createGroupSchema, req.body);
  await assertNameAvailable(req.organization.id, input.name);

  if (input.leaderUserId) {
    const isMember = await prisma.organizationMember.findUnique({
      where: { userId_organizationId: { userId: input.leaderUserId, organizationId: req.organization.id } },
    });
    if (!isMember) throw new HttpError(400, 'leaderUserId: user is not a member of this organization');
  }

  const group = await prisma.group.create({
    data: {
      organizationId: req.organization.id,
      name: input.name,
      description: input.description ?? null,
      ...(input.leaderUserId
        ? { members: { create: { userId: input.leaderUserId, role: 'LEADER', status: 'APPROVED' } } }
        : {}),
    },
  });
  res.status(201).json(group);
});

const updateGroupSchema = z
  .object({ name: requiredText(100).optional(), description: optionalText(500) })
  .refine((v) => v.name !== undefined || v.description !== undefined, {
    message: 'Provide name and/or description',
  });

// PATCH /groups/:groupId - managers, or a leader of this group
router.patch('/:groupId', async (req, res) => {
  const group = await findGroupInOrg(req, req.params.groupId);
  await assertCanManageGroup(req, group.id);
  const input = validate(updateGroupSchema, req.body);
  if (input.name) await assertNameAvailable(req.organization.id, input.name, group.id);
  const updated = await prisma.group.update({ where: { id: group.id }, data: input });
  res.json(updated);
});

// DELETE /groups/:groupId - PASTOR / OPERATIONS
router.delete('/:groupId', requireOrgRole('PASTOR', 'OPERATIONS'), async (req, res) => {
  const group = await findGroupInOrg(req, req.params.groupId);
  await prisma.group.delete({ where: { id: group.id } });
  res.status(204).end();
});

// GET /groups/:groupId/members[?status=PENDING]
// Managers and this group's leaders see every request; others see approved members only.
router.get('/:groupId/members', async (req, res) => {
  const group = await findGroupInOrg(req, req.params.groupId);
  const manages = await canManageGroup(req, group.id);
  const { status } = req.query;
  if (status !== undefined && !['PENDING', 'APPROVED', 'REJECTED'].includes(status)) {
    throw new HttpError(400, 'status must be PENDING, APPROVED or REJECTED');
  }
  if (!manages && status && status !== 'APPROVED') {
    throw new HttpError(403, 'Only managers of this group can view pending or rejected requests');
  }
  const members = await prisma.groupMember.findMany({
    where: { groupId: group.id, ...(manages ? (status ? { status } : {}) : { status: 'APPROVED' }) },
    include: { user: { select: userSelect } },
    orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
  });
  const showEmail = req.membership.role !== 'MEMBER' || manages;
  res.json(members.map((m) => shapeMember(m, showEmail, req.userId)));
});

// POST /groups/:groupId/join - the signed-in user requests to join.
// Re-application policy: a REJECTED request can be re-submitted (becomes PENDING again).
router.post('/:groupId/join', async (req, res) => {
  const group = await findGroupInOrg(req, req.params.groupId);
  const existing = await prisma.groupMember.findUnique({
    where: { groupId_userId: { groupId: group.id, userId: req.userId } },
  });

  if (existing && existing.status !== 'REJECTED') {
    throw new HttpError(409, `You already have a ${existing.status} membership in this group`);
  }

  const membership = existing
    ? await prisma.groupMember.update({ where: { id: existing.id }, data: { status: 'PENDING', role: 'MEMBER' } })
    : await prisma.groupMember.create({
        data: { groupId: group.id, userId: req.userId, role: 'MEMBER', status: 'PENDING' },
      });

  res.status(existing ? 200 : 201).json({ ...membership, reapplied: !!existing });
});

async function findMembership(group, memberId) {
  const m = await prisma.groupMember.findFirst({
    where: { id: memberId, groupId: group.id },
    include: { user: { select: userSelect } },
  });
  if (!m) throw new HttpError(404, 'Membership not found in this group');
  return m;
}

const reviewSchema = z
  .object({
    status: z.enum(['APPROVED', 'REJECTED']).optional(),
    role: z.enum(GROUP_ROLES).optional(),
  })
  .refine((v) => v.status || v.role, { message: 'Provide status and/or role' });

// PATCH /groups/:groupId/members/:memberId - approve / reject (FR-4.3) or change group role.
// Leaders of the group may approve/reject; only PASTOR/OPERATIONS may assign group leaders.
router.patch('/:groupId/members/:memberId', async (req, res) => {
  const group = await findGroupInOrg(req, req.params.groupId);
  await assertCanManageGroup(req, group.id);
  const input = validate(reviewSchema, req.body);
  const target = await findMembership(group, req.params.memberId);
  const manager = isManager(req.membership.role);

  if (!manager && target.userId === req.userId) {
    throw new HttpError(403, 'You cannot review your own membership');
  }
  if (input.role && !manager) {
    throw new HttpError(403, 'Only a Pastor or Operations staff can assign group roles');
  }
  if (!manager && target.role === 'LEADER') {
    throw new HttpError(403, 'Only a Pastor or Operations staff can change another leader');
  }

  const nextStatus = input.status ?? target.status;
  const nextRole = input.role ?? target.role;
  if (nextRole === 'LEADER' && nextStatus !== 'APPROVED') {
    throw new HttpError(400, 'A group leader must have an APPROVED membership');
  }

  const updated = await prisma.groupMember.update({
    where: { id: target.id },
    data: { status: nextStatus, role: nextRole },
    include: { user: { select: userSelect } },
  });
  res.json(shapeMember(updated, true, req.userId));
});

// DELETE /groups/:groupId/members/:memberId - leave / cancel own request, or managers remove someone
router.delete('/:groupId/members/:memberId', async (req, res) => {
  const group = await findGroupInOrg(req, req.params.groupId);
  const target = await findMembership(group, req.params.memberId);
  if (target.userId !== req.userId) {
    await assertCanManageGroup(req, group.id);
    if (!isManager(req.membership.role) && target.role === 'LEADER') {
      throw new HttpError(403, 'Only a Pastor or Operations staff can remove a leader');
    }
  }
  await prisma.groupMember.delete({ where: { id: target.id } });
  res.status(204).end();
});

module.exports = router;
