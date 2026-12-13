// /api/orgs/:slug/households - family units for pastoral care and family check-in (FR-2.4)
const express = require('express');
const prisma = require('../prisma/client');
const { HttpError, validate } = require('../lib/http');
const { z, requiredText, id } = require('../lib/common');
const { requireOrgRole } = require('../lib/rbac');

const router = express.Router({ mergeParams: true });

const RELATIONSHIPS = ['HEAD', 'SPOUSE', 'CHILD', 'OTHER'];

const include = {
  members: {
    include: { user: { select: { id: true, email: true, firstName: true, lastName: true, avatarUrl: true } } },
    orderBy: { createdAt: 'asc' },
  },
};

async function findHousehold(req, householdId) {
  const household = await prisma.household.findFirst({
    where: { id: householdId, organizationId: req.organization.id },
  });
  if (!household) throw new HttpError(404, 'Household not found in this organization');
  return household;
}

async function assertOrgMembers(req, userIds) {
  if (userIds.length === 0) return;
  const found = await prisma.organizationMember.count({
    where: { organizationId: req.organization.id, userId: { in: userIds } },
  });
  if (found !== new Set(userIds).size) throw new HttpError(400, 'Every household member must belong to this organization');
}

// GET /households - PASTOR/OPERATIONS/LEADER see all; MEMBER sees only their own household(s)
router.get('/', async (req, res) => {
  const where = { organizationId: req.organization.id };
  if (req.membership.role === 'MEMBER') where.members = { some: { userId: req.userId } };
  const households = await prisma.household.findMany({ where, include, orderBy: { name: 'asc' } });
  res.json(households);
});

const memberInput = z.object({ userId: id(), relationship: z.enum(RELATIONSHIPS).optional() });

const createSchema = z.object({
  name: requiredText(120),
  members: z.array(memberInput).max(30).optional(),
});

router.post('/', requireOrgRole('PASTOR', 'OPERATIONS'), async (req, res) => {
  const input = validate(createSchema, req.body);
  const members = input.members ?? [];
  const ids = members.map((m) => m.userId);
  if (new Set(ids).size !== ids.length) throw new HttpError(400, 'members: a person can only be listed once');
  await assertOrgMembers(req, ids);

  const household = await prisma.household.create({
    data: {
      organizationId: req.organization.id,
      name: input.name,
      members: { create: members.map((m) => ({ userId: m.userId, relationship: m.relationship ?? 'OTHER' })) },
    },
    include,
  });
  res.status(201).json(household);
});

router.patch('/:householdId', requireOrgRole('PASTOR', 'OPERATIONS'), async (req, res) => {
  const household = await findHousehold(req, req.params.householdId);
  const { name } = validate(z.object({ name: requiredText(120) }), req.body);
  const updated = await prisma.household.update({ where: { id: household.id }, data: { name }, include });
  res.json(updated);
});

router.delete('/:householdId', requireOrgRole('PASTOR', 'OPERATIONS'), async (req, res) => {
  const household = await findHousehold(req, req.params.householdId);
  await prisma.household.delete({ where: { id: household.id } });
  res.status(204).end();
});

router.post('/:householdId/members', requireOrgRole('PASTOR', 'OPERATIONS'), async (req, res) => {
  const household = await findHousehold(req, req.params.householdId);
  const input = validate(memberInput, req.body);
  await assertOrgMembers(req, [input.userId]);
  try {
    await prisma.householdMember.create({
      data: { householdId: household.id, userId: input.userId, relationship: input.relationship ?? 'OTHER' },
    });
  } catch (err) {
    if (err.code === 'P2002') throw new HttpError(409, 'This person is already in the household');
    throw err;
  }
  res.status(201).json(await prisma.household.findUnique({ where: { id: household.id }, include }));
});

router.patch('/:householdId/members/:userId', requireOrgRole('PASTOR', 'OPERATIONS'), async (req, res) => {
  const household = await findHousehold(req, req.params.householdId);
  const { relationship } = validate(z.object({ relationship: z.enum(RELATIONSHIPS) }), req.body);
  const { count } = await prisma.householdMember.updateMany({
    where: { householdId: household.id, userId: req.params.userId },
    data: { relationship },
  });
  if (count === 0) throw new HttpError(404, 'This person is not in the household');
  res.json(await prisma.household.findUnique({ where: { id: household.id }, include }));
});

router.delete('/:householdId/members/:userId', requireOrgRole('PASTOR', 'OPERATIONS'), async (req, res) => {
  const household = await findHousehold(req, req.params.householdId);
  const { count } = await prisma.householdMember.deleteMany({
    where: { householdId: household.id, userId: req.params.userId },
  });
  if (count === 0) throw new HttpError(404, 'This person is not in the household');
  res.status(204).end();
});

module.exports = router;
