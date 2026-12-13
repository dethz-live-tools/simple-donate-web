import { createFileRoute } from '@tanstack/react-router'
import {
  handleManageAccessDelete,
  handleManageAccessPatch,
} from '../../../../server/handlers/auth'

export const Route = createFileRoute('/api/manage/access/$id')({
  server: {
    handlers: {
      PATCH: ({ request, params }) =>
        handleManageAccessPatch(request, params.id),
      DELETE: ({ request, params }) =>
        handleManageAccessDelete(request, params.id),
    },
  },
})
