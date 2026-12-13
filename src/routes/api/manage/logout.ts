import { createFileRoute } from '@tanstack/react-router'
import { handleManageLogout } from '../../../server/handlers/auth'

export const Route = createFileRoute('/api/manage/logout')({
  server: {
    handlers: {
      POST: ({ request }) => handleManageLogout(request),
    },
  },
})
