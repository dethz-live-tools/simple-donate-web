import { createFileRoute } from '@tanstack/react-router'
import {
  handleManageThemeGet,
  handleManageThemePut,
} from '../../../server/handlers/auth'

export const Route = createFileRoute('/api/manage/theme')({
  server: {
    handlers: {
      GET: ({ request }) => handleManageThemeGet(request),
      PUT: ({ request }) => handleManageThemePut(request),
    },
  },
})
