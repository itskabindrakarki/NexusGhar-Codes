# NexusGhar Nepal · Start with your own accounts

A new installation of version 0.2.2 starts with **zero users, startups, roles, posts and messages**. The industry list and page illustrations are built in. Everyone signs up with their own email and password. There is no shared password or default administrator.

## Updating an existing installation on Windows

Keep your existing project, private .env file, .local folder, storage folder and PostgreSQL volume together. The original file key unlocks the existing uploads. Take a database backup before migrating any important data. See docs/OPERATIONS.md.

1. Stop the app with **Ctrl+C**. In VS Code open a PowerShell terminal in the existing folder containing package.json. Check the version near the top of that file.
2. If you have version 0.1.0, first use the earlier NexusGhar_Update.mjs updater to reach 0.2.0. On startup, migration 003 disables the original six sample logins when the complete group is recognized. Their listings become hidden and the history stays in the database.
3. For version 0.2.0 or 0.2.1, save the separate NexusGhar_Design.mjs file in Downloads. Run the following command from your existing project folder.

```powershell
node "$env:USERPROFILE\Downloads\NexusGhar_Design.mjs"
```

4. If the helper reports local edits, keep your files and review the named differences. If it succeeds, start Docker Desktop and run the command below.

```powershell
npm.cmd run local
```

The helper checks for conflicting edits before writing. It saves the files it replaces under `.local/before-design-…`. It keeps the existing homepage source, site-wide stylesheet, public images, `.env`, uploads and database. When you start the app, the local launcher applies outstanding migrations through 005, including support for private drafts and workspace resources. For a compiled Express deployment, run `npm run build` before serving it. The full 0.2.2 ZIP already includes the compiled app.

## If this is a new installation

1. Install Node.js 24 with npm and Docker Desktop with Compose v2. Open Docker Desktop.
2. Extract the current full ZIP. Open the **nexusghar** folder containing `package.json` in VS Code.
3. Open **Terminal → New Terminal** and run `npm run local`. On Windows, `npm.cmd run local` works in PowerShell. You can also use `Start-Windows.cmd`.
4. When the terminal shows the site address, keep the terminal open and visit [http://localhost:5173/register](http://localhost:5173/register).

No additional database import or sample loading is needed.

## Database password error 28P01 on Windows

When you extract a ZIP into a new folder, Docker can still have the database from your previous folder. Its health check only checks server readiness. The password for the local database role `nexus` still belongs to the first installation.

1. Keep the Docker volume. Back up the current project and database. If available, restore the last working `.env` in the folder containing `package.json` and keep the matching `storage` folder. Keep the original files in a safe place. Run `npm.cmd run local` again.
2. If the original `.env` is lost and this is your own default development database, the launcher in this ZIP has a one-time recovery option. Open Docker Desktop and run the following in your project folder.

```powershell
npm.cmd run local -- --sync-db-password
```

The launcher checks the login before making a change. If PostgreSQL rejects the password, the launcher asks the database container to set the local role password to the value from this project's `.env` and verifies the new login before migrations. Other copies that connect to this database will need the matching password. Existing member and admin login passwords are separate.

If `.env` is missing, this option creates fresh local secrets. Older encrypted files still need the original `FILE_KEY` and the original uploaded files. Keep any backup you find. Never share `.env` in a chat or commit it to Git.

Use `npm.cmd run local` on later launches. Avoid deleting the database volume or resetting Docker Desktop when troubleshooting a login.

## Create your first member

1. On **Join free**, choose **General user** to create your startup or join other teams. For a professional mentor or investor profile, select that specific role.
2. Enter your name, a real email address and a unique password with at least 12 characters.
3. Click **Create account**. If email delivery is configured, open the link in your inbox. If it is off, open the **.local → mail** folder in the VS Code file explorer. Open the newest file ending in `-verify.txt` that lists your email address. Copy the entire link including the part after `#` into your browser. Do not share the file or its link.
4. Click **Verify email** and log in with the same role. Links expire in 30 minutes and can be used once. Use **Resend verification** if needed.
5. Add your skills, interests and credentials. Use **Create startup** to publish your first venture. The homepage only shows a startup if the owner selects Public and enables the homepage option.

Local file verification creates a persistent account on your computer. It does not prove mailbox ownership. Keep this mode private. For actual mailbox delivery, configure the mail provider described below.

## Find your way around

General users, approved mentors and approved investors start on **Community**. Across the top, open **Startups**, **Opportunities**, **Mentors** or **Investors**. On the left, use **Dashboard**, **Views**, **Messages**, **My schedule** and **Saved items**. On a phone, tap the menu icon to open your personal tools. The four discovery links stay at the top.

Open **Views** to check your last 7 or 30 days of activity. Your own visits are excluded. Other members appear only as totals by day and role.

If you are a general user, choose **Create startup** and complete **Basics**, **Goals** and **Visibility**. **Save draft** keeps one private draft for your profile. Open **Create startup** again to continue.

Choose **Workspace** to see your assignments across teams. Open a startup to see its task board, milestones, resources, updates and team. Completing an assigned task in **My schedule** also updates that task in the team workspace.

Only general users have **Create startup**. They manage their own ventures and published roles under **Startup tools**. Mentors and investors can browse and save eligible roles. **Mentoring requests** and **Deal pipeline** stay in the respective personal menus. When a new mentor or investor is still waiting for approval, the sidebar shows **Review status**.

## Update a profile

Open your name in the left sidebar or choose **My account → My profile**. The camera on your portrait lets you preview, change or remove your own photo. Choose a centered image in JPG, PNG or WebP up to 5 MB. Initials appear until you upload one.

Choose **Edit profile**. The Basics section covers your title, organization, experience, city, introduction, languages and optional professional links. **Skills & interests** contains your skills and industry preferences. The third section depends on the active role. Use **Save changes** when done. All optional details you add here can be seen by eligible signed-in members.

| Active profile | Third section | What you can share |
| --- | --- | --- |
| General user | Work | Roles you want, working arrangement, weekly hours and project goals |
| Mentor | Mentoring | Session format and length, weekly hours, areas of support and startup stages |
| Investor | Investing | Investor type, preferred stages, investment thesis and optional NPR investment range |

**Overview** highlights skills, achievements and certificates. Select **Add** to include a credential. Open an existing entry to edit or remove it. Use the shield icon for private account verification. Newly registered mentors and investors can complete their profiles and request a review before they can use the community.

**Ideas**, **Posts**, **Startups** and **Photos** appear directly beneath the name. Publishing from Ideas creates an idea by default. The Photos tab shows a gallery of images from posts. Select a photo to open its post. General users can open and edit their own startups. Approved mentors and investors can select up to three eligible public startups to feature. A featured listing records a personal selection only. Private discussions, saved items, deals and mentorship requests stay separate.

## Create the administrator

Keep the app running. Open a **second** VS Code terminal in the same folder and run

```powershell
npm.cmd run admin
```

On macOS or Linux use `npm run admin`. Enter an unused administrator email, a display name and a unique password of at least 16 characters. The password is hidden while you type. Only a trusted server operator should have this access. The account is preverified and separate from the general user.

Open [Admin login](http://localhost:5173/login/admin) in a separate browser profile or private window. Mentors and investors verify their email, add evidence on their profile and select **Request review**. An administrator can then approve them in **Verification**. Founders use the same review process to enable fundraising.

## Enable real email and access for other people

Set `SMTP_URL` to your provider's authenticated SMTP connection string and `MAIL_FROM` to a verified sender in your private `.env`. Restart the server. Keep both secret settings out of chat and source control. Test registration and password reset with an address you control. No external delivery provider is included.

The local URL works on this computer. For remote users, deploy the server, database and private storage, set `APP_ORIGIN` to the public HTTPS address and configure real email. Follow the security, backup and hosting checks in `docs/OPERATIONS.md` before inviting others.

## Stop and resume

Press **Ctrl+C** in the app terminal and use `docker compose stop db` to pause PostgreSQL. Next time, start Docker Desktop and run `npm run local` from the same project. Your accounts stay in the database.
