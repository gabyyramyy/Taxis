# Software Requirements Specification (SRS)
## Taxis — Multi-Tenant Church & Organization Management System

**Version:** 3.0  
**Date:** December 13, 2026  
**Status:** Baseline Specification

### Revision History
| Version | Date | Summary of Changes |
| :--- | :--- | :--- |
| 1.0 | 2026-12-11 | Initial draft capturing implemented multi-tenant schema, API, web dashboard, and mobile app. |
| 2.0 | 2026-12-11 | Added RBAC permission matrix, end-to-end user journeys, onboarding & church modules (households, events/check-in, announcements), planned API spec, and measurable NFRs. |
| 3.0 | 2026-12-13 | Phases 1-4 implemented: JWT authentication, RBAC middleware, group workflows (approve/reject, CRUD, re-application), organizations & invites, events/attendance, households, announcements, web & mobile login flows, and Figma-synced design tokens. Full API reference moved to `docs/API.md`. |

---

## 1. Introduction

### 1.1 Purpose
This Software Requirements Specification (SRS) defines the complete functional, architectural, security, and quality requirements for **Taxis**, a multi-tenant Church Management System designed with extensibility for NGOs and other community organizations. It serves as the single source of truth for backend, web, and mobile development, clearly distinguishing between **[Implemented]** capabilities and **[Planned]** milestones.

### 1.2 Scope
Taxis unifies congregation administration, ministry leadership, membership approvals, events, attendance, and member engagement across three interconnected applications:
- **Backend API (`backend/`):** Centralized REST API managing tenant isolation, business rules, authentication, and PostgreSQL persistence.
- **Web Dashboard (`frontend/`):** Administrative and leadership portal for Pastors, Operations staff, and Ministry Leaders.
- **Mobile App (`mobile/`):** Cross-platform iOS/Android app for congregation members and group leaders to browse ministries, request to join groups, receive announcements, and check in to events.

### 1.3 Definitions & Acronyms
| Term | Definition |
| :--- | :--- |
| **Tenant / Organization** | An isolated church or organization identified by a unique URL-safe `slug` (e.g., `st-mark`). |
| **User** | A global account (identified by email/UUID) that may belong to one or more organizations. |
| **OrganizationMember** | Join record linking a `User` to an `Organization` with an organization-level role. |
| **Group / Ministry** | A sub-community, class, or service team within an organization (e.g., *Youth Ministry*, *Choir*). |
| **GroupMember** | Join record linking a `User` to a `Group` with a group-level role and approval status. |
| **Household** | A family unit grouping related members (e.g., parents and children) within a church. |
| **RBAC** | Role-Based Access Control. |

---

## 2. Overall Description

### 2.1 System Architecture & Tech Stack
| Layer | Technology | Location |
| :--- | :--- | :--- |
| **Backend Runtime & API** | Node.js, Express 5 (CommonJS), CORS, dotenv | `backend/` |
| **ORM & Database** | Prisma ORM v7 (`@prisma/client`, `@prisma/adapter-pg`, `pg`) + PostgreSQL (Supabase) | `backend/prisma/` |
| **Web Frontend** | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Lucide Icons | `frontend/` |
| **Mobile Frontend** | React Native, Expo SDK 58, Expo Router, TypeScript | `mobile/` |

### 2.2 Multi-Tenancy Model
Taxis uses a **shared-database, shared-schema** multi-tenant architecture:
- Every tenant-owned record (`OrganizationMember`, `Group`, and future `Event`, `Announcement`, `Household`) carries a required `organizationId` foreign key.
- Tenant context is resolved from the URL slug (`/api/orgs/:slug/...`) and validated against the authenticated user's `OrganizationMember` record once authentication is enabled.
- Users can belong to multiple churches/organizations without creating separate accounts.

### 2.3 User Classes
#### Organization-Level Roles (`OrganizationMember.role`)
- **PASTOR:** Top-level church authority with full administrative control over the organization, roles, groups, and approvals.
- **OPERATIONS:** Administrative and logistics staff managing member records, events, attendance, and announcements.
- **LEADER:** Ministry/group leader managing assigned groups, group rosters, and pending join requests.
- **MEMBER:** Congregation member viewing church info, joining groups, receiving updates, and checking in to events.

#### Group-Level Roles (`GroupMember.role`)
- **LEADER:** Leads a specific ministry/group and can approve or reject `PENDING` join requests for that group.
- **MEMBER:** Active participant in the group.

### 2.4 Constraints & Current State
- **[Implemented]** Authentication is active (JWT bearer tokens). Web and mobile clients sign in with real accounts; the seeded demo accounts (password `Password123!`) replace the former "Acting As" simulation.
- Web design tokens are synced from the Figma file *Taxis — Web Starter Design System* into `frontend/app/globals.css` (`@theme`).
- Local development requires Express on port `5000`, Next.js on port `3000`, and Expo Metro on port `8081`.

---

## 3. Role-Based Permission Matrix (RBAC)

| Capability | PASTOR | OPERATIONS | LEADER | MEMBER |
| :--- | :---: | :---: | :---: | :---: |
| View organization profile & directory | Yes | Yes | Yes | Limited* |
| Update organization settings & branding | Yes | Yes | No | No |
| Invite / add / remove org members | Yes | Yes | No | No |
| Assign or change org-level roles | Yes | No | No | No |
| Create / edit / archive groups | Yes | Yes | Own Group | No |
| Request to join a group | Yes | Yes | Yes | Yes |
| Approve / reject group join requests | Yes | Yes | Own Group | No |
| Create / manage events & check-ins | Yes | Yes | Own Group | No |
| Publish organization announcements | Yes | Yes | Own Group | No |

*\*Members view basic public directory/group information based on organization privacy settings.*

---

## 4. Data Model

### 4.1 Implemented Core Schema (`backend/prisma/schema.prisma`)

```mermaid
erDiagram
    User ||--o{ OrganizationMember : "has"
    Organization ||--o{ OrganizationMember : "has"
    Organization ||--o{ Group : "owns"
    Group ||--o{ GroupMember : "contains"
    User ||--o{ GroupMember : "joins"

    User {
        string id PK "UUID"
        string email UK
        string password "Hashed (planned)"
        string firstName
        string lastName
        string avatarUrl "nullable"
        datetime createdAt
    }

    Organization {
        string id PK "UUID"
        string name
        string slug UK
        string type "default: CHURCH"
        datetime createdAt
    }

    OrganizationMember {
        string id PK "UUID"
        string userId FK
        string organizationId FK
        string role "PASTOR | LEADER | OPERATIONS | MEMBER"
        datetime createdAt
    }

    Group {
        string id PK "UUID"
        string organizationId FK
        string name
        string description "nullable"
        datetime createdAt
    }

    GroupMember {
        string id PK "UUID"
        string groupId FK
        string userId FK
        string role "LEADER | MEMBER"
        string status "PENDING | APPROVED | REJECTED"
        datetime createdAt
    }
```

**Integrity Rules:**
- `OrganizationMember`: `@@unique([userId, organizationId])`
- `GroupMember`: `@@unique([groupId, userId])`
- Cascade deletes (`onDelete: Cascade`) clean up dependent memberships when a parent User, Organization, or Group is deleted.

### 4.2 Church Operations Schema *(Implemented in migration `church_operations_auth`)*
- `Organization.description?` and `GroupMember.updatedAt` were added; `organizationId` columns are indexed.
- **`Event`:** `id`, `organizationId`, `groupId?`, `title`, `description?`, `location?`, `startsAt`, `endsAt?`, `createdAt`.
- **`Attendance`:** `id`, `eventId`, `userId`, `checkedInAt`, `checkedInById?` (`@@unique([eventId, userId])`).
- **`Household` / `HouseholdMember`:** Links family members (e.g., `HEAD`, `SPOUSE`, `CHILD`) for pastoral care and youth check-in.
- **`Announcement`:** `id`, `organizationId`, `groupId?`, `authorId`, `title`, `body`, `publishedAt`.
- **`Invite`:** `id`, `organizationId`, `code` (unique), `role`, `expiresAt?`, `maxUses?`, `uses`, `createdById?`.

---

## 5. Core User Journeys (Use Cases)

### UC-1: New Church Onboarding *(Implemented)*
1. A Pastor registers a `User` account and creates a new `Organization` (providing church name and unique `slug`).
2. The system automatically assigns the creator as `OrganizationMember` with role `PASTOR`.
3. The Pastor creates initial ministries (e.g., *Youth Ministry*, *Choir*) and generates an invite link or QR code.

### UC-2: Congregation Member Joins a Church *(Implemented — invite code/link; QR rendering planned)*
1. A member opens the invite link (`/register?invite=CODE`) or enters the invite code in the mobile app or web browser.
2. They register/sign in and are linked to the `Organization` as `MEMBER`.

### UC-3: Requesting & Approving Group Membership *(Implemented — notifications planned for Phase 5)*
1. **Request [Implemented]:** A member browses groups on Web (`/groups` or `/`) or Mobile and taps **Request to Join**.
2. The backend validates tenant membership, prevents duplicates (`409`), and creates a `GroupMember` with `status: "PENDING"`.
3. **Approval [Implemented]:** A `LEADER` of that group (or `PASTOR`) opens the Pending Requests queue on the dashboard and clicks **Approve** or **Reject**.
4. The member's status updates to `APPROVED` (or `REJECTED`); a rejected member may re-apply (status returns to `PENDING`). Push notification of the decision is planned for Phase 5.

### UC-4: Event Check-In *(Implemented — QR scanning planned)*
1. Operations/Leaders create an upcoming event (e.g., *Sunday Liturgy* or *Youth Meeting*).
2. At the event, attendees self check-in from the mobile app (or check in their whole household), or a Leader marks attendance on the roster.

### UC-5: Multi-Organization Switching *(Implemented)*
1. A user belonging to two organizations (e.g., a local church and a diocese-wide ministry) selects their active tenant from a workspace switcher.
2. All dashboard views, groups, and notifications immediately scope to the chosen organization.

---

## 6. Functional Requirements

Status legend: **[Implemented]** = built in current codebase | **[Planned]** = upcoming requirement.

### 6.1 Multi-Tenancy & Onboarding
- **FR-1.1 [Implemented]:** Middleware (`loadOrganization`) resolves `:slug` to `req.organization` and returns `404` if not found.
- **FR-1.2 [Implemented]:** `POST /api/organizations`, `GET /api/orgs/:slug`, and `PATCH /api/orgs/:slug` for creating, viewing, and updating tenant details.
- **FR-1.3 [Implemented]:** Shareable invite codes/links allowing users to join a specific organization.

### 6.2 Users, Members & Households
- **FR-2.1 [Implemented]:** `GET /api/orgs/:slug/users` lists all members in an organization with their organization role and `joinedAt`, sorted by `lastName`, `firstName`, excluding `password`.
- **FR-2.2 [Implemented]:** Web Dashboard provides real-time search (name/email) and role filter pills (`ALL`, `PASTOR`, `LEADER`, `MEMBER`).
- **FR-2.3 [Implemented]:** Role management endpoint allowing `PASTOR` to promote/change a member's organization role.
- **FR-2.4 [Implemented]:** Household grouping so families can be viewed and checked in together.

### 6.3 Groups & Ministries
- **FR-3.1 [Implemented]:** `GET /api/orgs/:slug/groups` returns all groups in the organization with `approvedCount` and `pendingCount`.
- **FR-3.2 [Implemented]:** Web (`/`, `/groups`) and Mobile (`mobile/src/app/index.tsx`) display group cards with descriptions and member counts.
- **FR-3.3 [Implemented]:** Full group CRUD (`POST`, `PATCH`, `DELETE /api/orgs/:slug/groups`) and leader assignment.
- **FR-3.4 [Implemented]:** Endpoints to fetch a group's member list (`GET /api/orgs/:slug/groups/:groupId/members`) and a user's current group memberships (`GET /api/orgs/:slug/users/:userId/groups`) so UI buttons reflect persisted membership state on initial load.

### 6.4 Group Join & Approval Workflow
- **FR-4.1 [Implemented]:** `POST /api/orgs/:slug/groups/:groupId/join` creates a `GroupMember` (`role: "MEMBER"`, `status: "PENDING"`) for the authenticated user, enforcing tenant boundaries (`404`/`403`) and duplicate protection (`409`).
- **FR-4.2 [Implemented]:** Web and Mobile UI handle submitting requests, displaying `Pending Approval`, and surfacing duplicate/error feedback.
- **FR-4.3 [Implemented]:** Approval/rejection endpoint (`PATCH /api/orgs/:slug/groups/:groupId/members/:memberId`) with re-application policy for rejected requests.

### 6.5 Authentication & Authorization
- **FR-5.1 [Implemented]:** `POST /api/auth/register` and `POST /api/auth/login` using bcrypt password hashing (minimum 8 characters).
- **FR-5.2 [Implemented]:** JWT or HTTP-only session cookie authentication; protected routes derive `userId` from the verified token rather than trusting request body input.
- **FR-5.3 [Implemented]:** RBAC middleware enforcing the Permission Matrix in Section 3.

### 6.6 Events, Attendance & Announcements
- **FR-6.1 [Implemented]:** Event CRUD (`GET/POST/PATCH/DELETE /api/orgs/:slug/events`) with `?upcoming=true` filtering and optional group association.
- **FR-6.2 [Implemented]:** Attendance check-in endpoint and summary metrics on the dashboard.
- **FR-6.3 [Implemented / Planned]:** Organization-wide and group-scoped announcements are implemented; Expo push notifications are planned for Phase 5.

---

## 7. API Specification

Base URL (local development): `http://localhost:5000`

All endpoints from Phases 1–4 are implemented and documented with request/response shapes and RBAC rules in [`docs/API.md`](./docs/API.md). Key route groups:

| Scope | Endpoints |
| :--- | :--- |
| **Health & Auth** | `GET /`, `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` |
| **Onboarding & Invites** | `POST /api/organizations`, `GET /api/invites/:code`, `POST /api/invites/:code/accept` |
| **Organization & Members** | `GET/PATCH /api/orgs/:slug`, `GET /stats`, `GET /users`, `PATCH /members/:userId/role`, `DELETE /members/:userId`, `GET /users/:userId/groups`, `GET /join-requests`, `GET/POST/DELETE /invites` |
| **Groups & Approvals** | `GET/POST /groups`, `PATCH/DELETE /groups/:groupId`, `GET /groups/:groupId/members`, `POST /groups/:groupId/join`, `PATCH/DELETE /groups/:groupId/members/:memberId` |
| **Events & Check-In** | `GET/POST /events`, `GET/PATCH/DELETE /events/:eventId`, `POST /events/:eventId/checkin`, `DELETE /events/:eventId/checkin/:userId`, `GET /events/:eventId/attendance` |
| **Announcements** | `GET/POST /announcements`, `DELETE /announcements/:announcementId` |
| **Households** | `GET/POST /households`, `PATCH/DELETE /households/:householdId`, `POST/PATCH/DELETE /households/:householdId/members` |

---

## 8. Non-Functional Requirements

| Category | Requirement |
| :--- | :--- |
| **Tenant Isolation** | 100% of organization-scoped database queries must filter by `organizationId`. Cross-tenant IDs must return `403` or `404` without leaking data. |
| **Security** | Passwords must be hashed with bcrypt/Argon2 and excluded from all API responses. Secrets stay in `.env` (git-ignored). Input payloads must be validated before database writes. |
| **Performance** | Standard list API endpoints (`users`, `groups`, `events`) should respond in `< 300ms` under normal load with indexed `organizationId` lookups. |
| **Usability** | Web UI must be responsive across mobile, tablet, and desktop. Every async fetch must provide loading skeletons, empty states, and retryable error banners. |
| **Reliability** | All schema changes must be managed via Prisma migrations. Express global error handler must return structured JSON `500` responses without crashing the server. |
| **Compatibility** | Web: Chrome, Edge, Safari, Firefox (latest 2 versions). Mobile: iOS and Android via Expo SDK 58. |

---

## 9. Phased Implementation Roadmap

1. **Phase 1 — Database & Connectivity *(Completed)*:**
   - Supabase PostgreSQL connected, migrations applied, and multi-tenant demo data seeded (`st-mark` and `diocese-youth`).
   - Replaced hardcoded `TEST_USER_ID` in `mobile/` with real authentication and quick-pick demo sign-in.
2. **Phase 2 — Complete Group Workflows *(Completed)*:**
   - Added group CRUD, group member listing, user-membership lookup, re-application after rejection, and Leader/Pastor approve/reject workflows in Web and Mobile.
3. **Phase 3 — Authentication & RBAC *(Completed)*:**
   - Implemented registration, login, bcrypt password hashing, JWT bearer auth, RBAC middleware, and login/onboarding/workspace-switching flows across Web and Mobile.
4. **Phase 4 — Church Operations *(Completed)*:**
   - Added `Event`, `Attendance`, `Household`, `Announcement`, and `Invite` models, endpoints, and full UI screens across Web and Mobile, plus Figma-synced design tokens.
5. **Phase 5 — Production Readiness *(Next)*:**
   - Automated UI tests (backend smoke test `npm run test:api` already covers 121 API checks), QR code generation/scanning, Expo push notifications, deployment (Vercel for Web, managed Node host for API, EAS for Mobile), and monitoring.
