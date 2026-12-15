import { createFileRoute } from '@tanstack/react-router'
import { handleEventsControl } from '../../../server/handlers/events'

export const Route = createFileRoute('/api/events/control')({
  server: {
    handlers: {
      POST: ({ request }) => handleEventsControl(request),
    },
  },
})
