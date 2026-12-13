import { createFileRoute } from '@tanstack/react-router'
import { handleManageAuthStatus } from '../../../../server/handlers/auth'

export const Route = createFileRoute('/api/manage/auth/status')({
  server: {
    handlers: {
      GET: ({ request }) => handleManageAuthStatus(request),
    },
  },
})
