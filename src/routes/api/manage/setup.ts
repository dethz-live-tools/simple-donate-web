import { createFileRoute } from '@tanstack/react-router'
import { handleManageSetup } from '../../../server/handlers/auth'

export const Route = createFileRoute('/api/manage/setup')({
  server: {
    handlers: {
      POST: ({ request }) => handleManageSetup(request),
    },
  },
})
