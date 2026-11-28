# Donate-Tool Design System (Catppuccin Neo-Brutalist)

## Overview

Donate-Tool uses a **Catppuccin Neo-Brutalist** design system defined in [`src/style.css`](src/style.css). It pairs sharp `0px` geometry, zero shadows, and explicit `2px–5px` structural borders with Catppuccin color palettes and `ui-ux-pro-max` accessibility standards.

---

## Colors & Flavors

Themes are controlled via `:root[data-flavor]` and `:root[data-accent]`.

### Catppuccin Flavors

| Flavor | Role | Base (`--ctp-base`) | Mantle (`--ctp-mantle`) | Crust (`--ctp-crust`) | Text (`--ctp-text`) | Subtext (`--ctp-subtext0`) |
|---|---|---|---|---|---|---|
| **Macchiato** (default) | Dark | `#24273a` | `#1e2030` | `#181926` | `#cad3f5` | `#a5adcb` |
| **Mocha** | Dark | `#1e1e2e` | `#181825` | `#11111b` | `#cdd6f4` | `#a6adc8` |
| **Frappé** | Dark | `#303446` | `#292c3c` | `#232634` | `#c6d0f5` | `#a5adce` |
| **Latte** | Light | `#eff1f5` | `#e6e9ef` | `#dce0e8` | `#4c4f69` | `#6c6f85` |

Surface ramp per flavor: `--ctp-surface0`, `--ctp-surface1`, `--ctp-surface2`, `--ctp-overlay0`.

### Accent Tokens (`--ctp-accent`)

Default accent: `--ctp-sapphire`. All 14 Catppuccin accents are supported via `:root[data-accent="<name>"]`:

`rosewater`, `flamingo`, `pink`, `mauve`, `red`, `maroon`, `peach`, `yellow`, `green`, `teal`, `sky`, `sapphire` (default), `blue`, `lavender`.

### Semantic Tokens

- `--ctp-accent`: Primary interactive actions, active nav pills, focus rings, key borders
- `--ctp-green`: Success states, online indicators, positive totals, countdown additions
- `--ctp-yellow`: Warnings, grace states, overlay titles, subathon rate banners
- `--ctp-red`: Errors, offline indicators, destructive actions (`.nav-btn-danger`), disabled dropzone
- `--ctp-lavender`: Secondary structural borders (`.card`), form labels, fold-block accents
- `--ctp-blue`: Hyperlinks (`a`)

---

## Typography

Unified around **IBM Plex Sans Thai** for clean bilingual (Thai + English) rendering:

- `--font-head`: Display/heading stack (`IBM Plex Sans Thai`, sans-serif)
- `--font-body`: Body stack (`IBM Plex Sans Thai`, sans-serif; base `16px`, `line-height: 1.6`)
- `--font-mono`: Monospace/numeric stack (`IBM Plex Sans Thai`, monospace; `12px–15px`)

### Scale & Conventions

- `h1`: `48px`, `line-height: 1.0`, `font-weight: 400`, `--ctp-accent`
- `.subtitle`: `14px`, `line-height: 1.5`, `--ctp-subtext0`, bottom `3px` divider
- `label`: `14px`, `--ctp-lavender`, `4px` bottom margin
- `table` / `body`: `16px`; `th`: `12px`
- **Numeric alignment**: Use `font-variant-numeric: tabular-nums` for currency amounts, counts, timestamps, and chart readouts.
- **Copy casing**: Use **sentence case** for UI labels, buttons, headings, and status copy. Reserve uppercase only for compact badges/codes (e.g., `.theme-select`, overlay titles/badges).

---

## Spacing & Layout

Base rhythm: **4px / 8px** (`4px`, `8px`, `12px`, `16px`, `24px`, `40px`, `80px`).

- **`.container`**: `max-width: 640px`, centered, `padding: 40px 16px 80px` (public/donate flows).
- **`.container.wide`**: `max-width: 960px` (admin/dashboard views).
- **Flat admin page shell**: Admin pages sit directly inside `.container.wide` without wrapping the entire page in an outer `.card`. Use `.card`, `.inverted-block`, or `details.fold-block` directly as top-level sections.
- **`.card-grid`**: 2-column grid (`gap: 16px`), collapsing to 1 column at `max-width: 600px`.
- **`.grid-actions`**: `repeat(auto-fit, minmax(200px, 1fr))`, `gap: 16px`.

---

## Shape & Elevation

- **Border Radius**: `0px` (`border-radius: 0 !important` globally).
- **Elevation**: Zero shadows (`box-shadow: none !important` globally). Hierarchy comes from surface contrast (`--ctp-base` / `--ctp-mantle` / `--ctp-crust`) and border weights (`2px` compact controls, `3px` cards/inputs/buttons, `4px–5px` OBS overlays).

---

## Components

### Buttons
- **Primary (`button`)**: Full-width, `--ctp-accent` fill, `--ctp-crust` text, `3px solid var(--ctp-accent)`, `16px 40px` padding, `18px` `--font-head`. Hover inverts to `--ctp-mantle` fill with `--ctp-accent` text. Active uses non-shifting `outline: 2px solid var(--ctp-accent); outline-offset: -2px`.
- **Disabled (`button:disabled`)**: `--ctp-surface0` fill, `--ctp-overlay0` text, `3px solid var(--ctp-surface1)` border.
- **`.copy-inline-btn`**: Auto-width inline button (`2px 8px` padding, `11px` `--font-mono`, `2px solid var(--ctp-surface2)`).
- **`.nav-btn-danger`**: Compact danger action (`5px 12px`, `12px` `--font-mono`, `--ctp-red` fill / `--ctp-crust` text).

### Inputs & Dropzone
- **`input`, `select`, `textarea`**: `--ctp-surface0` fill, `3px solid var(--ctp-surface2)` border, `10px 12px` padding, `15px` `--font-mono`. Hover shifts background to `--ctp-surface1`. Focus uses `--ctp-accent` border + non-shifting `outline: 2px solid var(--ctp-accent); outline-offset: -2px` (never `5px` border width shifts).
- **`.dropzone`**: `3px dashed var(--ctp-surface2)`, `--ctp-surface0` fill, `28px 16px` padding. Hover/dragover uses `3px solid var(--ctp-accent)`. `.is-disabled` uses `--ctp-red` dashed border.

### Cards, Inverted Blocks & Fold Blocks
- **`.card`**: `--ctp-mantle` fill, `3px solid var(--ctp-lavender)`, `24px` padding, `24px` bottom margin.
- **`.inverted-block`**: `--ctp-crust` fill, `--ctp-text` text, `3px solid var(--ctp-accent)`, `16px` padding, `15px` `--font-mono`.
- **`details.fold-block`**: Collapsible section with `+ Show` / `- Hide` (localized `+ แสดง` / `- ซ่อน` for `html[lang="th"]`) toggle badge on `summary`.

### Chips & Status Indicators
- **`.chip`**: `2px solid var(--ctp-accent)`, `--ctp-crust` fill, `--ctp-accent` text, `2px 10px` padding, `11px`.
- **`.status`**: `.ok` (`--ctp-green` border/text) and `.err` (`--ctp-red` border/text) on `--ctp-crust`.
- **`.overlay-indicator`**: `2px` bordered status badge with `.overlay-square` (`8px x 8px`), `--ctp-red` offline / `--ctp-green` online (`.is-online`).

### Tables
- **`table`**: `100%` width, `border-collapse: collapse`, `3px solid var(--ctp-surface2)`.
- **`th`**: `--ctp-crust` fill, `--ctp-accent` text, `12px` `--font-head`, `12px` padding.
- **`td`**: `12px` padding, `3px solid var(--ctp-surface1)` bottom border; row hover uses `--ctp-surface0`.

### AdminNav (`.nav-links`, `.nav-group`, `.nav-pill`, `#langSwitch`, `.theme-select`)
- **`.nav-links`**: Flex-wrap top bar with `3px solid var(--ctp-surface1)` bottom divider.
- **`.nav-pill`**: Compact `2px` bordered link (`5px 12px` padding, `12px` `--font-mono`); `.is-active` fills with `--ctp-accent` / `--ctp-crust`; `.nav-external` highlights external overlay links; `.nav-subtle` dims secondary links.
- **`#langSwitch` & `.theme-select`**: `2px solid var(--ctp-accent)` on `--ctp-crust` with `--ctp-accent` text.

### Overlays (OBS)
- **Alert (`.alert-box`)**: `5px solid var(--ctp-accent)` on `--ctp-mantle`, `max-width: 600px`, `--ctp-yellow` title, `--ctp-accent` amount highlight.
- **Leaderboard (`.leaderboard-card`)**: `4px solid var(--ctp-lavender)`, `min-width: 380px`, `max-width: 460px`, ranked rows (`.rank-gold`, `.rank-silver`, `.rank-bronze`, `.rank-normal`).
- **Countdown (`.countdown-card`)**: `5px solid var(--ctp-blue)` (`.ended` `--ctp-red`, `.grace` `--ctp-yellow`, `.subathon` `--ctp-accent`), `.countdown-added` green badge, `.subathon-rate-banner` yellow banner.
- **Transparent mode**: `.transparent-bg` and `body.overlay-transparent` strip card backgrounds and borders for OBS compositing.

### Daily Transaction Chart & Export Controls
- **`.chart-wrap`**: `--ctp-crust` fill, `2px solid var(--ctp-surface2)`, `12px 16px` padding.
- **`.chart-header`**: Flex-wrap header aligning title and live readout.
- **`.chart-readout`**: `12px` `--font-mono`, `--ctp-subtext0`, `tabular-nums`, `min-height: 18px` to prevent layout shift.
- **`.chart-bar`**: Interactive bar with hover/focus-visible `outline: 2px solid var(--ctp-accent); outline-offset: 2px` (non-shifting).
- **`.export-controls`**: Flex-wrap row with `8px` gap, compact `2px`-bordered inline `select` (`min-width: 120px`) and `button` (`6px 14px`, `13px` `--font-mono`), stacking full-width below `600px`.

---

## Accessibility & UX Standards (`ui-ux-pro-max`)

1. **Contrast**: Maintain `>= 4.5:1` contrast for normal text and `>= 3:1` for large text, borders, and UI components across both dark (`macchiato`, `mocha`, `frappe`) and light (`latte`) flavors.
2. **Non-shifting Focus Rings**: Use `outline: 2px solid var(--ctp-accent)` (`outline-offset: 2px` or `-2px`) on `:focus` / `:focus-visible`. Never change border width on focus or active states.
3. **Reduced Motion**: Honor `@media (prefers-reduced-motion: reduce)` by clamping animations, transitions, and scroll behavior (`0.01ms !important` / `scroll-behavior: auto !important`).
4. **No Decorative Emoji**: Never use decorative emoji as structural UI icons; rely on crisp text labels, status squares (`.overlay-square`), or geometric SVG.
5. **Chart Accessibility**: Pair SVG charts with keyboard-focusable bars (`.chart-bar:focus-visible`), live `.chart-readout` updates, and an accessible HTML `<table>` fallback.
6. **Responsive Breakpoints**:
   - `max-width: 600px`: Collapse `.card-grid` to 1 column and stack `.export-controls` vertically.
   - `max-width: 768px`: Hide `.desktop-only` elements.
