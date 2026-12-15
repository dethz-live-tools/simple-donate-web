import { createFileRoute } from '@tanstack/react-router'
import { redirectResponse } from '../../server/core/http'

export const Route = createFileRoute('/overlay/submatron')({
  server: { handlers: { GET: () => redirectResponse('/overlay/subathon') } },
})
