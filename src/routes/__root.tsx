import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRoute,
  useRouterState,
} from '@tanstack/react-router'
import { TanStackDevtools } from '@tanstack/react-devtools'
import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools'
import { AppProvider } from '../components/AppProvider'
import { getRootShellData } from '../server/loaders/pages'
import appCss from '../styles.css?url'

const OVERLAY_PATH_RE =
  /^\/overlay(\/(alert|leaderboard|countdown|subathon|music))?\/?$/

export const Route = createRootRoute({
  loader: () => getRootShellData(),
  head: ({ loaderData }) => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: loaderData?.siteTitle.trim() || 'Donate Tools' },
    ],
    links: [
      { rel: 'icon', href: '/favicon.ico' },
      { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
      {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@400;500;600;700&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap',
      },
      { rel: 'stylesheet', href: appCss },
    ],
  }),
  component: RootComponent,
})

function RootComponent() {
  const data = Route.useLoaderData()
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const isOverlay = OVERLAY_PATH_RE.test(pathname)

  return (
    <html
      lang={data.lang}
      data-flavor={data.themeFlavor}
      data-accent={data.themeAccent}
    >
      <head>
        <HeadContent />
      </head>
      <body className={isOverlay ? 'overlay-body' : undefined}>
        <AppProvider
          initialLang={data.lang}
          initialFlavor={data.themeFlavor}
          initialAccent={data.themeAccent}
          initialSiteTitle={data.siteTitle}
          timezone={data.timezone}
        >
          <Outlet />
        </AppProvider>
        {import.meta.env.DEV && !isOverlay && (
          <TanStackDevtools
            config={{ position: 'bottom-right' }}
            plugins={[
              {
                name: 'Tanstack Router',
                render: <TanStackRouterDevtoolsPanel />,
              },
            ]}
          />
        )}
        <Scripts />
      </body>
    </html>
  )
}
