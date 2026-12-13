// Shared zod field builders + small data helpers.
const { z } = require('zod');
const prisma = require('../prisma/client');

// Optional free text: trims, '' becomes null (clears the field), undefined = "not provided".
const optionalText = (max) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => (v === undefined ? undefined : v === '' || v === null ? null : v));

const requiredText = (max) => z.string().trim().min(1, 'is required').max(max);

// ISO-8601 timestamp (with Z or an offset) -> Date
const isoDate = () => z.iso.datetime({ offset: true }).transform((s) => new Date(s));

const id = () => z.string().trim().min(1, 'is required');

// Organizations the user belongs to, with their role in each.
async function membershipsFor(userId) {
  const rows = await prisma.organizationMember.findMany({
    where: { userId },
    include: { organization: { select: { id: true, name: true, slug: true, type: true } } },
    orderBy: { createdAt: 'asc' },
  });
  return rows.map((m) => ({ role: m.role, joinedAt: m.createdAt, organization: m.organization }));
}

module.exports = { z, optionalText, requiredText, isoDate, id, membershipsFor };
