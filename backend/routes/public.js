// Non-tenant-scoped routes: create an organization (UC-1) and use invite codes (UC-2).
const express = require('express');
const prisma = require('../prisma/client');
const { HttpError, validate } = require('../lib/http');
const { requireAuth } = require('../lib/auth');
const { z, optionalText, requiredText } = require('../lib/common');
const { findUsableInvite, redeemInvite } = require('../lib/invites');

const router = express.Router();

const ORG_TYPES = ['CHURCH', 'NGO', 'MINISTRY', 'OTHER'];

const createOrgSchema = z.object({
  name: requiredText(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, 'must be at least 3 characters')
    .max(50)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'may only contain lowercase letters, numbers and single dashes'),
  type: z.enum(ORG_TYPES).optional(),
  description: optionalText(500),
});

// POST /api/organizations - creator automatically becomes PASTOR
router.post('/organizations', requireAuth, async (req, res) => {
  const input = validate(createOrgSchema, req.body);

  const taken = await prisma.organization.findUnique({ where: { slug: input.slug } });
  if (taken) throw new HttpError(409, `The URL "${input.slug}" is already taken`);

  const organization = await prisma.$transaction(async (tx) => {
    const org = await tx.organization.create({
      data: {
        name: input.name,
        slug: input.slug,
        type: input.type ?? 'CHURCH',
        description: input.description ?? null,
      },
    });
    await tx.organizationMember.create({ data: { userId: req.userId, organizationId: org.id, role: 'PASTOR' } });
    return org;
  });

  res.status(201).json({ organization, role: 'PASTOR' });
});

// GET /api/invites/:code - public preview so the join screen can show the church name & family list
router.get('/invites/:code', async (req, res) => {
  const invite = await findUsableInvite(req.params.code);
  const households = await prisma.household.findMany({
    where: { organizationId: invite.organizationId },
    select: { id: true, name: true },
    orderBy: { name: 'asc' },
  });
  res.json({
    code: invite.code,
    role: invite.role,
    expiresAt: invite.expiresAt,
    organization: invite.organization,
    households,
  });
});

// POST /api/invites/:code/accept - signed-in user joins the organization
router.post('/invites/:code/accept', requireAuth, async (req, res) => {
  const result = await prisma.$transaction((tx) => redeemInvite(tx, req.params.code, req.userId));
  res.status(201).json(result);
});

module.exports = { router, ORG_TYPES };
