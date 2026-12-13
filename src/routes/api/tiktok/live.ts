import { createFileRoute } from '@tanstack/react-router'
import { handleTikTokLiveStatusWebhook } from '../../../server/handlers/tiktok'

export const Route = createFileRoute('/api/tiktok/live')({
  server: {
    handlers: {
      GET: ({ request }) => handleTikTokLiveStatusWebhook(request),
      POST: ({ request }) => handleTikTokLiveStatusWebhook(request),
    },
  },
})
