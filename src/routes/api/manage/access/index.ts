import { createFileRoute } from '@tanstack/react-router'
import {
  handleManageAccessGet,
  handleManageAccessPost,
} from '../../../../server/handlers/auth'

export const Route = createFileRoute('/api/manage/access/')({
  server: {
    handlers: {
      GET: ({ request }) => handleManageAccessGet(request),
      POST: ({ request }) => handleManageAccessPost(request),
    },
  },
})
