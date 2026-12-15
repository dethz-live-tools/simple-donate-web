import { createFileRoute } from '@tanstack/react-router'
import { handleManageAuthRefresh } from '../../../../server/handlers/auth'

export const Route = createFileRoute('/api/manage/auth/refresh')({
  server: {
    handlers: {
      POST: ({ request }) => handleManageAuthRefresh(request),
    },
  },
})
