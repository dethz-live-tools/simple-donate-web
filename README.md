# donate-tanstack

Donation, dashboard, and stream overlay application built with TanStack Start, Tailwind CSS v4 (Catppuccin Macchiato), Drizzle ORM, and Cloudflare Workers / D1.

## Docs

- [Getting Started](docs/getting-started.md)
- [App Flow & Architecture](docs/architecture.md)

## Scripts

- `bun run dev` — Start Vite dev server on port 3000 (loads `cloudflare.vars.json` + `.dev.vars` / `.env.local`)
- `bun run build` — Build for production
- `bun test` — Run tests
- `bun run lint` — Run ESLint
- `bun run format` — Format with Prettier and fix ESLint issues
- `bun run check` — Check formatting with Prettier

## Deployment

- [Cloudflare Workers + D1](docs/deploy-cloudflare.md)
- [Docker (Local D1)](docs/deploy-docker.md)
