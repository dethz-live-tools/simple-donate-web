import { createFileRoute } from '@tanstack/react-router'
import { handleManageOverlayControl } from '../../../../server/handlers/auth'

export const Route = createFileRoute('/api/manage/overlay/control')({
  server: {
    handlers: {
      POST: ({ request }) => handleManageOverlayControl(request),
    },
  },
})
