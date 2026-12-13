import '@tanstack/react-start/server-only'
import { AsyncLocalStorage } from 'node:async_hooks'
import type { Bindings } from './config'

const GLOBAL_ENV_KEY = Symbol.for('donate-tanstack:runtime-env')
const g = globalThis as typeof globalThis & {
  [GLOBAL_ENV_KEY]?: AsyncLocalStorage<Bindings>
}
if (!g[GLOBAL_ENV_KEY]) {
  g[GLOBAL_ENV_KEY] = new AsyncLocalStorage<Bindings>()
}
const envStorage = g[GLOBAL_ENV_KEY]

export function runWithRuntimeEnv<T>(
  env: Bindings | undefined,
  fn: () => T,
): T {
  return envStorage.run(env ?? ({}), fn)
}

export function getRuntimeEnv(explicit?: Bindings): Bindings {
  const store = explicit ?? envStorage.getStore()
  const procEnv = (typeof process !== 'undefined' ? process.env : {}) as Record<
    string,
    unknown
  >
  return new Proxy({}, {
    get(_target, prop: string | symbol) {
      if (typeof prop !== 'string') return undefined
      if (store && prop in store) {
        const val = (store as Record<string, unknown>)[prop]
        if (val !== undefined) return val
      }
      return procEnv[prop]
    },
  })
}
