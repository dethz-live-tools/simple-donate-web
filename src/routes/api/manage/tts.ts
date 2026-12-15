import { createFileRoute } from '@tanstack/react-router'
import { handleManageTtsGet, handleManageTtsPut } from '../../../server/handlers/auth'

export const Route = createFileRoute('/api/manage/tts')({
  server: {
    handlers: {
      GET: ({ request }) => handleManageTtsGet(request),
      PUT: ({ request }) => handleManageTtsPut(request),
    },
  },
})
