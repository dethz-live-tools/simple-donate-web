import { createFileRoute } from '@tanstack/react-router'
import { handleManageDonationsGet } from '../../../../server/handlers/auth'

export const Route = createFileRoute('/api/manage/donations/')({
  server: {
    handlers: {
      GET: ({ request }) => handleManageDonationsGet(request),
    },
  },
})
