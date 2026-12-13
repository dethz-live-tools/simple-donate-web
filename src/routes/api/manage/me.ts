import { createFileRoute } from '@tanstack/react-router'
import { handleManageMe } from '../../../server/handlers/auth'

export const Route = createFileRoute('/api/manage/me')({
  server: {
    handlers: {
      GET: ({ request }) => handleManageMe(request),
    },
  },
})
