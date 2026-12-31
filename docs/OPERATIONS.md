# Operating a NexusGhar pilot

The included Compose file is for local development. Its services bind to loopback, and its app uses development cookies and email fallback. Prepare a separate staging environment before inviting external users.

## Upgrading to 0.5.0

Back up PostgreSQL, the original `.env` including `FILE_KEY`, and private upload storage. Keep the Docker volume. Stop any older app instances, run migration 008 and start the updated server and rebuilt client together. The local launcher applies the migration automatically. No new environment variables are required.

Existing records remain startups. Earlier servers cannot distinguish employer records from ventures. If reverting after company creation, restore a compatible backup or roll forward with corrected code. Check an existing startup and draft, then post and close a test job on staging.

### Upgrading from versions before 0.4.0

Back up the database, encryption key and private upload storage before migration 007. Deploy the server and rebuilt client together. The migration adds logo storage, a customer problem field, request indexes and moderation state. Existing listings have no image or problem until their owners add one. Smoke test a private draft, a public opt-in logo and a private solution with separate accounts. Verify removal and restoration on a test listing in staging. Staff restoration leaves the listing archived and all grants revoked.

## Build and deploy

1. Choose an HTTPS domain, a PostgreSQL server, a persistent private upload directory, an SMTP provider and a process supervisor. Start with one application instance. Choose an owner for backups and abuse reports.
2. Create a dedicated database login and database. Use separate credentials for local testing, staging and production. Restrict the database network to application and maintenance hosts. Aim for a distinct migration login and runtime login with only the table and sequence permissions it needs.
3. Store `NODE_ENV=production`, `HOST`, `PORT`, `APP_ORIGIN`, `DATABASE_URL`, `FILE_KEY`, `JWT_SECRET`, `SMTP_URL`, `MAIL_FROM`, `UPLOAD_DIR` and `TRUST_PROXY` through a secrets manager or a protected environment file outside the repository. Use the exact HTTPS domain as the origin. Generate each key independently. A private terminal can generate a single new key with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Keep local test settings and test records out of this environment.
4. Configure the sender with the mail provider. Verify domain authentication, password reset, bounced mail handling and delivery to at least two external inboxes in staging. The current implementation sends confirmation and reset emails synchronously. A mail outage can interrupt signup.
5. Build from the lockfile and run the test suites in CI against a separate local test database. Keep the tested artifact and its revision. Take a database and storage snapshot before a migration.
6. Run migrations once as a release step. Launch the server using the matching compiled client. Provision the first staff account from a private terminal using a unique email. Put the service behind TLS. Register health checks and complete the smoke test.

For a host installation with Node 24, set up a fresh release directory. Build with development dependencies available. Set the production runtime variables only after the build.

```sh
npm ci --include=dev
npm run build
npm prune --omit=dev
```

With production variables injected by the service manager, run

```sh
npm run migrate
npm run admin -- staff@example.org "Pilot administrator"
npm start
```

Replace the example email with one you control. Run the admin command only when provisioning a new staff login. For a native service behind Nginx, use `HOST=127.0.0.1` and `PORT=4100`. Configure automatic startup and restart with a non-root service account, and grant it write access only to the intended data and log directories. No user uploads should be served directly.

### Container alternative

The Dockerfile builds static assets and installs runtime dependencies in a non-root image. In this example `/etc/nexusghar/runtime.env` is a protected file outside the project, `HOST=0.0.0.0` inside the container, `PORT=4100`, and `UPLOAD_DIR=/app/storage`. Use a database address reachable from the container. Container loopback does not reach a database on the host. The example assumes one app host, a named volume and a trusted external HTTPS proxy.

```sh
docker build -t nexusghar:0.5.0 .
docker run --rm --env-file /etc/nexusghar/runtime.env nexusghar:0.5.0 node database/migrate.js
docker volume create nexusghar-private
docker run -d --name nexusghar-pilot --init --restart unless-stopped \
  --env-file /etc/nexusghar/runtime.env \
  -p 127.0.0.1:4100:4100 \
  -v nexusghar-private:/app/storage nexusghar:0.5.0
docker exec -it nexusghar-pilot npm run admin -- staff@example.org "Pilot administrator"
curl --fail http://127.0.0.1:4100/ready
```

The database migration container needs schema permissions. The running app can have a less privileged database login. Validate the volume's ownership and persistence by doing an upload and restarting the container in staging.

### Network and monitoring

- Adapt `infra/nginx.conf` to your domain and certificate paths. Install it in the host's Nginx configuration, check with `nginx -t`, then reload the proxy. Arrange automatic certificate renewal and a reload hook. Schedule a renewal rehearsal with your chosen certificate provider.
- Keep port 4100 private. Set `TRUST_PROXY=1` only for the single proxy in this example. It overwrites the source IP header. If a separate CDN is introduced, review the trusted proxy chain and rate-limit configuration.
- Production cookies require HTTPS. The 21 MiB proxy limit allows four 5 MiB identity images and multipart overhead. Standard uploads remain limited to one 5 MiB image. Serve the API and interface on the same origin.
- `GET /health` checks the process. `GET /ready` checks that the profile table can be queried. Verify migrations, upload permissions and mail independently. Alert on failed readiness, 5xx and 429 spikes, request latency, email failures, connection pool saturation, disk use and the age of the last restorable backup.
- Correlate failures using `X-Request-Id`. Exclude credentials, tokens, cookies, evidence, message bodies and financial data from logs. Rotate logs and restrict audit access.

## Mobile delivery and private identity review

Set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_FROM` on the API server to enable phone verification and recovery. Use an SMS-capable sender that supports the intended destinations. Test with a number you control and configure destination limits, cost alerts and abuse monitoring. A successful provider response only indicates acceptance for delivery. Never include secrets or codes in logs or browser bundles.

Use fictional images until staff access, consent, incident response, deletion and backup retention have been reviewed. Restrict administrators to trained reviewers. Keep identifying numbers out of review notes and support tickets. Check the portrait and at least one ID before approving. Review logs record the reviewer and image category. Separate evidence of professional qualifications from the identity decision. The application performs manual review only.

Verification images are encrypted with the server file key inside PostgreSQL. The active app removes the images on approval, rejection or withdrawal. Access expires after seven days. The cleanup runs on startup and hourly, so a stopped server delays physical cleanup. Monitor for failed cleanup jobs. Backups can retain images beyond live deletion. Use encrypted, access-controlled backups with limited retention, protect the key separately and run cleanup before serving a restored database.

Before migration 006, back up existing data and stop older application instances. Rehearse the upgrade on a separate restore. Inform holders of additional roles to activate them with fresh contacts. Confirm that pre-upgrade pending requests are resubmitted. Never run the older account-switching server against the upgraded database.

## Backup

Back up PostgreSQL, encrypted uploads, release identifier and the corresponding encryption key version together. Keep the file key separately in a recoverable secret store. Ordinary database backups exclude uploads. The signing key can be replaced during incident response. The file key must match historical uploads.

For a single-host installation, schedule a maintenance window. Pause writers for the snapshot or use coordinated database and volume snapshots. The following shell example requires PostgreSQL client tools matching the server, a preconfigured `PGSERVICE` in a protected service file, an absolute `UPLOAD_DIR` path on the backup host and encrypted storage at `/secure-backups`. For a container use a private volume snapshot or a read-only mount of the named volume. The process running these commands needs read access to the encrypted blobs.

```sh
set -eu
umask 077
export PGSERVICE=nexusghar_backup
stamp=$(date -u +%Y%m%dT%H%M%SZ)
snapshot="/secure-backups/$stamp"
mkdir -p "$snapshot"
pg_dump --format=custom --no-owner --no-acl --file="$snapshot/postgres.dump"
tar -C "$UPLOAD_DIR" -czf "$snapshot/uploads.tgz" .
(cd "$snapshot" && sha256sum postgres.dump uploads.tgz > SHA256SUMS)
pg_restore --list "$snapshot/postgres.dump" > "$snapshot/contents.txt"
```

Resume service after the consistent snapshot has completed. Save an encrypted copy in a separate failure domain. Define retention and deletion windows for application data, uploads, audit logs and backups. Rehearse restore before accepting real personal data. Avoid using the live key or production records in routine developer testing.

## Restore and rollback

Restore into a **new, empty, isolated** database and directory first. Set `PGSERVICE` for that empty target. The restore login must own or be able to create its objects. Provide `snapshot` and `restore_dir` as absolute paths. For a rehearsal disable external email delivery and block all public traffic.

```sh
set -eu
umask 077
export PGSERVICE=nexusghar_restore
(cd "$snapshot" && sha256sum -c SHA256SUMS)
pg_restore --exit-on-error --single-transaction --no-owner --no-acl \
  --dbname="service=$PGSERVICE" "$snapshot/postgres.dump"
mkdir -m 700 "$restore_dir"
tar -C "$restore_dir" -xzf "$snapshot/uploads.tgz"
psql --set ON_ERROR_STOP=1 -c 'SELECT name,applied_at FROM migrations ORDER BY name'
psql --set ON_ERROR_STOP=1 -c 'SELECT count(*) AS startup_count FROM startups'
```

Set `DATABASE_URL` to the restored database, `UPLOAD_DIR` to the restored directory and `FILE_KEY` to the saved key version. Restore ownership for the application account. Invalidate restored sessions and outstanding email tokens before exposing a recovered service. Run the matching application release in isolation. Verify expected counts and test an authorized download plus a denied one. Only redirect traffic after the smoke checks pass.

For an application-only regression, keep the prior tested image or release directory. If its schema remains compatible, restart that version and run smoke checks. If a database change is incompatible, pause writes, preserve the current data and decide between a forward migration or restoring a matched pre-release snapshot. Reconcile writes made after the snapshot before cutover. Never alter an applied migration. Add a new numbered SQL migration.

## Pilot readiness checks

- Load the homepage anonymously and check that a private solution cannot be retrieved by a second member.
- Verify both registration channels, sign-in, resend and password recovery using contacts you control. Check duplicate contacts across roles. Confirm that a disabled SMS sender produces a safe error.
- Use a real administrator account with fictional test images to review a specialist. Check denial, resubmission, approval, expiry, withdrawal and revocation. Confirm images become inaccessible and audit entries remain.
- Accept a team role and confirm membership. Remove the member and retry their old workspace link.
- Create a mentoring connection. Confirm a meeting and check both Nepal-time calendars.
- Check that a prospective investor sees only the intended startup. Share an image, revoke it and request the file again from the investor account.
- Test a phone, a desktop browser, keyboard-only navigation, a slow connection, accessibility tools and load at expected pilot traffic.
- Finish independent security review, staff MFA, user reporting and incident procedures, data handling and deletion policies, terms, local privacy and funding review, and a backup restore exercise. Record who owns each action and whether it passed before public launch.
