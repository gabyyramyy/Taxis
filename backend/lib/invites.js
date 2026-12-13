// Invites: shareable codes that let a user join an organization (FR-1.3, UC-2).
const crypto = require('crypto');
const prisma = require('../prisma/client');
const { HttpError } = require('./http');

// 8 chars from an alphabet without look-alikes (no 0/O, 1/I/L).
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function generateInviteCode() {
  const bytes = crypto.randomBytes(8);
  let code = '';
  for (const b of bytes) code += ALPHABET[b % ALPHABET.length];
  return code;
}

const normalizeCode = (code) => String(code || '').trim().toUpperCase();

function inviteProblem(invite) {
  if (!invite) return { status: 404, message: 'Invite code not found' };
  if (invite.expiresAt && invite.expiresAt.getTime() < Date.now()) {
    return { status: 410, message: 'This invite has expired' };
  }
  if (invite.maxUses !== null && invite.uses >= invite.maxUses) {
    return { status: 410, message: 'This invite has reached its maximum number of uses' };
  }
  return null;
}

async function findUsableInvite(code, client = prisma) {
  const invite = await client.invite.findUnique({
    where: { code: normalizeCode(code) },
    include: { organization: { select: { id: true, name: true, slug: true, type: true } } },
  });
  const problem = inviteProblem(invite);
  if (problem) throw new HttpError(problem.status, problem.message);
  return invite;
}

// Consumes one use of the invite and creates the membership atomically.
// `tx` must be a Prisma transaction client.
async function redeemInvite(tx, code, userId) {
  const invite = await findUsableInvite(code, tx);

  const existing = await tx.organizationMember.findUnique({
    where: { userId_organizationId: { userId, organizationId: invite.organizationId } },
  });
  if (existing) throw new HttpError(409, `You are already a member of ${invite.organization.name}`);

  // Guarded increment so two simultaneous redemptions cannot exceed maxUses.
  const { count } = await tx.invite.updateMany({
    where: {
      id: invite.id,
      ...(invite.maxUses !== null ? { uses: { lt: invite.maxUses } } : {}),
    },
    data: { uses: { increment: 1 } },
  });
  if (count === 0) throw new HttpError(410, 'This invite has reached its maximum number of uses');

  await tx.organizationMember.create({
    data: { userId, organizationId: invite.organizationId, role: invite.role },
  });
  return { role: invite.role, organization: invite.organization };
}

module.exports = { generateInviteCode, normalizeCode, inviteProblem, findUsableInvite, redeemInvite };
