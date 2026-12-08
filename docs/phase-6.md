# Phase 6 administration

Open `/admin` to sign in or manage the station. The overview shows the current and next scheduled programmes. The management areas cover programmes and presenters, one-time and weekly schedules, changes to individual occurrences, chat messages and session mutes, administrator accounts, the audit log, and the listener page introduction.

## Set up local access

Use Node.js 22 and a local PostgreSQL database. Set `DATABASE_URL` in `.env`, set `PUBLIC_APP_URL` to the origin you will open in your browser, and set `SESSION_SECRET` to the output of `openssl rand -hex 32`.

```sh
npm run db:inspect
npm run db:migrate
npm run db:verify
npm run build
npm start
```

From a trusted terminal with the same configuration, create the initial Super Admin on an empty database.

```sh
npm run admin:manage -- bootstrap admin@example.com "Station Admin"
```

If an existing Super Admin needs a link while email recovery is unavailable, use the trusted terminal.

```sh
npm run admin:manage -- recover admin@example.com
```

Open the link printed by the command, set a password, and sign in at `/admin`. The command works with the same deployed environment as the app, so the link uses the configured origin and token secret. A Super Admin can also issue a link from **Administrators** and send it through a private channel. Links issued this way replace any earlier links for the account.

## Reset passwords by email

Verify a Mailgun sending domain for `connectcyi.org` and use a Mailgun API key with permission to send for that domain. Set these server-side variables in `.env` for local development or in **Setup Node.js App** for cPanel. [Mailgun domain verification](https://documentation.mailgun.com/docs/mailgun/user-manual/domains/domains-verify) · [Mailgun API regions](https://documentation.mailgun.com/docs/mailgun/api-reference/api-overview)

| Environment variable | Value |
| --- | --- |
| `MAILGUN_API_KEY` | The private key authorized to send messages for the domain |
| `MAILGUN_DOMAIN` | The verified sending domain, such as `connectcyi.org` or `mg.connectcyi.org`. Defaults to `connectcyi.org`. |
| `MAILGUN_REGION` | The sending domain’s region. Use `US` (default), `EU`, or `AU`. |
| `PUBLIC_APP_URL` | The browser origin, such as `https://live.cyiradio.com`, used to build the reset link |

Apply migration `0005_admin_password_reset_email`, build the frontend, and restart the application. At `/admin`, choose **Forgot your password?** and enter the email for your administrator account. Mailgun sends the link from `no-reply@connectcyi.org`. The form shows the same confirmation for any valid address within the request limits. If a message fails to send, check the application logs for `Password reset email failed` and check Mailgun's delivery logs. [Mailgun send API](https://documentation.mailgun.com/docs/mailgun/api-reference/send/mailgun/messages/post-v3--domain-name--messages)

Links expire after 30 minutes. Requesting another email leaves earlier links valid until you use one or they expire. A successful password reset invalidates every link for the account and signs it out on all devices.

## Roles and access

| Role | Initial access |
| --- | --- |
| Super Admin | All areas, account management and role assignment, and schedule conflict overrides with a recorded reason |
| Administrator | Daily listeners, programmes, presenters, schedules, chat moderation, audit log and station settings |
| Schedule Manager | Schedules and occurrence exceptions, with read access to programmes and presenters |
| Content Manager | Programme and presenter management |
| Chat Moderator | Chat moderation |

Accounts can hold multiple roles. Deactivation ends every session and invalidates the account's outstanding password links. The system keeps at least one active Super Admin. Permissions are checked on the server, including when existing schedule and chat operations are called from the dashboard. Those operations retain their trusted CLI entry points.

Sessions expire after eight hours and use an HTTP-only, SameSite=Strict cookie with the Secure attribute in production. Login attempts are limited in PostgreSQL across application processes. Password hashing uses Node's asynchronous scrypt with the 32 MiB work factor. Password links and session tokens are stored as keyed digests, and password links keep the token in the browser URL fragment. [OWASP password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) · [OWASP password recovery](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html)

## Track daily listeners

Apply `0006_daily_listeners` and restart the app. Super Admins and Administrators can open **Daily listeners** in the admin menu. The page shows current Icecast connections and the peak and average of five-minute readings for each day in `STATION_TIMEZONE`. An offline mount counts as zero when Icecast confirms its status. Failed reads leave gaps, and history starts with the first successful reading. Icecast reports simultaneous connections, so the dashboard cannot identify unique people. [Icecast statistics](https://www.icecast.org/docs/icecast-latest/server_stats/)

The app samples while its Node.js process is running. On cPanel, add a Cron Job on `*/5 * * * *` to keep sampling while Passenger is idle. Use the same app configuration as the web process. The database accepts one reading per five-minute interval even when cron and multiple app workers overlap.

```sh
cloudlinux-selector run-script --json --interpreter nodejs --app-root apps/cyi-radio --script-name listeners:sample
```

Run the command once from the cPanel terminal to verify it before scheduling it. Use the full path to `cloudlinux-selector` in the cron command if cPanel's cron environment needs it. From a local checkout with `.env` configured, the equivalent command is `npm run listeners:sample`.

## Database and release

`0004_administration.sql` adds `admin_sessions`, `admin_password_links`, and `admin_auth_limits`, along with a chronological audit index and account, audit, and station-settings permissions. Existing administrator IDs, role grants, and audit records are retained. Apply the migration deliberately using the Phase 1 backup and review steps. [Database operations](phase-1.md#run-and-verify-migrations)

Build release assets off-host with `npm run build:deploy`. The cPanel Git task copies both compiled frontend entry pages, the migrations and the administrator CLI into the private app directory. [cPanel deployment](phase-1.md#configure-the-cpanel-application)

## Verify the phase

- Sign in as Super Admin and create a Chat Moderator. Redeem the link in a private browser window, sign in, and verify that the user can open chat moderation. Reopen the used link and confirm that it is rejected.
- Use **Forgot your password?** with the active test account. Check the sender, open the email link, and set a new password. Confirm that the old password, earlier reset links, and existing sessions no longer work. Submit an unregistered email address and verify that the form shows the same confirmation.
- Change that account's role to Content Manager. Refresh the moderator's window and verify that programme and presenter management are now available. Deactivate the account and check that its existing session ends.
- Create a programme and presenter, publish a weekly slot, cancel one occurrence, and restore it. Open **Audit log** and confirm the changes have the correct actor.
- Join chat as a listener, post a message, and use **Chat moderation** to delete it and mute and unmute the session. Check that the listener sees the expected behavior.
- Update the listener introduction in **Station settings** and open the public page to see it above the play button.

## Verification results

- Node.js 22 built the local and cPanel frontend assets and passed all nine existing tests.
- An isolated PostgreSQL 17.11 instance passed fresh and upgrade migrations, repeat migration and verification of all 17 application tables. The upgrade preserved an existing Super Admin and its credential record.
- HTTP and Chrome checks covered initial setup and recovery, one-time link replacement and reuse, login throttling, seven accounts, permission changes, session revocation, audit pagination, overnight weekly scheduling and exceptions, chat moderation, and the public introduction. The admin interface was checked at desktop and mobile widths.
- PostgreSQL 10.23 and the cPanel production environment still need release verification.

## Changed files

- `admin.html`, `frontend/admin/` and `frontend/main.jsx` provide the administration interface and display the station introduction on the listener page.
- `server/admin-*.cjs`, `server/http.cjs`, `server/schedule-management.cjs` and `server/chat-moderation.cjs` implement browser authentication, permission checks, management endpoints and auditing.
- `server/schema.cjs` and `migrations/0004_administration.sql` with its Drizzle metadata define the database changes.
- `scripts/admin.cjs`, `package.json`, `scripts/build-frontend.mjs`, `scripts/deploy-cpanel.sh` and `deploy/frontend/` provide setup and package the release.
