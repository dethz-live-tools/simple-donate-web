---
name: Catppuccin Macchiato (Tailwind v4)
colors:
  primary: '#8aadf4'
  secondary: '#c6a0f6'
  success: '#a6da95'
  warning: '#eed49f'
  danger: '#ed8796'
  surface: '#24273a'
  text: '#cad3f5'
  neutral: '#1e2030'
typography:
  h1:
    fontFamily: 'IBM Plex Sans'
    fontSize: 2rem
  body-md:
    fontFamily: 'IBM Plex Sans'
    fontSize: 1rem
  label-caps:
    fontFamily: 'IBM Plex Sans'
    fontSize: 0.75rem
  sourceScale: '12/14/16/20/24/32'
  weights: '100, 200, 300, 400, 500, 600, 700, 800, 900'
rounded:
  sm: 4px
  md: 8px
spacing:
  sm: 8px
  md: 16px
  sourceScale: '8pt baseline grid'
---

## Overview

Dark-themed UI using the **Catppuccin Macchiato** palette, built for **Tailwind CSS v4** (`@import "tailwindcss";` in `src/styles.css`) with CSS-first `@theme` tokens.

## Style Foundations

- **Visual style:** clean, soft-contrast dark theme (Catppuccin Macchiato), layered surfaces (`crust` → `mantle` → `base` → `surface0..2`), subtle borders (`overlay0..2`), rounded components
- **Typography scale:** `text-xs` (12px) / `text-sm` (14px) / `text-base` (16px) / `text-xl` (20px) / `text-2xl` (24px) / `text-[2rem]` (32px)
- **Typography fonts:** `IBM Plex Sans` (sans / display / mono fallback)
- **Spacing & Radius:** 8pt baseline grid (`p-2` = 8px, `p-4` = 16px), `rounded-sm` (4px), `rounded-md` (8px)

## Colors (Catppuccin Macchiato)

### Semantic Roles

- **Primary (`#8aadf4` / Blue):** Primary actions, active controls, links (`bg-primary`, `text-primary`)
- **Secondary (`#c6a0f6` / Mauve):** Secondary accents, highlights (`bg-secondary`, `text-secondary`)
- **Success (`#a6da95` / Green):** Success states, confirmations (`text-success`)
- **Warning (`#eed49f` / Yellow):** Warnings, pending states (`text-warning`)
- **Danger (`#ed8796` / Red):** Errors, destructive actions (`text-danger`)
- **Surface (`#24273a` / Base):** Main canvas background (`bg-surface`)
- **Neutral (`#1e2030` / Mantle):** Secondary panels, sidebars, cards (`bg-neutral`)
- **Text (`#cad3f5` / Text):** Primary foreground text (`text-text`)

### Surface & Text Hierarchy

| Token          | Hex       | Tailwind Utility      | Role                             |
| :------------- | :-------- | :-------------------- | :------------------------------- |
| `ctp-crust`    | `#181926` | `bg-ctp-crust`        | Deepest background / outer frame |
| `ctp-mantle`   | `#1e2030` | `bg-ctp-mantle`       | Sidebar / secondary panel        |
| `ctp-base`     | `#24273a` | `bg-ctp-base`         | Main background                  |
| `ctp-surface0` | `#363a4f` | `bg-ctp-surface0`     | Card / elevated surface          |
| `ctp-surface1` | `#494d64` | `bg-ctp-surface1`     | Hover / secondary selection      |
| `ctp-surface2` | `#5b6078` | `bg-ctp-surface2`     | Active selection / highlights    |
| `ctp-overlay0` | `#6e738d` | `border-ctp-overlay0` | Subtle borders / muted icons     |
| `ctp-overlay1` | `#8087a2` | `text-ctp-overlay1`   | Muted UI elements                |
| `ctp-overlay2` | `#939ab7` | `border-ctp-overlay2` | Dimmed borders                   |
| `ctp-subtext0` | `#a5adcb` | `text-ctp-subtext0`   | Muted secondary text             |
| `ctp-subtext1` | `#b8c0e0` | `text-ctp-subtext1`   | Secondary text                   |
| `ctp-text`     | `#cad3f5` | `text-ctp-text`       | Primary text                     |

### Additional Macchiato Accents

`rosewater` `#f4dbd6`, `flamingo` `#f0c6c6`, `pink` `#f5bde6`, `maroon` `#ee99a0`, `peach` `#f5a97f`, `teal` `#8bd5ca`, `sky` `#91d7e3`, `sapphire` `#7dc4e4`, `lavender` `#b7bdf8`.

## Tailwind v4 `@theme` Target

Define tokens in `src/styles.css` under `@theme` to generate utilities (`bg-ctp-base`, `text-ctp-text`, `bg-primary`, etc.):

```css
@import 'tailwindcss';

@theme {
  --color-primary: #8aadf4;
  --color-secondary: #c6a0f6;
  --color-success: #a6da95;
  --color-warning: #eed49f;
  --color-danger: #ed8796;
  --color-surface: #24273a;
  --color-neutral: #1e2030;
  --color-text: #cad3f5;

  --color-ctp-crust: #181926;
  --color-ctp-mantle: #1e2030;
  --color-ctp-base: #24273a;
  --color-ctp-surface0: #363a4f;
  --color-ctp-surface1: #494d64;
  --color-ctp-surface2: #5b6078;
  --color-ctp-overlay0: #6e738d;
  --color-ctp-overlay1: #8087a2;
  --color-ctp-overlay2: #939ab7;
  --color-ctp-subtext0: #a5adcb;
  --color-ctp-subtext1: #b8c0e0;
  --color-ctp-text: #cad3f5;

  --color-ctp-rosewater: #f4dbd6;
  --color-ctp-flamingo: #f0c6c6;
  --color-ctp-pink: #f5bde6;
  --color-ctp-mauve: #c6a0f6;
  --color-ctp-red: #ed8796;
  --color-ctp-maroon: #ee99a0;
  --color-ctp-peach: #f5a97f;
  --color-ctp-yellow: #eed49f;
  --color-ctp-green: #a6da95;
  --color-ctp-teal: #8bd5ca;
  --color-ctp-sky: #91d7e3;
  --color-ctp-sapphire: #7dc4e4;
  --color-ctp-blue: #8aadf4;
  --color-ctp-lavender: #b7bdf8;

  --font-sans: 'IBM Plex Sans', ui-sans-serif, system-ui, sans-serif;
}
```
