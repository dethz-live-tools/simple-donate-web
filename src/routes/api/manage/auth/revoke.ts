import { createFileRoute } from '@tanstack/react-router'
import { handleManageAuthRevoke } from '../../../../server/handlers/auth'

export const Route = createFileRoute('/api/manage/auth/revoke')({
  server: {
    handlers: {
      POST: ({ request }) => handleManageAuthRevoke(request),
    },
  },
})
