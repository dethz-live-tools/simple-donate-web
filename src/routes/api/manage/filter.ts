import { createFileRoute } from '@tanstack/react-router'
import {
  handleManageFilterGet,
  handleManageFilterPut,
} from '../../../server/handlers/auth'

export const Route = createFileRoute('/api/manage/filter')({
  server: {
    handlers: {
      GET: ({ request }) => handleManageFilterGet(request),
      PUT: ({ request }) => handleManageFilterPut(request),
    },
  },
})
