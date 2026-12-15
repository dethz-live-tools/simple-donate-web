import { createFileRoute } from '@tanstack/react-router'
import { redirectResponse } from '../server/core/http'

export const Route = createFileRoute('/setup')({
  server: {
    handlers: {
      GET: () => redirectResponse('/login'),
      POST: () => redirectResponse('/auth/discord'),
    },
  },
})
