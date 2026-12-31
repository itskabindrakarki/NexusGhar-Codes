# NexusGhar Nepal · Start with your own accounts

A new installation of version 0.5.0 starts with **zero accounts or posts**. Each person signs up with an email address or a mobile number and a password. There is no preset administrator password.

## Updating an existing installation on Windows

Keep your existing project, private .env file, .local folder, storage folder and PostgreSQL volume together. The original file key unlocks the existing uploads. Take a database backup before migrating any important data. See docs/OPERATIONS.md.

1. Stop the app with **Ctrl+C**. In VS Code, open PowerShell in the existing Git checkout that contains `package.json`. Check `git status` and save your own changes first.
2. Fetch the update and select the branch that contains this version. Check `package.json` for version `0.5.0`. If you use an extracted copy, keep your original copy safe and transfer only the updated source into a working copy that still has your local settings and storage.
3. Start Docker Desktop and run the launcher.

```powershell
npm.cmd run local
```

Version 0.5.0 puts the post box at the top of Community. It adds employer profiles and paid jobs to the existing general account. The bell still opens a preview. Select **View more notifications** for the full page.

The launcher applies migrations through 008 automatically. Your existing ventures keep their summary, solution and visibility. You can add a logo and customer problem later in **My startups**.

If you are upgrading from a version with several profiles on one login, the first profile keeps the original login. Additional profiles retain their activity and are held for the owner. Sign in to the original account, open **My account → Recover previous profiles**, choose one, confirm a different unused email or phone with the code and set a new password. Repeat for each extra profile. Existing approved profiles keep their approval. Old pending requests need a new submission with photos.

For a compiled Express deployment, rebuild with `npm run build` and apply migrations before starting the server. To return to an older release after migration, restore the matching database backup and files in an isolated environment first.

## If this is a new installation

1. Install Node.js 24 with npm and Docker Desktop with Compose v2. Open Docker Desktop.
2. Open the project folder containing `package.json` in VS Code.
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

1. Choose **Sign up**, then **General user**, **Mentor** or **Investor**. A general user can found a venture and join other teams with the same profile.
2. Enter your name, select **Email** or **Phone**, and create a password with at least 12 characters. Enter a Nepal mobile number as 10 digits beginning with 9, or use an international number with `+` and country code.
3. Select **Create account**. Open the email verification link within 30 minutes or enter the six-digit phone code within 10 minutes. A code allows five attempts. Wait a minute before requesting a replacement.
4. Choose **Sign in**, select the same contact method and enter your password. Your account opens in the role you registered. Reusing the same contact cannot add a second role.
5. Complete your profile. General users can choose **Create startup** or **Add company** under **Create**. Mentors and investors can request their review from their profile.

### Find the verification message on your own computer

With no delivery credentials, the development server writes to `.local/mail`. Look for the latest `*-verify.txt` for an email link or `*-verify-code.txt` for a phone code. Check the first line of the code file for the right number. **Forgot password** uses `*-reset.txt` or `*-reset-code.txt`. Recovering a legacy profile uses `*-split-code.txt`.

These files are a local testing aid. Anyone with access to them could verify a contact. Keep them private, clear them after testing and never expose this mode to the public.

## Find your way around

**Community** is the first tab. The top bar also includes **Startups**, **Opportunities**, **Mentors** and **Investors**. The left panel contains your personal tools. On mobile, open it with the menu button.

- In a new Community post, use **Post about** to choose a public startup you own. The post appears in **Startup updates** on that venture and follows its audience. You can also select **Share update** there to post directly. Leave the personal option selected for other posts.
- Click a profile's **followers** or **following** count to open its list. Open **Message** on a member's profile to send one introduction. The recipient can accept or decline. On your own profile **Messages** opens your inbox.
- In **Messages** search for a person, employer or role, filter by account type or choose **Unread**, **Requests** or **Work**. Personal messages do not create a team membership or a document grant.
- Choose **Rate mentor** on another member's mentor profile. Give one to five stars and an optional public comment. Open **Mentors** to compare averages and rating counts. Select a score to read the feedback. Mentors see their own results on the dashboard.
- In **Requests**, **Mentoring requests** or **Deal pipeline**, check **Needs a reply** for incoming requests. A card names the other person, startup and request type. **Sent** shows requests waiting on someone else. Go to **Active** to continue an accepted connection or **History** to find past decisions.

Open **Views** and select your profile, startup or company for the last 7 or 30 days. Select an audience label for its definition. **Startup owners** have at least one active startup. **General members** includes people who joined a team or manage only a company. Mentors and investors appear separately. Visits are counted once per visitor and page per Nepal calendar day. Your own visits are excluded. Visitor names stay private.

## Hire for an established company

1. Sign in with your general account and select **Create → Add company**. On very small phones, look for the **+** button.
2. Fill in the company name, industry, city or district and a short description. Upload an optional logo and select **Add company**.
3. Select **Post a job**. Enter the job title, salary or range in NPR, location, weekly hours and responsibilities. Choose **Publish job**. Anyone looking for work can find eligible listings under **Opportunities → Paid jobs**.
4. Open **My companies → Applications**. You can shortlist applicants and choose **Start conversation** to interview them. Opening a chat leaves the job open and grants no workspace access. Close the job when you finish hiring.

To reuse the same profile later, choose **Opportunities → Post a job or role** and select your company. You can also select an eligible startup there.

## Create a startup

If you are a general user, choose **Create → Create startup** and complete **Basics**, **Goals** and **Visibility**. Use **Basics** to choose an optional JPG, PNG or WebP logo up to 5 MB. Under **Goals**, describe the customer's problem and how you solve it. Private listings protect both sections. **Save draft** keeps one private draft for your profile, including its logo. Open **Create startup** again to continue.

Choose **Workspace** to see your assignments across teams. Open a startup to see its task board, milestones, resources, updates and team. Completing an assigned task in **My schedule** also updates that task in the team workspace.

Only general users have the **Create** menu. They manage their own ventures and companies under **Work & hiring**. Mentors and investors can browse and save eligible roles. **Mentoring requests** and **Deal pipeline** stay in the respective personal menus. When a new mentor or investor is still waiting for approval, the sidebar shows **Review status**.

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

Use [Admin login](http://localhost:5173/login/admin) in another browser profile or private window. A member can open their own profile and select the verification shield. They submit a passport-size photo plus at least one clear photo of a citizenship certificate, passport or driving licence. Each file can be a JPEG, PNG or WebP up to 5 MB. Tests should use fictional images only.

Select **Request review**. Staff can open the private images in **Verification**, then approve or reject the submission. Pending requests can be withdrawn. Photos are removed from the live database on withdrawal or decision. Pending files become inaccessible after seven days and are cleaned up by the server. Founders need approval for fundraising. Mentors and investors need approval for community access.

### Moderate a listing or account

Open **Admin console → Startups**, search by startup or founder and select **Manage**. Use **Remove from homepage** to remove a feature or **Close open roles** to stop recruiting. **Delete startup** hides the listing and updates, closes roles and project conversations, cancels outstanding meetings and revokes file grants. The team and records remain. Staff can restore it under **Removed**. The founder must then review and restore it from their archive.

In **Accounts**, staff can suspend a member to revoke their sessions, or reinstate a suspended member. For each of these actions, check the target and enter a reason. The activity log records the action and reason. The founder receives the reason for startup actions. Leave private documents and contact details out of the reason.

## Enable real delivery and access for other people

For email set `SMTP_URL` and `MAIL_FROM` in your private `.env`. For live phone codes set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_FROM` to your provider account, secret and SMS sender. Restart the server. Verify delivery to a number you control and set sending limits before inviting users. Production requires mail settings and refuses phone code requests if SMS is unconfigured. Never commit secrets, code files or ID photos.

The local URL works on this computer. For remote users, deploy the server, database and private storage, set `APP_ORIGIN` to the public HTTPS address and configure real email. Follow the security, backup and hosting checks in `docs/OPERATIONS.md` before inviting others.

## Stop and resume

Press **Ctrl+C** in the app terminal and use `docker compose stop db` to pause PostgreSQL. Next time, start Docker Desktop and run `npm run local` from the same project. Your accounts stay in the database.
