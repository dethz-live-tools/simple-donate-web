export const CATPPUCCIN_FLAVORS = [
  'latte',
  'frappe',
  'macchiato',
  'mocha',
] as const
export type CatppuccinFlavor = (typeof CATPPUCCIN_FLAVORS)[number]

export const CATPPUCCIN_ACCENTS = [
  'rosewater',
  'flamingo',
  'pink',
  'mauve',
  'red',
  'maroon',
  'peach',
  'yellow',
  'green',
  'teal',
  'sky',
  'sapphire',
  'blue',
  'lavender',
] as const
export type CatppuccinAccent = (typeof CATPPUCCIN_ACCENTS)[number]

export type ThemeSettings = {
  flavor: CatppuccinFlavor
  accent: CatppuccinAccent
}

export function isCatppuccinFlavor(v: unknown): v is CatppuccinFlavor {
  return (
    typeof v === 'string' &&
    (CATPPUCCIN_FLAVORS as readonly string[]).includes(v)
  )
}

export function isCatppuccinAccent(v: unknown): v is CatppuccinAccent {
  return (
    typeof v === 'string' &&
    (CATPPUCCIN_ACCENTS as readonly string[]).includes(v)
  )
}
