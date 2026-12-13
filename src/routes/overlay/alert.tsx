import { createFileRoute } from '@tanstack/react-router'
import { AlertOverlayView } from '../../components/AlertOverlayView'
import { getAlertOverlayData } from '../../server/loaders/pages'

const isTransparent = (s: Record<string, unknown>) =>
  s.transparent === '1' ||
  s.transparent === 'true' ||
  s.transparent === true ||
  s.bg === 'transparent'

export const Route = createFileRoute('/overlay/alert')({
  validateSearch: (search: Record<string, unknown>) => ({
    transparent: isTransparent(search),
  }),
  loader: () => getAlertOverlayData(),
  component: AlertOverlayRoute,
})

function AlertOverlayRoute() {
  const { ttsEnabled } = Route.useLoaderData()
  const { transparent } = Route.useSearch()
  return (
    <AlertOverlayView
      initialTtsEnabled={ttsEnabled}
      initialTransparent={transparent}
    />
  )
}
