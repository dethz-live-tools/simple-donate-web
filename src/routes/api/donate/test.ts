import { createFileRoute } from '@tanstack/react-router'
import { handleDonateTestPost } from '../../../server/handlers/donate'

export const Route = createFileRoute('/api/donate/test')({
  server: {
    handlers: {
      POST: ({ request }) => handleDonateTestPost(request),
    },
  },
})
