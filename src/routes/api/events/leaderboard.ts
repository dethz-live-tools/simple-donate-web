import { createFileRoute } from '@tanstack/react-router'
import { handleEventsLeaderboard } from '../../../server/handlers/events'

export const Route = createFileRoute('/api/events/leaderboard')({
  server: {
    handlers: {
      GET: ({ request }) => handleEventsLeaderboard(request),
    },
  },
})
