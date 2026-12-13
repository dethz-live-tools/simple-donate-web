import { createFileRoute } from '@tanstack/react-router'
import { handleTikTokConfig } from '../../../server/handlers/tiktok'

export const Route = createFileRoute('/api/tiktok/config')({
  server: {
    handlers: {
      GET: ({ request }) => handleTikTokConfig(request),
    },
  },
})
