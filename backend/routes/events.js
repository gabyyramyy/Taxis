// /api/orgs/:slug/events - events, check-in and attendance (FR-6.1, FR-6.2, UC-4)
const express = require('express');
const prisma = require('../prisma/client');
const { HttpError, validate } = require('../lib/http');
const { z, optionalText, requiredText, isoDate, id } = require('../lib/common');
const { isManager, findGroupInOrg, isGroupLeader, approvedGroupIds, ledGroupIds } = require('../lib/rbac');

const router = express.Router({ mergeParams: true });

// An event with no end time still counts as "upcoming" for 6 hours after it starts,
// so people can check in while it is happening.
const ONGOING_WINDOW_MS = 6 * 60 * 60 * 1000;

const eventInclude = (userId) => ({
  group: { select: { id: true, name: true } },
  createdBy: { select: { id: true, firstName: true, lastName: true } },
  _count: { select: { attendances: true } },
  attendances: { where: { userId }, select: { checkedInAt: true } },
});

const shapeEvent = ({ _count, attendances, ...event }, showCount = true) => ({
  ...event,
  attendanceCount: showCount ? _count.attendances : null,
  myCheckedInAt: attendances[0]?.checkedInAt ?? null,
});

// Managers manage every event; a LEADER manages events of groups they lead ("Own Group").
async function canManageEvent(req, groupId) {
  if (isManager(req.membership.role)) return true;
  if (!groupId) return false;
  return isGroupLeader(req.userId, groupId);
}

// Who is authorized to see / check into an event?
// Managers see all; org-wide events (groupId === null) are visible to all;
// group-scoped events are visible ONLY to managers and APPROVED members/leaders of that group.
async function canViewEvent(req, groupId) {
  if (isManager(req.membership.role) || !groupId) return true;
  const gm = await prisma.groupMember.findUnique({
    where: { groupId_userId: { groupId, userId: req.userId } },
    select: { status: true },
  });
  return gm?.status === 'APPROVED';
}

async function assertCanViewEvent(req, groupId) {
  if (!(await canViewEvent(req, groupId))) {
    throw new HttpError(403, 'You are not authorized to access this ministry event');
  }
}

async function assertCanManageEvent(req, groupId) {
  if (!(await canManageEvent(req, groupId))) {
    throw new HttpError(
      403,
      groupId
        ? 'Only a Pastor, Operations staff, or a leader of this group can manage this event'
        : 'Only a Pastor or Operations staff can manage organization-wide events'
    );
  }
}

async function findEventInOrg(req, eventId) {
  const event = await prisma.event.findFirst({ where: { id: eventId, organizationId: req.organization.id } });
  if (!event) throw new HttpError(404, 'Event not found in this organization');
  return event;
}

// GET /events[?upcoming=true][&groupId=...]
// Strictly scoped: managers see all; LEADER & MEMBER see ONLY org-wide + their APPROVED/led groups' events.
// attendanceCount is exposed ONLY when the caller can manage the event.
router.get('/', async (req, res) => {
  const orgId = req.organization.id;
  const manager = isManager(req.membership.role);
  const andFilters = [{ organizationId: orgId }];

  let ledSet = new Set();
  if (!manager) {
    const [approved, led] = await Promise.all([
      approvedGroupIds(req.userId, orgId),
      ledGroupIds(req.userId, orgId),
    ]);
    ledSet = new Set(led);
    andFilters.push({ OR: [{ groupId: null }, { groupId: { in: approved } }] });
  }

  if (req.query.groupId) {
    andFilters.push({ groupId: String(req.query.groupId) });
  }

  const upcoming = req.query.upcoming === 'true';
  if (upcoming) {
    const now = new Date();
    andFilters.push({
      OR: [
        { endsAt: { gte: now } },
        { endsAt: null, startsAt: { gte: new Date(now.getTime() - ONGOING_WINDOW_MS) } },
      ],
    });
  }

  const events = await prisma.event.findMany({
    where: { AND: andFilters },
    include: eventInclude(req.userId),
    orderBy: { startsAt: upcoming ? 'asc' : 'desc' },
    take: 200,
  });

  res.json(
    events.map((ev) => shapeEvent(ev, manager || (!!ev.groupId && ledSet.has(ev.groupId))))
  );
});

router.get('/:eventId', async (req, res) => {
  const event = await prisma.event.findFirst({
    where: { id: req.params.eventId, organizationId: req.organization.id },
    include: eventInclude(req.userId),
  });
  if (!event) throw new HttpError(404, 'Event not found in this organization');
  await assertCanViewEvent(req, event.groupId);
  const manages = await canManageEvent(req, event.groupId);
  res.json({ ...shapeEvent(event, manages), canManage: manages });
});

const eventFields = {
  title: requiredText(150),
  description: optionalText(2000),
  location: optionalText(200),
  startsAt: isoDate(),
  endsAt: isoDate().nullable().optional(),
  groupId: id().nullable().optional(),
};

const createEventSchema = z.object(eventFields);
const updateEventSchema = z
  .object({ ...eventFields, title: eventFields.title.optional(), startsAt: eventFields.startsAt.optional() })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Provide at least one field to update' });

function assertTimes(startsAt, endsAt) {
  if (endsAt && endsAt.getTime() <= startsAt.getTime()) {
    throw new HttpError(400, 'endsAt: must be after startsAt');
  }
}

router.post('/', async (req, res) => {
  const input = validate(createEventSchema, req.body);
  const groupId = input.groupId ?? null;
  if (groupId) await findGroupInOrg(req, groupId);
  await assertCanManageEvent(req, groupId);
  assertTimes(input.startsAt, input.endsAt);

  const event = await prisma.event.create({
    data: {
      organizationId: req.organization.id,
      createdById: req.userId,
      groupId,
      title: input.title,
      description: input.description ?? null,
      location: input.location ?? null,
      startsAt: input.startsAt,
      endsAt: input.endsAt ?? null,
    },
    include: eventInclude(req.userId),
  });
  res.status(201).json(shapeEvent(event));
});

router.patch('/:eventId', async (req, res) => {
  const event = await findEventInOrg(req, req.params.eventId);
  await assertCanManageEvent(req, event.groupId);
  const input = validate(updateEventSchema, req.body);

  if (input.groupId !== undefined && input.groupId !== event.groupId) {
    if (input.groupId) await findGroupInOrg(req, input.groupId);
    await assertCanManageEvent(req, input.groupId); // must also manage the destination
  }
  assertTimes(input.startsAt ?? event.startsAt, input.endsAt === undefined ? event.endsAt : input.endsAt);

  const updated = await prisma.event.update({
    where: { id: event.id },
    data: input,
    include: eventInclude(req.userId),
  });
  res.json(shapeEvent(updated));
});

router.delete('/:eventId', async (req, res) => {
  const event = await findEventInOrg(req, req.params.eventId);
  await assertCanManageEvent(req, event.groupId);
  await prisma.event.delete({ where: { id: event.id } });
  res.status(204).end();
});

// ---------- Check-in & attendance ----------

const checkinSchema = z
  .object({ userId: id().optional(), householdId: id().optional() })
  .refine((v) => !(v.userId && v.householdId), { message: 'Send userId or householdId, not both' });

// POST /events/:eventId/checkin
//   {}                 -> the signed-in user checks themselves in (mobile self check-in)
//   { userId }         -> a manager/leader marks someone present on the roster
//   { householdId }    -> check in a whole family at once (FR-2.4)
router.post('/:eventId/checkin', async (req, res) => {
  const event = await findEventInOrg(req, req.params.eventId);
  await assertCanViewEvent(req, event.groupId);
  const input = validate(checkinSchema, req.body);

  let userIds;
  if (input.householdId) {
    const household = await prisma.household.findFirst({
      where: { id: input.householdId, organizationId: req.organization.id },
      include: { members: { select: { userId: true } } },
    });
    if (!household) throw new HttpError(404, 'Household not found in this organization');
    const isOwnHousehold = household.members.some((m) => m.userId === req.userId);
    if (!isOwnHousehold) await assertCanManageEvent(req, event.groupId);
    userIds = household.members.map((m) => m.userId);
    if (userIds.length === 0) throw new HttpError(400, 'This household has no members');
  } else if (input.userId && input.userId !== req.userId) {
    await assertCanManageEvent(req, event.groupId);
    userIds = [input.userId];
  } else {
    userIds = [req.userId];
  }

  // Every person checked in must belong to this organization.
  const orgMembers = await prisma.organizationMember.findMany({
    where: { organizationId: req.organization.id, userId: { in: userIds } },
    select: { userId: true },
  });
  if (orgMembers.length !== userIds.length) {
    throw new HttpError(400, 'userId: user is not a member of this organization');
  }

  const already = await prisma.attendance.findMany({
    where: { eventId: event.id, userId: { in: userIds } },
    select: { userId: true },
  });
  const alreadySet = new Set(already.map((a) => a.userId));
  const toCreate = userIds.filter((u) => !alreadySet.has(u));

  if (toCreate.length) {
    await prisma.attendance.createMany({
      data: toCreate.map((userId) => ({ eventId: event.id, userId, checkedInById: req.userId })),
      skipDuplicates: true,
    });
  }

  res.status(toCreate.length ? 201 : 200).json({ checkedIn: toCreate, alreadyCheckedIn: [...alreadySet] });
});

const batchCheckinSchema = z.object({
  userIds: z.array(id()).min(1, 'Select at least one member').max(200),
});

// POST /events/:eventId/checkin/batch - check in multiple confirmed members at once (e.g., from group photo)
router.post('/:eventId/checkin/batch', async (req, res) => {
  const event = await findEventInOrg(req, req.params.eventId);
  await assertCanManageEvent(req, event.groupId);
  const input = validate(batchCheckinSchema, req.body);
  const uniqueIds = [...new Set(input.userIds)];

  const orgMembers = await prisma.organizationMember.findMany({
    where: { organizationId: req.organization.id, userId: { in: uniqueIds } },
    select: { userId: true },
  });
  if (orgMembers.length !== uniqueIds.length) {
    throw new HttpError(400, 'Every selected user must belong to this organization');
  }

  const already = await prisma.attendance.findMany({
    where: { eventId: event.id, userId: { in: uniqueIds } },
    select: { userId: true },
  });
  const alreadySet = new Set(already.map((a) => a.userId));
  const toCreate = uniqueIds.filter((u) => !alreadySet.has(u));

  if (toCreate.length) {
    await prisma.attendance.createMany({
      data: toCreate.map((userId) => ({ eventId: event.id, userId, checkedInById: req.userId })),
      skipDuplicates: true,
    });
  }

  res.status(toCreate.length ? 201 : 200).json({ checkedIn: toCreate, alreadyCheckedIn: [...alreadySet] });
});

// DELETE /events/:eventId/checkin/:userId - undo a check-in (self, or event managers)
router.delete('/:eventId/checkin/:userId', async (req, res) => {
  const event = await findEventInOrg(req, req.params.eventId);
  if (req.params.userId !== req.userId) await assertCanManageEvent(req, event.groupId);
  const { count } = await prisma.attendance.deleteMany({
    where: { eventId: event.id, userId: req.params.userId },
  });
  if (count === 0) throw new HttpError(404, 'That person is not checked in to this event');
  res.status(204).end();
});

// GET /events/:eventId/attendance - roster of who checked in (event managers only)
router.get('/:eventId/attendance', async (req, res) => {
  const event = await findEventInOrg(req, req.params.eventId);
  await assertCanManageEvent(req, event.groupId);
  const rows = await prisma.attendance.findMany({
    where: { eventId: event.id },
    include: {
      user: { select: { id: true, email: true, firstName: true, lastName: true, avatarUrl: true } },
      checkedInBy: { select: { id: true, firstName: true, lastName: true } },
    },
    orderBy: { checkedInAt: 'asc' },
  });
  res.json(rows);
});

module.exports = router;
