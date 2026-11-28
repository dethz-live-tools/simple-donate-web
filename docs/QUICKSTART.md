# Quick Start Guide

Step-by-step setup guide for running Donate Tools using either the **Docker Stack** (self-hosted, no Cloudflare account required) or the **Cloudflare Stack** (Workers + D1).

---

## 1. Prerequisites & Shared Configuration

Before choosing a stack, prepare the following credentials:

- [Slip2Sure Account & API Key](https://app.slip2sure.com) (for bank/PromptPay/TrueMoney slip verification)
- [Discord Application (OAuth2)](https://discord.com/developers/applications) with Client ID, Client Secret, and Redirect URI:
  - Docker local: `http://localhost:4173/auth/discord/callback`
  - Cloudflare local dev: `http://localhost:5173/auth/discord/callback`
  - Production: `https://<your-domain>/auth/discord/callback`
- Optional: [Cloudflare Turnstile](https://dash.cloudflare.com) Site Key & Secret Key for bot protection
- Microsoft Edge Neural TTS is built in with zero API keys required

Copy `.env.example` to `.env` and fill in your values:

```sh
cp .env.example .env
```

Key environment variables in `.env`:

```dotenv
# Slip2Sure Application API Key
SLIP2SURE_API_KEY=your_slip2sure_api_key_here
TTS_ENABLED=true

# Secret key & timeouts for HMAC-SHA256 signing of admin session tokens
SESSION_SECRET=change_me_to_random_secret
SESSION_TIMEOUT=3600
REFRESH_TOKEN_TIMEOUT=604800

# IANA timezone for dashboard timestamps, monthly income chart, and CSV export
TIMEZONE=Asia/Bangkok

# Receiving Account Configuration
VITE_BANK_NAME=KBANK
VITE_BANK_ACCOUNT=123-4-56789-0
VITE_ACCOUNT_NAME=นายสมชาย ใจดี
VITE_PROMPTPAY_ID=0812345678
VITE_TRUEWALLET_ID=0812345678

# Cloudflare Turnstile bot protection (optional)
VITE_TURNSTILE_SITE_KEY=0x4AAAAAAFsDEJrv5csefss-
TURNSTILE_SECRET_KEY=your_turnstile_secret_key

# Discord OAuth2 Configuration
DISCORD_CLIENT_ID=your_discord_client_id
DISCORD_CLIENT_SECRET=your_discord_client_secret
DISCORD_ALLOWED_USER_IDS=123456789012345678
```

---

## 2. Stack A: Docker (Self-Hosted)

Works without a Cloudflare account. The container (`Dockerfile` + `compose.yaml`) runs a local `workerd` instance via `vite preview` on port `4173`, with `CLOUDFLARE_INCLUDE_PROCESS_ENV=true` so all `.env` variables reach the worker automatically (no `.dev.vars` needed).

### Option A1 — Docker + Local D1 (SQLite Volume, Default)

D1 state is persisted in the `d1` Docker volume (`/app/.wrangler/state`) across container rebuilds.

```sh
docker compose up -d --build app
```

- **App URL**: `http://localhost:4173/`
- **Reset database**:
  ```sh
  docker compose down && docker volume rm donate-tool_d1 && docker compose up -d app
  ```

### Option A2 — Docker + PostgreSQL

Set `POSTGRES_URL` in `.env` so the app uses the bundled Postgres 16 container instead of D1 (tables auto-create on first request; the `d1` volume is unused):

```dotenv
POSTGRES_URL=postgresql://donate:donate@postgres:5432/donate
```

Start both services:

```sh
docker compose up -d --build app postgres
```

- **App URL**: `http://localhost:4173/`
- **Data volume**: `pgdata` (`/var/lib/postgresql/data`)

### Reverse Proxy & Custom Domain (Docker)

When running behind a reverse proxy (Caddy, Nginx, Cloudflare Tunnel), set `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS` in `compose.yaml` to your public hostname; otherwise Vite rejects unknown `Host` headers with `403`.

---

## 3. Stack B: Cloudflare Workers + D1 (Serverless)

Requires [Bun](https://bun.sh) (v1.1+) or Node.js (v20+) and a [Cloudflare Account](https://dash.cloudflare.com) with Workers and D1 enabled.

### 1. Install Dependencies

```sh
bun install
```

### 2. Local Development Server

```sh
bun run dev
```

App runs at `http://localhost:5173/`.

### 3. D1 Database & Wrangler Configuration

Create a D1 database and update `d1_databases` in `wrangler.jsonc` with your `database_name` and `database_id`:

```sh
bunx wrangler d1 create donate-tools-db
```

Tables (`donations`, `admins`, `subathon_state`, `discord_whitelist`, `donate_sessions`, `donate_session_chunks`) auto-create on the first request. You can also apply `schema.sql` manually:

```sh
bunx wrangler d1 execute donate-tools-db --file=./schema.sql
```

Place non-secret public variables (`TIMEZONE`, `DISCORD_CLIENT_ID`, `DISCORD_ALLOWED_USER_IDS`, `PROMPTPAY_ID`, etc.) under `"vars"` in `wrangler.jsonc`, then upload sensitive secrets via Wrangler:

```sh
bunx wrangler secret put SLIP2SURE_API_KEY
bunx wrangler secret put SESSION_SECRET
bunx wrangler secret put TURNSTILE_SECRET_KEY
bunx wrangler secret put DISCORD_CLIENT_SECRET
```

Optional secrets:
- `DISCORD_BOT_TOKEN` (resolves Discord usernames automatically when adding operators in `/dashboard/access`)
- `POSTGRES_URL` (if using an external PostgreSQL database instead of D1)

### 4. Deploy to Cloudflare Workers

```sh
bun run deploy
```

---

## 4. Application URLs

Replace `<host>` with `localhost:4173` (Docker), `localhost:5173` (`bun run dev`), or your production domain:

- **Donation Page**: `http://<host>/`
- **Admin Login (Discord OAuth2)**: `http://<host>/login`
- **Streamer Dashboard**: `http://<host>/dashboard` (supports `?page=1&perPage=20`)
- **Configuration (Theme, Header, TTS, Filter)**: `http://<host>/dashboard/config`
- **Discord Access Whitelist**: `http://<host>/dashboard/access`
- **Overlay Controller**: `http://<host>/overlay/control` (sub-pages: `/alert`, `/leaderboard`, `/countdown`, `/subathon`, `/music`; alias `/control`)
- **OBS Donation Alert Overlay**: `http://<host>/overlay` (or `/overlay/alert`)
- **OBS Leaderboard Overlay**: `http://<host>/overlay/leaderboard?limit=5`
- **OBS Countdown Overlay**: `http://<host>/overlay/countdown?minutes=10`
- **OBS Subathon Marathon Overlay**: `http://<host>/overlay/subathon?hours=2&sec_per_thb=6` (alias `/overlay/submatron`)
- **OBS Music Player Overlay**: `http://<host>/overlay/music`

---

## 5. Next Steps

- [API Reference](./API.md) — Comprehensive documentation of all donation, SSE, TikTok, and management endpoints.
- [Database Layer](./DATABASE.md) — Drizzle ORM setup, D1 vs. PostgreSQL selection, and schema details.
- [Setup & Architecture](./README.md) — Environment variables, error codes, and security threat model.
- [OBS Studio Setup](./README.md#4-obs-studio-setup) — Configure your OBS Browser Sources for streaming.
