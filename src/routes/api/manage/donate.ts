import { createFileRoute } from '@tanstack/react-router'
import {
  handleManageDonateGet,
  handleManageDonatePut,
} from '../../../server/handlers/auth'

export const Route = createFileRoute('/api/manage/donate')({
  server: {
    handlers: {
      GET: ({ request }) => handleManageDonateGet(request),
      PUT: ({ request }) => handleManageDonatePut(request),
    },
  },
})
