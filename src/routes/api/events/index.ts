import { createFileRoute } from '@tanstack/react-router'
import { handleEventsSse } from '../../../server/handlers/events'

export const Route = createFileRoute('/api/events/')({
  server: {
    handlers: {
      GET: ({ request }) => handleEventsSse(request),
    },
  },
})
