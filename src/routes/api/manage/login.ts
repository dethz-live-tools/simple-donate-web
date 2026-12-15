import { createFileRoute } from '@tanstack/react-router'
import { handleManageLogin } from '../../../server/handlers/auth'

export const Route = createFileRoute('/api/manage/login')({
  server: {
    handlers: {
      POST: ({ request }) => handleManageLogin(request),
    },
  },
})
