import { createFileRoute } from '@tanstack/react-router'
import { handleEventsSubathon } from '../../../server/handlers/events'

export const Route = createFileRoute('/api/events/subathon')({
  server: {
    handlers: {
      GET: () => handleEventsSubathon(),
    },
  },
})
