import { createFileRoute } from '@tanstack/react-router'
import { handleEventsHeartbeat } from '../../../server/handlers/events'

export const Route = createFileRoute('/api/events/heartbeat')({
  server: {
    handlers: {
      GET: ({ request }) => handleEventsHeartbeat(request),
      POST: ({ request }) => handleEventsHeartbeat(request),
    },
  },
})
