import { createFileRoute } from '@tanstack/react-router'
import { handleManageDonationsExport } from '../../../../server/handlers/auth'

export const Route = createFileRoute('/api/manage/donations/export')({
  server: {
    handlers: {
      GET: ({ request }) => handleManageDonationsExport(request),
    },
  },
})
