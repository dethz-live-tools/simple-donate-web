# Deploy to Cloudflare Workers + D1

Configured via `cloudflare.config.ts` (`entrypoint: './src/server.ts'`).

## 1. Public Vars & Secrets

- Copy `cloudflare.vars.example.json` to `cloudflare.vars.json` (gitignored) for non-secret Worker vars (`ACCOUNT_NAME`, `PROMPTPAY_ID`, `TURNSTILE_SITE_KEY`, `DISCORD_CLIENT_ID`, `DISCORD_ALLOWED_USER_IDS`, `TIMEZONE`, etc.).
- Set required secrets (`DISCORD_CLIENT_SECRET`, `SESSION_SECRET`, `TURNSTILE_SECRET_KEY`) via Cloudflare Workers Dashboard, `bunx cf workers secrets put <NAME>`, or `bunx cf deploy --secrets-file <secrets-only-file>`.
- Slip verification provider and API key are configured in `/dashboard/config` and stored in Cloudflare D1 (recommended: Slip2Sure — `https://slip2sure.com`; `SLIP2SURE_API_KEY` env secret remains an optional fallback).
  - Do **not** pass `.env.local` copied from `.env.example` to `--secrets-file`, because `.env.example` includes public keys and empty optional keys that collide with `cloudflare.vars.json`.

## 2. Database (Cloudflare D1)

Cloudflare deployment uses **Cloudflare D1** only (`DB` binding in `cloudflare.config.ts`). For PostgreSQL + Redis, see [Docker](deploy-docker.md).

```bash
bunx cf d1 create --name donate-tanstack-db
bun run db:generate
bun run db:migrate:local <database-id>
bun run db:migrate:remote <database-id>
```

(`cf d1 migrations apply` requires the D1 database UUID.)

## 3. Deploy

### Local CLI

```bash
bunx cf auth login
bun run cf-typegen
bun run deploy
```

### Workers Builds (Git Integration)

- **Build command**: `bun run build`
- **Deploy command**: `bunx cf deploy --prebuilt` (or `cf deploy`)
- **Build variables** (optional):
  - `BUN_VERSION`: `1.4.4`
  - If CI lockfile auto-install mismatches `bun.lock`, set `SKIP_DEPENDENCY_INSTALL=true` and use build command `bun install --frozen-lockfile && bun run build`.
- **Important**: `cloudflare.vars.json` is gitignored and `cf deploy` does not preserve Dashboard plain-text vars (`keepVars: false`). Set public vars from `cloudflare.vars.example.json` as Workers Builds **Build variables** (read by `cloudflare.config.ts`) or store them as **Workers Secrets** in the Dashboard.
