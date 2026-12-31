# NexusGhar Nepal · 0.5.0

A full-stack pilot for Nepal's startup community. A general member can found a venture, join another team, work with a mentor or investor, or hire for an established company. Connections, permissions, milestones and messages are persisted in PostgreSQL.

Start with **[NexusGhar_Start_Here.md](NexusGhar_Start_Here.md)**. If you already have Node 24, npm and Docker Compose v2, open this folder in a terminal and run `npm run local`. The local app runs at [http://localhost:5173](http://localhost:5173). This project is separate from the original hosted prototype.

## Colors and profile icons

The [website palette](docs/design/NexusGhar-Color-Guide.pdf) and [profile comparison](docs/design/NexusGhar-Profile-Guide.pdf) show the light theme included in this version. The app loads both stylesheets automatically. The guides use fictional examples.

The shared colors live in [NexusGhar-Colors.css](client/src/NexusGhar-Colors.css). The [profile stylesheet](client/src/NexusGhar-Profile-Colors.css) adds role icons, violet skill labels, gold trophies and blue certificate ribbons. Skills look the same in the member directory and on profiles.

## Accounts, navigation and dashboards

General users and approved specialists land on Community. Discover startups, opportunities, mentors and investors from the top bar. Use the left panel for your dashboard, views, conversations and schedule. General users can save a private startup draft, review assignments across teams and open each team's workspace. The staff overview plots account growth and the distribution of member roles. The app starts with empty charts and fills them from real activity.

Community opens with the post box. Use **Photo**, **Idea**, **Question** or **Post** to begin. Switch between **Latest** and **Following** to choose which updates to read.

Open the bell to preview the five most recent notifications. Choose **View more notifications** for the full history, including an unread view. Opening the preview leaves all read states unchanged.

Open **My account → My profile** to change a portrait, professional details, work or session preferences and optional links. The top navigation inside a profile opens Overview, Ideas, Posts, Startups and Photos. Verification evidence stays private. The member profile does not publish an email address or a history of private connections.

Back up your database, `.env` and `storage` before upgrading. The launcher applies migrations through 008. Existing ventures remain startups. For an existing multi-profile account the earliest profile keeps its contact. Other profiles can be recovered with new contacts from **My account**. See the [start guide](NexusGhar_Start_Here.md) before upgrading.

## Startups and companies

General members use the **Create** menu in the top bar. Choose **Create startup** for a venture with a team workspace, mentoring or fundraising. Choose **Add company** for an established employer. Enter a company name, industry, city and brief description. A logo is optional. Select **Post a job** to list paid work in **Opportunities**. A company needs no pitch or separate login.

Use **My companies** to review applications. **Start conversation** opens a chat. The employer can interview several candidates and close the listing when hiring is complete. Startup team applications still add the accepted member to the workspace.

In **Views**, select your profile, a startup or a company. Click any audience label for a definition. Startup owners have an active startup. A person who manages only a company is counted under General members. Mentors and investors have their own totals.

## Startup pages and requests

Add a logo in **Create → Create startup → Basics**. Open a listing to see the summary, optional customer problem, solution and open roles. Founders choose who can see confidential details. The Mentors directory shows each mentor's rating and review count. A member's verification badge applies to that person alone.

The request inbox separates **Needs a reply**, **Sent**, **Active** and **History**. Personal introductions remain in **Messages**. Staff can review accounts in the Admin console and both kinds of listing under **Business listings**. Deleting a listing hides it and revokes access. Only staff can return it to the owner's archive.

## First account

Start at **Sign up**. Choose one role and verify one email or mobile number. **Sign in** opens the matching profile. Development uses `.local/mail` for any channel without a configured sender. Set `SMTP_URL` and `MAIL_FROM` for mail, and `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_FROM` for SMS. Production never writes codes to disk. Provision an administrator with a separate unused email using `npm run admin`.

Each personal profile links to Messages and both follower lists. Members can send private message requests, rate mentors and search conversations by participant, role or venture. Founders can tag their own public startup in a Community post. Verification requires a separate passport-size portrait and one or more identity images. Use fictional images during testing. See [operations](docs/OPERATIONS.md) before handling actual identity documents.

Upgrading from the first ZIP? Follow the version steps in the start guide, then run `npm run local`. Keep the old `.env` and storage. Migration 003 recognizes the complete, same-transaction cohort of six original test logins and suspends them, revokes their sessions and archives their startups. Previously entered work under those logins is retained in the database but no longer visible in the app. Separately registered accounts are preserved. Partial or manually modified groups that fail the signature check are left alone. The old demo password setting, if present, has no effect. Back up the database before a migration.

## What's in the folder

| Path | Purpose |
| --- | --- |
| `client/src` | React 19, React Router, React Hook Form, Axios, charts, responsive styles and motion |
| `client/public/img` | NexusGhar artwork, logo, local Inter fonts and license |
| `client/dist` | Browser build for Express. Regenerate with `npm run build`. |
| `server` | Express 5 API, validation, authentication, authorization, file storage and product logic |
| `database` | PostgreSQL migrations and checksum runner |
| `scripts` | Local startup, secrets setup, staff provisioning and OpenAPI export |
| `tests` | Node/Supertest integration suite and Playwright browser suite |
| `infra`, `Dockerfile`, `compose.yaml` | Local PostgreSQL, optional application container and Nginx example |
| `.github/workflows/check.yml` | Optional checks on a GitHub runner after you put the source in a repository |
| [Product and pilot](docs/PRODUCT.md) | Role permissions, flows, feature status and later subscription work |
| [Architecture and data](docs/ARCHITECTURE.md) | ER diagram, request model, settings and server conventions |
| [API description](docs/openapi.json) | OpenAPI 3.1 paths and input definitions generated from the server |
| [Operations](docs/OPERATIONS.md) | Deployment, monitoring, backup, restore and rollback |
| [Validation](docs/VALIDATION.md) | Tests, release checks and outstanding checks |

## Alternative setup paths

Use **one** of the following routes. Run all commands from the folder with `package.json`. Keep `.env` private. Never commit `.local`, `storage`, backups or actual user records.

### Local development with a container database

Use `npm run local` for the guided launcher. It checks for existing local data before creating secrets and tests login before migrations. For error 28P01 see [the recovery steps](NexusGhar_Start_Here.md). The manual commands below skip the launcher checks. Node 24 and npm run on the host. Docker Compose v2 with `--wait` support runs the database.

```sh
npm run setup
docker compose up -d --wait db
npm ci
npm run migrate
npm run dev
```


- The React development server forwards `/api` to Express. Use [http://localhost:5173](http://localhost:5173) for the site. Express serves [interactive API docs](http://127.0.0.1:4100/docs/) in development and [readiness](http://127.0.0.1:4100/ready).
- `npm run setup` has no npm dependencies. It preserves an existing `.env`. The default PostgreSQL port on the host is 5434. Database files survive `docker compose stop db`. Keep the password generated the first time.
- For your first user, register with an unused contact. With delivery off, find an email link in `*-verify.txt` or a six-digit mobile code in `*-verify-code.txt` inside `.local/mail`.

### Local PostgreSQL without Docker

Use an existing PostgreSQL server with a dedicated login that owns two empty databases. From a terminal with PostgreSQL administrative privileges and the PostgreSQL command-line tools, one setup option is

```sh
createuser --pwprompt nexus
createdb --owner=nexus nexusghar
createdb --owner=nexus nexusghar_test
npm run setup
```

Choose a strong role password. In `.env` set `DATABASE_URL` and `TEST_DATABASE_URL` to your login, URL-encoded password, host, port and the corresponding databases. For a system PostgreSQL installation the port is commonly 5432. Both URLs must refer to different databases. Next run `npm ci`, `npm run migrate`, and `npm run dev`. Skip the Docker launcher on this route.

### Containerized local build

Start Docker Desktop, stop any local Vite process on 5173, and run

```sh
npm run setup
docker compose --profile full config --quiet
docker compose --profile full up --build -d --wait
docker compose logs --tail 40 app
```

Open [http://localhost:5173](http://localhost:5173). This configuration runs the compiled interface and API together and uses **development** settings. The app container runs migrations during startup. There is no sample data command. Stop with `docker compose --profile full down`. The named volume persists. Host uploads and the local outbox live in `storage` and `.local`. On Linux, ensure `NX_UID` and `NX_GID` match a non-root account that can write both directories. Rebuild after edits.

### Administrator access

Run `npm run admin` and follow the prompts, or use `npm run admin -- admin@example.org "Administrator Name"` with an address you control on a separate, unregistered account. The terminal prompts for a hidden password with at least 16 characters and at most 72 UTF-8 bytes. In the container route, prefix the command with `docker compose exec app`. For a noninteractive command, inject `ADMIN_PASSWORD` into only that process. Staff accounts are preverified and can only be created by an operator.

## Tests and builds

```sh
npm run build
npm test
npx playwright install chromium
npm run test:ui
npm run openapi
```

Keep the local database running. Tests require a separate `TEST_DATABASE_URL` ending in `_test`. The browser suite starts its own Express instance at 127.0.0.1 port 4198. It uses an isolated schema and its own synthetic data. It needs a fresh `client/dist` after changes. In an environment with an existing compatible Chromium binary, set `TEST_CHROMIUM` to its absolute path. `npm run check` combines the browser build and server tests. It does not run Playwright.

For a local smoke test without Vite, stop `npm run dev`, build, set `APP_ORIGIN=http://localhost:4100` in `.env`, run `npm start` and open that exact URL. Restore `APP_ORIGIN=http://localhost:5173` before using Vite again.

## Common setup issues

| Symptom | What to check |
| --- | --- |
| Docker engine is unavailable | Start Docker Desktop. Confirm `docker compose version` runs, or use the manual PostgreSQL path. |
| PostgreSQL refuses the login | Check the actual port, database and original volume password. Regenerating `.env` does not change a pre-existing database. |
| Missing test database | `infra/init.sql` only runs on first volume creation. In a development cluster run `docker compose exec db createdb -U nexus nexusghar_test` if absent. |
| Sign-in reports an origin error | Browser origin must equal `APP_ORIGIN` exactly, including scheme and port. Use `localhost` consistently. No trailing slash. |
| User sees a review page | Mentors and investors need manual approval. General users can use the community after email verification. |
| Vite cannot bind | Stop the other instance or the Compose app. Keep the URL and server ports consistent. |
| Image unavailable | Check storage permissions, matching `FILE_KEY`, and whether the file grant has expired or been revoked. |
| Installation skipped a native module | Use a clean `npm ci` with optional dependencies enabled on the target machine. Do not copy another system's `node_modules`. |
| Frontend looks stale | Rebuild for Express, or run Vite for live development. Reload after switching tabs or changing a role. |

This release is intended for local evaluation and a controlled pilot after security and operational review. It has no paid transactions or real-time payment confirmation. Review the scope and launch checklist before inviting members.
