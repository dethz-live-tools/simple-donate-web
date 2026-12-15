import { createFileRoute } from '@tanstack/react-router'
import { handleDonateSessionSlipGet } from '../../../../server/handlers/donate'

export const Route = createFileRoute('/api/donate/session/slip')({
  server: {
    handlers: {
      GET: ({ request }) => handleDonateSessionSlipGet(request),
    },
  },
})
