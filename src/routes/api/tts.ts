import { createFileRoute } from '@tanstack/react-router'
import { handleTtsPreview } from '../../server/handlers/tts'

export const Route = createFileRoute('/api/tts')({
  server: {
    handlers: {
      GET: ({ request }) => handleTtsPreview(request),
      POST: ({ request }) => handleTtsPreview(request),
    },
  },
})
