# Haven

**The home for all your transactions.**

Haven is a personal expense tracker that reads your bank alert emails. Connect Gmail (read-only), and it imports every payment from your HDFC Bank alerts, sorts it, and remembers how you tag each vendor. Tag Swiggy once and every past and future Swiggy payment follows.

<p align="center">
  <img width="900" alt="Haven's landing page" src="assets/screenshots/landing.png" />
</p>

## What it does

- **Imports payments from Gmail.** A background worker reads your HDFC Bank alert emails (UPI, debit and credit card, account transfers) and turns each one into a payment, with the account or card it came from.
- **Tag once, it applies everywhere.** Tagging a payment saves a rule for that vendor, and its other payments follow. Anything you tagged by hand is never overwritten.
- **Shows where the money went.** Money in, out and net per month, spending by category, and a heatmap of every day in the range you pick.
- **Keyboard-first tagging.** Start typing on any row to tag it, press enter to save and move to the next.
- **Guesses the rest, if you want.** An optional AI step tags payments from vendors you have never tagged, marked "ai" so you can tell. Your own tags always win. Only the vendor's name, its UPI ID and whether money went in or out are sent, never amounts, dates or email text.
- **Try it without signing up.** A shared demo runs the real dashboard on a fictional ledger.

Privacy is built into the data model: Gmail access is read-only, only the last 4 digits of any account or card are ever stored, refresh tokens are encrypted, and disconnecting revokes access at Google.

## Screenshots

### 1. The ledger

<img width="900"  alt="image" src="https://github.com/user-attachments/assets/cfa6bffa-6a6e-4714-8ca1-3348e60bb442" />

<img width="900" alt="image" src="https://github.com/user-attachments/assets/d4142f58-a017-418d-8bc4-cd870c2bf781" />

### 2. Transactions

<img width="900" alt="The ledger: accounts, monthly in and out, and spending by category" src="assets/screenshots/ledger.png" />

<img width="900" alt="The transactions table with categories, filters and vendor rules" src="assets/screenshots/transactions.png" />

## How it works

```mermaid
flowchart LR
    Web["Web app<br/>(React, Vite)"] -- REST --> API["Express API"]
    API --> PG[("Postgres")]
    API --> Q[("Redis · BullMQ")]
    Q --> W["Worker"]
    W --> Gmail["Gmail (read-only)"]
    W --> PG
    W -. optional .-> LLM["LLM (AI tagging)"]
```

1. A repeating job queues a sync for every connected user (every 6 hours by default). You can also sync on demand.
2. The worker lists new HDFC alert emails, turns each into plain text, and runs it through a set of regex parsers, one per alert format. Account and card numbers are cut down to their last 4 digits before anything is stored.
3. Each payment is saved and tagged by your vendor rules. Emails no parser recognises are kept (redacted) so new formats can be added later.
4. If AI tagging is on, a second queue tags payments from vendors that still have no rule, asking about each vendor at most once.
5. The web app loads everything it needs to draw the page in one request, and tagging a payment updates the vendor's other payments in one statement.

## Tech stack

| | |
|---|---|
| **Web app** | React 19, Vite, TypeScript, Tailwind CSS 4, Radix (shadcn/ui), Motion, ECharts |
| **API** | Node.js, Express 5, TypeScript, Zod |
| **Data** | PostgreSQL with Prisma 7 |
| **Jobs** | BullMQ on Redis, Bull Board |
| **Gmail** | Google OAuth (`gmail.readonly`), googleapis |
| **AI tagging** | Optional. Any OpenAI-compatible chat API (Gemini by default) |

## Getting started

You'll need Node.js 22, PostgreSQL 14+, Redis 6.2+, and a Google Cloud OAuth client with the Gmail API enabled. An API key for AI tagging is optional.

If you don't have Postgres and Redis installed, Docker can run both:

```bash
docker run -d --name haven-postgres -e POSTGRES_USER=spend -e POSTGRES_PASSWORD=spend -e POSTGRES_DB=spend -p 5432:5432 postgres:16
```

```bash
docker run -d --name haven-redis -p 6379:6379 redis:7
```

### Google OAuth

1. In the [Google Cloud Console](https://console.cloud.google.com/), create a project and enable the **Gmail API**.
2. Set up the **OAuth consent screen** with the scope `https://www.googleapis.com/auth/gmail.readonly`, and add the Gmail address you'll connect as a test user.
3. Create an **OAuth client ID** of type **Web application**, with the redirect URI `http://localhost:5173/api/google/callback`.

While the app is in testing mode, Google expires refresh tokens after 7 days, and Haven will ask you to reconnect.

### API

```bash
cd api
cp .env.example .env
```

Fill in `.env`: `JWT_SECRET` (a long random string), `TOKEN_ENCRYPTION_KEY` (from `openssl rand -base64 32`), `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and a username and password for the queue dashboard. For AI tagging, also set `AI_API_KEY` and `AI_MODEL`. Every variable is explained in [`.env.example`](api/.env.example).

```bash
npm install
```

```bash
npx prisma db push
```

```bash
npm run dev
```

This starts the API on `http://localhost:8000` and the sync worker. The job dashboard is at `/admin/queues`.

### Web app

```bash
cd client
```

```bash
npm install
```

```bash
npm run dev
```

Open `http://localhost:5173`, create an account, and connect Gmail from the profile menu. The first sync imports your whole history.

### Demo without a backend

```bash
cd client
```

```bash
npm run build:static
```

This builds a version with no API at all: every request is answered in the browser from the same fictional ledger as the shared demo. Host `client/dist` on any static host. The routing rules for Netlify, Vercel and Cloudflare Pages are included.

## Project structure

```
api/              Express API, BullMQ workers
  prisma/         database schema
  src/
    parsers/      one regex parser per HDFC alert format
    queue/        Gmail sync, AI tagging, account relinking
    services/     cash flow, read models, tagging
    data/         category taxonomy, demo ledger
client/           web app
  src/
    pages/        the ledger and sign-in
    components/   overview, summary, heatmap, transactions
    landing/      the landing page (prerendered at build)
    demo/         the in-browser API for static builds
```
