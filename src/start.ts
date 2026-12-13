import {
  createCsrfMiddleware,
  createMiddleware,
  createStart,
} from '@tanstack/react-start'
import { verifyCsrf, withSecurityHeaders } from './server/core/http'

const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === 'serverFn',
})

const apiSecurityMiddleware = createMiddleware().server(
  async ({ next, request }) => {
    const pathname = new URL(request.url).pathname
    if (!pathname.startsWith('/_serverFn/')) {
      const csrfErr = verifyCsrf(request)
      if (csrfErr) {
        return withSecurityHeaders(csrfErr)
      }
    }
    const result = await next()
    if (result.response instanceof Response) {
      return {
        ...result,
        response: withSecurityHeaders(result.response),
      }
    }
    return result
  },
)

export const startInstance = createStart(() => ({
  requestMiddleware: [csrfMiddleware, apiSecurityMiddleware],
}))
