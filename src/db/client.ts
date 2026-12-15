import '@tanstack/react-start/server-only'
import { drizzle as d1Drizzle } from 'drizzle-orm/d1'
import {
  admins,
  discordWhitelist,
  donateSessionChunks,
  donateSessions,
  donations,
  subathonState,
} from './schema'

const schema = {
  admins,
  donations,
  subathonState,
  discordWhitelist,
  donateSessions,
  donateSessionChunks,
}

type Row = Record<string, unknown>
type SelectChain = PromiseLike<Row[]> & {
  where: (c: unknown) => SelectChain
  groupBy: (c: unknown) => SelectChain
  orderBy: (c: unknown) => SelectChain
  limit: (n: number) => SelectChain
  offset: (n: number) => SelectChain
}
type MutateChain = PromiseLike<Row[]> & {
  returning: (f?: unknown) => MutateChain
}

export type D1Like = {
  prepare: (q: string) => {
    bind: (...args: unknown[]) => {
      run: () => Promise<unknown>
      all: () => Promise<unknown>
      first: () => Promise<unknown>
      raw: () => Promise<unknown>
    }
  }
}

export type AppDatabase = {
  dialect: 'd1'
  select: (fields?: Record<string, unknown>) => {
    from: (t: unknown) => SelectChain
  }
  insert: (t: unknown) => {
    values: (row: Record<string, unknown>) => MutateChain & {
      onConflictDoNothing: () => MutateChain
      onConflictDoUpdate: (c: unknown) => MutateChain
    }
  }
  update: (t: unknown) => {
    set: (row: Record<string, unknown>) => {
      where: (c: unknown) => MutateChain
    }
  }
  delete: (t: unknown) => { where: (c: unknown) => MutateChain }
  execute: (q: unknown) => Promise<unknown>
}

const d1Cache = new WeakMap<D1Like, AppDatabase>()

export function getDb(env?: { DB?: D1Like | null }): AppDatabase {
  if (env?.DB) {
    let cached = d1Cache.get(env.DB)
    if (!cached) {
      cached = createD1Db(env.DB)
      d1Cache.set(env.DB, cached)
    }
    return cached
  }
  throw new Error(
    'No Cloudflare D1 database binding configured: bind DB in cloudflare.config.ts',
  )
}

function createD1Db(client: D1Like): AppDatabase {
  const d1 = d1Drizzle(client as never, { schema })
  return {
    dialect: 'd1',
    select: (f) => ({
      from: (t: unknown) =>
        d1.select(f as never).from(t as never) as unknown as SelectChain,
    }),
    insert: (t: unknown) =>
      d1.insert(t as never) as unknown as ReturnType<AppDatabase['insert']>,
    update: (t: unknown) =>
      d1.update(t as never) as unknown as ReturnType<AppDatabase['update']>,
    delete: (t: unknown) =>
      d1.delete(t as never) as unknown as ReturnType<AppDatabase['delete']>,
    execute: (q) => {
      const runner = (
        d1 as unknown as { run?: (q: unknown) => Promise<unknown> }
      ).run
      return typeof runner === 'function'
        ? runner.call(d1, q)
        : Promise.resolve()
    },
  }
}
