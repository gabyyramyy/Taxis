// /api/orgs/:slug/ai - RBAC-aware Gemini AI assistant, announcement writer & event parser.
// Uses @google/genai Interactions API when GEMINI_API_KEY is set, and falls back to a
// live-database preview responder when no key is configured so the UI works out of the box.
const express = require('express');
const { GoogleGenAI } = require('@google/genai');
const prisma = require('../prisma/client');
const { HttpError, validate } = require('../lib/http');
const { z, requiredText } = require('../lib/common');
const {
  isManager,
  ledGroupIds,
  approvedGroupIds,
  leaderScopedUserIds,
  selfAndHouseholdUserIds,
  requireOrgRole,
} = require('../lib/rbac');

const router = express.Router({ mergeParams: true });

const AI_MODEL = process.env.GEMINI_MODEL || 'gemini-4-hydrogen';

function getClient() {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  return new GoogleGenAI({ apiKey });
}

function parseJsonResponse(text) {
  const cleaned = String(text || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned);
}

// Gather strictly RBAC-scoped live organization context for the authenticated caller.
async function buildScopedContext(req) {
  const orgId = req.organization.id;
  const role = req.membership.role;
  const manager = isManager(role);
  const now = new Date();

  const [callerUser, myApprovedIds, myLedIds] = await Promise.all([
    prisma.user.findUnique({
      where: { id: req.userId },
      select: { firstName: true, lastName: true },
    }),
    approvedGroupIds(req.userId, orgId),
    role === 'LEADER' ? ledGroupIds(req.userId, orgId) : Promise.resolve([]),
  ]);
  const ledSet = new Set(myLedIds);

  // Scope groups strictly to what the caller may see
  const groupWhere = manager
    ? { organizationId: orgId }
    : role === 'LEADER'
      ? { organizationId: orgId, id: { in: myLedIds } }
      : { organizationId: orgId, id: { in: myApprovedIds } };

  // Scope events strictly to org-wide + caller's authorized ministries
  const eventWhere = manager
    ? { organizationId: orgId }
    : {
        organizationId: orgId,
        OR: [{ groupId: null }, { groupId: { in: myApprovedIds } }],
      };

  // Scope households strictly to caller's authorized families
  let scopedUserIds = null;
  if (role === 'LEADER') {
    scopedUserIds = await leaderScopedUserIds(req.userId, orgId);
  } else if (role === 'MEMBER') {
    scopedUserIds = await selfAndHouseholdUserIds(req.userId, orgId);
  }

  const householdWhere = manager
    ? { organizationId: orgId }
    : role === 'LEADER'
      ? { organizationId: orgId, members: { some: { userId: { in: scopedUserIds } } } }
      : { organizationId: orgId, members: { some: { userId: req.userId } } };

  const announcementWhere = manager
    ? { organizationId: orgId }
    : {
        organizationId: orgId,
        OR: [{ groupId: null }, { groupId: { in: myApprovedIds } }],
      };

  const [roleRows, groups, events, pendingRequests, households, announcements] = await Promise.all([
    manager
      ? prisma.organizationMember.groupBy({
          by: ['role'],
          where: { organizationId: orgId },
          _count: { _all: true },
        })
      : Promise.resolve([]),
    prisma.group.findMany({
      where: groupWhere,
      include: {
        members: {
          select: {
            role: true,
            status: true,
            user: { select: { firstName: true, lastName: true } },
          },
        },
      },
      orderBy: { name: 'asc' },
    }),
    prisma.event.findMany({
      where: eventWhere,
      include: {
        group: { select: { name: true } },
        _count: { select: { attendances: true } },
        attendances: { where: { userId: req.userId }, select: { checkedInAt: true } },
      },
      orderBy: { startsAt: 'asc' },
      take: 15,
    }),
    manager
      ? prisma.groupMember.findMany({
          where: { status: 'PENDING', group: { organizationId: orgId } },
          include: {
            group: { select: { name: true } },
            user: { select: { firstName: true, lastName: true } },
          },
          orderBy: { createdAt: 'asc' },
        })
      : role === 'LEADER' && myLedIds.length > 0
        ? prisma.groupMember.findMany({
            where: { status: 'PENDING', groupId: { in: myLedIds } },
            include: {
              group: { select: { name: true } },
              user: { select: { firstName: true, lastName: true } },
            },
            orderBy: { createdAt: 'asc' },
          })
        : Promise.resolve([]),
    prisma.household.findMany({
      where: householdWhere,
      include: {
        members: {
          include: { user: { select: { firstName: true, lastName: true } } },
        },
      },
      orderBy: { name: 'asc' },
    }),
    prisma.announcement.findMany({
      where: announcementWhere,
      include: { group: { select: { name: true } } },
      orderBy: { publishedAt: 'desc' },
      take: 8,
    }),
  ]);

  const roleCounts = Object.fromEntries(roleRows.map((r) => [r.role, r._count._all]));
  const totalMembers = manager
    ? Object.values(roleCounts).reduce((a, b) => a + b, 0)
    : scopedUserIds.length;

  return {
    nowIso: now.toISOString(),
    accessScope: manager ? 'FULL_ORGANIZATION' : role === 'LEADER' ? 'LED_MINISTRIES_ONLY' : 'PERSONAL_AND_HOUSEHOLD_ONLY',
    caller: {
      name: callerUser ? `${callerUser.firstName} ${callerUser.lastName}` : 'User',
      role,
    },
    organization: {
      name: req.organization.name,
      slug: req.organization.slug,
      type: req.organization.type,
      description: req.organization.description,
    },
    stats: {
      totalMembers,
      ...(manager ? { roleCounts } : {}),
      totalGroups: groups.length,
      pendingRequestsVisible: pendingRequests.length,
      householdsVisible: households.length,
    },
    groups: groups.map((g) => ({
      name: g.name,
      description: g.description,
      approvedCount: g.members.filter((m) => m.status === 'APPROVED').length,
      ...(manager || ledSet.has(g.id)
        ? { pendingCount: g.members.filter((m) => m.status === 'PENDING').length }
        : {}),
      leaders: g.members
        .filter((m) => m.role === 'LEADER' && m.status === 'APPROVED')
        .map((m) => `${m.user.firstName} ${m.user.lastName}`),
    })),
    pendingRequests: pendingRequests.map((r) => ({
      member: `${r.user.firstName} ${r.user.lastName}`,
      group: r.group.name,
      requestedAt: r.createdAt.toISOString().slice(0, 10),
    })),
    upcomingEvents: events
      .filter((e) => e.startsAt >= new Date(now.getTime() - 6 * 3600 * 1000))
      .map((e) => {
        const canSeeCount = manager || (!!e.groupId && ledSet.has(e.groupId));
        return {
          title: e.title,
          startsAt: e.startsAt.toISOString(),
          location: e.location,
          group: e.group?.name ?? 'Org-wide',
          ...(canSeeCount ? { attendanceCount: e._count.attendances } : { myCheckedIn: e.attendances.length > 0 }),
        };
      }),
    recentEvents: manager || role === 'LEADER'
      ? events
          .filter((e) => e.startsAt < now && (manager || (!!e.groupId && ledSet.has(e.groupId))))
          .map((e) => ({
            title: e.title,
            startsAt: e.startsAt.toISOString(),
            attendanceCount: e._count.attendances,
          }))
      : [],
    households: households.map((h) => ({
      name: h.name,
      members: h.members.map((m) => `${m.user.firstName} ${m.user.lastName} (${m.relationship})`),
    })),
    announcements: announcements.map((a) => ({
      title: a.title,
      scope: a.group?.name ?? 'Org-wide',
      publishedAt: a.publishedAt.toISOString().slice(0, 10),
    })),
  };
}

function isArabic(text) {
  return /[\u0600-\u06FF]/.test(text || '');
}

// Local live-data fallback when GEMINI_API_KEY is not yet added to backend/.env
function demoChatReply(message, ctx) {
  const ar = isArabic(message);
  const q = message.toLowerCase();

  if (q.includes('pending') || q.includes('approval') || q.includes('request') || q.includes('موافق') || q.includes('طلب')) {
    if (ctx.pendingRequests.length === 0) {
      return ar
        ? `لا توجد طلبات انضمام معلّقة حالياً في ${ctx.organization.name}.`
        : `There are currently no pending join requests visible to your role in ${ctx.organization.name}.`;
    }
    const list = ctx.pendingRequests.map((r) => `- ${r.member} → ${r.group} (${r.requestedAt})`).join('\n');
    return ar
      ? `يوجد ${ctx.pendingRequests.length} طلبات معلّقة في ${ctx.organization.name}:\n${list}`
      : `There are ${ctx.pendingRequests.length} pending join requests in ${ctx.organization.name}:\n${list}`;
  }

  if (q.includes('event') || q.includes('liturgy') || q.includes('meeting') || q.includes('حدث') || q.includes('اجتماع') || q.includes('قداس')) {
    if (ctx.upcomingEvents.length === 0) {
      return ar ? 'لا توجد أحداث قادمة مجدولة حالياً.' : 'No upcoming events are scheduled right now.';
    }
    const list = ctx.upcomingEvents
      .map((e) => {
        const statusText =
          e.attendanceCount !== undefined
            ? `${e.attendanceCount} checked in`
            : e.myCheckedIn
              ? 'checked in'
              : 'upcoming';
        return `- ${e.title} (${e.group}) — ${new Date(e.startsAt).toLocaleString()} @ ${e.location || 'TBD'} (${statusText})`;
      })
      .join('\n');
    return ar ? `الأحداث القادمة في ${ctx.organization.name}:\n${list}` : `Upcoming events at ${ctx.organization.name}:\n${list}`;
  }

  if (q.includes('household') || q.includes('family') || q.includes('عائل') || q.includes('أسر')) {
    if (ctx.households.length === 0) {
      return ar ? 'لا توجد عائلات مسجلة متاحة لصلاحياتك حالياً.' : 'No households are currently recorded for your view.';
    }
    const list = ctx.households.map((h) => `- ${h.name}: ${h.members.join(', ')}`).join('\n');
    return ar ? `العائلات المسجلة:\n${list}` : `Recorded households:\n${list}`;
  }

  if (q.includes('group') || q.includes('ministr') || q.includes('خدم') || q.includes('جروب')) {
    const list = ctx.groups
      .map((g) => `- ${g.name}: ${g.approvedCount} approved${g.pendingCount !== undefined ? `, ${g.pendingCount} pending` : ''}${g.leaders.length ? ` (Leaders: ${g.leaders.join(', ')})` : ''}`)
      .join('\n');
    return ar ? `الخدمات والمجموعات في ${ctx.organization.name}:\n${list}` : `Ministries in ${ctx.organization.name}:\n${list}`;
  }

  const summary = ar
    ? `ملخص ${ctx.organization.name} الحي:\n• الأعضاء: ${ctx.stats.totalMembers}\n• الخدمات النشطة: ${ctx.stats.totalGroups}\n• طلبات بانتظار الموافقة: ${ctx.pendingRequests.length}\n• الأحداث القادمة: ${ctx.upcomingEvents.length}\n• العائلات المسجلة: ${ctx.households.length}\n\n(أضف GEMINI_API_KEY المجاني من Google AI Studio في backend/.env لتفعيل محادثات Gemini الكاملة!)`
    : `Live snapshot for ${ctx.organization.name}:\n• Members: ${ctx.stats.totalMembers}\n• Active ministries: ${ctx.stats.totalGroups}\n• Pending approvals: ${ctx.pendingRequests.length}\n• Upcoming events: ${ctx.upcomingEvents.length}\n• Households: ${ctx.households.length}\n\n(Add a free GEMINI_API_KEY from Google AI Studio to backend/.env to unlock full Gemini reasoning!)`;

  return summary;
}

// GET /ai/status
router.get('/status', (req, res) => {
  const configured = Boolean((process.env.GEMINI_API_KEY || '').trim());
  res.json({
    configured,
    model: configured ? AI_MODEL : 'local-preview',
    mode: configured ? 'gemini' : 'demo',
  });
});

const chatSchema = z.object({
  message: requiredText(1500),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().max(2000),
      })
    )
    .max(12)
    .optional(),
});

// POST /ai/chat - RBAC-scoped church assistant
router.post('/chat', async (req, res) => {
  const input = validate(chatSchema, req.body);
  const ctx = await buildScopedContext(req);
  const client = getClient();

  if (!client) {
    return res.json({
      reply: demoChatReply(input.message, ctx),
      mode: 'demo',
      model: 'local-preview',
    });
  }

  const historyText = (input.history || [])
    .slice(-8)
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text}`)
    .join('\n');

  const systemInstruction = [
    `You are Taxis AI, a helpful church operations assistant for "${ctx.organization.name}".`,
    `You are speaking with ${ctx.caller.name} (role: ${ctx.caller.role}).`,
    'Reply concisely and warmly in the SAME language the user writes in (Arabic or English).',
    'Base every fact ONLY on the live JSON snapshot below. Never invent members, counts, or events. Respect privacy and never fabricate contact details.',
    `Live Snapshot:\n${JSON.stringify(ctx)}`,
  ].join('\n\n');

  const prompt = historyText ? `${historyText}\nUser: ${input.message}` : input.message;

  try {
    const interaction = await client.interactions.create({
      model: AI_MODEL,
      system_instruction: systemInstruction,
      input: prompt,
      store: false,
    });
    res.json({
      reply: interaction.output_text || 'No response generated.',
      mode: 'gemini',
      model: AI_MODEL,
    });
  } catch (err) {
    console.error('Gemini chat error:', err?.message || err);
    throw new HttpError(502, 'Gemini API request failed. Check your GEMINI_API_KEY or quota.');
  }
});

const draftAnnouncementSchema = z.object({
  prompt: requiredText(500),
  tone: z.enum(['warm', 'formal', 'youth']).optional(),
  language: z.enum(['en', 'ar']).optional(),
  groupName: z.string().trim().max(100).optional(),
});

// POST /ai/draft-announcement - Drafts a polished church/ministry announcement
router.post('/draft-announcement', requireOrgRole('PASTOR', 'OPERATIONS', 'LEADER'), async (req, res) => {
  const input = validate(draftAnnouncementSchema, req.body);
  const lang = input.language || (isArabic(input.prompt) ? 'ar' : 'en');
  const tone = input.tone || 'warm';
  const scope = input.groupName ? `${input.groupName} at ${req.organization.name}` : req.organization.name;
  const client = getClient();

  if (!client) {
    const title =
      lang === 'ar'
        ? `تنويه هام — ${input.groupName || req.organization.name}`
        : `${input.groupName ? `${input.groupName}: ` : ''}${input.prompt.slice(0, 64)}`;
    const body =
      lang === 'ar'
        ? `أحبائنا في ${scope}،\n\nيسعدنا مشاركتكم هذا التنويه بخصوص: ${input.prompt}.\nنرجو من الجميع الحضور والمشاركة في الموعد المحدد، ونتطلع لرؤيتكم قريباً.\n\nبمحبة،\nفريق الخدمة`
        : `Dear ${scope} family,\n\nWe are glad to share an important update regarding ${input.prompt}. Please mark your calendar and join us — we look forward to seeing everyone together.\n\nWarmly,\n${req.organization.name} Team`;
    return res.json({ title, body, mode: 'demo', model: 'local-preview' });
  }

  try {
    const interaction = await client.interactions.create({
      model: AI_MODEL,
      system_instruction: `You write clear, warm church announcements for ${scope}. Respond ONLY with valid JSON matching {"title": string, "body": string}. Language: ${lang === 'ar' ? 'Arabic' : 'English'}. Tone: ${tone}. Keep title under 80 chars and body 2-4 crisp sentences.`,
      input: `Draft an announcement from this brief: ${input.prompt}`,
      store: false,
    });
    const parsed = parseJsonResponse(interaction.output_text);
    res.json({
      title: String(parsed.title || input.prompt.slice(0, 80)),
      body: String(parsed.body || ''),
      mode: 'gemini',
      model: AI_MODEL,
    });
  } catch (err) {
    console.error('Gemini draft error:', err?.message || err);
    throw new HttpError(502, 'Could not draft announcement with Gemini API.');
  }
});

const parseEventSchema = z.object({
  prompt: requiredText(400),
});

// POST /ai/parse-event - Turns a natural-language sentence into structured Event fields
router.post('/parse-event', requireOrgRole('PASTOR', 'OPERATIONS', 'LEADER'), async (req, res) => {
  const input = validate(parseEventSchema, req.body);
  const now = new Date();
  const client = getClient();

  if (!client) {
    // Clean deterministic local parser for instant testing before adding GEMINI_API_KEY
    const start = new Date(now.getTime() + 24 * 3600 * 1000);
    const timeMatch = input.prompt.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm|ص|م)?/i);
    let hour = 18;
    let minute = 0;
    if (timeMatch) {
      hour = parseInt(timeMatch[1], 10);
      minute = timeMatch[2] ? parseInt(timeMatch[2], 10) : 0;
      const meridiem = (timeMatch[3] || '').toLowerCase();
      if ((meridiem === 'pm' || meridiem === 'م') && hour < 12) hour += 12;
      if ((meridiem === 'am' || meridiem === 'ص') && hour === 12) hour = 0;
    }
    start.setHours(hour, minute, 0, 0);
    const end = new Date(start.getTime() + 2 * 3600 * 1000);
    const locMatch = input.prompt.match(/(?:in|at|في)\s+([^,.\n]{2,50})/i);
    return res.json({
      title: input.prompt.split(/(?:at|on|in|في|الساعة)/i)[0].trim().slice(0, 80) || 'Parish Gathering',
      description: input.prompt,
      location: locMatch ? locMatch[1].trim() : 'Main Sanctuary',
      startsAt: start.toISOString(),
      endsAt: end.toISOString(),
      mode: 'demo',
      model: 'local-preview',
    });
  }

  try {
    const interaction = await client.interactions.create({
      model: AI_MODEL,
      system_instruction: `Extract a church event from natural language (English or Arabic). Current ISO timestamp: ${now.toISOString()}. Respond ONLY with valid JSON: {"title": string, "description": string, "location": string, "startsAt": ISO-8601 string, "endsAt": ISO-8601 string}. Default duration is 2 hours if unspecified.`,
      input: input.prompt,
      store: false,
    });
    const parsed = parseJsonResponse(interaction.output_text);
    res.json({
      title: String(parsed.title || 'New Event'),
      description: String(parsed.description || ''),
      location: String(parsed.location || ''),
      startsAt: String(parsed.startsAt || now.toISOString()),
      endsAt: parsed.endsAt ? String(parsed.endsAt) : '',
      mode: 'gemini',
      model: AI_MODEL,
    });
  } catch (err) {
    console.error('Gemini parse-event error:', err?.message || err);
    throw new HttpError(502, 'Could not parse event with Gemini API.');
  }
});

module.exports = router;
