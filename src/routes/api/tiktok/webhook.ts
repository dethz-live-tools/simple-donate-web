import { createFileRoute } from '@tanstack/react-router'
import { handleTikTokGiftWebhook } from '../../../server/handlers/tiktok'

export const Route = createFileRoute('/api/tiktok/webhook')({
  server: {
    handlers: {
      GET: ({ request }) => handleTikTokGiftWebhook(request),
      POST: ({ request }) => handleTikTokGiftWebhook(request),
    },
  },
})
