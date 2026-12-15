import { createFileRoute } from '@tanstack/react-router'
import {
  handleManageSubathonGet,
  handleManageSubathonPut,
} from '../../../server/handlers/auth'

export const Route = createFileRoute('/api/manage/subathon')({
  server: {
    handlers: {
      GET: ({ request }) => handleManageSubathonGet(request),
      PUT: ({ request }) => handleManageSubathonPut(request),
    },
  },
})
