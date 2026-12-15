import { createFileRoute } from '@tanstack/react-router'
import {
  handleManageSlipGet,
  handleManageSlipPut,
} from '../../../server/handlers/auth'

export const Route = createFileRoute('/api/manage/slip')({
  server: {
    handlers: {
      GET: ({ request }) => handleManageSlipGet(request),
      PUT: ({ request }) => handleManageSlipPut(request),
    },
  },
})
