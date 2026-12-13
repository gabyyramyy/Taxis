// End-to-end API smoke test. Requires: seeded database (`node prisma/seed.js`) and
// the server running on API_URL (default http://localhost:5000).
// It creates and modifies data, so re-run the seed afterwards for a clean demo state.
const API = process.env.API_URL || 'http://localhost:5000';
const PASSWORD = 'Password123!';

let passed = 0;
const failures = [];

async function call(method, path, { token, body } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data };
}

function check(name, condition, info) {
  if (condition) passed++;
  else failures.push(`${name}${info !== undefined ? ` -> ${JSON.stringify(info).slice(0, 300)}` : ''}`);
}

async function expectStatus(name, promise, status) {
  const r = await promise;
  check(`${name} [expected ${status}, got ${r.status}]`, r.status === status, r.data);
  return r;
}

const login = async (email) => (await call('POST', '/api/auth/login', { body: { email, password: PASSWORD } })).data;

async function main() {
  const S = '/api/orgs/st-mark';

  // ---- Auth ----
  await expectStatus('health', call('GET', '/'), 200);
  await expectStatus('login bad password', call('POST', '/api/auth/login', { body: { email: 'pastor@stmark.com', password: 'nope' } }), 401);
  await expectStatus('login invalid body', call('POST', '/api/auth/login', { body: { email: 'x' } }), 400);
  await expectStatus('no token', call('GET', `${S}/users`), 401);
  await expectStatus('bad token', call('GET', `${S}/users`, { token: 'abc' }), 401);

  const pastor = await login('pastor@stmark.com');
  const ops = await login('ops@stmark.com');
  const leader = await login('leader@stmark.com');
  const member = await login('member@stmark.com');
  const youssef = await login('youssef@stmark.com');
  check('login returns token', pastor?.token && pastor.user?.email === 'pastor@stmark.com', pastor);
  check('login never returns password', !('password' in (pastor.user || {})));
  check('leader has 2 orgs', leader.memberships.length === 2, leader.memberships);

  const me = await expectStatus('me', call('GET', '/api/auth/me', { token: member.token }), 200);
  check('me memberships', me.data.memberships[0].organization.slug === 'st-mark');

  const stamp = Date.now();
  const newEmail = `new${stamp}@example.com`;
  await expectStatus('register short password', call('POST', '/api/auth/register', { body: { email: newEmail, password: 'short', firstName: 'A', lastName: 'B' } }), 400);
  await expectStatus('register bad invite rolls back', call('POST', '/api/auth/register', { body: { email: newEmail, password: 'Password123!', firstName: 'New', lastName: 'Person', inviteCode: 'NOPE' } }), 404);
  const reg = await expectStatus('register with invite', call('POST', '/api/auth/register', { body: { email: newEmail.toUpperCase(), password: 'Password123!', firstName: 'New', lastName: 'Person', inviteCode: 'stmark26' } }), 201);
  check('register joined st-mark as MEMBER', reg.data.memberships?.[0]?.role === 'MEMBER', reg.data);
  check('register lowercased email', reg.data.user?.email === newEmail, reg.data.user);
  await expectStatus('register duplicate', call('POST', '/api/auth/register', { body: { email: newEmail, password: 'Password123!', firstName: 'N', lastName: 'P' } }), 409);
  const newbie = reg.data;

  // ---- Organizations & invites ----
  await expectStatus('invite preview', call('GET', '/api/invites/STMARK26'), 200);
  await expectStatus('invite accept twice', call('POST', '/api/invites/STMARK26/accept', { token: newbie.token }), 409);
  const slug = `test-${stamp}`;
  await expectStatus('create org bad slug', call('POST', '/api/organizations', { token: newbie.token, body: { name: 'X', slug: 'Bad Slug!' } }), 400);
  const org = await expectStatus('create org', call('POST', '/api/organizations', { token: newbie.token, body: { name: 'Test Parish', slug } }), 201);
  check('creator is PASTOR', org.data.role === 'PASTOR');
  await expectStatus('create org dup slug', call('POST', '/api/organizations', { token: newbie.token, body: { name: 'Again', slug } }), 409);
  await expectStatus('cross-tenant 403', call('GET', `/api/orgs/${slug}/users`, { token: member.token }), 403);
  await expectStatus('unknown org 404', call('GET', '/api/orgs/does-not-exist/users', { token: member.token }), 404);

  await expectStatus('org detail', call('GET', S, { token: member.token }), 200);
  await expectStatus('member cannot patch org', call('PATCH', S, { token: member.token, body: { description: 'x' } }), 403);
  await expectStatus('ops patches org', call('PATCH', S, { token: ops.token, body: { description: 'Updated by test' } }), 200);

  await expectStatus('member cannot list invites', call('GET', `${S}/invites`, { token: member.token }), 403);
  await expectStatus('ops cannot create LEADER invite', call('POST', `${S}/invites`, { token: ops.token, body: { role: 'LEADER' } }), 403);
  const inv = await expectStatus('pastor creates invite', call('POST', `${S}/invites`, { token: pastor.token, body: { role: 'LEADER', maxUses: 1, expiresInDays: 7 } }), 201);
  await expectStatus('delete invite', call('DELETE', `${S}/invites/${inv.data.id}`, { token: ops.token }), 204);

  // ---- Members directory & roles ----
  const usersAsMember = await expectStatus('users as member', call('GET', `${S}/users`, { token: member.token }), 200);
  check('member sees limited emails', usersAsMember.data.filter((u) => u.email !== null).length === 1, usersAsMember.data);
  const usersAsPastor = await call('GET', `${S}/users`, { token: pastor.token });
  check('pastor sees emails', usersAsPastor.data.every((u) => u.email), usersAsPastor.data);
  await expectStatus('ops cannot change roles', call('PATCH', `${S}/members/${member.user.id}/role`, { token: ops.token, body: { role: 'LEADER' } }), 403);
  await expectStatus('invalid role', call('PATCH', `${S}/members/${member.user.id}/role`, { token: pastor.token, body: { role: 'KING' } }), 400);
  await expectStatus('last pastor protected', call('PATCH', `${S}/members/${pastor.user.id}/role`, { token: pastor.token, body: { role: 'MEMBER' } }), 400);
  await expectStatus('pastor promotes newbie', call('PATCH', `${S}/members/${newbie.user.id}/role`, { token: pastor.token, body: { role: 'OPERATIONS' } }), 200);
  await expectStatus('ops cannot remove pastor', call('DELETE', `${S}/members/${pastor.user.id}`, { token: ops.token }), 403);

  // ---- Groups ----
  const groups = await expectStatus('list groups', call('GET', `${S}/groups`, { token: member.token }), 200);
  const youth = groups.data.find((g) => g.name === 'Youth Ministry');
  const choir = groups.data.find((g) => g.name === 'Choir & Worship');
  check('myMembership PENDING persisted', youth?.myMembership?.status === 'PENDING', youth);
  check('leaders listed', youth?.leaders?.[0]?.firstName === 'Sarah', youth);

  const myGroups = await expectStatus('user groups self', call('GET', `${S}/users/${member.user.id}/groups`, { token: member.token }), 200);
  check('user groups content', myGroups.data[0]?.groupName === 'Youth Ministry');
  await expectStatus('member cannot view others groups', call('GET', `${S}/users/${youssef.user.id}/groups`, { token: member.token }), 403);

  await expectStatus('member cannot create group', call('POST', `${S}/groups`, { token: member.token, body: { name: 'X' } }), 403);
  await expectStatus('group name required', call('POST', `${S}/groups`, { token: ops.token, body: { name: '  ' } }), 400);
  await expectStatus('duplicate group name', call('POST', `${S}/groups`, { token: ops.token, body: { name: 'youth ministry' } }), 409);
  const g = await expectStatus('ops creates group with leader', call('POST', `${S}/groups`, { token: ops.token, body: { name: `Test Group ${stamp}`, description: 'temp', leaderUserId: leader.user.id } }), 201);
  await expectStatus('leader edits own group', call('PATCH', `${S}/groups/${g.data.id}`, { token: leader.token, body: { description: 'edited' } }), 200);
  await expectStatus('leader cannot edit other group', call('PATCH', `${S}/groups/${choir.id}`, { token: leader.token, body: { description: 'x' } }), 403);
  await expectStatus('leader cannot delete group', call('DELETE', `${S}/groups/${g.data.id}`, { token: leader.token }), 403);

  const memAsMember = await expectStatus('group members as member', call('GET', `${S}/groups/${youth.id}/members`, { token: member.token }), 200);
  check('member sees approved only', memAsMember.data.every((m) => m.status === 'APPROVED'), memAsMember.data);
  await expectStatus('member cannot filter pending', call('GET', `${S}/groups/${youth.id}/members?status=PENDING`, { token: member.token }), 403);
  const pend = await expectStatus('leader sees pending', call('GET', `${S}/groups/${youth.id}/members?status=PENDING`, { token: leader.token }), 200);
  const minaReq = pend.data.find((m) => m.userId === member.user.id);
  check('pending request exists', !!minaReq, pend.data);

  const queue = await expectStatus('leader join queue', call('GET', `${S}/join-requests`, { token: leader.token }), 200);
  check('leader queue only own groups', queue.data.every((r) => r.groupId === youth.id || r.groupId === g.data.id), queue.data);
  const opsQueue = await call('GET', `${S}/join-requests`, { token: ops.token });
  check('ops queue sees all groups', opsQueue.data.some((r) => r.groupId === choir.id), opsQueue.data);

  await expectStatus('join duplicate 409', call('POST', `${S}/groups/${youth.id}/join`, { token: member.token }), 409);
  await expectStatus('member cannot approve', call('PATCH', `${S}/groups/${youth.id}/members/${minaReq.id}`, { token: member.token, body: { status: 'APPROVED' } }), 403);
  await expectStatus('leader cannot approve in other group', call('PATCH', `${S}/groups/${choir.id}/members/${minaReq.id}`, { token: leader.token, body: { status: 'APPROVED' } }), 403);
  await expectStatus('membership not in group 404', call('PATCH', `${S}/groups/${g.data.id}/members/${minaReq.id}`, { token: leader.token, body: { status: 'APPROVED' } }), 404);
  await expectStatus('leader cannot assign roles', call('PATCH', `${S}/groups/${youth.id}/members/${minaReq.id}`, { token: leader.token, body: { role: 'LEADER' } }), 403);
  await expectStatus('invalid review body', call('PATCH', `${S}/groups/${youth.id}/members/${minaReq.id}`, { token: leader.token, body: {} }), 400);
  const rej = await expectStatus('leader rejects', call('PATCH', `${S}/groups/${youth.id}/members/${minaReq.id}`, { token: leader.token, body: { status: 'REJECTED' } }), 200);
  check('rejected status', rej.data.status === 'REJECTED');
  const reapply = await expectStatus('reapply after rejection', call('POST', `${S}/groups/${youth.id}/join`, { token: member.token }), 200);
  check('reapplied flag', reapply.data.reapplied === true && reapply.data.status === 'PENDING', reapply.data);
  const appr = await expectStatus('leader approves', call('PATCH', `${S}/groups/${youth.id}/members/${minaReq.id}`, { token: leader.token, body: { status: 'APPROVED' } }), 200);
  check('approved status', appr.data.status === 'APPROVED');
  await expectStatus('pending leader invalid', call('PATCH', `${S}/groups/${choir.id}/members/${(await call('GET', `${S}/groups/${choir.id}/members?status=PENDING`, { token: ops.token })).data[0].id}`, { token: ops.token, body: { role: 'LEADER' } }), 400);

  const joinNew = await expectStatus('member joins new group', call('POST', `${S}/groups/${g.data.id}/join`, { token: member.token }), 201);
  await expectStatus('member leaves (cancel request)', call('DELETE', `${S}/groups/${g.data.id}/members/${joinNew.data.id}`, { token: member.token }), 204);

  // ---- Events & attendance ----
  const evs = await expectStatus('upcoming events', call('GET', `${S}/events?upcoming=true`, { token: member.token }), 200);
  check('upcoming has 2 events', evs.data.length === 2, evs.data.map((e) => e.title));
  const all = await call('GET', `${S}/events`, { token: member.token });
  check('all events has 3', all.data.length === 3);
  const start = new Date(Date.now() + 3600e3).toISOString();
  const end = new Date(Date.now() + 7200e3).toISOString();
  await expectStatus('member cannot create event', call('POST', `${S}/events`, { token: member.token, body: { title: 'X', startsAt: start } }), 403);
  await expectStatus('leader cannot create org-wide event', call('POST', `${S}/events`, { token: leader.token, body: { title: 'X', startsAt: start } }), 403);
  await expectStatus('end before start', call('POST', `${S}/events`, { token: ops.token, body: { title: 'X', startsAt: end, endsAt: start } }), 400);
  await expectStatus('bad date', call('POST', `${S}/events`, { token: ops.token, body: { title: 'X', startsAt: 'tomorrow' } }), 400);
  const ev = await expectStatus('leader creates own-group event', call('POST', `${S}/events`, { token: leader.token, body: { title: 'Test Event', startsAt: start, endsAt: end, groupId: youth.id, location: 'Hall' } }), 201);
  await expectStatus('leader edits own event', call('PATCH', `${S}/events/${ev.data.id}`, { token: leader.token, body: { location: 'Room 2' } }), 200);
  await expectStatus('leader cannot move event to unled group', call('PATCH', `${S}/events/${ev.data.id}`, { token: leader.token, body: { groupId: choir.id } }), 403);
  await expectStatus('event detail', call('GET', `${S}/events/${ev.data.id}`, { token: member.token }), 200);

  const self = await expectStatus('self check-in', call('POST', `${S}/events/${ev.data.id}/checkin`, { token: member.token, body: {} }), 201);
  check('self check-in list', self.data.checkedIn[0] === member.user.id, self.data);
  const again = await expectStatus('self check-in again', call('POST', `${S}/events/${ev.data.id}/checkin`, { token: member.token }), 200);
  check('already checked in', again.data.alreadyCheckedIn.includes(member.user.id));
  await expectStatus('member cannot check in others', call('POST', `${S}/events/${ev.data.id}/checkin`, { token: member.token, body: { userId: pastor.user.id } }), 403);

  const hh = await expectStatus('member sees own household', call('GET', `${S}/households`, { token: member.token }), 200);
  check('one household', hh.data.length === 1 && hh.data[0].members.length === 2, hh.data);
  const fam = await expectStatus('family check-in', call('POST', `${S}/events/${ev.data.id}/checkin`, { token: member.token, body: { householdId: hh.data[0].id } }), 201);
  check('family check-in youssef', fam.data.checkedIn.includes(youssef.user.id), fam.data);
  await expectStatus('leader marks pastor present', call('POST', `${S}/events/${ev.data.id}/checkin`, { token: leader.token, body: { userId: pastor.user.id } }), 201);
  await expectStatus('member cannot view attendance', call('GET', `${S}/events/${ev.data.id}/attendance`, { token: member.token }), 403);
  const att = await expectStatus('leader views attendance', call('GET', `${S}/events/${ev.data.id}/attendance`, { token: leader.token }), 200);
  check('attendance count 3', att.data.length === 3, att.data.length);
  await expectStatus('undo own check-in', call('DELETE', `${S}/events/${ev.data.id}/checkin/${member.user.id}`, { token: member.token }), 204);
  await expectStatus('stats', call('GET', `${S}/stats`, { token: member.token }), 200);
  await expectStatus('leader deletes own event', call('DELETE', `${S}/events/${ev.data.id}`, { token: leader.token }), 204);

  // ---- Announcements ----
  const annMember = await expectStatus('member announcements', call('GET', `${S}/announcements`, { token: youssef.token }), 200);
  check('youssef sees youth post (approved)', annMember.data.length === 2, annMember.data.map((a) => a.title));
  await expectStatus('member cannot post', call('POST', `${S}/announcements`, { token: member.token, body: { title: 'X', body: 'Y' } }), 403);
  await expectStatus('leader cannot post org-wide', call('POST', `${S}/announcements`, { token: leader.token, body: { title: 'X', body: 'Y' } }), 403);
  const ann = await expectStatus('leader posts to own group', call('POST', `${S}/announcements`, { token: leader.token, body: { title: 'Test', body: 'Hello youth', groupId: youth.id } }), 201);
  await expectStatus('member cannot delete', call('DELETE', `${S}/announcements/${ann.data.id}`, { token: member.token }), 403);
  await expectStatus('author deletes', call('DELETE', `${S}/announcements/${ann.data.id}`, { token: leader.token }), 204);

  // ---- Households ----
  await expectStatus('member cannot create household', call('POST', `${S}/households`, { token: member.token, body: { name: 'X' } }), 403);
  const h = await expectStatus('ops creates household', call('POST', `${S}/households`, { token: ops.token, body: { name: 'Test Family', members: [{ userId: pastor.user.id, relationship: 'HEAD' }] } }), 201);
  await expectStatus('add household member', call('POST', `${S}/households/${h.data.id}/members`, { token: ops.token, body: { userId: leader.user.id, relationship: 'SPOUSE' } }), 201);
  await expectStatus('dup household member', call('POST', `${S}/households/${h.data.id}/members`, { token: ops.token, body: { userId: leader.user.id } }), 409);
  await expectStatus('change relationship', call('PATCH', `${S}/households/${h.data.id}/members/${leader.user.id}`, { token: ops.token, body: { relationship: 'OTHER' } }), 200);
  await expectStatus('remove household member', call('DELETE', `${S}/households/${h.data.id}/members/${leader.user.id}`, { token: ops.token }), 204);
  await expectStatus('rename household', call('PATCH', `${S}/households/${h.data.id}`, { token: ops.token, body: { name: 'Renamed' } }), 200);
  await expectStatus('delete household', call('DELETE', `${S}/households/${h.data.id}`, { token: ops.token }), 204);

  // ---- Cleanup / misc ----
  await expectStatus('ops deletes group', call('DELETE', `${S}/groups/${g.data.id}`, { token: ops.token }), 204);
  await expectStatus('newbie leaves st-mark', call('DELETE', `${S}/members/${newbie.user.id}`, { token: newbie.token }), 204);
  await expectStatus('unknown route', call('GET', '/api/nope'), 404);
  const bad = await fetch(`${API}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{bad' });
  check('malformed JSON 400', bad.status === 400, bad.status);

  console.log(`\n${passed} checks passed, ${failures.length} failed`);
  for (const f of failures) console.log(`  FAIL ${f}`);
  process.exitCode = failures.length ? 1 : 0;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
