import { createFileRoute } from '@tanstack/react-router'
import { handleManageOverlayGet } from '../../../../server/handlers/auth'

export const Route = createFileRoute('/api/manage/overlay/')({
  server: {
    handlers: {
      GET: ({ request }) => handleManageOverlayGet(request),
    },
  },
})
