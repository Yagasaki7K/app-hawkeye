# Hawkeye

A simple uptime monitor for HTTP, DNS and TCP, with a clean Uppies-inspired
look, incident history and Discord alerts. Built with Next.js (App Router),
Tailwind CSS, shadcn/ui-style components, Firebase (Firestore + Auth) and
deployed on Vercel Hobby.

## How checks work

There is no continuous scheduler. Checks are usage-driven:

1. When the public page loads, the frontend calls `POST /api/check`, which
   checks every active project and returns the updated state.
2. While the tab is open and visible, the frontend repeats the call every 60
   seconds.
3. A daily Vercel cron calls `GET /api/check` with `CRON_SECRET`, just to
   guarantee one record per day even with no visitors.

Rules:

- **3 consecutive failures** declare an outage. The counter lives in the
  project document and persists across visits. A success resets the counter.
- An outage creates an **automatic incident**, turns the project red and sends
  a Discord embed.
- When the service recovers, the automatic incident is **resolved
  automatically** and a green embed is sent.
- **A manual incident never resolves on its own.** While a manual incident is
  open, the project stays red; if it is marked as maintenance, it turns amber.
- A global **30-second lock** (`meta/checkLock`) prevents repeated checks:
  inside that window, the route returns the database state without checking or
  writing.
- Only these are written: status/counter on the project, **one summary per
  project per day** (`dailyStats`) and incidents/updates. That keeps usage well
  below the Firestore free quota.
- Private targets (localhost, private/reserved IPs) are blocked, and every
  HTTP redirect is re-validated (basic anti-SSRF).

## Check flow

```mermaid
flowchart TD
  A[Visitor opens the status page] --> B[POST /api/check]
  C[Daily Vercel cron] --> D[GET /api/check with CRON_SECRET]
  B --> L{30s lock free?}
  D --> L
  L -- no --> S[Return stored state, no writes]
  L -- yes --> K[Probe HTTP / DNS / TCP]
  K --> F{3 consecutive failures?}
  F -- yes --> I[Create auto incident, set project down, send Discord embed]
  F -- no --> U[Update status, counter and daily summary]
  I --> R{Service recovered?}
  R -- yes --> X[Resolve auto incident, set project up, send Discord embed]
  R -- no --> U
```

## Stack

- Next.js 15 (App Router) + React 19 + TypeScript
- Tailwind CSS + shadcn-style components (Radix UI)
- Firebase Auth (Google) and Firestore, with the Firebase Admin SDK on the
  server
- Discord webhook (embeds)
- Deploy: Vercel Hobby

## Running locally

```bash
npm install
cp .env.example .env.local   # fill in the values
npm run dev
```

Open http://localhost:3000.

## Firebase setup

1. **Auth → Sign-in method**: enable the **Google** provider.
2. **Auth → Settings → Authorized domains**: add `localhost` and the Vercel
   domain.
3. **Project settings → Service accounts → Generate new private key**. Fill in
   `FIREBASE_ADMIN_CLIENT_EMAIL` and `FIREBASE_ADMIN_PRIVATE_KEY` (on Vercel,
   paste the key with escaped `\n`; the code converts it).
4. **Firestore**: create the database (production mode) and publish the rules
   and indexes:

   ```bash
   npx firebase-tools login
   npx firebase-tools deploy --only firestore:rules,firestore:indexes
   ```

   You can also paste `firestore.rules` into the Firebase console. The
   composite index on `incidents` (`projectId` + `resolvedAt`) is in
   `firestore.indexes.json`; if it is missing, the Firestore error includes a
   link to create it.

5. **First admin**: sign in once on the site, find the `users/<uid>` document
   in the console (create it if it does not exist) and set
   `role: "admin"`, `email` and `displayName`. There is no role management UI.

## Environment variables

| Variable | Where | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_FIREBASE_*` | frontend | Firebase web config (public by design) |
| `NEXT_PUBLIC_SITE_URL` | frontend | Base for links in Discord embeds |
| `HAWKEYE_TIMEZONE` | server | Timezone for the daily bars (default `America/Sao_Paulo`) |
| `DISCORD_WEBHOOK_URL` | server | Alert webhook (never `NEXT_PUBLIC_`) |
| `CRON_SECRET` | server | Protects the cron `GET /api/check` |
| `FIREBASE_ADMIN_PROJECT_ID` | server | Admin SDK credentials |
| `FIREBASE_ADMIN_CLIENT_EMAIL` | server | Admin SDK credentials |
| `FIREBASE_ADMIN_PRIVATE_KEY` | server | Admin SDK credentials (escaped `\n`) |

`.env.local` is in `.gitignore`. Never commit secrets.

## Deploying to Vercel

1. Import the repository into Vercel (Next.js framework, no custom build).
2. Set every variable from `.env.example` in **Settings → Environment
   Variables** (Production and Preview).
3. The cron is declared in `vercel.json` (`/api/check`, daily at 06:00 UTC).
   On the Hobby plan it runs once a day, within the window of the scheduled
   hour.
4. After the first deploy, set `NEXT_PUBLIC_SITE_URL` to the final URL and
   deploy again.
5. **Regenerate the Discord webhook** (the current value passed through chat)
   and replace it in `.env`/Vercel.

## Data model (Firestore)

- `projects/{id}`: `name`, `url`, `type` (`http|dns|tcp`), `port`, `description`,
  `active`, `status` (`up|down|maintenance|waiting`), `consecutiveFailures`,
  `lastCheckedAt`, `lastStatusChangeAt`, `createdAt`, `updatedAt`.
- `incidents/{id}`: `projectId`, `title`, `description`, `impact`
  (`minor|major|critical`), `status`
  (`investigating|identified|monitoring|resolved`), `source` (`auto|manual`),
  `maintenance`, `startedAt`, `resolvedAt`, `createdBy`, `createdAt`,
  `updatedAt`.
- `incidents/{id}/updates/{updateId}`: `status`, `message`, `createdAt`,
  `createdBy`.
- `dailyStats/{projectId}_{yyyy-mm-dd}`: `projectId`, `date`, `checks`, `ups`,
  `downs`.
- `users/{uid}`: `email`, `displayName`, `role` (`admin|user`), `createdAt`.
- `meta/checkLock`: `lastCheckedAt` (the 30s lock).

## Security

- Firestore rules: public read only for `projects`, `incidents`, updates and
  `dailyStats`; **no client writes**; `users` only the user's own document;
  `meta` closed.
- Every write goes through API routes that verify the Firebase ID token and
  require `role === "admin"` in the database. Without a valid token or role,
  the API responds 401/403 even when called directly.
- The webhook and the service account exist only in server variables.
- Checks block private targets and re-validate every redirect.

## Structure

```
app/
  page.tsx                 # public status page
  incidents/               # history + incident management
  admin/                   # project CRUD (admin)
  login/                   # Google login
  api/
    check/                 # POST (public, with lock) and GET (cron)
    state/                 # state read
    me/                    # uid + role
    projects/[id]/         # admin writes
    incidents/[id]/        # admin writes
components/                # UI and views
lib/
  monitor.ts               # check engine
  check.ts                 # HTTP/DNS/TCP probes
  ssrf.ts                  # anti-SSRF protection
  discord.ts               # embeds
  state.ts                 # state for the frontend
  firebase/                # client and admin
firestore.rules
firestore.indexes.json
vercel.json
```

## Known limitations

- With no visitor and outside the daily cron, there is no check. An outage at
  3am only shows up on the next visit or in the cron. The percentage reflects
  the checks that were made, not real continuous monitoring.
- 3 failures with 60s polling take about 3 minutes with the page open; isolated
  visits add up in the persisted counter.
- ICMP ping does not exist in serverless; TCP is the substitute.
- Logging into monitored sites, keyword matching in content and SSL
  certificates are out of scope: it is only "up or not".
- The basic anti-SSRF validates the host and every redirect, but does not
  protect against DNS rebinding between validation and connection.
