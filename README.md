<div align="center">

# VynCost

### Self-Hosted Cloud Cost Management Dashboard

**Multi-cloud · AI-powered · Zero lock-in · Open source**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js&logoColor=white)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-CSS-38B2AC?logo=tailwind-css&logoColor=white)](https://tailwindcss.com)
![AI](https://img.shields.io/badge/AI-Multi--provider-orange)

*Track, analyse, and optimise cloud spend across AWS, GCP, Azure, and OCI — from a single self-hosted dashboard.*

[**Live Demo**](https://cost.vynops.online) · [**Docs**](https://vynops.com/docs) · [**GitHub**](https://github.com/vynops/VynCost) · [**Part of VynOps**](https://vynops.com)

</div>

---

## Overview

VynCost gives engineering and FinOps teams a **single pane of glass** for cloud cost visibility — without sending your billing data to a third-party SaaS product.

- **Multi-cloud:** AWS, GCP, Azure, and OCI in one view. Connect multiple accounts per provider.
- **AI Copilot:** Ask questions in plain English — *"Why did my costs spike this week?"*, *"What can I cut today?"* Powered by your selected AI provider and model, with cost context injected automatically.
- **Actionable recommendations:** Rightsizing, reserved instance coverage, idle resource cleanup — each with the exact CLI command to act immediately.
- **Demo mode:** Runs fully offline with a realistic simulation engine. No cloud credentials required to evaluate.
- **Zero external dependencies:** No database, no Redis, no message queue. Plain JSON files. Runs on a $5 VPS.

---

## Screenshots

| 01 · Login & Authentication | 02 · Executive Overview |
| :---: | :---: |
| <a href="screenshots/Screenshot%202026-09-01%20130227.png"><img src="screenshots/Screenshot%202026-09-01%20130227.png" alt="Login & Authentication" width="100%" /></a> | <a href="screenshots/Screenshot%202026-09-01%20130330.png"><img src="screenshots/Screenshot%202026-09-01%20130330.png" alt="Executive Overview" width="100%" /></a> |

| 03 · Multi-Cloud Cost Explorer | 04 · Team Cost Allocation |
| :---: | :---: |
| <a href="screenshots/Screenshot%202026-09-01%20130449.png"><img src="screenshots/Screenshot%202026-09-01%20130449.png" alt="Multi-Cloud Cost Explorer" width="100%" /></a> | <a href="screenshots/Screenshot%202026-09-01%20130631.png"><img src="screenshots/Screenshot%202026-09-01%20130631.png" alt="Team Cost Allocation" width="100%" /></a> |

| 05 · Waste & Resource Cleanup | 06 · Rightsizing Recommendations |
| :---: | :---: |
| <a href="screenshots/Screenshot%202026-09-01%20130709.png"><img src="screenshots/Screenshot%202026-09-01%20130709.png" alt="Waste & Resource Cleanup" width="100%" /></a> | <a href="screenshots/Screenshot%202026-09-01%20130742.png"><img src="screenshots/Screenshot%202026-09-01%20130742.png" alt="Rightsizing Recommendations" width="100%" /></a> |

| 07 · Budgets & Threshold Alerts | 08 · Anomaly Detection |
| :---: | :---: |
| <a href="screenshots/Screenshot%202026-09-01%20130840.png"><img src="screenshots/Screenshot%202026-09-01%20130840.png" alt="Budgets & Threshold Alerts" width="100%" /></a> | <a href="screenshots/Screenshot%202026-09-01%20130938.png"><img src="screenshots/Screenshot%202026-09-01%20130938.png" alt="Anomaly Detection" width="100%" /></a> |

| 09 · Cost Forecasting | 10 · Commitments & RIs |
| :---: | :---: |
| <a href="screenshots/Screenshot%202026-09-01%20131040.png"><img src="screenshots/Screenshot%202026-09-01%20131040.png" alt="Cost Forecasting" width="100%" /></a> | <a href="screenshots/Screenshot%202026-09-01%20131120.png"><img src="screenshots/Screenshot%202026-09-01%20131120.png" alt="Commitments & RIs" width="100%" /></a> |

| 11 · FinOps AI Copilot | 12 · Settings & Cloud Accounts |
| :---: | :---: |
| <a href="screenshots/Screenshot%202026-09-01%20131145.png"><img src="screenshots/Screenshot%202026-09-01%20131145.png" alt="FinOps AI Copilot" width="100%" /></a> | <a href="screenshots/Screenshot%202026-09-01%20131220.png"><img src="screenshots/Screenshot%202026-09-01%20131220.png" alt="Settings & Cloud Accounts" width="100%" /></a> |

---

## Features

### 💰 Cost Overview
Real-time month-to-date spend, end-of-month projection, daily cost trend chart, provider breakdown, and top service drivers — refreshed every 30 seconds via SWR polling.

### 🔍 Cost Explorer
Drill down into spend by service, region, account, or provider. Filter by date range (7 / 30 / 90 days). Export any view to CSV in one click.

### 💡 Recommendations
Rightsizing suggestions, purchase advisors, and optimisation opportunities — each with:
- Current vs. optimised resource spec
- Monthly and annual savings estimate
- Risk level (Low / Medium / High) and confidence score
- Copy-paste CLI command to apply immediately (AWS CLI, gcloud, az CLI)

### 🗑️ Waste Detection
Automatically surfaces idle and orphaned resources: unattached EBS volumes, unused Elastic IPs, stopped instances, orphaned snapshots, zero-target load balancers. Shows idle-day count and monthly waste cost.

### 📊 Anomaly Detection
Statistical anomaly detection across all providers. Severity classification (Critical / High / Medium / Low), per-provider filtering, and one-click acknowledge workflow.

### 📈 Forecasting
30 / 60 / 90-day spend forecasting with confidence bands. Visual area chart plus daily granular forecast table. Export to CSV.

### 🔒 RI / Savings Plan Coverage
Reserved Instance and Savings Plan coverage analysis. Usage bars, expiry alerts, waste highlights. Understand coverage gaps before your next commitment renewal.

### 💼 Budget Management
Create budgets scoped to provider, account, service, or team. Real-time progress bars, configurable alert thresholds, Slack webhook notifications.

### 🏷️ Team Allocation
Cost allocation by team with tag coverage statistics. Track which teams are properly tagging resources and what it costs.

### 🤖 AI Copilot
Conversational FinOps assistant with live cost context:
- Answers questions about spend, anomalies, recommendations, and waste
- Configurable AI provider, API key, and model selection from the Settings UI (Groq, OpenAI, Anthropic, Google Gemini, and custom OpenAI-compatible endpoints)
- Token usage tracking (requests / prompt tokens / completion tokens) per day
- Demo mode with intelligent pre-loaded responses — no API key required to evaluate

### 👥 Team Management (RBAC)
Multi-user support with role-based access control:

| Role | Capabilities |
|---|---|
| **Admin** | Full access, manage users, view all data |
| **Editor** | View + acknowledge anomalies, apply recommendations |
| **Viewer** | Read-only access to all dashboards |

### ⚙️ Settings
- Connect cloud accounts (AWS, GCP, Azure, OCI) with credential testing
- Configure AI Copilot provider, model, API key, and custom endpoint
- Set alert thresholds, Slack, Teams, email, and custom webhooks
- Test each notification channel and the selected AI provider directly from Settings
- Data source status banner (Demo Mode vs. Live Mode)

---

## Tech Stack

| Layer | Library | Purpose |
|---|---|---|
| Framework | [Next.js 16](https://nextjs.org) App Router | Pages, API routes, middleware |
| Language | TypeScript 5 | End-to-end type safety |
| Styling | [Tailwind CSS v4](https://tailwindcss.com) | Utility-first dark theme |
| Data fetching | [SWR](https://swr.vercel.app) | Real-time polling with auto-revalidation |
| Charts | [Recharts](https://recharts.org) | Area, bar, and pie charts |
| AI | Groq, OpenAI, Anthropic, Google Gemini, or custom OpenAI-compatible API | Editable model ID; Groq defaults to `openai/gpt-oss-120b` |
| Auth | [jose](https://github.com/panva/jose) | JWT session cookies (HS256, 7-day expiry) |
| Storage | JSON files | Zero-dependency local persistence |

No database. No ORM. No Redis. No external services required (beyond an optional Groq API key).

---

## Quick Start

### Prerequisites

- **Node.js 20.9+**
- Cloud provider credentials — or run in **demo mode** with no credentials at all

### 1. Clone and install

```bash
git clone https://github.com/vynops/VynCost
cd VynCost
npm install
```

### 2. Start development server

```bash
npm run dev
# Open: http://localhost:3020
```

### 3. Login and explore

On a fresh install, `npm install` creates `.env.local` automatically if it does not exist. It generates a session secret and creates the admin account on first login:

- **Email:** `admin@vyncost.local`
- **Password:** `changeme`

You must replace the temporary password with one that is at least 8 characters before the dashboard opens. No cloud accounts are needed to try demo mode. Existing `.env.local` files are left untouched.

The same bootstrap credentials are used in every environment. Do not expose a public production instance before the admin signs in and changes the temporary password.

### 4. Connect your first cloud account

1. Go to **Settings → Cloud Accounts → Add Account**
2. Select your provider (AWS / GCP / Azure / OCI)
3. Fill in the provider credential form
4. Click **Test Connection** — validates credentials before saving
5. Click **Save Account**

Real cost data appears within one polling cycle (30 seconds).

---

## Demo Mode

VynCost runs fully without any cloud accounts. The simulation engine generates:

- 30 days of daily spend data across all 4 providers
- 12+ rightsizing and optimisation recommendations with real CLI commands
- Idle and orphaned resources with idle-day counts and monthly costs
- Team allocation breakdown with tag coverage statistics
- Anomaly events, 90-day forecasts, and RI coverage data
- AI Copilot with contextual FinOps responses (no API key needed)

Demo mode is **automatic** — no configuration. Connect a real account to switch that provider to live data.

---

## Cloud Provider Setup

### AWS

VynCost needs read-only access to AWS Cost Explorer. Create a dedicated IAM user with this inline policy:

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Action": [
      "ce:GetCostAndUsage",
      "ce:GetRecommendations",
      "ce:GetRightsizingRecommendation",
      "ec2:DescribeInstances",
      "ec2:DescribeVolumes",
      "ec2:DescribeSnapshots",
      "ec2:DescribeAddresses",
      "rds:DescribeDBInstances",
      "s3:ListAllMyBuckets"
    ],
    "Resource": "*"
  }]
}
```

**Required fields:** Account ID · Access Key ID (`AKIA...`) · Secret Access Key · Default Region

---

### GCP

Create a **Service Account** with the `Billing Account Viewer` and `Cloud Asset Viewer` roles. Download the JSON key file.

**Required fields:** Project ID · Service Account Email · Service Account JSON

---

### Azure

Create an **App Registration** (Service Principal) in Azure AD. Assign the `Cost Management Reader` role at the subscription scope.

**Required fields:** Subscription ID · Tenant ID · Client ID · Client Secret

---

### OCI

Create an API signing key pair and add the public key to your OCI user profile. Grant `read` access to Cost & Usage reports.

**Required fields:** Tenancy OCID · User OCID · Fingerprint · Private Key (PEM) · Region

---

## AI Copilot

The AI Copilot supports Groq, OpenAI, Anthropic, Google Gemini, and custom OpenAI-compatible endpoints. Groq defaults to `openai/gpt-oss-120b`.

**Configuration** (Settings → AI Copilot):

| Setting | Description |
|---|---|
| AI Provider & API Key | Configure a provider and API key in Settings. Keys are stored in `data/settings.json` and are never committed. |
| AI Model | Enter an editable model ID for any provider. Groq defaults to `openai/gpt-oss-120b`; retired Groq model IDs are rejected with an actionable error. |

**Test Connection** sends a short real prompt to the selected model and reports the model returned by the provider. The Copilot page also shows the last responding model and provider errors.

**Today's usage stats** (requests, prompt tokens, completion tokens) are shown live on the Settings page, tracked in `data/copilot-usage.json`.

Without a key, VynCost falls back to intelligent demo responses based on keyword matching.

---

## API Reference

All endpoints require authentication (session cookie). Base path: `/api`

### Accounts

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/accounts` | List all accounts (secrets stripped) |
| `POST` | `/api/accounts` | Add account `{ provider, name, ...credentials }` |
| `PATCH` | `/api/accounts/:id` | Update account |
| `DELETE` | `/api/accounts/:id` | Remove account |
| `POST` | `/api/accounts/test` | Test credentials `{ provider, ...credentials }` |

### Cost Data

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/overview` | MTD spend, top drivers, daily chart, alerts |
| `GET` | `/api/explorer` | Breakdown `?groupBy=service|provider|region|account&days=7|30|90` |
| `GET` | `/api/recommendations` | Rightsizing suggestions `?category=&provider=` |
| `GET` | `/api/waste` | Idle/orphaned resources `?provider=` |
| `GET` | `/api/allocation` | Team cost allocation + tag coverage |
| `GET` | `/api/anomalies` | Detected anomalies with severity |
| `GET` | `/api/forecast` | Spend forecast `?horizon=30|60|90` |
| `GET` | `/api/commitments` | RI/Savings Plan coverage data |

### Budgets

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/budgets` | List budgets with current spend progress |
| `POST` | `/api/budgets` | Create budget `{ name, scope, amountUsd, period, alertAt }` |
| `PATCH` | `/api/budgets/:id` | Update budget |
| `DELETE` | `/api/budgets/:id` | Remove budget |

### Users & Auth

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/users` | List users (admin only) |
| `POST` | `/api/users` | Create user (admin only) |
| `PATCH` | `/api/users/:id` | Update user name / role / password |
| `DELETE` | `/api/users/:id` | Remove user (admin only) |
| `GET` | `/api/auth/me` | Current session `{ id, email, name, role }` |
| `POST` | `/api/auth/login` | Login `{ email, password }` → sets session cookie |
| `POST` | `/api/auth/logout` | Logout → clears session cookie |

### AI & Settings

| Method | Path | Description |
|---|---|---|
| `POST` | `/api/copilot` | AI chat `{ messages: [{role, content}] }` |
| `POST` | `/api/copilot/test` | Test the selected AI model with a short prompt (admin only) |
| `GET` | `/api/copilot/usage` | Token usage stats `{ today, last7Days }` |
| `GET` | `/api/settings` | Load app settings |
| `POST` | `/api/settings` | Save app settings |

---

## Data Storage

VynCost uses plain JSON files in `data/`. No database required.

```
data/
├── accounts.json       # Cloud accounts + credentials (secrets stored, never sent to browser)
├── budgets.json        # Budget definitions and alert thresholds
├── settings.json       # Dashboard config + AI Copilot key/model
├── users.json          # User accounts with PBKDF2-hashed passwords
└── copilot-usage.json  # Daily AI token usage counters
```

**`data/` is in `.gitignore` and is never committed.** All credentials and secrets stay on your machine.

To back up: `cp -r data/ data-backup/`. To migrate: copy `data/` to the new machine and restart.

### Credential Security

Cloud credentials (AWS secret keys, GCP service account JSON, Azure client secrets, OCI private keys) are stored in `data/accounts.json` **server-side only**. The `sanitize()` function in `lib/account-store.ts` strips all secret fields before every API response — credentials are write-only from the browser's perspective.

---

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `VYNCOST_SECRET` | Auto-generated | A random 32-byte session secret is written to `.env.local` if missing. |
| `VYNCOST_ADMIN_EMAIL` | Auto-generated | Defaults to `admin@vyncost.local`. |
| `VYNCOST_ADMIN_PASSWORD` | Auto-generated | Defaults to `changeme`; must be changed on first login. |
| `GROQ_API_KEY` | No | Groq API key. Can also be set via Settings UI. Demo mode when empty. |
| `PORT` | No | HTTP port (default: `3020`) |

---

## Production Deployment

### With PM2

```bash
npm run build
pm2 start npm --name vyncost -- start   # port comes from the "start" script
pm2 save
pm2 startup   # auto-start on reboot
```

### With nginx (reverse proxy)

```nginx
server {
    listen 80;
    server_name vyncost.yourdomain.com;
    location / {
        proxy_pass http://localhost:3020;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_cache_bypass $http_upgrade;
    }
}
```

### With Docker

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
RUN npm run build
EXPOSE 3020
ENV PORT=3020
CMD ["npm", "start"]
```

---

## Version and Release Updates

**Settings → About** (tab) shows the installed version (tag, commit, commit date, and whether it came from a release package or a Git checkout). It compares that version with the latest published GitHub release and lists the files that release adds, changes or deletes. If the check fails, cannot compare versions, or finds no release, the page says so instead of reporting "up to date". Any admin can view this information.

Installation is **opt-in and disabled by default**. When enabled, it is a separate, explicitly approved step for each release.

### Publishing a release

1. Publish a GitHub release from a tag. The release notes must contain this exact line, and only when the publisher has confirmed the release is compatible with existing client data (`data/`, users, settings, accounts, credentials):

   ```text
   VYNCOST_DATA_COMPATIBLE: true
   ```

2. The `Package release source` workflow (`.github/workflows/release-package.yml`) attaches three files to the release:
   - `vyncost-source.tar.gz`: the tagged source plus `release-version.json`, which records the tag, commit, commit date and per-file SHA-256 values.
   - `vyncost-manifest.json`: the same metadata as a separate file.
   - `vyncost-sha256.txt`: checksums for the two files above.

   To package a release manually: `VYNCOST_RELEASE_TAG=v1.2.3 VYNCOST_RELEASE_BODY="$(cat notes.md)" node scripts/package-release.mjs . ./out`

Releases published without these assets or without the marker line are shown as requiring separate maintenance and cannot be installed from the app. The marker is read when the release is packaged and again when it is installed.

### Installing without Git (first install and bootstrap)

```bash
mkdir vyncost && tar -xzf vyncost-source.tar.gz -C vyncost && cd vyncost
npm ci && npm run build
pm2 start npm --name vyncost -- start   # the app must be started with exactly "npm start"
```

The port comes from the `start` script (`next start -p 3020`). Do not pass extra arguments in the PM2 command; the updater checks that the PM2 process matches this installation.

An existing installation that was not installed from a release package (for example a Git checkout or a zip copy) can still check for updates, but it cannot install them from the app. To enable in-app installs, reinstall it once from a release package as shown above. Keep `data/` and `.env.local`.

### Super-admin designation

The super-admin is one designated active admin, not a separate role. Only this account can verify and approve updates, and it must have changed its initial password. The bootstrap admin is designated automatically only on a fresh installation. The Team page shows the **Super Admin** badge; the account cannot be deleted, deactivated or demoted, and another admin cannot reset its password.

Existing installations are not assigned a super-admin automatically. A server operator can designate one existing active admin. First ensure no update is running or awaiting recovery, stop all VynCost application and update-worker processes, and back up `data/users.json`. Then run this from the application directory as the application user:

```bash
node scripts/designate-super-admin.mjs <admin-email> --confirm-app-stopped
```

The confirmation acknowledges that all application processes are stopped; the command does not check this itself. It refuses to create or promote an account, or to replace an existing designation. The designation is recorded in the audit log. If audit recording fails after the designation is saved, the command reports the partial failure.

### Enabling installation

Installation is disabled by default. To enable it, configure the following in `.env.local` and restart the app. The former `VYNCOST_UPDATE_ADMINS` setting no longer grants approval access; designate a super-admin instead.

| Variable | Description |
|---|---|
| `VYNCOST_UPDATES_ENABLED` | Must be `true` to allow installation. Defaults to disabled. |
| `VYNCOST_UPDATE_REPO` | GitHub repository to check. Defaults to `vynops/VynCost`. |
| `VYNCOST_UPDATE_PORT` | Overrides the local port used for health checks. Defaults to the `start` script's `-p` value, then `PORT`, then 3000. |

Installation also requires all of the following: Linux, a production build, a release-package install whose `release-version.json` matches the running build, and the app running under PM2. If any requirement is not met, the page lists it.

### What happens when an update is installed

1. **Baseline check.** The installed `release-version.json` must exactly match the manifest published for the installed tag.
2. **Verify (read-only).** The approver clicks *Verify update*. The app downloads and checksum-verifies the package, checks policy, and compares every affected local file with the installed manifest. It does not change anything. Verification fails if:
   - a file was modified or added locally (it is listed as a conflict);
   - a protected path changes: `data/`, `.env*`, `.next`, `node_modules`, `.git`, keys or certificates, `.jsonl` files, or the `users`, `accounts`, `settings` or `copilot-usage` JSON files;
   - `package.json`, lock files, `.npmrc` or `.nvmrc` change, or migrations are included;
   - the data-compatibility marker is missing;
   - the release is not the latest published release or is not newer than the installed version.
3. **Approve.** The approver ticks the approval box and re-enters their password. Approval is accepted only with a verification of the same release, by the same approver, that is less than 15 minutes old. Verifications, approvals and update outcomes are recorded in the [audit log](#audit-log).
4. **Worker.** A separate PM2 process (`vyncost-update-<id>`) takes a lock and records its progress in `data/.vyncost-updater/status.json`, which the page polls. The worker then:
   - checks the release, the files and the running app again;
   - stops the app and backs up `.next` and every affected file;
   - writes only the changed application files (atomically, keeping their modes and owners);
   - runs `npm run build`, restarts the app through PM2, and checks that the new build answers on its own health endpoint.
5. **Failure.** If the update fails, the worker restores the backed-up files and the previous build, restarts the app and checks its health. The result is shown as *rolled back*. If a file changed during the update, or restoring cannot be done safely, the worker changes nothing further. The result is shown as *manual recovery required*, and installation stays locked.

Client data, `.env.local`, secrets and `node_modules` are never written.

### Manual recovery

```bash
cd /path/to/vyncost
node scripts/update-recover.js                          # show status and the active job (read-only)
# Review the files listed in the status message first, then:
pm2 stop vyncost
node scripts/update-recover.js --restore --confirm-app-stopped
pm2 start vyncost
```

The recovery script will not overwrite a file that differs from both its backed-up version and the updated version. Resolve such files by hand first. Backups are kept in `data/.vyncost-updater/backup-<id>/`.

### Testing

- `npm run test:updater` runs unit tests for policy, manifests, the tar reader, conflicts, apply and rollback, the runner, and the update check.
- `npm run test:super-admin` tests designation, account protection and update authorization.
- `VYNCOST_TEST_PM2=/path/to/isolated/pm2 node scripts/test-update-integration.cjs` (Linux) runs the integration test in a temporary directory, using its own PM2 daemon and a random port:
  - It builds real release packages from a fixture Git repository and installs v1 without Git.
  - It then checks a conflict, the missing-marker and dependency blocks, a successful update, a failed build that rolls back, and a change made during the update that requires manual recovery.
  - The `Update integration` workflow runs this test.

### Limitations

- Releases that change dependencies, migrations or protected paths, or that lack the compatibility marker, must be installed through a separate maintenance procedure. The same applies to releases with more than 300 changed files or more than 100 MB of changes.
- Only the latest published release can be installed. Downgrades, and installing over a diverged installation, are not supported.
- The app is unavailable while it builds and restarts, which can take several minutes.
- Only the PM2 fork-mode `npm start` setup on Linux is supported. Docker images should be rebuilt instead of updated in place.
- `.next` and the update state directory must be on the same filesystem as the installation.

### Audit Log

Admins can view the audit log under **Settings → Audit Log**, or fetch it from `GET /api/audit?limit=500`. It records:

- Sign-ins, including failed attempts, plus sign-outs and password changes.
- Users being created, updated (changed field names, role and active-state changes) or deleted.
- Server-operator super-admin designations.
- Cloud accounts being added, edited (changed field names only) or deleted.
- Settings saves (changed key names only).
- Update verifications, approvals and outcomes (completed, rolled back, failed, or manual recovery required).

Each event records the time, the user, the target, success or failure, and the client IP taken from `X-Forwarded-For`. Secrets, passwords and setting values are never written. Events are appended to `data/audit.jsonl`, and the file is rotated to `data/audit.1.jsonl` once it passes 5 MB. Both files are client data and are never replaced by updates. If writing an event fails, the error is logged and the action still goes ahead.

---

## Project Structure

```
VynCost/
├── app/
│   ├── (dashboard)/          # All authenticated dashboard pages
│   │   ├── overview/         # MTD spend + daily chart
│   │   ├── explorer/         # Cost drill-down with filters
│   │   ├── recommendations/  # Rightsizing + optimisation
│   │   ├── waste/            # Idle resource cleanup
│   │   ├── anomalies/        # Anomaly detection
│   │   ├── forecast/         # 30/60/90-day forecasting
│   │   ├── commitments/      # RI / Savings Plan coverage
│   │   ├── budgets/          # Budget management
│   │   ├── allocation/       # Team cost allocation
│   │   ├── copilot/          # AI chat interface
│   │   ├── team/             # User management (RBAC)
│   │   └── settings/         # App + AI configuration
│   └── api/                  # All API route handlers
├── lib/
│   ├── simulation/           # Deterministic mock data engine
│   │   ├── index.ts          # Unified router
│   │   ├── seed.ts           # Seeded PRNG
│   │   └── vendors/          # Per-provider simulators (aws/gcp/azure/oci)
│   ├── auth.ts               # JWT session management + RBAC helpers
│   ├── user-store.ts         # Multi-user store with PBKDF2 hashing
│   ├── account-store.ts      # Cloud account CRUD + credential sanitisation
│   ├── settings-store.ts     # App settings persistence
│   ├── copilot-usage.ts      # Daily AI token usage tracking
│   └── utils.ts              # CSV export + shared utilities
├── components/
│   ├── layout/               # Sidebar, Header, DashboardLayout
│   └── ui/                   # Shared UI components
├── middleware.ts              # Auth guard — redirects unauthenticated requests
└── data/                     # Runtime data (gitignored)
```

---

## Security Notes

- **Cloud credentials** are stored in `data/accounts.json` server-side. Secure the host VynCost runs on.
- **Credential sanitisation** — `sanitize()` in `lib/account-store.ts` strips all secret fields before any API response. Credentials are write-only from the browser.
- **`.env.local`** is generated automatically if missing and is git-ignored. Keep its session secret private and back it up securely.
- **Password hashing** — user passwords use PBKDF2 (100,000 iterations, SHA-256) via Node.js built-in `crypto`. No external bcrypt dependency.
- All API routes are protected by JWT session middleware. No anonymous API access.
- Use HTTPS (nginx + Let's Encrypt) in production.
- For AWS, use a dedicated IAM user with **read-only billing permissions**. Never use root credentials or admin keys.
- **`data/`** is in `.gitignore`. Never commit it.

---

## Roadmap

### Implemented
- Live OCI cost and usage data
- On-demand CSV exports in several cost views
- Persisted anomaly acknowledgement

### Planned
- Live AWS, GCP, and Azure billing integrations with scheduled data sync
- Automated budget alerts through Slack, Teams, webhooks, and email, with delivery history
- Approval-based execution of recommendation actions
- Custom tag allocation rules and Kubernetes cost allocation
- Scheduled CSV/PDF reports and Terraform cost estimation
- Prometheus metrics and SSO/OIDC support

---

## Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feat/your-feature`
3. Make your changes
4. Run `npx tsc --noEmit` — must pass with zero errors
5. Commit: `git commit -m "feat: describe your change"`
6. Push and open a pull request

---

## Part of the VynOps Suite

| Product | Purpose | Repo |
|---|---|---|
| **VynOps** | Kubernetes operations platform | [vynops/VynOps](https://github.com/vynops/VynOps) |
| **VynAI** | Ollama fleet manager and AI gateway | [vynops/VynAI](https://github.com/vynops/VynAI) |
| **VynCost** | Cloud cost visibility | [vynops/VynCost](https://github.com/vynops/VynCost) |
| **VynDB** | Database operations | [vynops/VynDB](https://github.com/vynops/VynDB) |
| **VynDC** | Data center management | [vynops/VynDC](https://github.com/vynops/VynDC) |
| **VynCICD** | CI/CD pipeline management | [vynops/VynCICD](https://github.com/vynops/VynCICD) |
| **VynHana** | SAP HANA Database management | [vynops/VynHana](https://github.com/vynops/VynHana) |
| **VynSAP** | SAP ERP management | [vynops/VynSAP](https://github.com/vynops/VynSAP) |


---

## License

MIT — see [LICENSE](LICENSE)

---
