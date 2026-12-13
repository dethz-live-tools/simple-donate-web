import { createFileRoute } from '@tanstack/react-router'
import { handleDiscordCallback } from '../../../server/handlers/auth'

export const Route = createFileRoute('/auth/discord/callback')({
  server: {
    handlers: {
      GET: ({ request }) => handleDiscordCallback(request),
    },
  },
})
