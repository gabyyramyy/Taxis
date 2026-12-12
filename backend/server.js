const express = require('express');
const cors = require('cors');
require('dotenv').config();
const prisma = require('./prisma/client');

const app = express();

app.use(cors());
app.use(express.json()); 

app.get('/', (req, res) => {
  res.send('Taxis (Church Management System) Backend is running!');
});

// --- Tenant-scoped routes: everything below belongs to one organization ---

// Looks up the organization from the :slug in the URL and attaches it to req,
// so every query below can be filtered by req.organization.id.
async function loadOrganization(req, res, next) {
  const organization = await prisma.organization.findUnique({
    where: { slug: req.params.slug },
  });
  if (!organization) {
    return res.status(404).json({ error: 'Organization not found' });
  }
  req.organization = organization;
  next();
}

// 1. Fetch all users in an organization (with their organization-level role).
// The password field is deliberately never selected.
app.get('/api/orgs/:slug/users', loadOrganization, async (req, res) => {
  const memberships = await prisma.organizationMember.findMany({
    where: { organizationId: req.organization.id },
    include: {
      user: {
        select: { id: true, email: true, firstName: true, lastName: true, avatarUrl: true },
      },
    },
    orderBy: [{ user: { lastName: 'asc' } }, { user: { firstName: 'asc' } }],
  });

  res.json(
    memberships.map((m) => ({
      ...m.user,
      role: m.role,
      joinedAt: m.createdAt,
    }))
  );
});

// 2. Fetch all groups in an organization, with how many approved/pending members each has.
app.get('/api/orgs/:slug/groups', loadOrganization, async (req, res) => {
  const groups = await prisma.group.findMany({
    where: { organizationId: req.organization.id },
    include: { members: { select: { status: true } } },
    orderBy: { name: 'asc' },
  });

  res.json(
    groups.map(({ members, ...group }) => ({
      ...group,
      approvedCount: members.filter((m) => m.status === 'APPROVED').length,
      pendingCount: members.filter((m) => m.status === 'PENDING').length,
    }))
  );
});

// 3. A user requests to join a group. Creates a GroupMember with status PENDING.
// Body: { "userId": "<user id>" }
// NOTE: there is no authentication yet, so the userId comes from the request body.
// Once login exists, take it from the authenticated user instead.
app.post('/api/orgs/:slug/groups/:groupId/join', loadOrganization, async (req, res) => {
  const { userId } = req.body ?? {};
  if (typeof userId !== 'string' || !userId) {
    return res.status(400).json({ error: 'userId is required' });
  }

  // The group must belong to THIS organization (prevents joining another church's group)
  const group = await prisma.group.findFirst({
    where: { id: req.params.groupId, organizationId: req.organization.id },
  });
  if (!group) {
    return res.status(404).json({ error: 'Group not found in this organization' });
  }

  // The user must already belong to this organization
  const membership = await prisma.organizationMember.findUnique({
    where: { userId_organizationId: { userId, organizationId: req.organization.id } },
  });
  if (!membership) {
    return res.status(403).json({ error: 'User is not a member of this organization' });
  }

  try {
    const groupMember = await prisma.groupMember.create({
      data: { groupId: group.id, userId, role: 'MEMBER', status: 'PENDING' },
    });
    res.status(201).json(groupMember);
  } catch (err) {
    if (err.code === 'P2002') {
      const existing = await prisma.groupMember.findUnique({
        where: { groupId_userId: { groupId: group.id, userId } },
      });
      return res.status(409).json({
        error: `User already has a ${existing.status} membership in this group`,
      });
    }
    throw err;
  }
});

// Catch-all error handler (Express 5 forwards errors from async routes here)
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong' });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Taxis Server is bringing order to port ${PORT}`);
});