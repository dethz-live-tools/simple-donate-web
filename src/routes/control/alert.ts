import { createFileRoute } from '@tanstack/react-router'
import { redirectResponse } from '../../server/core/http'

export const Route = createFileRoute('/control/alert')({
  server: {
    handlers: { GET: () => redirectResponse('/overlay/control/alert') },
  },
})
