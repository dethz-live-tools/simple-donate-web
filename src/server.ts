import {
  createServerEntry,
  createStartHandler,
  defaultStreamHandler,
} from '@tanstack/react-start/server'
import type { Bindings } from './server/core/config'
import { runWithRuntimeEnv } from './server/core/env'

const startEntry = createServerEntry({
  fetch: createStartHandler(defaultStreamHandler),
})

export default {
  fetch(request: Request, env?: Bindings) {
    return runWithRuntimeEnv(env, () => startEntry.fetch(request))
  },
}
