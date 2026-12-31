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
    ACCOUNTS ||--|| PROFILES : has
    ACCOUNTS ||--o{ CONTACT_CODES : confirms
    PROFILES ||--o{ IDENTITY_FILES : submits
    PROFILES ||--o{ PEER_REVIEWS : rates
    PROFILES ||--o{ DIRECT_CHATS : initiates
    PROFILES ||--o{ DIRECT_CHATS : receives
    DIRECT_CHATS ||--o{ DIRECT_MESSAGES : contains
    PROFILES ||--o{ SESSIONS : activates
    ACCOUNTS ||--o{ EMAIL_TOKENS : verifies
    PROFILES ||--o{ STARTUPS : owns
    PROFILES ||--o| STARTUP_DRAFTS : saves
    PROFILES ||--o{ MEMBERSHIPS : joins
    STARTUPS ||--o{ MEMBERSHIPS : includes
    STARTUPS ||--o| STARTUP_LOGOS : displays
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

The SQL migrations are authoritative for all 36 application tables, constraints, indexes and views. The runner has an additional `migrations` table. `active_profiles` excludes suspended accounts in internal queries. `directory` restricts who can appear as a member. `progress` groups active and completed milestones per startup. Profile skills and interests are PostgreSQL arrays. Certificates and achievements are validated JSON arrays. Reactions, memberships, reviews and visits have database uniqueness rules. The app computes view counts over Nepal dates. Meetings use `timestamptz`.

## One account per contact

Migration 006 normalizes login uniqueness and enforces one profile per account. Email is trimmed and lowercased. Nepal mobile numbers normalize to `+977` and ten digits. Other numbers require an international prefix. The system does not infer whether someone registering with two distinct contacts is the same person.

Each legacy extra profile moves to a suspended record linked to the original account. Only the original owner can activate it with a fresh contact, a valid code and a new password through `POST /me/recover-profile`. Existing relationships keep the same profile ID. Extra sessions are revoked in the migration transaction. Existing text-only requests require resubmission.

Confirmation and recovery codes have a ten-minute lifetime, one-minute resend interval and maximum of five attempts. The database stores a keyed digest, scoped to the account, destination and purpose. Returning an invalid-code result after the transaction preserves the attempt counter.

## Profile information and permissions

Migration 004 adds an empty JSON object to each profile and a separate table of featured listings. PATCH /me validates an optional details object against the signed-in role. Omitting it preserves earlier details, including when a user updates a credential. GET /people/:id returns the allowed profile fields and member-visible follower counts. Role-specific details are independent of the email address, verification evidence, account plan and avatar storage key.

Profile post queries apply author and section filters before pagination. The existing post audience rules govern Ideas and Photos. Approved mentors and investors can explicitly select a maximum of three listings using POST /me/featured. GET /startups with featuredBy checks both the selecting profile’s current public audience rights and the viewer’s access. Saved items and connections never populate this list. Private listings and archived listings cannot be featured.

## Startup branding and moderation

Migration 007 preserves existing listings and drafts. It adds an optional customer problem with the same access checks as the solution. Only authorized users can retrieve the encrypted logo through the applicable draft, listing, homepage or staff endpoint. The server decodes a single JPEG, PNG or WebP file up to 5 MB, re-encodes it as WebP within 640 pixels and stores encrypted bytes in PostgreSQL. Keep the original `FILE_KEY` with the database backup. Logo versions change on replacement.

`POST /my-draft`, `POST /startups` and `PATCH /startups/:id` accept JSON or multipart form data containing one JSON string named `values` and an image named `logo`. Omit both logo changes and `removeLogo` to retain an existing image. Use `removeLogo: true` without a file to clear it. Publishing the saved version transfers the draft image in the same transaction.

`GET /requests` returns tab counts and up to 20 items at an offset. `tab` accepts `review`, `sent`, `active` or `history`. Startup, type and direction links use the same scope for counts and rows. `GET /inbox/unread` also carries the number of incoming startup decisions.

`GET /admin/startups` and `GET /admin/accounts` support pagination, search and status views. Corresponding PATCH operations require an administrator and a reason. A moderation hold sets `removed_at` and archives the startup. Owner access cannot override this hold. Releasing it leaves the venture archived. Only accounts suspended through the staff workflow are eligible for reinstatement. Activity rows record the acting staff member, subject and reason.

## Company hiring

Migration 008 adds the `is_company` flag to `startups`, with `false` as the default for existing and new ventures. A database constraint keeps company pitch, stage, funding and showcase fields inactive. Shared IDs preserve the existing foreign keys for jobs, logos, conversations and visits. Use `listing()` for shared resources and `project()` for startup-only actions. Both apply visibility rules. `project()` also rejects company IDs.

General accounts use `GET /companies`, `POST /companies`, `PATCH /companies/:id` and `POST /companies/:id/archive` for company management. Create and edit use the same optional multipart logo format as startups. Company details and jobs are visible to eligible signed-in members. `POST /companies/:id/jobs` requires the owner and sets employment and paid compensation on the server. `GET /openings` accepts `show=all`, `show=paid` or `show=startup`. Company applications reuse the existing request states. Accepting one opens a conversation and leaves the opening and memberships unchanged.

`GET /admin/startups` supports `view=company` and `view=startup` in addition to status views. Moderating a listing records the staff member and reason. Removing a company closes jobs, ends conversations and cancels meetings. A staff restore leaves the listing archived.

## Workspaces, drafts and charts

Migration 005 extends the allowed work types to include resources and indexes tasks by assignee and due date. `GET /my-work` checks the current profile's ownership and active team memberships. Workspace and schedule use the same task records. Removing a teammate ends their access.

`GET /my-draft`, `POST /my-draft` and `DELETE /my-draft` operate on a general profile's single unpublished draft. The database supplies a fresh version on each save. Stale writes, deletes or publication attempts return HTTP 409. Publishing and clearing a versioned draft run in the same transaction. Drafts never appear in the directory.

`GET /views/summary` returns day and role totals and distinct visitor counts for each available target. The UI filters the last 7 or 30 Nepal days. It receives no visitor names or IDs. Company visits use their own target kind. Audience totals use current active startup ownership, excluding companies and archived records. A change in ownership status can regroup earlier visits. The staff chart counts verified member accounts by their assigned role. Reserved legacy profiles stay outside the totals until recovered.

## Where to change things

| Feature | React | Server |
| --- | --- | --- |
| Navigation, session and profile recovery | `main.jsx`, `ui.jsx`, `parts.jsx`, `useDisclosure.js` | `auth.js`, `core.js` |
| Homepage and login | `entry.jsx` | `auth.js`, `contact.js`, `startups.js` |
| Role profiles | `profile.jsx`, `profile-editor.jsx`, `profile.css` | `network.js`, `profile-details.js`, `startups.js` |
| Notification preview and history | `notifications.jsx`, `notifications.css` | `network.js` |
| Social posts, views and saves | `social.jsx`, `community.css`, `management.jsx`, `dashboards.jsx`, `ViewChart.jsx` | `network.js`, `storage.js` |
| Startup, member discovery and recruitment | `startups.jsx`, `editor.jsx` | `startups.js`, `branding.js`, `teams.js`, `access.js` |
| Company hiring and paid jobs | `companies.jsx`, `companies.css`, `startups.jsx` | `companies.js`, `startups.js`, `teams.js` |
| Work and progress | `workspace.jsx`, `tasks.jsx` | `workspace.js`, `database/migrations/005_workspace_resources.sql` |
| Requests, chat, meetings, calendar and reporting | `requests.jsx`, `connect.jsx` | `inbox.js`, `teams.js`, `network.js` |
| Approval and moderation | `management.jsx`, `records.jsx`, `profile-editor.jsx` | `admin.js`, `moderation.js`, `verification.js` |
| Styles and brand | `NexusGhar-Colors.css`, `style.css`, `design.css`, `members.css`, `refinements.css`, `NexusGhar-Profile-Colors.css`, `client/public/img` | Static client build |

### Notification history

All notification queries use the authenticated profile ID. `GET /notifications/feed` accepts `filter=all|unread`, an optional exclusive `before` ID, and a `limit` from 1 to 30. The preview uses five rows and the full view defaults to 20. The response includes `items`, `more`, a total `unread` count and `latest`, the largest unread ID. The client refreshes on opening the bell and every 30 seconds while visible.

`POST /notifications/:id/read` changes only one notification. The client sends `latest` as `through` to `POST /notifications/read` to keep later arrivals unread. The older list endpoint and unbounded read action remain available to previous clients.

### Theme and icon conventions

`main.jsx` imports the shared palette before the component styles and the profile accents after `refinements.css`. The original layout variables resolve to the shared palette. Charts reference the same role variables on member and staff screens.

Use teal for primary actions and blue for following people. The amber star always accompanies a numeric rating when reviews exist. Keep the text for statuses and the underline for selected profile tabs. The small SVGs next to headings are decorative. The headings still identify each section if a browser hides the icons. Keep self-reported certificates visually distinct from the account verification badge.

## API usage

Run `npm run openapi` after changing routes. `docs/openapi.json` describes the registered paths, access scopes, path parameters and request bodies. Response schemas are high-level. `tests/product.test.js` contains executable examples of each main workflow. The `/docs/` viewer is a browsing aid. Mutations from a generic API explorer must also meet the origin and header rules.

- Base `/api/v1`. Public `GET /showcase` is safe for anonymous discovery. `GET /health` and `GET /ready` are outside the API prefix.
- Mutations require `Origin` exactly equal to `APP_ORIGIN` and `X-Nexus: 1`. Browser code provides the former. JSON requests use `Content-Type: application/json`. FormData sets the multipart boundary automatically. File field name is `file`.
- Login takes `password` and exactly one of `email`, `phone`. The member role is determined by the login. Use `role=admin` for staff. Registration requires a member role. Use the bearer access token for authorized requests. Refresh uses the restricted HTTP-only cookie. Keep tokens out of local storage and logs.
- The standard success envelope is `{"data": ...}`. Image endpoints send WebP bytes. Application errors have `{"error":{"message":"...","requestId":"..."}}` and can include a numeric code. Rate-limit or reverse-proxy errors can have a different response. Handle HTTP 400, 401, 403, 404, 409, 413 and 429.
- For `GET /people`, supported query parameters include `role`, `q` and `interest`. For `GET /startups`, use `mine=yes`, `owner`, `q` and `category`. For `GET /openings`, approved specialists have read access limited to visible ventures. The create and edit endpoints require a general user who owns the venture. For this list use `q`, `interest=mine` or an industry, `kind`, `pay` and `one`. For `GET /posts`, use `author`, `post` or `following=yes`.
- Lists using `pagination` take `limit` (default 40, maximum 100) and `offset`. A message page takes `before=<message ID>` and returns up to 100 messages newest first. Some UI screens currently fetch only the first page. The request switcher loads the latest 100 connections. Add cursor pagination before a large rollout.

- `GET /inbox` accepts `filter=all|unread|requests|projects`, `q`, `role` and `offset`. Personal threads use `p` plus the other profile ID in the UI and `/direct/:id` endpoints in the API. Accepted project threads use numeric connection IDs and still enforce project permissions. Marking through a message ID avoids clearing newer messages.
- `POST /me/verification` takes multipart `portrait` plus one or more of `citizenship`, `passport`, `license`. Optional `evidence` contains professional context. `DELETE /me/verification` withdraws a pending request. Only staff can open pending images. Each view is audited.
- `GET /people/:id/network?list=followers` or `list=following` paginates visible member profiles. `PUT /people/:id/rating` takes an integer `stars` between 1 and 5 and optional `note`. The feedback view prefers a completed mentoring review from the same author.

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
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` | Server-only SMS account, authentication token and sending number. Without them, phone codes go to the local outbox in development. Production fails closed. |
| `TRUST_PROXY` | Set to `1` only behind a single trusted hop that overwrites forwarded IPs. Leave at `0` for direct access. |
| `NX_UID`, `NX_GID` | Optional Linux user and group for the local Compose app service. |

## Authentication and storage details

Passwords use bcrypt with cost 12 outside the automated server tests. Registration requires at least 12 characters with a 72-byte maximum. Email confirmation and reset tokens have 30-minute lifetimes. The database stores token digests. Access tokens last 15 minutes. Session refresh secrets rotate within a 14-day session. Replaying a spent refresh token invalidates that session. Signing out everywhere invalidates the account's sessions.

Standard uploads accept one image. Verification accepts up to four images. Each must be a JPEG, PNG or WebP of at most 5 MiB and 24 megapixels. Encrypted verification images use temporary database rows. Other encrypted images use private file storage. The server decodes, resizes and encodes a fresh WebP. Images are encrypted at rest with AES-256-GCM using a random nonce and a deployment-specific key. The server can decrypt them. This is server-managed storage. Chat text is ordinary database content. Protect database backups and transport accordingly. Revocation can stop future access but cannot remove a screenshot or a file already copied.
