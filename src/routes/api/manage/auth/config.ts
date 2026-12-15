import { createFileRoute } from '@tanstack/react-router'
import { handleManageAuthConfig } from '../../../../server/handlers/auth'

export const Route = createFileRoute('/api/manage/auth/config')({
  server: {
    handlers: {
      PUT: ({ request }) => handleManageAuthConfig(request),
    },
  },
})
