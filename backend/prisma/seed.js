// Seeds the multi-tenant church hierarchy.
// Run with:  npx.cmd prisma db seed   (or: npm.cmd run seed)
//
// WARNING: this CLEARS ALL DATA in the database before seeding.
const prisma = require('./client');

// Placeholder only - real passwords must be hashed (e.g. bcrypt) once auth is built.
const PLACEHOLDER_PASSWORD = 'CHANGE_ME_HASH_LATER';

async function main() {
  // 1. Clear everything, children first so foreign keys are never violated.
  await prisma.$transaction([
    prisma.groupMember.deleteMany(),
    prisma.group.deleteMany(),
    prisma.organizationMember.deleteMany(),
    prisma.user.deleteMany(),
    prisma.organization.deleteMany(),
  ]);

  // 2. The church (tenant)
  const church = await prisma.organization.create({
    data: { name: 'St. Mark Church', slug: 'st-mark', type: 'CHURCH' },
  });

  // 3. Global users
  const [pastor, leader, member] = await Promise.all([
    prisma.user.create({
      data: { email: 'pastor@stmark.com', password: PLACEHOLDER_PASSWORD, firstName: 'Bishoy', lastName: 'Gerges' },
    }),
    prisma.user.create({
      data: { email: 'leader@stmark.com', password: PLACEHOLDER_PASSWORD, firstName: 'Sarah', lastName: 'Hanna' },
    }),
    prisma.user.create({
      data: { email: 'member@stmark.com', password: PLACEHOLDER_PASSWORD, firstName: 'Mina', lastName: 'Fahmy' },
    }),
  ]);

  // 4. Link users to the church with their organization-level roles
  await prisma.organizationMember.createMany({
    data: [
      { userId: pastor.id, organizationId: church.id, role: 'PASTOR' },
      { userId: leader.id, organizationId: church.id, role: 'LEADER' },
      { userId: member.id, organizationId: church.id, role: 'MEMBER' },
    ],
  });

  // 5. A group inside the church
  const youth = await prisma.group.create({
    data: {
      organizationId: church.id,
      name: 'Youth Ministry',
      description: 'Bible study, fellowship and service for ages 14-25.',
    },
  });

  // 6. Group memberships: leader is approved, regular member is waiting for approval
  await prisma.groupMember.createMany({
    data: [
      { groupId: youth.id, userId: leader.id, role: 'LEADER', status: 'APPROVED' },
      { groupId: youth.id, userId: member.id, role: 'MEMBER', status: 'PENDING' },
    ],
  });

  console.log(`Seeded "${church.name}" (slug: ${church.slug})`);
  console.log('  3 users: pastor@stmark.com, leader@stmark.com, member@stmark.com');
  console.log(`  Group "${youth.name}": Sarah = LEADER/APPROVED, Mina = MEMBER/PENDING`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
