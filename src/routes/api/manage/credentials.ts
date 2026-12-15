import { createFileRoute } from '@tanstack/react-router'
import { handleManageCredentials } from '../../../server/handlers/auth'

export const Route = createFileRoute('/api/manage/credentials')({
  server: {
    handlers: {
      PUT: ({ request }) => handleManageCredentials(request),
    },
  },
})
