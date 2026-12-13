// /api/orgs/:slug/announcements - organization-wide and group-scoped announcements (FR-6.3)
const express = require('express');
const prisma = require('../prisma/client');
const { HttpError, validate } = require('../lib/http');
const { z, requiredText, id } = require('../lib/common');
const { isManager, findGroupInOrg, isGroupLeader } = require('../lib/rbac');

const router = express.Router({ mergeParams: true });

const include = {
  group: { select: { id: true, name: true } },
  author: { select: { id: true, firstName: true, lastName: true } },
};

// GET /announcements[?groupId=...]
// Everyone sees organization-wide posts. Group posts are visible to the group's
// approved members and to managers.
router.get('/', async (req, res) => {
  const orgId = req.organization.id;
  let visibility = {};
  if (!isManager(req.membership.role)) {
    const myGroups = await prisma.groupMember.findMany({
      where: { userId: req.userId, status: 'APPROVED', group: { organizationId: orgId } },
      select: { groupId: true },
    });
    visibility = { OR: [{ groupId: null }, { groupId: { in: myGroups.map((g) => g.groupId) } }] };
  }
  const where = { organizationId: orgId, ...visibility };
  if (req.query.groupId) where.groupId = String(req.query.groupId);

  const announcements = await prisma.announcement.findMany({
    where,
    include,
    orderBy: { publishedAt: 'desc' },
    take: 100,
  });
  res.json(announcements);
});

const createSchema = z.object({
  title: requiredText(150),
  body: requiredText(5000),
  groupId: id().nullable().optional(),
});

// POST /announcements - managers post anywhere; a LEADER posts only to groups they lead
router.post('/', async (req, res) => {
  const input = validate(createSchema, req.body);
  const groupId = input.groupId ?? null;
  if (groupId) await findGroupInOrg(req, groupId);

  const allowed = isManager(req.membership.role) || (groupId && (await isGroupLeader(req.userId, groupId)));
  if (!allowed) {
    throw new HttpError(
      403,
      groupId
        ? 'Only a Pastor, Operations staff, or a leader of this group can post here'
        : 'Only a Pastor or Operations staff can publish organization-wide announcements'
    );
  }

  const announcement = await prisma.announcement.create({
    data: { organizationId: req.organization.id, groupId, authorId: req.userId, title: input.title, body: input.body },
    include,
  });
  res.status(201).json(announcement);
});

// DELETE /announcements/:announcementId - managers, the author, or a leader of the group
router.delete('/:announcementId', async (req, res) => {
  const announcement = await prisma.announcement.findFirst({
    where: { id: req.params.announcementId, organizationId: req.organization.id },
  });
  if (!announcement) throw new HttpError(404, 'Announcement not found');

  const allowed =
    isManager(req.membership.role) ||
    announcement.authorId === req.userId ||
    (announcement.groupId && (await isGroupLeader(req.userId, announcement.groupId)));
  if (!allowed) throw new HttpError(403, 'You cannot delete this announcement');

  await prisma.announcement.delete({ where: { id: announcement.id } });
  res.status(204).end();
});

module.exports = router;
