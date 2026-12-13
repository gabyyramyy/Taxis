// /api/auth/* - registration, login, current user (FR-5.1, FR-5.2)
const express = require('express');
const prisma = require('../prisma/client');
const { HttpError, validate, publicUserSelect } = require('../lib/http');
const { hashPassword, verifyPassword, signToken, requireAuth } = require('../lib/auth');
const { z, membershipsFor } = require('../lib/common');
const { redeemInvite } = require('../lib/invites');

const router = express.Router();

// Trim + lowercase first, then validate the format.
const emailField = z.string().trim().toLowerCase().max(254).pipe(z.email('must be a valid email'));

const HOUSEHOLD_RELATIONSHIPS = ['HEAD', 'SPOUSE', 'CHILD', 'OTHER'];

const registerSchema = z.object({
  email: emailField,
  // bcrypt only uses the first 72 bytes, so cap the length there.
  password: z.string().min(8, 'must be at least 8 characters').max(72, 'must be at most 72 characters'),
  firstName: z.string().trim().min(1, 'is required').max(60),
  lastName: z.string().trim().min(1, 'is required').max(60),
  inviteCode: z.string().trim().max(32).optional(),
  householdId: z.string().trim().min(1).max(64).optional(),
  householdName: z.string().trim().min(1).max(120).optional(),
  householdRelationship: z.enum(HOUSEHOLD_RELATIONSHIPS).optional(),
});

const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1, 'is required').max(72),
});

async function authPayload(userId) {
  const [user, memberships] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: publicUserSelect }),
    membershipsFor(userId),
  ]);
  return { user, memberships };
}

// POST /api/auth/register  { email, password, firstName, lastName, inviteCode? }
router.post('/register', async (req, res) => {
  const input = validate(registerSchema, req.body);

  const exists = await prisma.user.findUnique({ where: { email: input.email } });
  if (exists) throw new HttpError(409, 'An account with this email already exists');

  const password = await hashPassword(input.password);

  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: { email: input.email, password, firstName: input.firstName, lastName: input.lastName },
      select: { id: true },
    });
    // Joining via invite happens in the same transaction: a bad code rolls back the account.
    if (input.inviteCode) {
      const redeemed = await redeemInvite(tx, input.inviteCode, created.id);
      const orgId = redeemed.organization.id;
      const rel = input.householdRelationship ?? 'HEAD';

      if (input.householdId) {
        const hh = await tx.household.findFirst({
          where: { id: input.householdId, organizationId: orgId },
        });
        if (!hh) throw new HttpError(404, 'Selected family/household was not found in this church');
        await tx.householdMember.create({
          data: { householdId: hh.id, userId: created.id, relationship: rel },
        });
      } else if (input.householdName) {
        let hh = await tx.household.findFirst({
          where: { organizationId: orgId, name: { equals: input.householdName, mode: 'insensitive' } },
        });
        if (!hh) {
          hh = await tx.household.create({
            data: { organizationId: orgId, name: input.householdName },
          });
        }
        await tx.householdMember.create({
          data: { householdId: hh.id, userId: created.id, relationship: rel },
        });
      }
    }
    return created;
  });

  res.status(201).json({ token: signToken(user.id), ...(await authPayload(user.id)) });
});

// POST /api/auth/login  { email, password }
router.post('/login', async (req, res) => {
  const input = validate(loginSchema, req.body);
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  // Same message for unknown email and wrong password (no account enumeration).
  if (!user || !(await verifyPassword(input.password, user.password))) {
    throw new HttpError(401, 'Invalid email or password');
  }
  res.json({ token: signToken(user.id), ...(await authPayload(user.id)) });
});

// GET /api/auth/me
router.get('/me', requireAuth, async (req, res) => {
  const payload = await authPayload(req.userId);
  if (!payload.user) throw new HttpError(401, 'Account no longer exists');
  res.json(payload);
});

module.exports = router;
