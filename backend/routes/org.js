// /api/orgs/:slug - organization profile, members, roles, stats, join-request queue, invites.
// Every route here runs after requireAuth + loadOrgContext (see server.js), so
// req.organization and req.membership are always set and tenant-verified.
const express = require('express');
const { Prisma } = require('@prisma/client');
const prisma = require('../prisma/client');
const { HttpError, validate } = require('../lib/http');
const { z, optionalText, requiredText } = require('../lib/common');
const {
  ORG_ROLES,
  isManager,
  requireOrgRole,
  ledGroupIds,
  approvedGroupIds,
  leaderScopedUserIds,
  selfAndHouseholdUserIds,
  isUserInLedGroups,
} = require('../lib/rbac');
const { generateInviteCode } = require('../lib/invites');
const { ORG_TYPES } = require('./public');

const router = express.Router({ mergeParams: true });

// Members see a limited directory (no emails of other people) - SRS Section 3.
const canSeeContactInfo = (req) => req.membership.role !== 'MEMBER';

// ---------- Organization profile (FR-1.2) ----------

router.get('/', async (req, res) => {
  const orgId = req.organization.id;
  const role = req.membership.role;
  let memberCount;
  let groupCount;

  if (isManager(role)) {
    [memberCount, groupCount] = await Promise.all([
      prisma.organizationMember.count({ where: { organizationId: orgId } }),
      prisma.group.count({ where: { organizationId: orgId } }),
    ]);
  } else if (role === 'LEADER') {
    const [scopedUsers, led] = await Promise.all([
      leaderScopedUserIds(req.userId, orgId),
      ledGroupIds(req.userId, orgId),
    ]);
    memberCount = scopedUsers.length;
    groupCount = led.length;
  } else {
    const [familyUsers, myGroups] = await Promise.all([
      selfAndHouseholdUserIds(req.userId, orgId),
      approvedGroupIds(req.userId, orgId),
    ]);
    memberCount = familyUsers.length;
    groupCount = myGroups.length;
  }

  res.json({ ...req.organization, myRole: role, memberCount, groupCount });
});

const updateOrgSchema = z
  .object({
    name: requiredText(120).optional(),
    type: z.enum(ORG_TYPES).optional(),
    description: optionalText(500),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Provide at least one field to update' });

router.patch('/', requireOrgRole('PASTOR', 'OPERATIONS'), async (req, res) => {
  const input = validate(updateOrgSchema, req.body);
  const organization = await prisma.organization.update({ where: { id: req.organization.id }, data: input });
  res.json(organization);
});

// ---------- Members & roles (FR-2.1, FR-2.3) ----------

router.get('/users', async (req, res) => {
  const orgId = req.organization.id;
  const role = req.membership.role;
  const where = { organizationId: orgId };

  if (role === 'LEADER') {
    const scopedIds = await leaderScopedUserIds(req.userId, orgId);
    where.userId = { in: scopedIds };
  } else if (role === 'MEMBER') {
    const familyIds = await selfAndHouseholdUserIds(req.userId, orgId);
    where.userId = { in: familyIds };
  }

  const memberships = await prisma.organizationMember.findMany({
    where,
    include: {
      user: {
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          avatarUrl: true,
          faceEnrolledAt: true,
        },
      },
    },
    orderBy: [{ user: { lastName: 'asc' } }, { user: { firstName: 'asc' } }],
  });
  const showEmail = canSeeContactInfo(req);
  res.json(
    memberships.map((m) => ({
      ...m.user,
      email: showEmail || m.userId === req.userId ? m.user.email : null,
      role: m.role,
      joinedAt: m.createdAt,
    }))
  );
});

async function findOrgMember(req, userId) {
  const m = await prisma.organizationMember.findUnique({
    where: { userId_organizationId: { userId, organizationId: req.organization.id } },
  });
  if (!m) throw new HttpError(404, 'User is not a member of this organization');
  return m;
}

async function assertNotLastPastor(req, target) {
  if (target.role !== 'PASTOR') return;
  const pastors = await prisma.organizationMember.count({
    where: { organizationId: req.organization.id, role: 'PASTOR' },
  });
  if (pastors <= 1) throw new HttpError(400, 'An organization must always keep at least one Pastor');
}

const roleSchema = z.object({ role: z.enum(ORG_ROLES) });

// PATCH /members/:userId/role - PASTOR only
router.patch('/members/:userId/role', requireOrgRole('PASTOR'), async (req, res) => {
  const { role } = validate(roleSchema, req.body);
  const target = await findOrgMember(req, req.params.userId);
  if (target.role !== role) await assertNotLastPastor(req, target);
  const updated = await prisma.organizationMember.update({ where: { id: target.id }, data: { role } });
  res.json({ userId: updated.userId, role: updated.role });
});

// DELETE /members/:userId - PASTOR/OPERATIONS remove someone, or anyone leaves themselves
router.delete('/members/:userId', async (req, res) => {
  const isSelf = req.params.userId === req.userId;
  if (!isSelf && !isManager(req.membership.role)) {
    throw new HttpError(403, 'Only a Pastor or Operations staff can remove members');
  }
  const target = await findOrgMember(req, req.params.userId);
  if (!isSelf && target.role === 'PASTOR' && req.membership.role !== 'PASTOR') {
    throw new HttpError(403, 'Only a Pastor can remove another Pastor');
  }
  await assertNotLastPastor(req, target);

  const orgId = req.organization.id;
  await prisma.$transaction([
    prisma.groupMember.deleteMany({ where: { userId: target.userId, group: { organizationId: orgId } } }),
    prisma.householdMember.deleteMany({ where: { userId: target.userId, household: { organizationId: orgId } } }),
    prisma.organizationMember.delete({ where: { id: target.id } }),
  ]);
  res.status(204).end();
});

// ---------- Face Recognition Enrollment (128-float embedding vector, opt-in) ----------

const enrollFaceSchema = z.object({
  descriptor: z.array(z.number().finite()).length(128, 'must be a 128-number face descriptor'),
  avatarUrl: z
    .string()
    .max(50000, 'avatar image is too large')
    .refine((v) => v.startsWith('data:image/') || v.startsWith('https://'), 'must be a valid image URL')
    .optional(),
});

// POST /members/:userId/face - self, PASTOR/OPS, or LEADER of a ministry the member belongs to
router.post('/members/:userId/face', async (req, res) => {
  const isSelf = req.params.userId === req.userId;
  const leaderAllowed =
    req.membership.role === 'LEADER' &&
    (await isUserInLedGroups(req.userId, req.params.userId, req.organization.id));
  if (!isSelf && !isManager(req.membership.role) && !leaderAllowed) {
    throw new HttpError(403, 'You can only enroll a face photo for yourself or members of ministries you lead');
  }
  await findOrgMember(req, req.params.userId);
  const input = validate(enrollFaceSchema, req.body);

  const updated = await prisma.user.update({
    where: { id: req.params.userId },
    data: {
      faceDescriptor: input.descriptor,
      faceEnrolledAt: new Date(),
      ...(input.avatarUrl ? { avatarUrl: input.avatarUrl } : {}),
    },
    select: { id: true, faceEnrolledAt: true, avatarUrl: true },
  });

  res.status(200).json({
    userId: updated.id,
    faceEnrolledAt: updated.faceEnrolledAt,
    avatarUrl: updated.avatarUrl,
  });
});

// DELETE /members/:userId/face - self, PASTOR/OPS, or LEADER of a ministry the member belongs to
router.delete('/members/:userId/face', async (req, res) => {
  const isSelf = req.params.userId === req.userId;
  const leaderAllowed =
    req.membership.role === 'LEADER' &&
    (await isUserInLedGroups(req.userId, req.params.userId, req.organization.id));
  if (!isSelf && !isManager(req.membership.role) && !leaderAllowed) {
    throw new HttpError(403, 'You can only remove face data for yourself or members of ministries you lead');
  }
  await findOrgMember(req, req.params.userId);
  await prisma.user.update({
    where: { id: req.params.userId },
    data: { faceDescriptor: Prisma.DbNull, faceEnrolledAt: null },
  });
  res.status(204).end();
});

// GET /faces - returns enrolled 128-float face embeddings scoped strictly to caller's authorized members
router.get('/faces', requireOrgRole('PASTOR', 'OPERATIONS', 'LEADER'), async (req, res) => {
  const where = {
    organizationId: req.organization.id,
    user: { faceEnrolledAt: { not: null } },
  };
  if (req.membership.role === 'LEADER') {
    const scopedIds = await leaderScopedUserIds(req.userId, req.organization.id);
    where.userId = { in: scopedIds };
  }

  const rows = await prisma.organizationMember.findMany({
    where,
    include: {
      user: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          avatarUrl: true,
          faceDescriptor: true,
          faceEnrolledAt: true,
        },
      },
    },
    orderBy: [{ user: { firstName: 'asc' } }, { user: { lastName: 'asc' } }],
  });

  res.json(
    rows
      .filter((r) => Array.isArray(r.user.faceDescriptor) && r.user.faceDescriptor.length === 128)
      .map((r) => ({
        userId: r.user.id,
        firstName: r.user.firstName,
        lastName: r.user.lastName,
        avatarUrl: r.user.avatarUrl,
        descriptor: r.user.faceDescriptor,
        faceEnrolledAt: r.user.faceEnrolledAt,
      }))
  );
});

// ---------- A user's group memberships (FR-3.4) ----------

router.get('/users/:userId/groups', async (req, res) => {
  const { userId } = req.params;
  const role = req.membership.role;
  const orgId = req.organization.id;

  if (userId !== req.userId && role === 'MEMBER') {
    throw new HttpError(403, 'You can only view your own group memberships');
  }

  let groupFilter = { organizationId: orgId };
  if (role === 'LEADER' && userId !== req.userId) {
    const allowed = await isUserInLedGroups(req.userId, userId, orgId);
    if (!allowed) {
      throw new HttpError(403, 'You can only view memberships of users in ministries you lead');
    }
    const led = await ledGroupIds(req.userId, orgId);
    groupFilter = { organizationId: orgId, id: { in: led } };
  }

  await findOrgMember(req, userId);
  const rows = await prisma.groupMember.findMany({
    where: { userId, group: groupFilter },
    include: { group: { select: { id: true, name: true } } },
    orderBy: { createdAt: 'asc' },
  });
  res.json(
    rows.map((r) => ({
      id: r.id,
      groupId: r.groupId,
      groupName: r.group.name,
      role: r.role,
      status: r.status,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    }))
  );
});

// ---------- Join-request queue across every group the user may approve ----------

router.get('/join-requests', requireOrgRole('PASTOR', 'OPERATIONS', 'LEADER'), async (req, res) => {
  const status = req.query.status ?? 'PENDING';
  if (!['PENDING', 'APPROVED', 'REJECTED'].includes(status)) {
    throw new HttpError(400, 'status must be PENDING, APPROVED or REJECTED');
  }
  let groupFilter = { organizationId: req.organization.id };
  if (!isManager(req.membership.role)) {
    const led = await ledGroupIds(req.userId, req.organization.id);
    groupFilter = { ...groupFilter, id: { in: led } };
  }
  const rows = await prisma.groupMember.findMany({
    where: { status, group: groupFilter },
    include: {
      group: { select: { id: true, name: true } },
      user: { select: { id: true, email: true, firstName: true, lastName: true, avatarUrl: true } },
    },
    orderBy: { createdAt: 'asc' },
  });
  res.json(
    rows.map((r) => ({
      id: r.id,
      groupId: r.groupId,
      groupName: r.group.name,
      role: r.role,
      status: r.status,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      user: r.user,
    }))
  );
});

// ---------- Dashboard summary metrics (FR-6.2, strictly role-scoped) ----------

router.get('/stats', async (req, res) => {
  const orgId = req.organization.id;
  const role = req.membership.role;
  const now = new Date();
  const since = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const emptyRoleCounts = Object.fromEntries(ORG_ROLES.map((r) => [r, 0]));

  if (isManager(role)) {
    const [roles, groups, pendingRequests, approvedMemberships, upcomingEvents, attendanceLast30Days, households] =
      await Promise.all([
        prisma.organizationMember.groupBy({ by: ['role'], where: { organizationId: orgId }, _count: { _all: true } }),
        prisma.group.count({ where: { organizationId: orgId } }),
        prisma.groupMember.count({ where: { status: 'PENDING', group: { organizationId: orgId } } }),
        prisma.groupMember.count({ where: { status: 'APPROVED', group: { organizationId: orgId } } }),
        prisma.event.count({ where: { organizationId: orgId, startsAt: { gte: now } } }),
        prisma.attendance.count({ where: { event: { organizationId: orgId }, checkedInAt: { gte: since } } }),
        prisma.household.count({ where: { organizationId: orgId } }),
      ]);
    const roleCounts = { ...emptyRoleCounts };
    for (const row of roles) roleCounts[row.role] = row._count._all;
    return res.json({
      scope: 'ORG',
      members: Object.values(roleCounts).reduce((a, b) => a + b, 0),
      roleCounts,
      groups,
      pendingRequests,
      approvedMemberships,
      upcomingEvents,
      attendanceLast30Days,
      households,
    });
  }

  if (role === 'LEADER') {
    const [led, approved, scopedUserIds] = await Promise.all([
      ledGroupIds(req.userId, orgId),
      approvedGroupIds(req.userId, orgId),
      leaderScopedUserIds(req.userId, orgId),
    ]);
    const [roles, pendingRequests, approvedMemberships, upcomingEvents, attendanceLast30Days, households] =
      await Promise.all([
        prisma.organizationMember.groupBy({
          by: ['role'],
          where: { organizationId: orgId, userId: { in: scopedUserIds } },
          _count: { _all: true },
        }),
        led.length
          ? prisma.groupMember.count({ where: { status: 'PENDING', groupId: { in: led } } })
          : Promise.resolve(0),
        led.length
          ? prisma.groupMember.count({ where: { status: 'APPROVED', groupId: { in: led } } })
          : Promise.resolve(0),
        prisma.event.count({
          where: {
            organizationId: orgId,
            startsAt: { gte: now },
            OR: [{ groupId: null }, { groupId: { in: approved } }],
          },
        }),
        led.length
          ? prisma.attendance.count({
              where: { event: { organizationId: orgId, groupId: { in: led } }, checkedInAt: { gte: since } },
            })
          : Promise.resolve(0),
        prisma.household.count({
          where: { organizationId: orgId, members: { some: { userId: { in: scopedUserIds } } } },
        }),
      ]);
    const roleCounts = { ...emptyRoleCounts };
    for (const row of roles) roleCounts[row.role] = row._count._all;
    return res.json({
      scope: 'LEADER',
      members: scopedUserIds.length,
      roleCounts,
      groups: led.length,
      pendingRequests,
      approvedMemberships,
      upcomingEvents,
      attendanceLast30Days,
      households,
    });
  }

  // MEMBER: strictly personal scope (own family, own ministries, own check-ins)
  const [approved, familyUserIds] = await Promise.all([
    approvedGroupIds(req.userId, orgId),
    selfAndHouseholdUserIds(req.userId, orgId),
  ]);
  const [myPending, upcomingEvents, myCheckins30d, myHouseholds] = await Promise.all([
    prisma.groupMember.count({
      where: { userId: req.userId, status: 'PENDING', group: { organizationId: orgId } },
    }),
    prisma.event.count({
      where: {
        organizationId: orgId,
        startsAt: { gte: now },
        OR: [{ groupId: null }, { groupId: { in: approved } }],
      },
    }),
    prisma.attendance.count({
      where: { userId: req.userId, event: { organizationId: orgId }, checkedInAt: { gte: since } },
    }),
    prisma.household.count({
      where: { organizationId: orgId, members: { some: { userId: req.userId } } },
    }),
  ]);

  return res.json({
    scope: 'MEMBER',
    members: familyUserIds.length,
    roleCounts: emptyRoleCounts,
    groups: approved.length,
    pendingRequests: myPending,
    approvedMemberships: approved.length,
    upcomingEvents,
    attendanceLast30Days: myCheckins30d,
    households: myHouseholds,
  });
});

// Event attendance & ministry breakdown for Overview charts (strictly role-scoped)
router.get('/stats/trends', async (req, res) => {
  const orgId = req.organization.id;
  const role = req.membership.role;

  if (role === 'MEMBER') {
    // Members never see org-wide attendance headcounts or ministry pending rosters.
    return res.json({ attendanceByEvent: [], ministryHealth: [] });
  }

  let eventWhere = { organizationId: orgId };
  let groupWhere = { organizationId: orgId };

  if (role === 'LEADER') {
    const led = await ledGroupIds(req.userId, orgId);
    eventWhere = { organizationId: orgId, groupId: { in: led } };
    groupWhere = { organizationId: orgId, id: { in: led } };
  }

  const [events, groups] = await Promise.all([
    prisma.event.findMany({
      where: eventWhere,
      include: { _count: { select: { attendances: true } } },
      orderBy: { startsAt: 'asc' },
      take: 8,
    }),
    prisma.group.findMany({
      where: groupWhere,
      include: { members: { select: { status: true } } },
      orderBy: { name: 'asc' },
    }),
  ]);

  res.json({
    attendanceByEvent: events.map((e) => ({
      id: e.id,
      label: e.title.length > 16 ? `${e.title.slice(0, 15)}…` : e.title,
      title: e.title,
      date: e.startsAt,
      attendees: e._count.attendances,
    })),
    ministryHealth: groups.map((g) => ({
      id: g.id,
      name: g.name,
      approved: g.members.filter((m) => m.status === 'APPROVED').length,
      pending: g.members.filter((m) => m.status === 'PENDING').length,
    })),
  });
});

// ---------- Invites (FR-1.3) ----------

const createInviteSchema = z.object({
  role: z.enum(ORG_ROLES).optional(),
  expiresInDays: z.number().int().min(1).max(365).nullable().optional(),
  maxUses: z.number().int().min(1).max(10000).nullable().optional(),
});

router.get('/invites', requireOrgRole('PASTOR', 'OPERATIONS'), async (req, res) => {
  const invites = await prisma.invite.findMany({
    where: { organizationId: req.organization.id },
    include: { createdBy: { select: { id: true, firstName: true, lastName: true } } },
    orderBy: { createdAt: 'desc' },
  });
  res.json(invites);
});

router.post('/invites', requireOrgRole('PASTOR', 'OPERATIONS'), async (req, res) => {
  const input = validate(createInviteSchema, req.body);
  const role = input.role ?? 'MEMBER';
  if (role !== 'MEMBER' && req.membership.role !== 'PASTOR') {
    throw new HttpError(403, 'Only a Pastor can create invites that grant a role other than MEMBER');
  }
  const expiresAt = input.expiresInDays ? new Date(Date.now() + input.expiresInDays * 86400000) : null;

  // Retry on the (astronomically unlikely) chance of a code collision.
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const invite = await prisma.invite.create({
        data: {
          organizationId: req.organization.id,
          createdById: req.userId,
          code: generateInviteCode(),
          role,
          expiresAt,
          maxUses: input.maxUses ?? null,
        },
      });
      return res.status(201).json(invite);
    } catch (err) {
      if (err.code !== 'P2002') throw err;
    }
  }
  throw new HttpError(500, 'Could not generate a unique invite code, please retry');
});

router.delete('/invites/:inviteId', requireOrgRole('PASTOR', 'OPERATIONS'), async (req, res) => {
  const { count } = await prisma.invite.deleteMany({
    where: { id: req.params.inviteId, organizationId: req.organization.id },
  });
  if (count === 0) throw new HttpError(404, 'Invite not found');
  res.status(204).end();
});

module.exports = router;
