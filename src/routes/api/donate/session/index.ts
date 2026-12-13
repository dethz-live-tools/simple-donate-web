import { createFileRoute } from '@tanstack/react-router'
import {
  handleDonateSessionGet,
  handleDonateSessionPost,
} from '../../../../server/handlers/donate'

export const Route = createFileRoute('/api/donate/session/')({
  server: {
    handlers: {
      GET: ({ request }) => handleDonateSessionGet(request),
      POST: ({ request }) => handleDonateSessionPost(request),
    },
  },
})
