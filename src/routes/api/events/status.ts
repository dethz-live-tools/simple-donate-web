import { createFileRoute } from '@tanstack/react-router'
import { handleEventsStatus } from '../../../server/handlers/events'

export const Route = createFileRoute('/api/events/status')({
  server: {
    handlers: {
      GET: () => handleEventsStatus(),
    },
  },
})
