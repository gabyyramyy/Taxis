// Seeds the exact church structure for realistic testing:
// - Pastor (القسيس), Deacons (الشمامسة), Operation Team (committee)
// - Ministries & exact coordinators:
//     * High School & University (ثانوي وجامعة) — Friday 12:00 PM — Coordinator: Waleed (وليد)
//     * General Church Meeting (اجتماع الكنيسة العام) — Sunday 7:30 PM (+ Sunday Morning 12:00 PM) — Coordinator: Pastor (القسيس)
//     * Preparatory (إعدادي) — Thursday 7:30 PM — Coordinator: Danny (داني)
//     * Sunday School (مدارس الأحد) — Saturday 6:30 PM — Coordinator: Baher (باهر)
//     * Graduates & Young Families (خريجين وأسر حديثة) — 3rd Friday of every month 2:00 PM
// - Clean family households (parents + children) ready for family check-in & sign-up testing.
//
// Run with:  npx.cmd prisma db seed   (or: npm.cmd run seed)
// WARNING: this CLEARS ALL DATA in the database before seeding.
require('dotenv').config();
const bcrypt = require('bcryptjs');
const prisma = require('./client');

const DEMO_PASSWORD = 'Password123!';
const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

// Next occurrence of `weekday` (0 = Sun, 4 = Thu, 5 = Fri, 6 = Sat) at hh:mm local time.
function nextWeekday(weekday, hours, minutes = 0) {
  const d = new Date();
  d.setHours(hours, minutes, 0, 0);
  let add = (weekday - d.getDay() + 7) % 7;
  if (add === 0 && d.getTime() < Date.now() + HOUR) add = 7;
  return new Date(d.getTime() + add * DAY);
}

// Previous occurrence of `weekday` (1+ weeks ago) at hh:mm local time.
function prevWeekday(weekday, weeksBack, hours, minutes = 0) {
  const next = nextWeekday(weekday, hours, minutes);
  return new Date(next.getTime() - weeksBack * 7 * DAY);
}

// Next occurrence of the 3rd Friday of the month at hh:mm local time.
function nextThirdFriday(hours, minutes = 0) {
  const now = new Date();
  for (let offset = 0; offset <= 2; offset++) {
    const year = now.getFullYear();
    const month = now.getMonth() + offset;
    const first = new Date(year, month, 1, hours, minutes, 0, 0);
    const firstFriOffset = (5 - first.getDay() + 7) % 7;
    const thirdFriDay = 1 + firstFriOffset + 14; // 1st Friday + 2 weeks = 3rd Friday
    const candidate = new Date(year, month, thirdFriDay, hours, minutes, 0, 0);
    if (candidate.getTime() > now.getTime() + HOUR) return candidate;
  }
  return nextWeekday(5, hours, minutes);
}

async function main() {
  // 1. Clear everything, children first so foreign keys are never violated.
  await prisma.$transaction([
    prisma.attendance.deleteMany(),
    prisma.householdMember.deleteMany(),
    prisma.household.deleteMany(),
    prisma.announcement.deleteMany(),
    prisma.event.deleteMany(),
    prisma.invite.deleteMany(),
    prisma.groupMember.deleteMany(),
    prisma.group.deleteMany(),
    prisma.organizationMember.deleteMany(),
    prisma.user.deleteMany(),
    prisma.organization.deleteMany(),
  ]);

  const password = await bcrypt.hash(DEMO_PASSWORD, 10);

  // 2. Church tenant
  const church = await prisma.organization.create({
    data: {
      name: 'St. Mark Church',
      slug: 'st-mark',
      type: 'CHURCH',
      description: 'كنيسة مارمرقس — إدارة الاجتماعات الأسبوعية، اللجان، الشمامسة، والعائلات.',
    },
  });

  // 3. Users: Pastor, Operation Team coordinator, 3 named ministry coordinators (Waleed, Danny, Baher), Deacons & Families
  const mk = (email, firstName, lastName) =>
    prisma.user.create({ data: { email, password, firstName, lastName } });

  const [
    pastor,
    ops,
    waleed,
    danny,
    baher,
    deaconGeorge,
    deaconKyrillos,
    mina,
    lydia,
    youssef,
    marina,
    mark,
    clara,
  ] = await Promise.all([
    mk('pastor@stmark.com', 'Fr. Bishoy', 'Gerges'),
    mk('ops@stmark.com', 'Mariam', 'Nassif'),
    mk('waleed@stmark.com', 'Waleed', 'Nabil'),
    mk('danny@stmark.com', 'Danny', 'Sameh'),
    mk('baher@stmark.com', 'Baher', 'Adel'),
    mk('george@stmark.com', 'George', 'Magdy'),
    mk('kyrillos@stmark.com', 'Kyrillos', 'Hany'),
    mk('member@stmark.com', 'Mina', 'Fahmy'),
    mk('lydia@stmark.com', 'Lydia', 'Fahmy'),
    mk('youssef@stmark.com', 'Youssef', 'Fahmy'),
    mk('marina@stmark.com', 'Marina', 'Girgis'),
    mk('mark@stmark.com', 'Mark', 'Girgis'),
    mk('clara@stmark.com', 'Clara', 'Girgis'),
  ]);

  // 4. Organization roles
  await prisma.organizationMember.createMany({
    data: [
      { userId: pastor.id, organizationId: church.id, role: 'PASTOR' },
      { userId: ops.id, organizationId: church.id, role: 'OPERATIONS' },
      { userId: waleed.id, organizationId: church.id, role: 'LEADER' },
      { userId: danny.id, organizationId: church.id, role: 'LEADER' },
      { userId: baher.id, organizationId: church.id, role: 'LEADER' },
      { userId: deaconGeorge.id, organizationId: church.id, role: 'MEMBER' },
      { userId: deaconKyrillos.id, organizationId: church.id, role: 'MEMBER' },
      { userId: mina.id, organizationId: church.id, role: 'MEMBER' },
      { userId: lydia.id, organizationId: church.id, role: 'MEMBER' },
      { userId: youssef.id, organizationId: church.id, role: 'MEMBER' },
      { userId: marina.id, organizationId: church.id, role: 'MEMBER' },
      { userId: mark.id, organizationId: church.id, role: 'MEMBER' },
      { userId: clara.id, organizationId: church.id, role: 'MEMBER' },
    ],
  });

  // 5. Ministries, Committees & Deacons (ONLY what was requested)
  const [
    operationTeam,
    deacons,
    sundaySchool,
    preparatory,
    highSchoolUni,
    graduates,
    generalMeeting,
  ] = await Promise.all([
    prisma.group.create({
      data: {
        organizationId: church.id,
        name: 'Operation Team',
        description: 'اللجنة التنظيمية الرئيسية للكنيسة (سيتم تقسيمها لاحقاً إلى Sub-teams).',
      },
    }),
    prisma.group.create({
      data: {
        organizationId: church.id,
        name: 'Deacons (الشمامسة)',
        description: 'مجموعة شمامسة الكنيسة وخدمة المذبح والألحان.',
      },
    }),
    prisma.group.create({
      data: {
        organizationId: church.id,
        name: 'Sunday School (مدارس الأحد)',
        description: 'اجتماع أسبوعي كل يوم سبت الساعة 6:30 مساءً — المنسق: باهر.',
      },
    }),
    prisma.group.create({
      data: {
        organizationId: church.id,
        name: 'Preparatory (إعدادي)',
        description: 'اجتماع أسبوعي كل يوم خميس الساعة 7:30 مساءً — المنسق: داني.',
      },
    }),
    prisma.group.create({
      data: {
        organizationId: church.id,
        name: 'High School & University (ثانوي وجامعة)',
        description: 'اجتماع أسبوعي كل يوم جمعة الساعة 12:00 ظهراً — المنسق: وليد.',
      },
    }),
    prisma.group.create({
      data: {
        organizationId: church.id,
        name: 'Graduates & Young Families (خريجين وأسر حديثة)',
        description: 'اجتماع شهري الجمعة التالتة من كل شهر الساعة 2:00 ظهراً.',
      },
    }),
    prisma.group.create({
      data: {
        organizationId: church.id,
        name: 'General Church Meeting (اجتماع الكنيسة العام)',
        description: 'اجتماع أسبوعي كل يوم أحد الساعة 7:30 مساءً — المنسق: القسيس.',
      },
    }),
  ]);

  // 6. Group memberships & coordinators (LEADER) + sample pending requests to test Approval Inbox
  await prisma.groupMember.createMany({
    data: [
      // Operation Team
      { groupId: operationTeam.id, userId: ops.id, role: 'LEADER', status: 'APPROVED' },
      { groupId: operationTeam.id, userId: waleed.id, role: 'MEMBER', status: 'APPROVED' },
      { groupId: operationTeam.id, userId: deaconGeorge.id, role: 'MEMBER', status: 'APPROVED' },

      // Deacons
      { groupId: deacons.id, userId: pastor.id, role: 'LEADER', status: 'APPROVED' },
      { groupId: deacons.id, userId: deaconGeorge.id, role: 'MEMBER', status: 'APPROVED' },
      { groupId: deacons.id, userId: deaconKyrillos.id, role: 'MEMBER', status: 'APPROVED' },
      { groupId: deacons.id, userId: youssef.id, role: 'MEMBER', status: 'PENDING' },

      // Sunday School (Coordinator: Baher)
      { groupId: sundaySchool.id, userId: baher.id, role: 'LEADER', status: 'APPROVED' },
      { groupId: sundaySchool.id, userId: clara.id, role: 'MEMBER', status: 'APPROVED' },
      { groupId: sundaySchool.id, userId: marina.id, role: 'MEMBER', status: 'APPROVED' },
      { groupId: sundaySchool.id, userId: lydia.id, role: 'MEMBER', status: 'PENDING' },

      // Preparatory (Coordinator: Danny)
      { groupId: preparatory.id, userId: danny.id, role: 'LEADER', status: 'APPROVED' },
      { groupId: preparatory.id, userId: clara.id, role: 'MEMBER', status: 'PENDING' },

      // High School & University (Coordinator: Waleed)
      { groupId: highSchoolUni.id, userId: waleed.id, role: 'LEADER', status: 'APPROVED' },
      { groupId: highSchoolUni.id, userId: youssef.id, role: 'MEMBER', status: 'APPROVED' },
      { groupId: highSchoolUni.id, userId: deaconKyrillos.id, role: 'MEMBER', status: 'APPROVED' },
      { groupId: highSchoolUni.id, userId: mina.id, role: 'MEMBER', status: 'PENDING' },

      // Graduates & Young Families
      { groupId: graduates.id, userId: pastor.id, role: 'LEADER', status: 'APPROVED' },
      { groupId: graduates.id, userId: mina.id, role: 'MEMBER', status: 'APPROVED' },
      { groupId: graduates.id, userId: lydia.id, role: 'MEMBER', status: 'APPROVED' },
      { groupId: graduates.id, userId: mark.id, role: 'MEMBER', status: 'APPROVED' },
      { groupId: graduates.id, userId: marina.id, role: 'MEMBER', status: 'APPROVED' },

      // General Church Meeting (Coordinator: Pastor)
      { groupId: generalMeeting.id, userId: pastor.id, role: 'LEADER', status: 'APPROVED' },
      { groupId: generalMeeting.id, userId: ops.id, role: 'MEMBER', status: 'APPROVED' },
      { groupId: generalMeeting.id, userId: mina.id, role: 'MEMBER', status: 'APPROVED' },
      { groupId: generalMeeting.id, userId: lydia.id, role: 'MEMBER', status: 'APPROVED' },
      { groupId: generalMeeting.id, userId: mark.id, role: 'MEMBER', status: 'APPROVED' },
      { groupId: generalMeeting.id, userId: marina.id, role: 'MEMBER', status: 'APPROVED' },
    ],
  });

  // 7. Households (Families with parents & children)
  await Promise.all([
    prisma.household.create({
      data: {
        organizationId: church.id,
        name: 'عائلة فهمي (The Fahmy Family)',
        members: {
          create: [
            { userId: mina.id, relationship: 'HEAD' },
            { userId: lydia.id, relationship: 'SPOUSE' },
            { userId: youssef.id, relationship: 'CHILD' },
          ],
        },
      },
    }),
    prisma.household.create({
      data: {
        organizationId: church.id,
        name: 'عائلة جرجس (The Girgis Family)',
        members: {
          create: [
            { userId: mark.id, relationship: 'HEAD' },
            { userId: marina.id, relationship: 'SPOUSE' },
            { userId: clara.id, relationship: 'CHILD' },
          ],
        },
      },
    }),
  ]);

  // 8. Events: ONLY the 6 real recurring church meetings (upcoming) + last week's occurrences for the attendance chart
  const lastThu = prevWeekday(4, 1, 19, 30);
  const lastFri = prevWeekday(5, 1, 12, 0);
  const lastSat = prevWeekday(6, 1, 18, 30);
  const lastSunEve = prevWeekday(0, 1, 19, 30);

  const pastSpecs = [
    {
      title: 'اجتماع إعدادي (الأسبوع الماضي)',
      groupId: preparatory.id,
      by: danny,
      start: lastThu,
      loc: 'قاعة إعدادي',
      attendees: [danny, clara, youssef],
    },
    {
      title: 'اجتماع ثانوي وجامعة (الأسبوع الماضي)',
      groupId: highSchoolUni.id,
      by: waleed,
      start: lastFri,
      loc: 'قاعة الشباب',
      attendees: [waleed, youssef, deaconKyrillos, deaconGeorge, ops],
    },
    {
      title: 'مدارس الأحد (الأسبوع الماضي)',
      groupId: sundaySchool.id,
      by: baher,
      start: lastSat,
      loc: 'فصول مدارس الأحد',
      attendees: [baher, clara, marina, lydia, mark, mina],
    },
    {
      title: 'اجتماع الكنيسة العام (الأسبوع الماضي)',
      groupId: generalMeeting.id,
      by: pastor,
      start: lastSunEve,
      loc: 'الكنيسة الرئيسية',
      attendees: [pastor, ops, waleed, danny, baher, mina, lydia, mark, marina, deaconGeorge],
    },
  ];

  for (const p of pastSpecs) {
    const ev = await prisma.event.create({
      data: {
        organizationId: church.id,
        groupId: p.groupId,
        createdById: p.by.id,
        title: p.title,
        location: p.loc,
        startsAt: p.start,
        endsAt: new Date(p.start.getTime() + 2 * HOUR),
      },
    });
    await prisma.attendance.createMany({
      data: p.attendees.map((u) => ({
        eventId: ev.id,
        userId: u.id,
        checkedInById: p.by.id,
        checkedInAt: p.start,
      })),
    });
  }

  // The 6 exact upcoming meetings requested:
  const nextThuPrep = nextWeekday(4, 19, 30); // Thursday 7:30 PM
  const nextFriYouth = nextWeekday(5, 12, 0); // Friday 12:00 PM
  const next3rdFriGrad = nextThirdFriday(14, 0); // 3rd Friday of month 2:00 PM
  const nextSatSS = nextWeekday(6, 18, 30); // Saturday 6:30 PM
  const nextSunMorning = nextWeekday(0, 12, 0); // Sunday 12:00 PM
  const nextSunGeneral = nextWeekday(0, 19, 30); // Sunday 7:30 PM

  const [evPrep, evYouth, , evSS, , evGen] = await Promise.all([
    prisma.event.create({
      data: {
        organizationId: church.id,
        groupId: preparatory.id,
        createdById: danny.id,
        title: 'اجتماع إعدادي — Preparatory',
        description: 'اجتماع أسبوعي كل يوم خميس الساعة 7:30 مساءً (المنسق: داني).',
        location: 'قاعة إعدادي',
        startsAt: nextThuPrep,
        endsAt: new Date(nextThuPrep.getTime() + 1.5 * HOUR),
      },
    }),
    prisma.event.create({
      data: {
        organizationId: church.id,
        groupId: highSchoolUni.id,
        createdById: waleed.id,
        title: 'اجتماع ثانوي وجامعة — High School & Uni',
        description: 'اجتماع أسبوعي كل يوم جمعة الساعة 12:00 ظهراً (المنسق: وليد).',
        location: 'قاعة الشباب',
        startsAt: nextFriYouth,
        endsAt: new Date(nextFriYouth.getTime() + 2 * HOUR),
      },
    }),
    prisma.event.create({
      data: {
        organizationId: church.id,
        groupId: graduates.id,
        createdById: pastor.id,
        title: 'اجتماع خريجين وأسر حديثة — Graduates & Young Families',
        description: 'اجتماع شهري في الجمعة التالتة من كل شهر الساعة 2:00 ظهراً.',
        location: 'القاعة الكبرى',
        startsAt: next3rdFriGrad,
        endsAt: new Date(next3rdFriGrad.getTime() + 2 * HOUR),
      },
    }),
    prisma.event.create({
      data: {
        organizationId: church.id,
        groupId: sundaySchool.id,
        createdById: baher.id,
        title: 'اجتماع مدارس الأحد — Sunday School',
        description: 'اجتماع أسبوعي كل يوم سبت الساعة 6:30 مساءً (المنسق: باهر).',
        location: 'فصول مدارس الأحد',
        startsAt: nextSatSS,
        endsAt: new Date(nextSatSS.getTime() + 1.5 * HOUR),
      },
    }),
    prisma.event.create({
      data: {
        organizationId: church.id,
        createdById: pastor.id,
        title: 'اجتماع الأحد صباحاً — Sunday Morning',
        description: 'اجتماع أسبوعي كل يوم أحد صباحاً (12:00 ظهراً).',
        location: 'الكنيسة الرئيسية',
        startsAt: nextSunMorning,
        endsAt: new Date(nextSunMorning.getTime() + 2 * HOUR),
      },
    }),
    prisma.event.create({
      data: {
        organizationId: church.id,
        groupId: generalMeeting.id,
        createdById: pastor.id,
        title: 'اجتماع الكنيسة العام — General Church Meeting',
        description: 'اجتماع الكنيسة العام الأسبوعي كل يوم أحد الساعة 7:30 مساءً (المنسق: القسيس).',
        location: 'الكنيسة الرئيسية',
        startsAt: nextSunGeneral,
        endsAt: new Date(nextSunGeneral.getTime() + 2 * HOUR),
      },
    }),
  ]);

  await prisma.attendance.createMany({
    data: [
      { eventId: evPrep.id, userId: danny.id, checkedInById: danny.id },
      { eventId: evYouth.id, userId: waleed.id, checkedInById: waleed.id },
      { eventId: evYouth.id, userId: youssef.id, checkedInById: waleed.id },
      { eventId: evSS.id, userId: baher.id, checkedInById: baher.id },
      { eventId: evGen.id, userId: pastor.id, checkedInById: pastor.id },
      { eventId: evGen.id, userId: ops.id, checkedInById: pastor.id },
    ],
  });

  // 9. Announcements
  await prisma.announcement.createMany({
    data: [
      {
        organizationId: church.id,
        authorId: pastor.id,
        title: 'جدول اجتماعات الكنيسة الأسبوعية والشهري',
        body: 'تم تفعيل جدول الاجتماعات: إعدادي (الخميس 7:30م)، ثانوي وجامعة (الجمعة 12ظ)، خريجين وأسر حديثة (الجمعة التالتة 2ظ)، مدارس الأحد (السبت 6:30م)، والأحد صباحاً والعام (7:30م).',
      },
      {
        organizationId: church.id,
        groupId: highSchoolUni.id,
        authorId: waleed.id,
        title: 'تنويه اجتماع ثانوي وجامعة — الجمعة 12:00 ظهراً',
        body: 'ننتظركم يوم الجمعة الساعة 12 ظهراً في قاعة الشباب لحضور الاجتماع الأسبوعي.',
      },
      {
        organizationId: church.id,
        groupId: sundaySchool.id,
        authorId: baher.id,
        title: 'اجتماع مدارس الأحد — السبت 6:30 مساءً',
        body: 'برجاء تسجيل العائلة من صفحة التسجيل لتسهيل متابعة وحضور الأبناء كل يوم سبت.',
      },
    ],
  });

  // 10. Invite code for members to sign up & register their family
  await prisma.invite.create({
    data: {
      organizationId: church.id,
      createdById: pastor.id,
      code: 'STMARK26',
      role: 'MEMBER',
    },
  });

  console.log('Seeded real church structure for St. Mark Church (slug: st-mark)');
  console.log(`  Password for all accounts: ${DEMO_PASSWORD}`);
  console.log('  Coordinators: pastor@stmark.com (PASTOR), ops@stmark.com (Operation Team), waleed@stmark.com (ثانوي وجامعة), danny@stmark.com (إعدادي), baher@stmark.com (مدارس الأحد)');
  console.log('  7 groups, 6 recurring upcoming events + 4 past events, 2 families, invite code STMARK26');
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
