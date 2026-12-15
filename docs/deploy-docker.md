# Deploy with Docker (PostgreSQL + Redis)

Docker deployment uses **PostgreSQL + Redis** only (Cloudflare D1 is not used here; see [Cloudflare Workers + D1](deploy-cloudflare.md)).

## 1. Environment

```bash
cp .env.example .env.local
```

Fill in required values in `.env.local` (`SLIP2SURE_API_KEY`, `SESSION_SECRET`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_ALLOWED_USER_IDS`, `TURNSTILE_SECRET_KEY`, etc.).

`docker-compose.yml` sets `POSTGRES_URL=postgresql://donate:donate@postgres:5432/donate` automatically; set `REDIS_URL=redis://redis:6379` when using the Redis service.

## 2. Start

```bash
docker compose up -d --build
```

App runs on `http://localhost:3000`.

## 3. Logs & Stop

```bash
docker compose logs -f app
docker compose down
```
