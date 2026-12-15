import { createFileRoute } from '@tanstack/react-router'
import { handleDonatePost } from '../../../server/handlers/donate'

export const Route = createFileRoute('/api/donate/')({
  server: {
    handlers: {
      POST: ({ request }) => handleDonatePost(request),
    },
  },
})
