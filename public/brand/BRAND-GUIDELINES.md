# SchoolOS brand guidelines (v1)

**Idea.** A shield (trust, protected records, fees and results you can rely on) holding an open book (learning, the register),
with a small amber check beneath it (verified, marked, paid). Blue carries the brand; amber is a single highlight.

## Lockups: which to use
| Lockup | Use it for |
|---|---|
| Primary (horizontal) | Default: app header, website nav, documents, email |
| Stacked | Centered or square spaces: login card, splash, covers, slides |
| Symbol | Avatars, tight UI, loading states. At 24 px and below use the favicon symbol |
| Wordmark | Text-only lines, footers, partner credits |
| Monogram (S.) | Alternative app icon, small round avatars, badges |

The symbol and wordmark are separate files and positions are not hard-coded into the app: if the product is renamed,
swap the wordmark and the config constant, keep the symbol.

## Clear space
Keep a margin of **x** on every side, where x = the cap height of the wordmark (0.43 of the symbol height; for the
symbol alone, x = 1/4 of its height). Nothing else (text, edges, other logos) enters that margin.

## Minimum sizes
| Asset | Digital | Print |
|---|---|---|
| Primary lockup | 20 px tall (about 80 px wide) | 8 mm tall |
| Stacked | 56 px tall | 20 mm tall |
| Symbol | 24 px (favicon symbol below that, down to 16 px) | 6 mm |
| Wordmark | 14 px tall | 5 mm |
| Monogram | 24 px | 6 mm |

## Color
| Role | Value | Notes |
|---|---|---|
| Primary blue | #1E40AF (dark mode #2563EB) | Shield, dominant brand color |
| Secondary blue | #3B82F6 | "OS" on dark backgrounds, accents |
| Amber | #D97706 (dark mode #F59E0B) | Check mark and one small highlight only |
| Navy text | #1E3A8A | "School" in the wordmark on light backgrounds |
| One color | blue, white or black | The check and book become cut-outs. Use `currentColor` in UI |

On dark backgrounds use the dark lockup. On a photo or busy image use the white one-color version.

## Do
- Use the supplied files; scale proportionally.
- Use the one-color versions on #1E40AF or photographic backgrounds.
- Keep amber to the check mark. Never add a second amber element next to the logo.
- Use the favicon symbol for anything under 24 px.

## Do not
- Stretch, rotate, outline, add shadows or gradients to the logo.
- Recolor the shield, put the light logo on a dark background, or place it on a background that gives less than 3:1 contrast.
- Retype the wordmark in a live font, or rearrange symbol and wordmark spacing.
- Add taglines, flags, religious symbols or mascots to the lockup.
- Use the SchoolOS mark as a school crest. Tenant schools use their own logo or the neutral crest placeholder.

## Accessibility
Every SVG carries a title and description and `role="img"`. In HTML use meaningful alt text on logos that act as links
("SchoolOS home") and `alt=""` for decorative repeats. Alt text for each file is in `brand-index.json`.
