import { createFileRoute } from '@tanstack/react-router'
import { handleDiscordLogin } from '../../../server/handlers/auth'

export const Route = createFileRoute('/login/discord/')({
  server: {
    handlers: {
      GET: ({ request }) => handleDiscordLogin(request),
    },
  },
})
