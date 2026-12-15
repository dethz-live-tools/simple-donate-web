export const DISCORD_PERMISSIONS = [
  'dashboard',
  'controls',
  'config',
  'access',
] as const
export type DiscordPermission = (typeof DISCORD_PERMISSIONS)[number]
export const DEFAULT_DISCORD_PERMISSIONS: DiscordPermission[] = [
  'dashboard',
  'controls',
  'config',
]
