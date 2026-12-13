# Taxis REST API (v2)

Base URL (local): `http://localhost:5000`. All bodies are JSON. Errors always look like
`{ "error": "message", "details"?: [{ "field", "message" }] }`.

## Authentication
- `POST /api/auth/register` `{ email, password (8-72 chars), firstName, lastName, inviteCode? }` → `201 { token, user, memberships }` (409 email taken; 404/410 bad invite)
- `POST /api/auth/login` `{ email, password }` → `200 { token, user, memberships }` (401 invalid)
- `GET /api/auth/me` → `{ user, memberships }`

Send the token on every other call: `Authorization: Bearer <token>` (expires after 7 days → 401, log the user out).

```ts
type User = { id: string; email: string; firstName: string; lastName: string; avatarUrl: string | null; createdAt: string };
type OrgRole = "PASTOR" | "OPERATIONS" | "LEADER" | "MEMBER";
type Membership = { role: OrgRole; joinedAt: string; organization: { id: string; name: string; slug: string; type: string } };
```

## Organizations & invites
- `POST /api/organizations` `{ name, slug (lowercase-dashes, 3-50), type?: CHURCH|NGO|MINISTRY|OTHER, description? }` → `201 { organization, role: "PASTOR" }` (409 slug taken)
- `GET /api/invites/:code` (no auth) → `{ code, role, expiresAt, organization }` (404 / 410)
- `POST /api/invites/:code/accept` → `201 { role, organization }` (409 already member)

All routes below are under `/api/orgs/:slug` and require auth + membership (404 unknown org, 403 not a member).

| Method & path | Who | Body / query | Response |
|---|---|---|---|
| `GET /` | any | — | org + `myRole`, `memberCount`, `groupCount` |
| `PATCH /` | PASTOR, OPS | `{ name?, type?, description? }` | org |
| `GET /stats` | any | — | `{ members, roleCounts{PASTOR,OPERATIONS,LEADER,MEMBER}, groups, pendingRequests, approvedMemberships, upcomingEvents, attendanceLast30Days, households }` |
| `GET /users` | any | — | `[{ id, email (null for other people when caller is MEMBER), firstName, lastName, avatarUrl, role, joinedAt }]` |
| `PATCH /members/:userId/role` | PASTOR | `{ role }` | `{ userId, role }` (400 if it would remove the last Pastor) |
| `DELETE /members/:userId` | PASTOR, OPS (OPS can't remove a Pastor), or self = leave | — | 204 |
| `GET /users/:userId/groups` | self; non-MEMBER roles for others | — | `[{ id, groupId, groupName, role, status, createdAt, updatedAt }]` |
| `GET /join-requests?status=PENDING` | PASTOR/OPS: all groups; LEADER: groups they lead; MEMBER: empty | — | `[{ id, groupId, groupName, role, status, createdAt, updatedAt, user }]` |
| `GET /invites` · `POST /invites` · `DELETE /invites/:id` | PASTOR, OPS (non-MEMBER role invites: PASTOR only) | `{ role?, expiresInDays?, maxUses? }` | invite `{ id, code, role, expiresAt, maxUses, uses, createdAt }` |

### Groups
| Method & path | Who | Body / query | Response |
|---|---|---|---|
| `GET /groups` | any | — | `[{ id, organizationId, name, description, createdAt, approvedCount, pendingCount, leaders: [{id, firstName, lastName}], myMembership: { id, role, status } \| null }]` |
| `POST /groups` | PASTOR, OPS | `{ name, description?, leaderUserId? }` | group (409 duplicate name) |
| `PATCH /groups/:groupId` | PASTOR, OPS, leader of group | `{ name?, description? }` | group |
| `DELETE /groups/:groupId` | PASTOR, OPS | — | 204 |
| `GET /groups/:groupId/members?status=` | managers of group see all statuses; others only APPROVED | — | `[{ id, groupId, userId, role, status, createdAt, updatedAt, user }]` |
| `POST /groups/:groupId/join` | any (caller joins) | — | `201` new PENDING, `200` re-application after REJECTED (`reapplied: true`), `409` already PENDING/APPROVED |
| `PATCH /groups/:groupId/members/:memberId` | PASTOR, OPS, leader of group (status only; can't review self or other leaders) | `{ status?: APPROVED\|REJECTED, role?: LEADER\|MEMBER (PASTOR/OPS only) }` | membership |
| `DELETE /groups/:groupId/members/:memberId` | self (leave/cancel) or managers | — | 204 |

`:memberId` is the GroupMember `id` (not the user id).

### Events & check-in
| Method & path | Who | Body / query | Response |
|---|---|---|---|
| `GET /events?upcoming=true&groupId=` | any | — | `[Event]` (upcoming sorted ascending, otherwise newest first) |
| `GET /events/:eventId` | any | — | Event + `canManage` |
| `POST /events` | PASTOR, OPS; LEADER only with `groupId` of a group they lead | `{ title, description?, location?, startsAt (ISO), endsAt? (ISO), groupId? }` | Event |
| `PATCH /events/:eventId` · `DELETE /events/:eventId` | same as create | partial | Event / 204 |
| `POST /events/:eventId/checkin` | `{}` = self (anyone); `{ userId }` = event managers; `{ householdId }` = own household or managers | — | `{ checkedIn: string[], alreadyCheckedIn: string[] }` (201 if anyone new, else 200) |
| `DELETE /events/:eventId/checkin/:userId` | self or event managers | — | 204 |
| `GET /events/:eventId/attendance` | event managers | — | `[{ id, userId, checkedInAt, user, checkedInBy }]` |

```ts
type Event = { id; organizationId; groupId: string | null; createdById; title; description: string | null; location: string | null;
  startsAt: string; endsAt: string | null; createdAt; group: { id; name } | null; createdBy: { id; firstName; lastName } | null;
  attendanceCount: number; myCheckedInAt: string | null };
```

### Announcements
| Method & path | Who | Body | Response |
|---|---|---|---|
| `GET /announcements?groupId=` | any (group posts only if APPROVED in that group, managers see all) | — | `[{ id, title, body, groupId, publishedAt, group: {id,name} \| null, author: {id, firstName, lastName} \| null }]` |
| `POST /announcements` | PASTOR, OPS; LEADER only with `groupId` they lead | `{ title, body, groupId? }` | announcement |
| `DELETE /announcements/:id` | managers, author, leader of group | — | 204 |

### Households
| Method & path | Who | Body | Response |
|---|---|---|---|
| `GET /households` | PASTOR/OPS/LEADER: all; MEMBER: own only | — | `[{ id, name, createdAt, members: [{ id, userId, relationship, user }] }]` |
| `POST /households` | PASTOR, OPS | `{ name, members?: [{ userId, relationship?: HEAD\|SPOUSE\|CHILD\|OTHER }] }` | household |
| `PATCH /households/:id` · `DELETE /households/:id` | PASTOR, OPS | `{ name }` | household / 204 |
| `POST /households/:id/members` · `PATCH /households/:id/members/:userId` · `DELETE /households/:id/members/:userId` | PASTOR, OPS | `{ userId, relationship? }` / `{ relationship }` | household / 204 |

## Demo data (`node prisma/seed.js`)
Password for all accounts: `Password123!` — `pastor@stmark.com` (PASTOR), `ops@stmark.com` (OPERATIONS), `leader@stmark.com` (LEADER, also PASTOR of `diocese-youth`), `member@stmark.com` (MEMBER), `youssef@stmark.com` (MEMBER). Invite code: `STMARK26`.

Run the end-to-end API test with `npm.cmd run test:api` (server must be running; re-seed afterwards).
