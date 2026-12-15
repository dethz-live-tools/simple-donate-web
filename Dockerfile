FROM oven/bun:1 AS base
WORKDIR /app
RUN mkdir -p /app/.cloudflare/state && chown -R bun:bun /app

USER bun

COPY --chown=bun:bun package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY --chown=bun:bun . .
RUN bun run build

EXPOSE 3000
CMD ["bun", "run", "preview", "--", "--host", "0.0.0.0", "--port", "3000"]
