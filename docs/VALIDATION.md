# Release checks · 0.5.0

Checks were run on Linux using Node 24, npm, native PostgreSQL 17.12, Playwright and headless Chromium. Only fictional records were used. The PostgreSQL process ran outside Docker. Emulated browser widths are different from physical device testing.

## Community, companies and Views

Browser tests exercise the composer shortcuts, feed switcher and Create menu from 320 to 1366 pixels. A general user adds a company with a logo and posts a paid job. A different member opens the listing and applies. The owner reviews the application, starts a conversation, checks the audience and archives the company.

API tests cover paid job terms, ownership checks, startup isolation, staff moderation and the distinction between a company manager and a startup owner. The migration rehearsal checks that an older listing and draft survive migration 008.

## Navigation and notifications

Check alignment at the header breakpoints for all three member roles, including the bell and the general member’s Create action. Browser tests cover the five newest updates, keyboard and pointer dismissal, a short landscape viewport, the empty admin view, links, Nepal date groups, older pages, read actions and persistence after reload. The API tests check account restrictions, more than 60 notifications, invalid parameters and a new arrival during bulk read.

## Profile colors and icons

The browser suite checks primary button colors, hover and focus, profile heading icons, distinct trophy and certificate backgrounds, skill labels on profiles and in the directory, both Follow states and mentor stars. The three roles and visitor view are checked at 14 widths from 320 to 1440 pixels. A 65-character skill tests wrapping on a narrow screen.

## Startup and moderation release

Run **npm run check**, **npm run openapi** and **npm run test:ui** to repeat the build, tests and schema export. Check the exported schema against the committed version.

- The migration rehearsal carries a private startup and a saved draft through migrations 007 and 008. The checks compare the old text, empty logo and new visibility state.
- Logo tests cover saving a draft, publishing, homepage permission, image replacement and removal. Access checks protect the private problem and solution.
- Browser checks cover the startup editor, public listing, request tabs and decisions, a mentor's directory score and the staff removal and restore flow. The new cases also check narrow screens.
- Staff tests cover who can act, the reason for the action, visibility after removal, restoring to archive, revoking sessions and reinstating a member.

## Account and community coverage

- The migration rehearsal starts with a three-role account after migration 005. It checks that the original contact, activity and first session survive, other sessions are revoked and the database refuses an extra profile. Owner-only activation requires an unused confirmed contact.
- Phone checks cover Nepal formats, duplicate registration across roles, wrong and reused codes, attempt limits, expiry and password recovery. Local files simulate delivery. No real SMS or government ID was used.
- Inbox checks cover consent, unrelated accounts, startup membership boundaries, 29 threads, two result pages, 107 messages, read markers and search. Browser checks cover mobile sign-up, a startup update, follower lists, cross-account messaging, mentor feedback and private staff review.
- The identity lifecycle uses synthetic images. Checks include incomplete submissions, restricted reads, withdrawal, decision and expiry.

## Earlier release checks

### Local database recovery

Reproduced a failed password login against an isolated PostgreSQL 17.12 instance on Linux. Tested starting with a new database, detecting older data before generating secrets, restoring an existing environment file, preventing migrations when login fails, and an explicit password change with a second successful login. Checked that a repeated run leaves the password alone and that the previous account record, upload file and migration history remain. Docker Compose and the psql interaction were simulated. The PostgreSQL password change, TCP authentication and migrations used a real server. Windows and Docker Desktop still need an end-to-end run.

### Navigation, dashboards and workspace in 0.2.2

The production build, 18 database and API tests and 14 Chromium scenarios passed. The test suites use isolated schemas. The local Windows Docker launcher was not exercised.

- Checked top navigation, left personal panels and the mobile menu for general, mentor and investor profiles. Only a general profile may create a startup.
- Checked that assigned task changes persist in both schedule and workspace, private resources stay with the team, and former members lose access.
- Checked that switching between 7 and 30 days updates the reports, own-account traffic stays out of totals, and adding a specialist profile does not increase the admin account count.
- Saved and resumed a private draft, published a startup and posted an equity role. Tested stale saves, deletes and publication conflicts.
- Compared the main screens with the saved prototype in Chromium. Simulated widths ranged from 320 to 1440 pixels.

The updater was tested on extracted copies of 0.2.0 and 0.2.1. It stopped without writing when the navigation file was edited. It preserved custom homepage files, uploads and local settings, backed up replaced files, accepted Windows line endings and did no further work on a second run. In separate PostgreSQL upgrade checks, existing account and startup records, task assignments, milestone progress and previously saved profile details survived the new migrations.

## Profile release history from 0.2.1

The profile update includes 14 database and API tests and 12 Chromium scenarios. Coverage includes all three role editors, mobile layouts between 320 and 1440 pixels wide, previewing and replacing photos, independent details across role switches, founder visibility, opt-in startup features, and filtering ideas and photos before pagination. A pending mentor can still upload a photo, complete a profile and submit review evidence. The browser test server uses test mode in an isolated schema. Live rate limits and password hashing costs remain unchanged outside test mode.

## Account release history from 0.2.0

- PostgreSQL migrations and sign-up were tested with no pre-existing accounts. The app has no sample account bootstrap command. Automated browser fixtures are guarded by a temporary schema name, a local database ending in `_test` and per-run credentials. Those fixtures are excluded from the Docker runtime.
- All 11 database and API tests and all 7 Chromium tests passed. Coverage includes an empty first run, no public administrator signup, normalized email, duplicate registration, login blocked before verification, token replacement, real account preservation during an upgrade and protection of unrelated partial data.
- An additional clean-database rehearsal verified the empty homepage, registration, file-based verification, a fresh sign-in, refresh persistence, an empty feed and interactive staff provisioning through the Vite development server and CLI.
- A local SMTP receiver accepted a verification message addressed to a reserved test domain. The verification link enabled login to a pending mentor profile. No outside mailbox was contacted. External delivery still requires provider configuration.
- The production browser build and OpenAPI export completed.

## What the automated tests exercise

1. Registration with a single role, normalized email and phone ownership, recovery, origin checks and refresh replay.
2. Private startup access, proof of progress, one completed milestone out of four, team recruitment, mentor proposal and assignment, meeting confirmation, messaging, investor access, expired authority after revocation, matching NPR reports, staff review and mentor rating.
3. Parallel startup quota enforcement, hidden listings, likes, comments, author deletion and free plan defaults.
4. Profile editing and credentials, photo permissions, photo removal and view deduplication.
5. Invitations tied to a specific opening, acceptance, teammate removal and startup archiving.
6. Password reset, single-use links and session invalidation.
7. Homepage, feed, prominent profile sections, certificate detail, interest filters after reload, sidebar and workspace, with profile width checks at 360, 768, 1024 and 1440 pixels. Mobile page checks cover dashboard, profiles, views, discovery, workspace, messages, requests, calendar and saved items.
8. Mentor and investor Community landing pages and the staff-only console.
9. A new founder verifies a local email, creates a private venture and publishes an equity role. A second user applies, is accepted and gains access to the solution and workspace.
10. A member saves matching interests and skills, finds a matching opportunity and publishes an idea with an image that persists after refresh.
11. All three eligible member roles have Community and the four discovery links across the top. Personal tools appear on the left and open in a drawer on mobile.
12. A separate API check verifies audience filters and permission enforcement. Mentor and investor profiles cannot create startups, post or edit openings, or apply for roles.

The four additional account checks cover the empty installation, registration and reissue, a recognized upgrade cohort, and a partial cohort.

The browser test server creates an isolated schema on the test database. It cleans up on a normal shutdown. If interrupted forcefully, a temporary `browser_` schema can remain. Confirm ownership and that no test is still running before any cleanup.

## Checks still required

- Local Linux tests used a native PostgreSQL instance. Check the Windows launcher, Docker networking and local upgrade path on the target machine. With Docker installed, start from a new extraction and follow the local or container path in README. Check `docker compose --profile full config --quiet` and `docker compose --profile full up --build -d --wait`.
- Check the latest GitHub Actions run for the target commit. It also validates the Compose configuration and builds the Docker image.
- The test did not perform a public deployment, send production mail, configure DNS or TLS, run external video calls, restore a production backup, collect payments, perform load testing or complete an independent security or accessibility assessment.
- Check physical phones, screen readers, Safari and Firefox, uploads on a slow connection, network loss and cross-tab switching. Before public access complete the tasks in `OPERATIONS.md`.

## Current operational boundaries

The application uses a single Express instance with in-process rate limits and a private filesystem. Messages use polling. Some lists are bounded to the latest records. For example, the UI loads 100 connections and up to 100 messages in a conversation. The notification history is paginated. Admin lists show up to 250 member profiles, 100 reports, 100 funding records and 50 activity rows. These counts are suitable for a small pilot. Paginate and reconcile before higher-volume use.

The schema retains history. Deleting a post or replacing a photo can leave an encrypted blob without a live reference. Before opening the service to real data, define retention, build a reviewed cleanup job and test it against backups. A full account deletion workflow is still needed. Do not use this build to collect government ID, bank records or binding investment documents.
