import { createFileRoute } from '@tanstack/react-router'
import { handleLogoutRedirect } from '../server/handlers/auth'

export const Route = createFileRoute('/logout')({
  server: {
    handlers: {
      POST: ({ request }) => handleLogoutRedirect(request),
    },
  },
})
