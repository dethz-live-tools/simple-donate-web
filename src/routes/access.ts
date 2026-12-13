import { createFileRoute } from '@tanstack/react-router'
import { redirectResponse } from '../server/core/http'

export const Route = createFileRoute('/access')({
  server: { handlers: { GET: () => redirectResponse('/dashboard/access') } },
})
