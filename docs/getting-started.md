# Getting Started

1. Install dependencies:

```bash
bun install
```

2. Configure local environment variables:

```bash
cp cloudflare.vars.example.json cloudflare.vars.json
cp .env.example .dev.vars
```

(Or use `.env.local` for secrets; if `.dev.vars` exists, `@cloudflare/vite-plugin` loads `.dev.vars` instead of `.env.local`.)

3. Start the dev server:

```bash
bun run dev
```
