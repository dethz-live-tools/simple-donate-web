import '@tanstack/react-start/server-only'
import { sql } from 'drizzle-orm'
import {
  check,
  integer,
  real,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core'

export const donations = sqliteTable('donations', {
  id: text('id').primaryKey(),
  donor: text('donor').notNull(),
  amount: real('amount').notNull(),
  message: text('message').notNull(),
  type: text('type').notNull().default('bank-image'),
  transRef: text('trans_ref').notNull().unique(),
  createdAt: integer('created_at').notNull(),
  audioBase64: text('audio_base64'),
  sampleRate: integer('sample_rate'),
})

export const admins = sqliteTable(
  'admins',
  {
    id: integer('id')
      .notNull()
      .primaryKey()
      .default(1)
      .$defaultFn(() => 1),
    username: text('username').notNull(),
    passwordHash: text('password_hash').notNull(),
    createdAt: integer('created_at').notNull(),
    ttsEnabled: integer('tts_enabled', { mode: 'boolean' }),
    ttsProvider: text('tts_provider').notNull().default('edge'),
    ttsVoice: text('tts_voice').notNull().default('th-TH-NiwatNeural'),
    ttsRate: text('tts_rate').notNull().default('+0%'),
    ttsPitch: text('tts_pitch').notNull().default('+0Hz'),
    ttsExternalUrl: text('tts_external_url').notNull().default(''),
    ttsExternalToken: text('tts_external_token').notNull().default(''),
    ttsExternalVoice: text('tts_external_voice')
      .notNull()
      .default('m_young_clear'),
    ttsExternalSpeed: real('tts_external_speed').notNull().default(1.0),
    filterEnabled: integer('filter_enabled', { mode: 'boolean' })
      .notNull()
      .default(true),
    filterWords: text('filter_words').notNull().default(''),
    filterAction: text('filter_action').notNull().default('censor'),
    tokenVersion: integer('token_version').notNull().default(1),
    apiEnabled: integer('api_enabled', { mode: 'boolean' })
      .notNull()
      .default(true),
    discordId: text('discord_id').notNull().default(''),
    donateEnabled: integer('donate_enabled', { mode: 'boolean' })
      .notNull()
      .default(false),
    themeFlavor: text('theme_flavor').notNull().default('macchiato'),
    themeAccent: text('theme_accent').notNull().default('blue'),
    siteTitle: text('site_title').notNull().default(''),
    headerTitle: text('header_title').notNull().default(''),
    headerSubtitle: text('header_subtitle').notNull().default(''),
    slipProvider: text('slip_provider').notNull().default('slip2sure'),
    slipApiKey: text('slip_api_key').notNull().default(''),
    slipBranchId: text('slip_branch_id').notNull().default(''),
    slipCustomBankUrl: text('slip_custom_bank_url').notNull().default(''),
    slipCustomTrueMoneyUrl: text('slip_custom_truemoney_url')
      .notNull()
      .default(''),
    slipCustomHeader: text('slip_custom_header')
      .notNull()
      .default('x-api-key'),
    slipCustomField: text('slip_custom_field').notNull().default('image'),
  },
  (t) => [check('admins_id_is_1', sql`${t.id} = 1`)],
)

export const subathonState = sqliteTable(
  'subathon_state',
  {
    id: integer('id')
      .notNull()
      .primaryKey()
      .default(1)
      .$defaultFn(() => 1),
    title: text('title').notNull().default('SUBATHON'),
    endMsg: text('end_msg').notNull().default('TIME UP'),
    initialSeconds: integer('initial_seconds').notNull().default(600),
    remainingSeconds: integer('remaining_seconds').notNull().default(600),
    targetEpoch: integer('target_epoch').notNull().default(0),
    isRunning: integer('is_running', { mode: 'boolean' })
      .notNull()
      .default(true),
    rateCoins: real('rate_coins').notNull().default(10),
    rateSeconds: integer('rate_seconds').notNull().default(60),
    secPerThb: real('sec_per_thb').notNull().default(6),
    maxHours: integer('max_hours').notNull().default(24),
    totalAddedSecs: integer('total_added_secs').notNull().default(0),
    totalDonations: real('total_donations').notNull().default(0),
    tiktokUsername: text('tiktok_username').notNull().default(''),
    tiktokAutoSync: integer('tiktok_auto_sync', { mode: 'boolean' })
      .notNull()
      .default(true),
    tiktokIsLive: integer('tiktok_is_live', { mode: 'boolean' })
      .notNull()
      .default(false),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [check('subathon_state_id_is_1', sql`${t.id} = 1`)],
)

export const discordWhitelist = sqliteTable('discord_whitelist', {
  discordId: text('discord_id').primaryKey(),
  username: text('username').notNull().default(''),
  note: text('note').notNull().default(''),
  permissions: text('permissions')
    .notNull()
    .default('dashboard,controls,config'),
  createdAt: integer('created_at').notNull(),
})

export const donateSessions = sqliteTable('donate_sessions', {
  sid: text('sid').primaryKey(),
  donor: text('donor').notNull().default(''),
  type: text('type').notNull().default('bank-image'),
  message: text('message').notNull().default(''),
  slipName: text('slip_name').notNull().default(''),
  slipMime: text('slip_mime').notNull().default(''),
  slipUpdatedAt: integer('slip_updated_at').notNull().default(0),
  completedJson: text('completed_json').notNull().default(''),
  updatedAt: integer('updated_at').notNull(),
})

export const donateSessionChunks = sqliteTable('donate_session_chunks', {
  id: text('id').primaryKey(),
  sid: text('sid').notNull(),
  idx: integer('idx').notNull(),
  data: text('data').notNull(),
})
