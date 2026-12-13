import { createFileRoute } from '@tanstack/react-router'
import { handleEventsPoll } from '../../../server/handlers/events'

export const Route = createFileRoute('/api/events/poll')({
  server: {
    handlers: {
      GET: ({ request }) => handleEventsPoll(request),
    },
  },
})
