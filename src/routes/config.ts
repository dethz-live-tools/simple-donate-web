import { createFileRoute } from '@tanstack/react-router'
import { redirectResponse } from '../server/core/http'

export const Route = createFileRoute('/config')({
  server: { handlers: { GET: () => redirectResponse('/dashboard/config') } },
})
