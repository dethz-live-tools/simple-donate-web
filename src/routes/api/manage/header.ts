import { createFileRoute } from '@tanstack/react-router'
import {
  handleManageHeaderGet,
  handleManageHeaderPut,
} from '../../../server/handlers/auth'

export const Route = createFileRoute('/api/manage/header')({
  server: {
    handlers: {
      GET: ({ request }) => handleManageHeaderGet(request),
      PUT: ({ request }) => handleManageHeaderPut(request),
    },
  },
})
