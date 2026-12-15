import { createFileRoute } from '@tanstack/react-router'
import { redirectResponse } from '../../server/core/http'

export const Route = createFileRoute('/control/countdown')({
  server: {
    handlers: { GET: () => redirectResponse('/overlay/control/countdown') },
  },
})
