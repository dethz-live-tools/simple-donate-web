import * as Sentry from '@sentry/tanstackstart-react'
import { redirect } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { getDb } from '../../db/client'
import type { Locale } from '../../i18n'
import {
  checkPagePermission,
  getEnvAllowedDiscordIds,
  getTikTokWebhookKey,
} from '../handlers/auth'
import { getConfig, getPublicDonateConfig, resolveTimezone } from '../core/config'
import {
  aggregateDailyDonations,
  getAdmin,
  getLeaderboard,
  getSlipVerifyConfig,
  getSubathonState,
  listAllNonTestDonations,
  listDiscordWhitelist,
  toPublicSlipVerifySettings,
  toPublicTtsSettings,
} from '../db/queries'
import type {
  CatppuccinAccent,
  CatppuccinFlavor,
  DailyDonationSummary,
  DiscordPermission,
  DiscordWhitelistEntry,
  FilterSettings,
  HeaderSettings,
  LeaderboardEntry,
  PublicSlipVerifySettings,
  PublicTtsSettings,
  SubathonState,
  ThemeSettings,
} from '../db/queries'
import { getRuntimeEnv } from '../core/env'
import {
  getOverlayStatus,
  isOverlayOnline,
  resolveDonateEnabled,
  resolveFilterConfig,
  resolveHeaderConfig,
  resolveThemeConfig,
  resolveTtsConfig,
  resolveTtsEnabled
  
  
} from '../handlers/events'
import type {DonateEvent, OverlayStatus} from '../handlers/events';
import { getRequestLocale } from '../core/http'

export type RootShellData = {
  lang: Locale
  timezone: string
  themeFlavor: CatppuccinFlavor
  themeAccent: CatppuccinAccent
  siteTitle: string
}

export const getRootShellData = createServerFn({ method: 'GET' }).handler(
  async (): Promise<RootShellData> => {
    return Sentry.startSpan({ name: 'getRootShellData' }, async () => {
      const request = getRequest()
      const env = getRuntimeEnv()
      const lang = getRequestLocale(request, env)
      const timezone = resolveTimezone(env)
      let themeFlavor: CatppuccinFlavor = 'macchiato'
      let themeAccent: CatppuccinAccent = 'blue'
      let siteTitle = ''
      try {
        const [theme, header] = await Promise.all([
          resolveThemeConfig(env),
          resolveHeaderConfig(env),
        ])
        themeFlavor = theme.flavor
        themeAccent = theme.accent
        siteTitle = header.siteTitle
      } catch {}
      return { lang, timezone, themeFlavor, themeAccent, siteTitle }
    })
  },
)

export const getHomePageData = createServerFn({ method: 'GET' }).handler(
  async () => {
    return Sentry.startSpan({ name: 'getHomePageData' }, async () => {
      const request = getRequest()
      const env = getRuntimeEnv()
      const lang = getRequestLocale(request, env)
      const config = getPublicDonateConfig(env)
      let donateEnabled = false
      let header: HeaderSettings = {
        siteTitle: '',
        headerTitle: '',
        headerSubtitle: '',
      }
      try {
        ;[donateEnabled, header] = await Promise.all([
          resolveDonateEnabled(env),
          resolveHeaderConfig(env),
        ])
      } catch {}
      return {
        config,
        overlayOnline: isOverlayOnline(),
        donateEnabled,
        header,
        lang,
      }
    })
  },
)

export const getLoginPageData = createServerFn({ method: 'GET' }).handler(
  async () => {
    return Sentry.startSpan({ name: 'getLoginPageData' }, async () => {
      const request = getRequest()
      const env = getRuntimeEnv()
      const lang = getRequestLocale(request, env)
      const clientId = String(
        env.DISCORD_CLIENT_ID || env.VITE_DISCORD_CLIENT_ID || '',
      ).trim()
      const clientSecret = String(env.DISCORD_CLIENT_SECRET || '').trim()
      const configured = Boolean(clientId && clientSecret)
      return { configured, lang }
    })
  },
)

export type DashboardLoaderData = {
  items: DonateEvent[]
  page: number
  perPage: number
  totalPages: number
  dailyCounts: DailyDonationSummary[]
  totalStats: { count: number; totalAmount: number }
  timezone: string
  overlayStatus: OverlayStatus
  permissions: DiscordPermission[]
  sessionTimeoutMs: number
  lang: Locale
}

export const getDashboardPageData = createServerFn({ method: 'GET' })
  .validator((input?: { page?: number; perPage?: number }) => input ?? {})
  .handler(async ({ data }): Promise<DashboardLoaderData> => {
    return Sentry.startSpan({ name: 'getDashboardPageData' }, async () => {
      const request = getRequest()
      const env = getRuntimeEnv()
      const guard = await checkPagePermission(request, env, 'dashboard')
      if (!guard.ok) throw redirect({ href: guard.redirectTo })

      const tz = resolveTimezone(env)
      const lang = getRequestLocale(request, env)
      const [allDonations] = await Promise.all([
        listAllNonTestDonations(getDb(env)),
        resolveTtsConfig(env),
        resolveFilterConfig(env),
        resolveDonateEnabled(env),
        resolveThemeConfig(env),
        resolveHeaderConfig(env),
      ])
      const allowedPerPage = [10, 20, 50, 100]
      const rawPerPage = Number(data.perPage)
      const perPage = allowedPerPage.includes(rawPerPage) ? rawPerPage : 20
      const totalPages = Math.max(1, Math.ceil(allDonations.length / perPage))
      const rawPage = Math.floor(Number(data.page) || 1)
      const page = Math.max(1, Math.min(totalPages, rawPage))
      const startIdx = (page - 1) * perPage
      const dailyCounts = aggregateDailyDonations(allDonations, tz)
      const totalStats = {
        count: allDonations.length,
        totalAmount: allDonations.reduce((s, d) => s + d.amount, 0),
      }
      return {
        items: allDonations.slice(startIdx, startIdx + perPage),
        page,
        perPage,
        totalPages,
        dailyCounts,
        totalStats,
        timezone: tz,
        overlayStatus: getOverlayStatus(),
        permissions: guard.permissions,
        sessionTimeoutMs: guard.sessionTimeoutMs,
        lang,
      }
    })
  })

export type ConfigLoaderData = {
  overlayStatus: OverlayStatus
  filterConfig: FilterSettings
  ttsConfig: PublicTtsSettings
  slipConfig: PublicSlipVerifySettings
  headerConfig: HeaderSettings
  themeConfig: ThemeSettings
  permissions: DiscordPermission[]
  sessionTimeoutMs: number
  lang: Locale
}

export const getConfigPageData = createServerFn({ method: 'GET' }).handler(
  async (): Promise<ConfigLoaderData> => {
    return Sentry.startSpan({ name: 'getConfigPageData' }, async () => {
      const request = getRequest()
      const env = getRuntimeEnv()
      const guard = await checkPagePermission(request, env, 'config')
      if (!guard.ok) throw redirect({ href: guard.redirectTo })

      const lang = getRequestLocale(request, env)
      const [ttsConfig, filterConfig, , themeConfig, headerConfig, slipConfig] =
        await Promise.all([
          resolveTtsConfig(env),
          resolveFilterConfig(env),
          resolveDonateEnabled(env),
          resolveThemeConfig(env),
          resolveHeaderConfig(env),
          getSlipVerifyConfig(getDb(env)),
        ])
      return {
        overlayStatus: getOverlayStatus(),
        filterConfig,
        ttsConfig: toPublicTtsSettings(ttsConfig),
        slipConfig: toPublicSlipVerifySettings(
          slipConfig,
          getConfig(env).s2sKey,
        ),
        headerConfig,
        themeConfig,
        permissions: guard.permissions,
        sessionTimeoutMs: guard.sessionTimeoutMs,
        lang,
      }
    })
  },
)

export type AccessLoaderData = {
  envIds: string[]
  items: DiscordWhitelistEntry[]
  overlayStatus: OverlayStatus
  timezone: string
  permissions: DiscordPermission[]
  sessionTimeoutMs: number
  lang: Locale
}

export const getAccessPageData = createServerFn({ method: 'GET' }).handler(
  async (): Promise<AccessLoaderData> => {
    return Sentry.startSpan({ name: 'getAccessPageData' }, async () => {
      const request = getRequest()
      const env = getRuntimeEnv()
      const guard = await checkPagePermission(request, env, 'access')
      if (!guard.ok) throw redirect({ href: guard.redirectTo })

      const lang = getRequestLocale(request, env)
      const db = getDb(env)
      const [rawItems, admin] = await Promise.all([
        listDiscordWhitelist(db),
        getAdmin(db),
        resolveTtsConfig(env),
        resolveFilterConfig(env),
      ])
      const items = rawItems.map((item) =>
        !item.username && admin?.discordId === item.discordId && admin.username
          ? { ...item, username: admin.username }
          : item,
      )
      return {
        envIds: getEnvAllowedDiscordIds(env),
        items,
        overlayStatus: getOverlayStatus(),
        timezone: resolveTimezone(env),
        permissions: guard.permissions,
        sessionTimeoutMs: guard.sessionTimeoutMs,
        lang,
      }
    })
  },
)

export type ControlLoaderData = {
  overlayStatus: OverlayStatus
  permissions: DiscordPermission[]
  sessionTimeoutMs: number
  lang: Locale
  subathonState?: SubathonState
  tiktokWebhookKey?: string
}

export const getControlPageData = createServerFn({ method: 'GET' })
  .validator((input?: { includeSubathon?: boolean }) => input ?? {})
  .handler(async ({ data }): Promise<ControlLoaderData> => {
    return Sentry.startSpan({ name: 'getControlPageData' }, async () => {
      const request = getRequest()
      const env = getRuntimeEnv()
      const guard = await checkPagePermission(request, env, 'controls')
      if (!guard.ok) throw redirect({ href: guard.redirectTo })

      const lang = getRequestLocale(request, env)
      await Promise.all([resolveTtsConfig(env), resolveFilterConfig(env)])
      let subathonState: SubathonState | undefined
      let tiktokWebhookKey: string | undefined
      if (data.includeSubathon) {
        ;[subathonState, tiktokWebhookKey] = await Promise.all([
          getSubathonState(getDb(env)),
          getTikTokWebhookKey(env),
        ])
      }
      return {
        overlayStatus: getOverlayStatus(),
        permissions: guard.permissions,
        sessionTimeoutMs: guard.sessionTimeoutMs,
        lang,
        subathonState,
        tiktokWebhookKey,
      }
    })
  })

export const getAlertOverlayData = createServerFn({ method: 'GET' }).handler(
  async () => {
    return Sentry.startSpan({ name: 'getAlertOverlayData' }, async () => {
      const env = getRuntimeEnv()
      let ttsEnabled = true
      try {
        ttsEnabled = await resolveTtsEnabled(env)
      } catch {}
      return { ttsEnabled }
    })
  },
)

export const getLeaderboardOverlayData = createServerFn({ method: 'GET' })
  .validator((input?: { limit?: number }) => input ?? {})
  .handler(
    async ({ data }): Promise<{ items: LeaderboardEntry[]; limit: number }> => {
      return Sentry.startSpan(
        { name: 'getLeaderboardOverlayData' },
        async () => {
          const env = getRuntimeEnv()
          const rawLimit = Number(data.limit)
          const limit =
            Number.isFinite(rawLimit) && rawLimit > 0
              ? Math.min(rawLimit, 50)
              : 5
          let items: LeaderboardEntry[] = []
          try {
            items = await getLeaderboard(getDb(env), limit)
          } catch {}
          return { items, limit }
        },
      )
    },
  )

export const getSubathonOverlayData = createServerFn({ method: 'GET' }).handler(
  async () => {
    return Sentry.startSpan({ name: 'getSubathonOverlayData' }, async () => {
      const env = getRuntimeEnv()
      let initialState: SubathonState | undefined
      try {
        initialState = await getSubathonState(getDb(env))
      } catch {}
      return { initialState }
    })
  },
)
