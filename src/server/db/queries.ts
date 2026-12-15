import '@tanstack/react-start/server-only'
import { and, asc, desc, eq, gt, lt, ne, sql } from 'drizzle-orm'
import {
  admins,
  discordWhitelist,
  donateSessionChunks,
  donateSessions,
  donations,
  subathonState,
} from '../../db/schema'
import type { AppDatabase } from '../../db/client'
import { formatDateKey } from '../../lib/format'
import {
  DEFAULT_DISCORD_PERMISSIONS,
  DISCORD_PERMISSIONS,
} from '../../lib/permissions'
import type { DiscordPermission } from '../../lib/permissions'
import {
  CATPPUCCIN_ACCENTS,
  CATPPUCCIN_FLAVORS,
  isCatppuccinAccent,
  isCatppuccinFlavor,
} from '../../lib/theme'
import type {
  CatppuccinAccent,
  CatppuccinFlavor,
  ThemeSettings,
} from '../../lib/theme'
import type { DonateEvent } from '../handlers/events'
import {
  normalizeExternalTtsSpeed,
  normalizeExternalTtsUrl,
  normalizeExternalTtsVoice,
  normalizeTtsOptions,
  normalizeTtsProvider,
} from '../services/tts'
import type { TtsProvider } from '../services/tts'
import {
  DEFAULT_SLIP_VERIFY_SETTINGS,
  normalizeSlipBranchId,
  normalizeSlipFieldName,
  normalizeSlipHeaderName,
  normalizeSlipProvider,
  normalizeSlipUrl,
  toPublicSlipVerifySettings,
} from '../services/slip2sure'
import type {
  PublicSlipVerifySettings,
  SlipProvider,
  SlipVerifySettings,
} from '../services/slip2sure'

export type {
  AppDatabase,
  PublicSlipVerifySettings,
  SlipProvider,
  SlipVerifySettings,
  TtsProvider,
}
export { toPublicSlipVerifySettings }

export type AdminRecord = {
  username: string
  passwordHash: string
  tokenVersion: number
  apiEnabled: boolean
  discordId?: string
}

export {
  DEFAULT_DISCORD_PERMISSIONS,
  DISCORD_PERMISSIONS,
  type DiscordPermission,
}

export function parseDiscordPermissions(raw: unknown): DiscordPermission[] {
  if (Array.isArray(raw)) {
    return DISCORD_PERMISSIONS.filter((p) => raw.includes(p))
  }
  const s = String(raw ?? '').trim()
  if (!s) return []
  if (s === '*') return [...DISCORD_PERMISSIONS]
  const parts = s.split(/[\s,]+/).map((x) => x.trim().toLowerCase())
  return DISCORD_PERMISSIONS.filter((p) => parts.includes(p))
}

export function serializeDiscordPermissions(
  perms: unknown,
  fallback: DiscordPermission[] = DEFAULT_DISCORD_PERMISSIONS,
): string {
  if (perms === undefined || perms === null) return fallback.join(',')
  return parseDiscordPermissions(perms).join(',')
}

export type DiscordWhitelistEntry = {
  discordId: string
  username: string
  note: string
  permissions: DiscordPermission[]
  createdAt: number
}

const num = (v: unknown, fallback = 0): number => {
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}
const str = (v: unknown): string =>
  v === null || v === undefined ? '' : String(v)
const bool = (v: unknown, fallback: boolean): boolean =>
  v === null || v === undefined
    ? fallback
    : v === true || v === 1 || v === '1' || v === 't' || v === 'true'

const schemaReadyMap = new WeakMap<AppDatabase, Promise<void>>()

function ensureSchema(db: AppDatabase): Promise<void> {
  let pending = schemaReadyMap.get(db)
  if (!pending) {
    pending = (async () => {
      await db.execute(
        sql`create table if not exists donations (
          id text primary key,
          donor text not null,
          amount real not null,
          message text not null,
          type text not null default 'bank-image',
          trans_ref text unique not null,
          created_at integer not null,
          audio_base64 text,
          sample_rate integer
        )`,
      )
      await db.execute(
        sql`create table if not exists admins (
          id integer primary key check (id = 1),
          username text not null,
          password_hash text not null,
          created_at integer not null,
          tts_enabled integer,
          tts_provider text not null default 'edge',
          tts_voice text not null default 'th-TH-NiwatNeural',
          tts_rate text not null default '+0%',
          tts_pitch text not null default '+0Hz',
          tts_external_url text not null default '',
          tts_external_token text not null default '',
          tts_external_voice text not null default 'm_young_clear',
          tts_external_speed real not null default 1.0,
          filter_enabled integer not null default 1,
          filter_words text not null default '',
          filter_action text not null default 'censor',
          token_version integer not null default 1,
          api_enabled integer not null default 1,
          discord_id text not null default '',
          donate_enabled integer not null default 0,
          theme_flavor text not null default 'macchiato',
          theme_accent text not null default 'blue',
          site_title text not null default '',
          header_title text not null default '',
          header_subtitle text not null default '',
          slip_provider text not null default 'slip2sure',
          slip_api_key text not null default '',
          slip_branch_id text not null default '',
          slip_custom_bank_url text not null default '',
          slip_custom_truemoney_url text not null default '',
          slip_custom_header text not null default 'x-api-key',
          slip_custom_field text not null default 'image'
        )`,
      )
      await db
        .execute(
          sql`alter table admins add column slip_provider text not null default 'slip2sure'`,
        )
        .catch(() => {})
      await db
        .execute(
          sql`alter table admins add column slip_api_key text not null default ''`,
        )
        .catch(() => {})
      await db
        .execute(
          sql`alter table admins add column slip_branch_id text not null default ''`,
        )
        .catch(() => {})
      await db
        .execute(
          sql`alter table admins add column slip_custom_bank_url text not null default ''`,
        )
        .catch(() => {})
      await db
        .execute(
          sql`alter table admins add column slip_custom_truemoney_url text not null default ''`,
        )
        .catch(() => {})
      await db
        .execute(
          sql`alter table admins add column slip_custom_header text not null default 'x-api-key'`,
        )
        .catch(() => {})
      await db
        .execute(
          sql`alter table admins add column slip_custom_field text not null default 'image'`,
        )
        .catch(() => {})
      await db
        .execute(
          sql`alter table admins add column donate_enabled integer not null default 0`,
        )
        .catch(() => {})
      await db
        .execute(
          sql`alter table admins add column theme_flavor text not null default 'macchiato'`,
        )
        .catch(() => {})
      await db
        .execute(
          sql`alter table admins add column theme_accent text not null default 'blue'`,
        )
        .catch(() => {})
      await db
        .execute(
          sql`alter table admins add column site_title text not null default ''`,
        )
        .catch(() => {})
      await db
        .execute(
          sql`alter table admins add column header_title text not null default ''`,
        )
        .catch(() => {})
      await db
        .execute(
          sql`alter table admins add column header_subtitle text not null default ''`,
        )
        .catch(() => {})
      await db
        .execute(
          sql`alter table admins add column tts_provider text not null default 'edge'`,
        )
        .catch(() => {})
      await db
        .execute(
          sql`alter table admins add column tts_external_url text not null default ''`,
        )
        .catch(() => {})
      await db
        .execute(
          sql`alter table admins add column tts_external_token text not null default ''`,
        )
        .catch(() => {})
      await db
        .execute(
          sql`alter table admins add column tts_external_voice text not null default 'm_young_clear'`,
        )
        .catch(() => {})
      await db
        .execute(
          sql`alter table admins add column tts_external_speed real not null default 1.0`,
        )
        .catch(() => {})
      await db.execute(
        sql`create table if not exists subathon_state (
          id integer primary key check (id = 1),
          title text not null default 'SUBATHON',
          end_msg text not null default 'TIME UP',
          initial_seconds integer not null default 600,
          remaining_seconds integer not null default 600,
          target_epoch integer not null default 0,
          is_running integer not null default 1,
          rate_coins real not null default 10,
          rate_seconds integer not null default 60,
          sec_per_thb real not null default 6,
          max_hours integer not null default 24,
          total_added_secs integer not null default 0,
          total_donations real not null default 0,
          tiktok_username text not null default '',
          tiktok_auto_sync integer not null default 1,
          tiktok_is_live integer not null default 0,
          updated_at integer not null
        )`,
      )
      await db.execute(
        sql`create table if not exists discord_whitelist (
          discord_id text primary key,
          username text not null default '',
          note text not null default '',
          permissions text not null default 'dashboard,controls,config',
          created_at integer not null
        )`,
      )
      await db
        .execute(
          sql`alter table discord_whitelist add column username text not null default ''`,
        )
        .catch(() => {})
      await db
        .execute(
          sql`alter table discord_whitelist add column permissions text not null default 'dashboard,controls,config'`,
        )
        .catch(() => {})
      await db.execute(
        sql`create table if not exists donate_sessions (
          sid text primary key,
          donor text not null default '',
          type text not null default 'bank-image',
          message text not null default '',
          slip_name text not null default '',
          slip_mime text not null default '',
          slip_updated_at integer not null default 0,
          completed_json text not null default '',
          updated_at integer not null
        )`,
      )
      await db.execute(
        sql`create table if not exists donate_session_chunks (
          id text primary key,
          sid text not null,
          idx integer not null,
          data text not null
        )`,
      )
    })().catch((err) => {
      schemaReadyMap.delete(db)
      throw err
    })
    schemaReadyMap.set(db, pending)
  }
  return pending
}

export type FilterSettings = {
  enabled: boolean
  words: string
  action: 'censor' | 'mute'
}

export async function getFilterConfig(
  db: AppDatabase,
): Promise<FilterSettings> {
  const def: FilterSettings = { enabled: true, words: '', action: 'censor' }
  await ensureSchema(db)
  const rows = await db.select().from(admins).where(eq(admins.id, 1)).limit(1)
  if (rows.length === 0) return def
  const row = rows[0]
  return {
    enabled: bool(row.filterEnabled, true),
    words: str(row.filterWords),
    action: row.filterAction === 'mute' ? 'mute' : 'censor',
  }
}

export async function setFilterConfig(
  db: AppDatabase,
  config: Partial<FilterSettings>,
): Promise<FilterSettings> {
  const current = await getFilterConfig(db)
  const updated: FilterSettings = {
    enabled:
      typeof config.enabled === 'boolean' ? config.enabled : current.enabled,
    words: typeof config.words === 'string' ? config.words : current.words,
    action:
      config.action === 'mute' || config.action === 'censor'
        ? config.action
        : current.action,
  }
  await db
    .update(admins)
    .set({
      filterEnabled: updated.enabled,
      filterWords: updated.words,
      filterAction: updated.action,
    })
    .where(eq(admins.id, 1))
    .returning({ id: admins.id })
  return updated
}

export type TtsSettings = {
  enabled: boolean
  provider: TtsProvider
  voice: string
  rate: string
  pitch: string
  externalUrl: string
  externalToken: string
  externalVoice: string
  externalSpeed: number
}

export type PublicTtsSettings = Omit<TtsSettings, 'externalToken'> & {
  hasExternalToken: boolean
}

export function toPublicTtsSettings(cfg: TtsSettings): PublicTtsSettings {
  const { externalToken, ...rest } = cfg
  return { ...rest, hasExternalToken: Boolean(externalToken) }
}

export async function getTtsConfig(
  db: AppDatabase,
  fallbackEnabled = true,
): Promise<TtsSettings> {
  const def: TtsSettings = {
    enabled: fallbackEnabled,
    provider: 'edge',
    voice: 'th-TH-NiwatNeural',
    rate: '+0%',
    pitch: '+0Hz',
    externalUrl: '',
    externalToken: '',
    externalVoice: 'm_young_clear',
    externalSpeed: 1.0,
  }
  await ensureSchema(db)
  const rows = await db.select().from(admins).where(eq(admins.id, 1)).limit(1)
  if (rows.length === 0) return def
  const row = rows[0]
  return {
    enabled: bool(row.ttsEnabled, fallbackEnabled),
    provider: normalizeTtsProvider(row.ttsProvider),
    voice: str(row.ttsVoice) || 'th-TH-NiwatNeural',
    rate: str(row.ttsRate) || '+0%',
    pitch: str(row.ttsPitch) || '+0Hz',
    externalUrl: normalizeExternalTtsUrl(row.ttsExternalUrl),
    externalToken: str(row.ttsExternalToken).trim(),
    externalVoice: normalizeExternalTtsVoice(row.ttsExternalVoice),
    externalSpeed: normalizeExternalTtsSpeed(row.ttsExternalSpeed),
  }
}

export async function setTtsConfig(
  db: AppDatabase,
  config: Partial<TtsSettings> & { clearExternalToken?: boolean },
): Promise<TtsSettings> {
  const current = await getTtsConfig(db)
  const normalized = normalizeTtsOptions({
    voice:
      typeof config.voice === 'string' && config.voice
        ? config.voice
        : current.voice,
    rate: typeof config.rate === 'string' ? config.rate : current.rate,
    pitch: typeof config.pitch === 'string' ? config.pitch : current.pitch,
  })
  const nextToken = config.clearExternalToken
    ? ''
    : typeof config.externalToken === 'string' && config.externalToken.trim()
      ? config.externalToken.trim()
      : current.externalToken
  const updated: TtsSettings = {
    enabled:
      typeof config.enabled === 'boolean' ? config.enabled : current.enabled,
    provider:
      config.provider !== undefined
        ? normalizeTtsProvider(config.provider)
        : current.provider,
    ...normalized,
    externalUrl:
      typeof config.externalUrl === 'string'
        ? normalizeExternalTtsUrl(config.externalUrl)
        : current.externalUrl,
    externalToken: nextToken,
    externalVoice:
      typeof config.externalVoice === 'string' && config.externalVoice.trim()
        ? normalizeExternalTtsVoice(config.externalVoice)
        : current.externalVoice,
    externalSpeed:
      config.externalSpeed !== undefined
        ? normalizeExternalTtsSpeed(config.externalSpeed)
        : current.externalSpeed,
  }
  await db
    .update(admins)
    .set({
      ttsEnabled: updated.enabled,
      ttsProvider: updated.provider,
      ttsVoice: updated.voice,
      ttsRate: updated.rate,
      ttsPitch: updated.pitch,
      ttsExternalUrl: updated.externalUrl,
      ttsExternalToken: updated.externalToken,
      ttsExternalVoice: updated.externalVoice,
      ttsExternalSpeed: updated.externalSpeed,
    })
    .where(eq(admins.id, 1))
    .returning({ id: admins.id })
  return updated
}

export async function getTtsSetting(
  db: AppDatabase,
  fallback = true,
): Promise<boolean> {
  const cfg = await getTtsConfig(db, fallback)
  return cfg.enabled
}

export async function setTtsSetting(
  db: AppDatabase,
  enabled: boolean,
): Promise<boolean> {
  const updated = await setTtsConfig(db, { enabled })
  return updated.enabled
}

export async function getSlipVerifyConfig(
  db: AppDatabase,
): Promise<SlipVerifySettings> {
  await ensureSchema(db)
  const rows = await db.select().from(admins).where(eq(admins.id, 1)).limit(1)
  if (rows.length === 0) return { ...DEFAULT_SLIP_VERIFY_SETTINGS }
  const row = rows[0]
  return {
    provider: normalizeSlipProvider(row.slipProvider),
    apiKey: str(row.slipApiKey).trim(),
    branchId: normalizeSlipBranchId(row.slipBranchId),
    customBankUrl: normalizeSlipUrl(row.slipCustomBankUrl),
    customTrueMoneyUrl: normalizeSlipUrl(row.slipCustomTrueMoneyUrl),
    customHeader:
      normalizeSlipHeaderName(row.slipCustomHeader) ||
      DEFAULT_SLIP_VERIFY_SETTINGS.customHeader,
    customField:
      normalizeSlipFieldName(row.slipCustomField) ||
      DEFAULT_SLIP_VERIFY_SETTINGS.customField,
  }
}

export async function setSlipVerifyConfig(
  db: AppDatabase,
  config: Partial<SlipVerifySettings> & { clearApiKey?: boolean },
): Promise<SlipVerifySettings> {
  const current = await getSlipVerifyConfig(db)
  const nextApiKey = config.clearApiKey
    ? ''
    : typeof config.apiKey === 'string' && config.apiKey.trim()
      ? config.apiKey.trim()
      : current.apiKey
  const updated: SlipVerifySettings = {
    provider:
      config.provider !== undefined
        ? normalizeSlipProvider(config.provider)
        : current.provider,
    apiKey: nextApiKey,
    branchId:
      typeof config.branchId === 'string'
        ? normalizeSlipBranchId(config.branchId)
        : current.branchId,
    customBankUrl:
      typeof config.customBankUrl === 'string'
        ? normalizeSlipUrl(config.customBankUrl)
        : current.customBankUrl,
    customTrueMoneyUrl:
      typeof config.customTrueMoneyUrl === 'string'
        ? normalizeSlipUrl(config.customTrueMoneyUrl)
        : current.customTrueMoneyUrl,
    customHeader:
      typeof config.customHeader === 'string'
        ? normalizeSlipHeaderName(config.customHeader) ||
          DEFAULT_SLIP_VERIFY_SETTINGS.customHeader
        : current.customHeader,
    customField:
      typeof config.customField === 'string'
        ? normalizeSlipFieldName(config.customField) ||
          DEFAULT_SLIP_VERIFY_SETTINGS.customField
        : current.customField,
  }
  await db
    .update(admins)
    .set({
      slipProvider: updated.provider,
      slipApiKey: updated.apiKey,
      slipBranchId: updated.branchId,
      slipCustomBankUrl: updated.customBankUrl,
      slipCustomTrueMoneyUrl: updated.customTrueMoneyUrl,
      slipCustomHeader: updated.customHeader,
      slipCustomField: updated.customField,
    })
    .where(eq(admins.id, 1))
    .returning({ id: admins.id })
  return updated
}

export async function getAdmin(db: AppDatabase): Promise<AdminRecord | null> {
  await ensureSchema(db)
  const rows = await db.select().from(admins).where(eq(admins.id, 1)).limit(1)
  if (rows.length === 0) return null
  const row = rows[0]
  return {
    username: str(row.username),
    passwordHash: str(row.passwordHash),
    tokenVersion: num(row.tokenVersion, 1),
    apiEnabled: bool(row.apiEnabled, true),
    discordId: row.discordId ? str(row.discordId) : undefined,
  }
}

export async function bumpTokenVersion(db: AppDatabase): Promise<number> {
  await ensureSchema(db)
  await db
    .update(admins)
    .set({ tokenVersion: sql`${admins.tokenVersion} + 1` })
    .where(eq(admins.id, 1))
    .returning({ id: admins.id })
  const admin = await getAdmin(db)
  return admin?.tokenVersion || 1
}

export async function setApiEnabled(
  db: AppDatabase,
  enabled: boolean,
): Promise<boolean> {
  await ensureSchema(db)
  await db
    .update(admins)
    .set({ apiEnabled: enabled })
    .where(eq(admins.id, 1))
    .returning({ id: admins.id })
  return enabled
}

export {
  CATPPUCCIN_ACCENTS,
  CATPPUCCIN_FLAVORS,
  isCatppuccinAccent,
  isCatppuccinFlavor,
  type CatppuccinAccent,
  type CatppuccinFlavor,
  type ThemeSettings,
}

export async function getThemeConfig(db: AppDatabase): Promise<ThemeSettings> {
  const def: ThemeSettings = { flavor: 'macchiato', accent: 'blue' }
  await ensureSchema(db)
  const rows = await db.select().from(admins).where(eq(admins.id, 1)).limit(1)
  if (rows.length === 0) return def
  const row = rows[0]
  const f = str(row.themeFlavor)
  const a = str(row.themeAccent)
  return {
    flavor: isCatppuccinFlavor(f) ? f : 'macchiato',
    accent: isCatppuccinAccent(a) ? a : 'blue',
  }
}

export async function setThemeConfig(
  db: AppDatabase,
  config: Partial<ThemeSettings>,
): Promise<ThemeSettings> {
  const current = await getThemeConfig(db)
  const updated: ThemeSettings = {
    flavor: isCatppuccinFlavor(config.flavor) ? config.flavor : current.flavor,
    accent: isCatppuccinAccent(config.accent) ? config.accent : current.accent,
  }
  await db
    .update(admins)
    .set({ themeFlavor: updated.flavor, themeAccent: updated.accent })
    .where(eq(admins.id, 1))
    .returning({ id: admins.id })
  return updated
}

export type HeaderSettings = {
  siteTitle: string
  headerTitle: string
  headerSubtitle: string
}

export async function getHeaderConfig(
  db: AppDatabase,
): Promise<HeaderSettings> {
  const def: HeaderSettings = {
    siteTitle: '',
    headerTitle: '',
    headerSubtitle: '',
  }
  await ensureSchema(db)
  const rows = await db.select().from(admins).where(eq(admins.id, 1)).limit(1)
  if (rows.length === 0) return def
  const row = rows[0]
  return {
    siteTitle: str(row.siteTitle),
    headerTitle: str(row.headerTitle),
    headerSubtitle: str(row.headerSubtitle),
  }
}

export async function setHeaderConfig(
  db: AppDatabase,
  config: Partial<HeaderSettings>,
): Promise<HeaderSettings> {
  const current = await getHeaderConfig(db)
  const clean = (v: unknown, max: number) =>
    String(v ?? '')
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u001F\u007F-\u009F]/g, '')
      .trim()
      .slice(0, max)
  const updated: HeaderSettings = {
    siteTitle:
      typeof config.siteTitle === 'string'
        ? clean(config.siteTitle, 80)
        : current.siteTitle,
    headerTitle:
      typeof config.headerTitle === 'string'
        ? clean(config.headerTitle, 80)
        : current.headerTitle,
    headerSubtitle:
      typeof config.headerSubtitle === 'string'
        ? clean(config.headerSubtitle, 200)
        : current.headerSubtitle,
  }
  await db
    .update(admins)
    .set({
      siteTitle: updated.siteTitle,
      headerTitle: updated.headerTitle,
      headerSubtitle: updated.headerSubtitle,
    })
    .where(eq(admins.id, 1))
    .returning({ id: admins.id })
  return updated
}

export type AdminOverlaySettings = {
  donateEnabled: boolean
  theme: ThemeSettings
  header: HeaderSettings
  tts: TtsSettings
  filter: FilterSettings
}

export async function getAdminOverlaySettings(
  db: AppDatabase,
  fallbackTtsEnabled = true,
): Promise<AdminOverlaySettings> {
  await ensureSchema(db)
  const rows = await db.select().from(admins).where(eq(admins.id, 1)).limit(1)
  const row = rows.length > 0 ? rows[0] : undefined
  const f = row ? str(row.themeFlavor) : ''
  const a = row ? str(row.themeAccent) : ''
  return {
    donateEnabled: row ? bool(row.donateEnabled, false) : false,
    theme: {
      flavor: isCatppuccinFlavor(f) ? f : 'macchiato',
      accent: isCatppuccinAccent(a) ? a : 'blue',
    },
    header: {
      siteTitle: row ? str(row.siteTitle) : '',
      headerTitle: row ? str(row.headerTitle) : '',
      headerSubtitle: row ? str(row.headerSubtitle) : '',
    },
    tts: {
      enabled: row ? bool(row.ttsEnabled, fallbackTtsEnabled) : fallbackTtsEnabled,
      provider: normalizeTtsProvider(row?.ttsProvider),
      voice: (row ? str(row.ttsVoice) : '') || 'th-TH-NiwatNeural',
      rate: (row ? str(row.ttsRate) : '') || '+0%',
      pitch: (row ? str(row.ttsPitch) : '') || '+0Hz',
      externalUrl: row ? normalizeExternalTtsUrl(row.ttsExternalUrl) : '',
      externalToken: row ? str(row.ttsExternalToken).trim() : '',
      externalVoice: normalizeExternalTtsVoice(row?.ttsExternalVoice),
      externalSpeed: normalizeExternalTtsSpeed(row?.ttsExternalSpeed),
    },
    filter: {
      enabled: row ? bool(row.filterEnabled, true) : true,
      words: row ? str(row.filterWords) : '',
      action: row?.filterAction === 'mute' ? 'mute' : 'censor',
    },
  }
}

export async function getDonateEnabled(
  db: AppDatabase,
  fallback = false,
): Promise<boolean> {
  await ensureSchema(db)
  const rows = await db.select().from(admins).where(eq(admins.id, 1)).limit(1)
  if (rows.length === 0) return fallback
  const row = rows[0]
  return bool(row.donateEnabled, fallback)
}

function randomSecretHex(bytes = 32): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
}

export async function setDonateEnabled(
  db: AppDatabase,
  enabled: boolean,
): Promise<boolean> {
  await ensureSchema(db)
  await db
    .update(admins)
    .set({ donateEnabled: enabled })
    .where(eq(admins.id, 1))
    .returning({ id: admins.id })
  return enabled
}

export async function createAdmin(
  db: AppDatabase,
  username: string,
  passwordHash: string,
  discordId = '',
): Promise<boolean> {
  await ensureSchema(db)
  try {
    const rows = await db
      .insert(admins)
      .values({
        id: 1,
        username,
        passwordHash,
        createdAt: Date.now(),
        discordId,
        donateEnabled: false,
      })
      .onConflictDoNothing()
      .returning({ id: admins.id })
    return rows.length > 0
  } catch {
    return false
  }
}

export async function saveAdminDiscord(
  db: AppDatabase,
  username: string,
  discordId: string,
): Promise<boolean> {
  await ensureSchema(db)
  const existing = await getAdmin(db)
  if (existing) {
    const needsSecretUpgrade =
      existing.passwordHash === 'discord:pending' ||
      /^discord:\d+$/.test(existing.passwordHash)
    if (!existing.discordId || needsSecretUpgrade) {
      await db
        .update(admins)
        .set({
          ...(!existing.discordId ? { discordId } : {}),
          ...(needsSecretUpgrade
            ? { passwordHash: `discord:${randomSecretHex()}` }
            : {}),
        })
        .where(eq(admins.id, 1))
        .returning({ id: admins.id })
    }
    return true
  }
  return createAdmin(db, username, `discord:${randomSecretHex()}`, discordId)
}

export async function listDiscordWhitelist(
  db: AppDatabase,
): Promise<DiscordWhitelistEntry[]> {
  await ensureSchema(db)
  const rows = await db
    .select()
    .from(discordWhitelist)
    .orderBy(desc(discordWhitelist.createdAt))
  return rows.map((r) => ({
    discordId: str(r.discordId),
    username: str((r as any).username),
    note: str(r.note),
    permissions: parseDiscordPermissions(
      (r as any).permissions ?? 'dashboard,controls,config',
    ),
    createdAt: num(r.createdAt),
  }))
}

export async function getDiscordWhitelistEntry(
  db: AppDatabase,
  discordId: string,
): Promise<DiscordWhitelistEntry | null> {
  const id = String(discordId || '').trim()
  if (!id) return null
  await ensureSchema(db)
  const rows = await db
    .select()
    .from(discordWhitelist)
    .where(eq(discordWhitelist.discordId, id))
    .limit(1)
  if (rows.length === 0) return null
  const r = rows[0]
  return {
    discordId: str(r.discordId),
    username: str((r as any).username),
    note: str(r.note),
    permissions: parseDiscordPermissions(
      (r as any).permissions ?? 'dashboard,controls,config',
    ),
    createdAt: num(r.createdAt),
  }
}

export async function isDiscordWhitelisted(
  db: AppDatabase,
  discordId: string,
): Promise<boolean> {
  const entry = await getDiscordWhitelistEntry(db, discordId)
  return Boolean(entry)
}

export async function addDiscordWhitelist(
  db: AppDatabase,
  discordId: string,
  note = '',
  username?: string,
  permissions?: DiscordPermission[],
): Promise<boolean> {
  const id = String(discordId || '').trim()
  const cleanNote = String(note || '')
    .trim()
    .slice(0, 100)
  const cleanUser =
    username !== undefined
      ? String(username || '')
          .trim()
          .slice(0, 80)
      : undefined
  const permsStr =
    permissions !== undefined
      ? serializeDiscordPermissions(permissions)
      : DEFAULT_DISCORD_PERMISSIONS.join(',')
  if (!/^\d{15,22}$/.test(id)) return false
  await ensureSchema(db)
  const existing = await getDiscordWhitelistEntry(db, id)
  await db
    .insert(discordWhitelist)
    .values({
      discordId: id,
      username: cleanUser ?? existing?.username ?? '',
      note: cleanNote,
      permissions:
        permissions !== undefined
          ? permsStr
          : existing
            ? existing.permissions.join(',')
            : permsStr,
      createdAt: Date.now(),
    })
    .onConflictDoUpdate({
      target: discordWhitelist.discordId,
      set: {
        note: cleanNote,
        ...(cleanUser !== undefined ? { username: cleanUser } : {}),
        ...(permissions !== undefined ? { permissions: permsStr } : {}),
      },
    })
    .returning({ discordId: discordWhitelist.discordId })
  return true
}

export async function updateDiscordWhitelistEntry(
  db: AppDatabase,
  discordId: string,
  update: {
    username?: string
    note?: string
    permissions?: DiscordPermission[]
  },
): Promise<boolean> {
  const id = String(discordId || '').trim()
  if (!id) return false
  const existing = await getDiscordWhitelistEntry(db, id)
  if (!existing) return false
  const nextUser =
    update.username !== undefined
      ? String(update.username || '')
          .trim()
          .slice(0, 80)
      : existing.username
  const nextNote =
    update.note !== undefined
      ? String(update.note || '')
          .trim()
          .slice(0, 100)
      : existing.note
  const nextPerms =
    update.permissions !== undefined
      ? serializeDiscordPermissions(update.permissions)
      : existing.permissions.join(',')
  await db
    .update(discordWhitelist)
    .set({
      username: nextUser,
      note: nextNote,
      permissions: nextPerms,
    })
    .where(eq(discordWhitelist.discordId, id))
    .returning({ discordId: discordWhitelist.discordId })
  return true
}

export async function removeDiscordWhitelist(
  db: AppDatabase,
  discordId: string,
): Promise<boolean> {
  const id = String(discordId || '').trim()
  if (!id) return false
  await ensureSchema(db)
  const rows = await db
    .delete(discordWhitelist)
    .where(eq(discordWhitelist.discordId, id))
    .returning({ discordId: discordWhitelist.discordId })
  return rows.length > 0
}

export async function updateAdmin(
  db: AppDatabase,
  username: string,
  passwordHash: string,
): Promise<boolean> {
  await ensureSchema(db)
  try {
    await db
      .update(admins)
      .set({ username, passwordHash })
      .where(eq(admins.id, 1))
      .returning({ id: admins.id })
    return true
  } catch {
    return false
  }
}

export async function deleteDonation(
  db: AppDatabase,
  id: string,
): Promise<boolean> {
  if (!id) return false
  await ensureSchema(db)
  const rows = await db
    .delete(donations)
    .where(eq(donations.id, id))
    .returning({ id: donations.id })
  return rows.length > 0
}

export async function getDonationStats(
  db: AppDatabase,
): Promise<{ count: number; totalAmount: number }> {
  await ensureSchema(db)
  const rows = await db
    .select({
      count: sql`count(*)`.as('count'),
      totalAmount: sql`coalesce(sum(${donations.amount}), 0)`.as('totalAmount'),
    })
    .from(donations)
    .where(ne(donations.type, 'test'))
  const row = rows.length > 0 ? rows[0] : undefined
  return {
    count: num(row?.count),
    totalAmount: num(row?.totalAmount),
  }
}

export async function isSlipUsed(
  db: AppDatabase,
  transRef: string,
): Promise<boolean> {
  if (!transRef) return false
  await ensureSchema(db)
  const rows = await db
    .select({ id: donations.id })
    .from(donations)
    .where(eq(donations.transRef, transRef))
    .limit(1)
  return rows.length > 0
}

export async function insertDonation(
  db: AppDatabase,
  ev: DonateEvent,
): Promise<boolean> {
  await ensureSchema(db)
  try {
    const rows = await db
      .insert(donations)
      .values({
        id: ev.id,
        donor: ev.donor,
        amount: ev.amount,
        message: ev.message,
        type: ev.type || 'bank-image',
        transRef: ev.transRef,
        createdAt: ev.createdAt,
        audioBase64:
          ev.audioBase64 && ev.audioBase64.length <= 700_000
            ? ev.audioBase64
            : null,
        sampleRate: ev.ttsEnabled === false ? 0 : ev.sampleRate || 24000,
      })
      .onConflictDoNothing()
      .returning({ id: donations.id })
    return rows.length > 0
  } catch {
    return false
  }
}

export async function listDonations(
  db: AppDatabase,
  limit = 100,
  since = 0,
  includeTest = false,
): Promise<DonateEvent[]> {
  await ensureSchema(db)
  const base = and(
    gt(donations.createdAt, since),
    includeTest ? undefined : ne(donations.type, 'test'),
  )
  const rows = await db
    .select()
    .from(donations)
    .where(base)
    .orderBy(desc(donations.createdAt))
    .limit(limit)
  return rows.map((r) => {
    const sr =
      r.sampleRate === null || r.sampleRate === undefined
        ? 24000
        : num(r.sampleRate)
    return {
      id: str(r.id),
      donor: str(r.donor),
      amount: num(r.amount),
      message: str(r.message),
      type: str(r.type),
      transRef: str(r.transRef),
      audioBase64: r.audioBase64 ? str(r.audioBase64) : undefined,
      sampleRate: sr || 24000,
      ttsEnabled: sr > 0,
      createdAt: num(r.createdAt),
    }
  })
}

export async function listAllNonTestDonations(
  db: AppDatabase,
  limit = 10000,
): Promise<DonateEvent[]> {
  await ensureSchema(db)
  const rows = await db
    .select()
    .from(donations)
    .where(ne(donations.type, 'test'))
    .orderBy(desc(donations.createdAt))
    .limit(limit)
  return rows.map((r) => {
    const sr =
      r.sampleRate === null || r.sampleRate === undefined
        ? 24000
        : num(r.sampleRate)
    return {
      id: str(r.id),
      donor: str(r.donor),
      amount: num(r.amount),
      message: str(r.message),
      type: str(r.type),
      transRef: str(r.transRef),
      audioBase64: r.audioBase64 ? str(r.audioBase64) : undefined,
      sampleRate: sr || 24000,
      ttsEnabled: sr > 0,
      createdAt: num(r.createdAt),
    }
  })
}

export type DailyDonationSummary = {
  date: string
  count: number
  totalAmount: number
}

export function aggregateDailyDonations(
  items: DonateEvent[],
  timeZone: string,
): DailyDonationSummary[] {
  const map = new Map<string, DailyDonationSummary>()
  for (const d of items) {
    if (d.type === 'test') continue
    const date = formatDateKey(d.createdAt, timeZone)
    const cur = map.get(date)
    if (cur) {
      cur.count += 1
      cur.totalAmount += Number(d.amount || 0)
    } else {
      map.set(date, { date, count: 1, totalAmount: Number(d.amount || 0) })
    }
  }
  return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date))
}

export type LeaderboardEntry = {
  donor: string
  total: number
  count: number
}

export async function getLeaderboard(
  db: AppDatabase,
  limit = 5,
): Promise<LeaderboardEntry[]> {
  await ensureSchema(db)
  const safeLimit = Math.max(1, Math.min(50, Number(limit) || 5))
  const rows = await db
    .select({
      donor: donations.donor,
      total: sql`sum(${donations.amount})`.as('total'),
      count: sql`count(*)`.as('count'),
    })
    .from(donations)
    .where(ne(donations.type, 'test'))
    .groupBy(donations.donor)
    .orderBy(desc(sql`sum(${donations.amount})`))
    .limit(safeLimit)
  return rows.map((r) => ({
    donor: str(r.donor) || 'Anonymous',
    total: num(r.total),
    count: num(r.count),
  }))
}

export const SUBATHON_GRACE_SECONDS = 180

export type SubathonState = {
  title: string
  endMsg: string
  initialSeconds: number
  remainingSeconds: number
  targetEpoch: number
  isRunning: boolean
  isGracePeriod?: boolean
  graceRemainingSeconds?: number
  isEnded?: boolean
  rateCoins: number
  rateSeconds: number
  secPerThb: number
  maxHours: number
  totalAddedSecs: number
  totalDonations: number
  tiktokUsername?: string
  tiktokAutoSync?: boolean
  tiktokIsLive?: boolean
  updatedAt: number
}

let memorySubathonState: SubathonState | null = null

function createDefaultSubathonState(now = Date.now()): SubathonState {
  return {
    title: 'SUBATHON',
    endMsg: 'TIME UP',
    initialSeconds: 600,
    remainingSeconds: 600,
    targetEpoch: 0,
    isRunning: false,
    isGracePeriod: false,
    graceRemainingSeconds: SUBATHON_GRACE_SECONDS,
    isEnded: false,
    rateCoins: 10,
    rateSeconds: 60,
    secPerThb: 6,
    maxHours: 24,
    totalAddedSecs: 0,
    totalDonations: 0,
    tiktokUsername: '',
    tiktokAutoSync: true,
    tiktokIsLive: false,
    updatedAt: now,
  }
}

export function computeLiveSubathonState(
  state: SubathonState,
  now = Date.now(),
): SubathonState {
  if (state.targetEpoch > 0) {
    const diffSecs = Math.round((state.targetEpoch - now) / 1000)
    if (diffSecs > 0) {
      return {
        ...state,
        remainingSeconds: diffSecs,
        isRunning: true,
        isGracePeriod: false,
        graceRemainingSeconds: SUBATHON_GRACE_SECONDS,
        isEnded: false,
      }
    }
    const graceRem = Math.max(0, SUBATHON_GRACE_SECONDS + diffSecs)
    return {
      ...state,
      remainingSeconds: 0,
      isRunning: false,
      isGracePeriod: graceRem > 0,
      graceRemainingSeconds: graceRem,
      isEnded: graceRem <= 0,
    }
  }
  const isEnded = state.remainingSeconds <= 0
  return {
    ...state,
    isGracePeriod: false,
    graceRemainingSeconds: isEnded ? 0 : SUBATHON_GRACE_SECONDS,
    isEnded,
  }
}

export async function getSubathonState(
  db: AppDatabase,
): Promise<SubathonState> {
  const now = Date.now()
  if (!memorySubathonState) {
    memorySubathonState = createDefaultSubathonState(now)
  }
  await ensureSchema(db)
  const rows = await db
    .select()
    .from(subathonState)
    .where(eq(subathonState.id, 1))
    .limit(1)
  if (rows.length === 0) {
    const def = computeLiveSubathonState(memorySubathonState, now)
    await saveSubathonState(db, def)
    return def
  }
  const row = rows[0]

  const rateCoins = num(row.rateCoins) > 0 ? num(row.rateCoins) : 10
  const rateSeconds =
    num(row.rateSeconds) > 0
      ? num(row.rateSeconds)
      : num(row.secPerThb, 6) * rateCoins
  const secPerThb = Number((rateSeconds / rateCoins).toFixed(4)) || 6

  const parsed: SubathonState = {
    title: str(row.title) || 'SUBATHON',
    endMsg: str(row.endMsg) || 'TIME UP',
    initialSeconds: num(row.initialSeconds, 600),
    remainingSeconds: num(row.remainingSeconds, 600),
    targetEpoch: num(row.targetEpoch),
    isRunning: bool(row.isRunning, true),
    rateCoins,
    rateSeconds,
    secPerThb,
    maxHours: num(row.maxHours, 24),
    totalAddedSecs: num(row.totalAddedSecs),
    totalDonations: num(row.totalDonations),
    tiktokUsername: str(row.tiktokUsername),
    tiktokAutoSync: bool(row.tiktokAutoSync, true),
    tiktokIsLive: bool(row.tiktokIsLive, false),
    updatedAt: num(row.updatedAt, now),
  }
  const live = computeLiveSubathonState(parsed, now)
  memorySubathonState = live
  return live
}

export async function saveSubathonState(
  db: AppDatabase,
  state: SubathonState,
): Promise<SubathonState> {
  const now = Date.now()
  const rateCoins = Math.max(0.01, Number(state.rateCoins) || 10)
  const rateSeconds = Math.max(1, Math.round(Number(state.rateSeconds) || 60))
  const secPerThb = Number((rateSeconds / rateCoins).toFixed(4)) || 6
  const updated: SubathonState = {
    ...state,
    rateCoins,
    rateSeconds,
    secPerThb,
    tiktokUsername: String(state.tiktokUsername || '')
      .replace(/^@+/, '')
      .trim(),
    tiktokAutoSync: state.tiktokAutoSync ?? true,
    tiktokIsLive: Boolean(state.tiktokIsLive),
    updatedAt: now,
  }
  memorySubathonState = updated
  await ensureSchema(db)
  await db
    .insert(subathonState)
    .values({
      id: 1,
      title: updated.title,
      endMsg: updated.endMsg,
      initialSeconds: updated.initialSeconds,
      remainingSeconds: updated.remainingSeconds,
      targetEpoch: updated.targetEpoch,
      isRunning: updated.isRunning,
      rateCoins: updated.rateCoins,
      rateSeconds: updated.rateSeconds,
      secPerThb: updated.secPerThb,
      maxHours: updated.maxHours,
      totalAddedSecs: updated.totalAddedSecs,
      totalDonations: updated.totalDonations,
      tiktokUsername: updated.tiktokUsername || '',
      tiktokAutoSync: updated.tiktokAutoSync,
      tiktokIsLive: updated.tiktokIsLive,
      updatedAt: updated.updatedAt,
    })
    .onConflictDoUpdate({
      target: subathonState.id,
      set: {
        title: updated.title,
        endMsg: updated.endMsg,
        initialSeconds: updated.initialSeconds,
        remainingSeconds: updated.remainingSeconds,
        targetEpoch: updated.targetEpoch,
        isRunning: updated.isRunning,
        rateCoins: updated.rateCoins,
        rateSeconds: updated.rateSeconds,
        secPerThb: updated.secPerThb,
        maxHours: updated.maxHours,
        totalAddedSecs: updated.totalAddedSecs,
        totalDonations: updated.totalDonations,
        tiktokUsername: updated.tiktokUsername || '',
        tiktokAutoSync: updated.tiktokAutoSync,
        tiktokIsLive: updated.tiktokIsLive,
        updatedAt: updated.updatedAt,
      },
    })
    .returning({ id: subathonState.id })
  return computeLiveSubathonState(updated, now)
}

export async function applySubathonCommand(
  db: AppDatabase,
  cmd: Record<string, any>,
): Promise<SubathonState> {
  const now = Date.now()
  const current = await getSubathonState(db)
  const sub = String(cmd.cmd || 'set')
  const next: SubathonState = { ...current }

  const applyRateFields = () => {
    if (
      typeof cmd.rateCoins === 'number' &&
      Number.isFinite(cmd.rateCoins) &&
      cmd.rateCoins > 0 &&
      typeof cmd.rateSeconds === 'number' &&
      Number.isFinite(cmd.rateSeconds) &&
      cmd.rateSeconds > 0
    ) {
      next.rateCoins = Math.min(100_000, Math.max(0.01, cmd.rateCoins))
      next.rateSeconds = Math.min(
        86_400,
        Math.max(1, Math.round(cmd.rateSeconds)),
      )
      next.secPerThb = Number((next.rateSeconds / next.rateCoins).toFixed(4))
    } else if (
      typeof cmd.secPerThb === 'number' &&
      Number.isFinite(cmd.secPerThb) &&
      cmd.secPerThb > 0
    ) {
      next.rateCoins = 1
      next.rateSeconds = Math.min(
        86_400,
        Math.max(1, Math.round(cmd.secPerThb)),
      )
      next.secPerThb = Math.min(86_400, cmd.secPerThb)
    }
    if (
      typeof cmd.maxHours === 'number' &&
      Number.isFinite(cmd.maxHours) &&
      cmd.maxHours > 0
    ) {
      next.maxHours = Math.min(720, Math.max(1, Math.round(cmd.maxHours)))
    }
  }

  if (sub === 'set') {
    if (typeof cmd.minutes === 'number' && Number.isFinite(cmd.minutes)) {
      const rawSecs = Math.round(cmd.minutes * 60 + (Number(cmd.seconds) || 0))
      const secs = Math.min(
        2_592_000,
        Math.max(0, Number.isFinite(rawSecs) ? rawSecs : 0),
      )
      next.initialSeconds = secs
      if (cmd.keepRemaining !== true) {
        next.remainingSeconds = secs
      }
    }
    if (typeof cmd.title === 'string' && cmd.title.trim()) {
      next.title = cmd.title.trim().slice(0, 100)
    }
    if (typeof cmd.endMsg === 'string' && cmd.endMsg.trim()) {
      next.endMsg = cmd.endMsg.trim().slice(0, 100)
    }
    applyRateFields()
    if (cmd.keepRemaining !== true) {
      const shouldRun =
        next.remainingSeconds > 0 &&
        (!next.tiktokAutoSync || Boolean(next.tiktokIsLive))
      next.isRunning = shouldRun
      next.targetEpoch = shouldRun ? now + next.remainingSeconds * 1000 : 0
    }
  } else if (sub === 'rate') {
    applyRateFields()
  } else if (sub === 'tiktok_live') {
    if (typeof cmd.tiktokUsername === 'string') {
      const cleanUser = cmd.tiktokUsername.replace(/^@+/, '').trim()
      if (!cleanUser || /^[a-zA-Z0-9._]{1,64}$/.test(cleanUser)) {
        next.tiktokUsername = cleanUser
      }
    }
    if (typeof cmd.tiktokAutoSync === 'boolean') {
      next.tiktokAutoSync = cmd.tiktokAutoSync
    }
    if (typeof cmd.tiktokIsLive === 'boolean') {
      next.tiktokIsLive = cmd.tiktokIsLive
    }
    if (typeof cmd.tiktokIsLive === 'boolean' || next.tiktokAutoSync) {
      if (next.tiktokIsLive) {
        if (next.remainingSeconds <= 0) {
          next.remainingSeconds = Math.max(1, next.initialSeconds || 600)
          next.totalAddedSecs = 0
          next.totalDonations = 0
          next.isGracePeriod = false
          next.graceRemainingSeconds = SUBATHON_GRACE_SECONDS
          next.isEnded = false
        }
        next.isRunning = true
        next.targetEpoch = now + next.remainingSeconds * 1000
      } else {
        next.isRunning = false
        next.targetEpoch = 0
        if (next.remainingSeconds <= 0) {
          next.isGracePeriod = false
          next.graceRemainingSeconds = 0
          next.isEnded = true
        }
      }
    }
  } else if (sub === 'pause') {
    next.isRunning = false
    next.targetEpoch = 0
  } else if (sub === 'start' || sub === 'resume') {
    if (next.remainingSeconds > 0) {
      next.isRunning = true
      next.targetEpoch = now + next.remainingSeconds * 1000
    }
  } else if (sub === 'reset') {
    next.remainingSeconds = next.initialSeconds
    next.totalAddedSecs = 0
    next.totalDonations = 0
    const shouldRun =
      next.remainingSeconds > 0 &&
      (!next.tiktokAutoSync || Boolean(next.tiktokIsLive))
    next.isRunning = shouldRun
    next.targetEpoch = shouldRun ? now + next.remainingSeconds * 1000 : 0
  } else if (sub === 'adjust') {
    const rawDelta = Number(cmd.delta)
    const delta = Number.isFinite(rawDelta)
      ? Math.min(604_800, Math.max(-604_800, Math.round(rawDelta)))
      : 0
    const maxCapSecs = Math.max(1, next.maxHours) * 3600
    next.remainingSeconds = Math.max(
      0,
      Math.min(maxCapSecs, next.remainingSeconds + delta),
    )
    if (next.remainingSeconds === 0) {
      next.isRunning = false
      next.targetEpoch = now
    } else if (next.isRunning || next.isGracePeriod) {
      next.isRunning = true
      next.targetEpoch = now + next.remainingSeconds * 1000
    }
  }

  return await saveSubathonState(db, next)
}

export async function addSubathonDonation(
  db: AppDatabase,
  amount: number,
): Promise<SubathonState> {
  const now = Date.now()
  const current = await getSubathonState(db)
  const amt = Number(amount) || 0
  if (amt <= 0) return current
  if (current.isEnded) return current

  const rateCoins = Math.max(0.01, current.rateCoins || 1)
  const steps = Math.floor(amt / rateCoins)
  if (steps <= 0) return current
  const rateSeconds = Math.max(1, current.rateSeconds || current.secPerThb || 6)
  const addedSecs = Math.round(steps * rateSeconds)
  if (addedSecs <= 0) return current

  const maxCapSecs = Math.max(1, current.maxHours) * 3600
  const baseRemaining = current.isGracePeriod ? 0 : current.remainingSeconds
  const newRemaining = Math.min(maxCapSecs, baseRemaining + addedSecs)
  const shouldRun =
    newRemaining > 0 &&
    (!current.tiktokAutoSync || Boolean(current.tiktokIsLive))

  const next: SubathonState = {
    ...current,
    remainingSeconds: newRemaining,
    isRunning: shouldRun,
    isGracePeriod: false,
    graceRemainingSeconds: SUBATHON_GRACE_SECONDS,
    isEnded: false,
    targetEpoch: shouldRun ? now + newRemaining * 1000 : 0,
    totalAddedSecs: current.totalAddedSecs + addedSecs,
    totalDonations: current.totalDonations + amt,
    updatedAt: now,
  }

  return await saveSubathonState(db, next)
}

export type DonateSessionMeta = {
  sid: string
  donor: string
  type: string
  message: string
  hasSlip: boolean
  slipName: string
  slipMime: string
  slipUpdatedAt: number
  completedEvent: {
    id: string
    donor: string
    amount: number
    createdAt: number
  } | null
  updatedAt: number
}

const SESSION_DB_TTL_MS = 15 * 60 * 1000
const SLIP_CHUNK_CHARS = 500_000

function bufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf)
  let binary = ''
  const step = 0x8000
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step))
  }
  return btoa(binary)
}

function base64ToUint8Array(b64: string): Uint8Array {
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

export async function cleanDonateSessions(
  db: AppDatabase,
  ttlMs = SESSION_DB_TTL_MS,
): Promise<void> {
  await ensureSchema(db)
  const cutoff = Date.now() - ttlMs
  const expired = await db
    .select({ sid: donateSessions.sid })
    .from(donateSessions)
    .where(lt(donateSessions.updatedAt, cutoff))
    .limit(50)
  for (const r of expired) {
    const sid = str(r.sid)
    if (!sid) continue
    await db
      .delete(donateSessionChunks)
      .where(eq(donateSessionChunks.sid, sid))
      .returning({ id: donateSessionChunks.id })
    await db
      .delete(donateSessions)
      .where(eq(donateSessions.sid, sid))
      .returning({ sid: donateSessions.sid })
  }
}

export async function getDonateSessionMeta(
  db: AppDatabase,
  sid: string,
): Promise<DonateSessionMeta | null> {
  await ensureSchema(db)
  const rows = await db
    .select()
    .from(donateSessions)
    .where(eq(donateSessions.sid, sid))
    .limit(1)
  if (rows.length === 0) return null
  const row = rows[0]
  const updatedAt = num(row.updatedAt)
  if (Date.now() - updatedAt > SESSION_DB_TTL_MS) {
    await db
      .delete(donateSessionChunks)
      .where(eq(donateSessionChunks.sid, sid))
      .returning({ id: donateSessionChunks.id })
    await db
      .delete(donateSessions)
      .where(eq(donateSessions.sid, sid))
      .returning({ sid: donateSessions.sid })
    return null
  }
  const slipUpdatedAt = num(row.slipUpdatedAt)
  let completedEvent: DonateSessionMeta['completedEvent'] = null
  const rawCompleted = str(row.completedJson)
  if (rawCompleted) {
    try {
      completedEvent = JSON.parse(rawCompleted)
    } catch {}
  }
  return {
    sid: str(row.sid),
    donor: str(row.donor),
    type: str(row.type) || 'bank-image',
    message: str(row.message),
    hasSlip: slipUpdatedAt > 0 && Boolean(str(row.slipName)),
    slipName: str(row.slipName),
    slipMime: str(row.slipMime) || 'image/jpeg',
    slipUpdatedAt,
    completedEvent,
    updatedAt,
  }
}

export async function getDonateSessionSlip(
  db: AppDatabase,
  sid: string,
): Promise<{ bytes: Uint8Array; slipName: string; slipMime: string } | null> {
  const meta = await getDonateSessionMeta(db, sid)
  if (!meta || !meta.hasSlip) return null
  const chunks = await db
    .select()
    .from(donateSessionChunks)
    .where(eq(donateSessionChunks.sid, sid))
    .orderBy(asc(donateSessionChunks.idx))
  if (!chunks.length) return null
  const b64 = chunks.map((c) => str(c.data)).join('')
  if (!b64) return null
  return {
    bytes: base64ToUint8Array(b64),
    slipName: meta.slipName || 'slip.jpg',
    slipMime: meta.slipMime || 'image/jpeg',
  }
}

export async function upsertDonateSession(
  db: AppDatabase,
  sid: string,
  update: {
    donor?: string
    type?: string
    message?: string
    clearSlip?: boolean
    slip?: { buffer: ArrayBuffer; name: string; mime: string }
  },
): Promise<DonateSessionMeta> {
  await ensureSchema(db)
  const existing = await getDonateSessionMeta(db, sid)
  const now = Date.now()
  const donor =
    update.donor !== undefined ? update.donor : (existing?.donor ?? '')
  const type =
    update.type !== undefined ? update.type : (existing?.type ?? 'bank-image')
  const message =
    update.message !== undefined ? update.message : (existing?.message ?? '')

  let slipName = existing?.slipName ?? ''
  let slipMime = existing?.slipMime ?? ''
  let slipUpdatedAt = existing?.slipUpdatedAt ?? 0
  let completedJson = existing?.completedEvent
    ? JSON.stringify(existing.completedEvent)
    : ''

  if (update.clearSlip) {
    await db
      .delete(donateSessionChunks)
      .where(eq(donateSessionChunks.sid, sid))
      .returning({ id: donateSessionChunks.id })
    slipName = ''
    slipMime = ''
    slipUpdatedAt = 0
  }

  if (update.slip) {
    await db
      .delete(donateSessionChunks)
      .where(eq(donateSessionChunks.sid, sid))
      .returning({ id: donateSessionChunks.id })
    const b64 = bufferToBase64(update.slip.buffer)
    let idx = 0
    for (let pos = 0; pos < b64.length; pos += SLIP_CHUNK_CHARS) {
      const part = b64.slice(pos, pos + SLIP_CHUNK_CHARS)
      const chunkId = `${sid}:${String(idx).padStart(4, '0')}`
      await db
        .insert(donateSessionChunks)
        .values({ id: chunkId, sid, idx, data: part })
        .onConflictDoUpdate({
          target: donateSessionChunks.id,
          set: { data: part },
        })
        .returning({ id: donateSessionChunks.id })
      idx++
    }
    slipName = update.slip.name
    slipMime = update.slip.mime
    slipUpdatedAt = now
    completedJson = ''
  }

  await db
    .insert(donateSessions)
    .values({
      sid,
      donor,
      type,
      message,
      slipName,
      slipMime,
      slipUpdatedAt,
      completedJson,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: donateSessions.sid,
      set: {
        donor,
        type,
        message,
        slipName,
        slipMime,
        slipUpdatedAt,
        completedJson,
        updatedAt: now,
      },
    })
    .returning({ sid: donateSessions.sid })

  return {
    sid,
    donor,
    type,
    message,
    hasSlip: slipUpdatedAt > 0 && Boolean(slipName),
    slipName,
    slipMime: slipMime || 'image/jpeg',
    slipUpdatedAt,
    completedEvent: completedJson ? JSON.parse(completedJson) : null,
    updatedAt: now,
  }
}

export async function completeDonateSession(
  db: AppDatabase,
  sid: string,
  completed: { id: string; donor: string; amount: number; createdAt: number },
): Promise<void> {
  await ensureSchema(db)
  await db
    .delete(donateSessionChunks)
    .where(eq(donateSessionChunks.sid, sid))
    .returning({ id: donateSessionChunks.id })
  const now = Date.now()
  await db
    .update(donateSessions)
    .set({
      slipName: '',
      slipMime: '',
      slipUpdatedAt: 0,
      completedJson: JSON.stringify(completed),
      updatedAt: now,
    })
    .where(eq(donateSessions.sid, sid))
    .returning({ sid: donateSessions.sid })
}
