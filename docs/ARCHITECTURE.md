# Engineering handoff

## How a request reaches a permission check

The browser uses relative API URLs on the same origin. In development Vite proxies `/api` to Express. In the built app Express serves the static bundle and the API. `server/index.js` registers API routes ahead of the HTML fallback so a mistyped API path still returns JSON.

1. `client/src/ui.jsx` adds the in-memory access token and `X-Nexus` header. An expired token triggers a refresh and at most one retry for eligible requests. The app synchronizes profile changes across tabs with BroadcastChannel when available.
2. The API checks the origin of modifying requests, applies rate limits and validates the body with strict Zod schemas. Uploads have a separate multipart limit. `server/core.js` starts a database transaction and authenticates protected routes against the active session.
3. The session must reference the active profile and current generation. `account` routes support onboarding. `member` routes require a general profile or approved specialist. `general`, `mentor`, `investor` and `admin` scopes add the specific role check.
4. Route code checks ownership, audience, current team membership, active connection, review status and file grants where applicable. SQL uses bound values. `server/access.js` concentrates reusable checks. Review both list queries and detail queries when adding a feature.
5. The transaction commits before the API sends the result. Uploaded files are separate from PostgreSQL. A failed database commit can leave an unreferenced encrypted file. Reconcile storage under a retention policy before public use.

## Main relationships

```mermaid
erDiagram
    ACCOUNTS ||--|{ PROFILES : has
    PROFILES ||--o{ SESSIONS : activates
    ACCOUNTS ||--o{ EMAIL_TOKENS : verifies
    PROFILES ||--o{ STARTUPS : owns
    PROFILES ||--o| STARTUP_DRAFTS : saves
    PROFILES ||--o{ MEMBERSHIPS : joins
    STARTUPS ||--o{ MEMBERSHIPS : includes
    STARTUPS ||--o{ OPENINGS : lists
    STARTUPS ||--o{ WORK : tracks
    STARTUPS ||--o{ JOURNEY : records
    STARTUPS ||--o{ CONNECTIONS : concerns
    OPENINGS o|--o{ CONNECTIONS : references
    PROFILES ||--o{ CONNECTIONS : sends
    PROFILES ||--o{ CONNECTIONS : receives
```

```mermaid
erDiagram
    CONNECTIONS ||--o{ MESSAGES : permits
    CONNECTIONS ||--o{ MEETINGS : schedules
    CONNECTIONS ||--o| REVIEWS : receives
    CONNECTIONS ||--o| DEALS : reports
    STARTUPS ||--o{ DOCUMENTS : owns
    DOCUMENTS ||--o{ GRANTS : shares
    CONNECTIONS ||--o{ GRANTS : limits
    PROFILES ||--o{ GRANTS : receives
```

```mermaid
erDiagram
    PROFILES ||--o{ POSTS : publishes
    POSTS ||--o{ REACTIONS : receives
    POSTS ||--o{ COMMENTS : receives
    POSTS o|--o{ REPORTS : flags
    PROFILES ||--o{ FOLLOWS : follows
    PROFILES ||--o{ PROFILE_FEATURES : highlights
    STARTUPS ||--o{ PROFILE_FEATURES : appears_in
    PROFILES ||--o{ BOOKMARKS : saves
    PROFILES ||--o{ VISITS : views
    PROFILES ||--o{ TODOS : plans
    PROFILES ||--o{ NOTIFICATIONS : receives
    PROFILES o|--o{ AUDIT : acts
```

The SQL migrations are authoritative for all 30 application tables, constraints, indexes and views. The runner has an additional `migrations` table. `active_profiles` excludes suspended accounts in internal queries. `directory` restricts who can appear as a member. `progress` groups active and completed milestones per startup. Profile skills and interests are PostgreSQL arrays. Certificates and achievements are validated JSON arrays. Reactions, memberships, reviews and visits have database uniqueness rules. The app computes view counts over Nepal dates. Meetings use `timestamptz`.

## Profile information and permissions

Migration 004 adds an empty JSON object to each profile and a separate table of featured listings. PATCH /me validates an optional details object against the signed-in role. Omitting it preserves earlier details, including when a user updates a credential. GET /people/:id returns the allowed profile fields and member-visible follower counts. Role-specific details are independent of the email address, verification evidence, account plan and avatar storage key.

Profile post queries apply author and section filters before pagination. The existing post audience rules govern Ideas and Photos. Approved mentors and investors can explicitly select a maximum of three listings using POST /me/featured. GET /startups with featuredBy checks both the selecting profile’s current public audience rights and the viewer’s access. Saved items and connections never populate this list. Private listings and archived listings cannot be featured.

## Workspaces, drafts and charts

Migration 005 extends the allowed work types to include resources and indexes tasks by assignee and due date. `GET /my-work` checks the current profile's ownership and active team memberships. Workspace and schedule use the same task records. Removing a teammate ends their access.

`GET /my-draft`, `POST /my-draft` and `DELETE /my-draft` operate on a general profile's single unpublished draft. The database supplies a fresh version on each save. Stale writes, deletes or publication attempts return HTTP 409. Publishing and clearing a versioned draft run in the same transaction. Drafts never appear in the directory.

`GET /views/summary` returns day and role totals and distinct visitor counts for each available target. The UI filters the last 7 or 30 Nepal days. It receives no visitor names or IDs. The staff chart counts verified member accounts by their earliest role, so adding a second profile does not add another account.

## Where to change things

| Feature | React | Server |
| --- | --- | --- |
| Navigation, session and account switcher | `main.jsx`, `ui.jsx`, `parts.jsx` | `auth.js`, `core.js` |
| Homepage and login | `entry.jsx` | `auth.js`, `startups.js` |
| Role profiles | `profile.jsx`, `profile-editor.jsx`, `profile.css` | `network.js`, `profile-details.js`, `startups.js` |
| Social posts, views and saves | `social.jsx`, `management.jsx`, `dashboards.jsx`, `ViewChart.jsx` | `network.js`, `storage.js` |
| Startup, member discovery and recruitment | `startups.jsx`, `editor.jsx` | `startups.js`, `teams.js`, `access.js` |
| Work and progress | `workspace.jsx`, `tasks.jsx` | `workspace.js`, `database/migrations/005_workspace_resources.sql` |
| Requests, chat, meetings, calendar and reporting | `connect.jsx` | `teams.js`, `network.js` |
| Approval and moderation | `management.jsx` | `admin.js` |
| Styles and brand | `design.css`, `style.css`, `client/public/img` | Static client build |

## API usage

Run `npm run openapi` after changing routes. `docs/openapi.json` describes the registered paths, access scopes, path parameters and request bodies. Response schemas are high-level. `tests/product.test.js` contains executable examples of each main workflow. The `/docs/` viewer is a browsing aid. Mutations from a generic API explorer must also meet the origin and header rules.

- Base `/api/v1`. Public `GET /showcase` is safe for anonymous discovery. `GET /health` and `GET /ready` are outside the API prefix.
- Mutations require `Origin` exactly equal to `APP_ORIGIN` and `X-Nexus: 1`. Browser code provides the former. JSON requests use `Content-Type: application/json`. FormData sets the multipart boundary automatically. File field name is `file`.
- Login accepts `email`, `password` and `role` (`general`, `mentor`, `investor`, `admin`). Use `Authorization: Bearer <access-token>` for authorized requests. Refresh uses the restricted HTTP-only cookie. Do not write access or refresh tokens to localStorage or logs.
- The standard success envelope is `{"data": ...}`. Image endpoints send WebP bytes. Application errors have `{"error":{"message":"...","requestId":"..."}}` and can include a numeric code. Rate-limit or reverse-proxy errors can have a different response. Handle HTTP 400, 401, 403, 404, 409, 413 and 429.
- For `GET /people`, supported query parameters include `role`, `q` and `interest`. For `GET /startups`, use `mine=yes`, `owner`, `q` and `category`. For `GET /openings`, approved specialists have read access limited to visible ventures. The create and edit endpoints require a general user who owns the venture. For this list use `q`, `interest=mine` or an industry, `kind`, `pay` and `one`. For `GET /posts`, use `author`, `post` or `following=yes`.
- Lists using `pagination` take `limit` (default 40, maximum 100) and `offset`. A message page takes `before=<message ID>` and returns up to 100 messages newest first. Some UI screens currently fetch only the first page. The request switcher loads the latest 100 connections. Add cursor pagination before a large rollout.

## Settings

| Key | How to set it |
| --- | --- |
| `NODE_ENV` | `development` locally. Explicitly set `production` for a public deployment. |
| `HOST`, `PORT` | Defaults to the loopback interface and 4100 for Express. Containers bind all interfaces internally. |
| `APP_ORIGIN` | The one browser origin with no path or trailing slash. Production requires HTTPS. |
| `DATABASE_URL` | PostgreSQL connection string for this environment. For a remote database, verify the server certificate with your provider's CA. |
| `TEST_DATABASE_URL` | Distinct database ending in `_test`. Browser tests require a local host. |
| `POSTGRES_PASSWORD` | Local Compose initialization only. Keep this aligned with local URLs. |
| `JWT_SECRET` | Unique, high-entropy signing key. Generate at least 32 random bytes per environment. |
| `FILE_KEY` | Exactly 32 random bytes encoded as 64 hex characters. Back it up securely. Losing it makes the uploaded files unreadable. |
| `UPLOAD_DIR` | Writable private filesystem directory. The development default is `./storage`. |
| `SMTP_URL`, `MAIL_FROM` | Verified mail transport and sender. Both are required for production. Local fallback is `.local/mail/`. |
| `TRUST_PROXY` | Set to `1` only behind a single trusted hop that overwrites forwarded IPs. Leave at `0` for direct access. |
| `NX_UID`, `NX_GID` | Optional Linux user and group for the local Compose app service. |

## Authentication and storage details

Passwords use bcrypt with cost 12 outside the automated server tests. Registration requires at least 12 characters with a 72-byte maximum. Email confirmation and reset tokens have 30-minute lifetimes. The database stores token digests. Access tokens last 15 minutes. Session refresh secrets rotate within a 14-day session. Replaying a spent refresh token invalidates that session. Switching roles invalidates the previous generation. Signing out everywhere invalidates the account's sessions.

Uploads accept one JPEG, PNG or WebP of at most 5 MiB and 24 megapixels. The server decodes, resizes and encodes a fresh WebP. Images are encrypted at rest with AES-256-GCM using a random nonce and a deployment-specific key. The server can decrypt them. This is server-managed storage. Chat text is ordinary database content. Protect database backups and transport accordingly. Revocation can stop future access but cannot remove a screenshot or a file already copied.
