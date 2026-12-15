import { createFileRoute } from '@tanstack/react-router'
import { handleManageDonationDelete } from '../../../../server/handlers/auth'

export const Route = createFileRoute('/api/manage/donations/$id')({
  server: {
    handlers: {
      DELETE: ({ request, params }) =>
        handleManageDonationDelete(request, params.id),
    },
  },
})
