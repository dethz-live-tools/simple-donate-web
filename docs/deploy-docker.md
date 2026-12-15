# Deploy with Docker (Local D1)

Uses `Dockerfile` and `docker-compose.yml` with persisted local Cloudflare D1 SQLite state in `/app/.cloudflare/state`.

## 1. Environment

```bash
cp .env.example .env.local
```

Fill in required values in `.env.local` (`SLIP2SURE_API_KEY`, `SESSION_SECRET`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_ALLOWED_USER_IDS`, `TURNSTILE_SECRET_KEY`, etc.).

## 2. Start

```bash
docker compose up -d --build
```

The container builds with `.env.local` variables and runs `bun run preview` on `http://localhost:3000`. Database state persists in the `cloudflare_state` volume.

## 3. Logs & Stop

```bash
docker compose logs -f app
docker compose down
```
