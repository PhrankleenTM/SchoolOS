# SchoolOS Design System

> Generated with the ui-ux-pro-max skill on 2026-12-14. This file is the source of
> truth for visual decisions. When a screen is built, check
> `design-system/schoolos/pages/<page>.md` first; a page file overrides `MASTER.md`.
> Every component must use tokens. Never hardcode colors or font sizes.

## 1. Product context

Education SaaS / school administration. Trustworthy, calm, data-dense but readable.
Used by school owners, bursars and teachers on low-end laptops and phones, students on
phones taking exams, and parents checking fees and results.

Primary market: Nigeria. Naira currency, three-term school year, WAEC style grading.

One design system covers three experiences:

- Staff and admin portal: dense tables, filters, bulk actions, keyboard friendly,
  sidebar navigation.
- Student and parent portal: large touch targets, simple cards, mobile first,
  minimal chrome.
- Exam (CBT) room: distraction free, full focus, large readable question text,
  persistent timer, question navigator grid, clear connectivity indicator.

## 2. Design principles

1. Calm and trustworthy. Conservative navy base, amber only for attention.
2. Data first. Tables and numbers are readable before they are pretty.
3. One token set, three densities. The same tokens, different spacing density per area.
4. Accessible by default. WCAG AA contrast, visible focus, 44px touch targets,
   reduced motion.
5. Cheap to run. No heavy visual effects; works on low-end devices and slow networks.

## 3. Style direction

- Core style: **Data-Dense Dashboard**. Multiple charts and widgets, data tables,
  KPI cards, minimal padding, grid layout, space efficient, maximum data visibility.
- Marketing and login screens: **Enterprise Gateway** pattern. Role or path selection
  ("I am a..."), trust signals, clear Login and Contact entries.
- Mode support: light and dark.
- Anti-patterns to avoid: ornate design, tables without filtering.

## 4. Color tokens (light)

| Role | Hex | Token |
|------|-----|-------|
| Primary | `#1E40AF` | `--color-primary` |
| On primary | `#FFFFFF` | `--color-on-primary` |
| Secondary | `#3B82F6` | `--color-secondary` |
| On secondary | `#000000` | `--color-on-secondary` |
| Accent / CTA | `#D97706` | `--color-accent` |
| On accent | `#000000` | `--color-on-accent` |
| Background | `#F8FAFC` | `--color-background` |
| Foreground | `#1E3A8A` | `--color-foreground` |
| Card | `#FFFFFF` | `--color-card` |
| Card foreground | `#1E3A8A` | `--color-card-foreground` |
| Muted | `#E9EEF6` | `--color-muted` |
| Muted foreground | `#475569` | `--color-muted-foreground` |
| Border | `#DBEAFE` | `--color-border` |
| Destructive | `#DC2626` | `--color-destructive` |
| On destructive | `#FFFFFF` | `--color-on-destructive` |
| Ring (focus) | `#1E40AF` | `--color-ring` |

Semantic status colors (to be added as tokens, contrast checked before use):

- Success (paid, present, published): green family.
- Warning (partial payment, late, locked): amber family, reuse accent.
- Danger (failed, absent, overdue): destructive.
- Info (announcements, excused): secondary.

Dark mode: same semantic roles remapped, never inverted hex values. Body text must stay
at 4.5:1 or better against its surface. Check dark mode separately; do not assume light
mode values work.

## 5. Typography

| Role | Family |
|------|--------|
| Heading | Fira Code |
| Body | Fira Sans |

Mood: dashboard, data, analytics, code, technical, precise.

```css
@import url('https://fonts.googleapis.com/css2?family=Fira+Code:wght@400;500;600;700&family=Fira+Sans:wght@300;400;500;600;700&display=swap');
```

Type scale tokens (rem, 16px base):

| Token | Size / line height | Use |
|-------|--------------------|-----|
| `--text-xs` | 0.75rem / 1rem | table meta, timestamps |
| `--text-sm` | 0.875rem / 1.25rem | table cells, labels |
| `--text-base` | 1rem / 1.5rem | body |
| `--text-lg` | 1.125rem / 1.75rem | card titles |
| `--text-xl` | 1.25rem / 1.75rem | section titles |
| `--text-2xl` | 1.5rem / 2rem | page titles |
| `--text-3xl` | 1.875rem / 2.25rem | KPI numbers |
| `--text-4xl` | 2.25rem / 2.5rem | exam question text (CBT) |

Exam room override: question text uses `--text-2xl` or larger with generous line height.

## 6. Spacing scale

4px base rhythm. Density varies by area, tokens do not.

| Token | Value |
|-------|-------|
| `--space-1` | 4px |
| `--space-2` | 8px |
| `--space-3` | 12px |
| `--space-4` | 16px |
| `--space-5` | 20px |
| `--space-6` | 24px |
| `--space-8` | 32px |
| `--space-10` | 40px |
| `--space-12` | 48px |
| `--space-16` | 64px |

Density per area:

- Admin and staff tables: compact, `--space-2` to `--space-4` in cells.
- Student and parent portal: comfortable, `--space-4` to `--space-6`.
- Exam room: spacious, `--space-6` to `--space-10`.

## 7. Radius, shadows and borders

| Token | Value | Use |
|-------|-------|-----|
| `--radius-sm` | 4px | inputs, badges |
| `--radius-md` | 8px | buttons, cards |
| `--radius-lg` | 12px | dialogs, panels |
| `--radius-full` | 9999px | avatars, pills |
| `--shadow-sm` | `0 1px 2px rgb(15 23 42 / 0.06)` | cards |
| `--shadow-md` | `0 4px 12px rgb(15 23 42 / 0.10)` | dropdowns, popovers |
| `--shadow-lg` | `0 12px 32px rgb(15 23 42 / 0.16)` | modals |
| `--border-width` | 1px | dividers and outlines |

## 8. Iconography

- One family: **Lucide** (the brief requires it; the skill's default is Phosphor, but the
  project standard is Lucide). Never mix families and never use emoji as icons.
- Sizes as tokens: `--icon-sm` 16px, `--icon-md` 20px, `--icon-lg` 24px.
- Decorative icons beside text: `aria-hidden="true"`. Icon-only buttons: accessible
  label. Keep one stroke style per hierarchy level.

## 9. Component styles

- Buttons: primary (solid primary), secondary (outline), ghost, destructive. Minimum
  height 44px, focus ring `--color-ring`, hover transition 150 to 300ms.
- Inputs: 44px minimum height, label always visible, inline error text in destructive,
  error border plus icon (color is never the only indicator).
- Data tables: sticky header, zebra or hover row highlight, sorting and filter controls,
  pagination, empty state, loading skeleton, error state. Keyboard navigable.
- Cards and KPI widgets: title, value, delta, optional sparkline.
- Dialogs and drawers: `--radius-lg`, `--shadow-lg`, focus trapped, Escape closes.
- Badges: pill shape, semantic status colors, text plus color.
- Forms: single column on mobile, two columns max on desktop, inline validation, error
  summary with links to fields after submit.

## 10. Motion

- Purposeful and short. Micro interactions 120 to 200ms, panels 200 to 300ms.
- Easing: standard `cubic-bezier(0.2, 0, 0, 1)`, exit faster than enter.
- Respect `prefers-reduced-motion`: remove transforms and non essential animation,
  keep state changes instant.
- No animation that blocks data entry or delays exam interactions.

## 11. Charts

Recharts. Default chart types for this product:

- Line or area: fee collection over time, attendance trend.
- Bar: outstanding fees by class, score distribution.
- Donut: payment method mix, attendance breakdown.
- No 3D, no chart junk, always label axes and units (Naira, percent, count).
- Colors come from the palette, with the accent reserved for the highlighted series.

## 12. Responsive breakpoints

360, 768, 1024, 1440 (the brief) plus 375 as the skill's smallest test width.
Mobile first. Every data view must define loading, empty and error states.

## 13. Pre-delivery checklist (every screen)

- [ ] No emojis as icons; Lucide only
- [ ] `cursor-pointer` on all clickable elements
- [ ] Hover states with smooth transitions (150 to 300ms)
- [ ] Text contrast 4.5:1 minimum (WCAG AA)
- [ ] Visible focus states for keyboard navigation
- [ ] `prefers-reduced-motion` respected
- [ ] Touch targets at least 44px
- [ ] Responsive at 360, 768, 1024, 1440
- [ ] Loading, empty and error states for every data view
- [ ] No hardcoded colors or font sizes; tokens only
