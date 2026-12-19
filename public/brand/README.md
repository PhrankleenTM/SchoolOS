# SchoolOS brand library v1

Copy `public/brand/` into your web `public/` folder and copy `favicon.ico` to the site root (`/favicon.ico`).
Naming: kebab-case, `schoolos-<asset>-<variant>.<ext>`, rasters add `@2x` or `@3x`. Version is in `brand-index.json`; 
bump the folder to `/brand/v2/` on rebrand so cached assets never mix.

Variants: `light` (for light backgrounds), `dark` (for dark backgrounds), `mono-blue`, `mono-white`, `mono-black`, `currentcolor` (SVG only).

Regenerate everything with `source/build_brand.py`.

## Logo system (`public/brand/logo/`)

| File | Size | Used for |
|---|---|---|
| `schoolos-symbol-light.svg` | vector, viewBox 46x56 | Avatars, loading states, tight spaces, favicon source (use favicon variant at 24px and below) |
| `schoolos-symbol-light@1x.png` | 53x64 | Avatars, loading states, tight spaces, favicon source (use favicon variant at 24px and below) |
| `schoolos-symbol-light@2x.png` | 106x128 | Avatars, loading states, tight spaces, favicon source (use favicon variant at 24px and below) |
| `schoolos-symbol-light@3x.png` | 158x192 | Avatars, loading states, tight spaces, favicon source (use favicon variant at 24px and below) |
| `schoolos-symbol-dark.svg` | vector, viewBox 46x56 | Avatars, loading states, tight spaces, favicon source (use favicon variant at 24px and below) |
| `schoolos-symbol-dark@1x.png` | 53x64 | Avatars, loading states, tight spaces, favicon source (use favicon variant at 24px and below) |
| `schoolos-symbol-dark@2x.png` | 106x128 | Avatars, loading states, tight spaces, favicon source (use favicon variant at 24px and below) |
| `schoolos-symbol-dark@3x.png` | 158x192 | Avatars, loading states, tight spaces, favicon source (use favicon variant at 24px and below) |
| `schoolos-symbol-mono-blue.svg` | vector, viewBox 46x56 | Avatars, loading states, tight spaces, favicon source (use favicon variant at 24px and below) |
| `schoolos-symbol-mono-blue@1x.png` | 53x64 | Avatars, loading states, tight spaces, favicon source (use favicon variant at 24px and below) |
| `schoolos-symbol-mono-blue@2x.png` | 106x128 | Avatars, loading states, tight spaces, favicon source (use favicon variant at 24px and below) |
| `schoolos-symbol-mono-blue@3x.png` | 158x192 | Avatars, loading states, tight spaces, favicon source (use favicon variant at 24px and below) |
| `schoolos-symbol-mono-white.svg` | vector, viewBox 46x56 | Avatars, loading states, tight spaces, favicon source (use favicon variant at 24px and below) |
| `schoolos-symbol-mono-white@1x.png` | 53x64 | Avatars, loading states, tight spaces, favicon source (use favicon variant at 24px and below) |
| `schoolos-symbol-mono-white@2x.png` | 106x128 | Avatars, loading states, tight spaces, favicon source (use favicon variant at 24px and below) |
| `schoolos-symbol-mono-white@3x.png` | 158x192 | Avatars, loading states, tight spaces, favicon source (use favicon variant at 24px and below) |
| `schoolos-symbol-mono-black.svg` | vector, viewBox 46x56 | Avatars, loading states, tight spaces, favicon source (use favicon variant at 24px and below) |
| `schoolos-symbol-mono-black@1x.png` | 53x64 | Avatars, loading states, tight spaces, favicon source (use favicon variant at 24px and below) |
| `schoolos-symbol-mono-black@2x.png` | 106x128 | Avatars, loading states, tight spaces, favicon source (use favicon variant at 24px and below) |
| `schoolos-symbol-mono-black@3x.png` | 158x192 | Avatars, loading states, tight spaces, favicon source (use favicon variant at 24px and below) |
| `schoolos-symbol-currentcolor.svg` | vector, viewBox 46x56 | Avatars, loading states, tight spaces, favicon source (use favicon variant at 24px and below) |
| `schoolos-wordmark-light.svg` | vector, viewBox 147.99x26.25 | Text-only contexts, footers, partner lines |
| `schoolos-wordmark-light@1x.png` | 181x32 | Text-only contexts, footers, partner lines |
| `schoolos-wordmark-light@2x.png` | 361x64 | Text-only contexts, footers, partner lines |
| `schoolos-wordmark-light@3x.png` | 542x96 | Text-only contexts, footers, partner lines |
| `schoolos-wordmark-dark.svg` | vector, viewBox 147.99x26.25 | Text-only contexts, footers, partner lines |
| `schoolos-wordmark-dark@1x.png` | 181x32 | Text-only contexts, footers, partner lines |
| `schoolos-wordmark-dark@2x.png` | 361x64 | Text-only contexts, footers, partner lines |
| `schoolos-wordmark-dark@3x.png` | 542x96 | Text-only contexts, footers, partner lines |
| `schoolos-wordmark-mono-blue.svg` | vector, viewBox 147.99x26.25 | Text-only contexts, footers, partner lines |
| `schoolos-wordmark-mono-blue@1x.png` | 181x32 | Text-only contexts, footers, partner lines |
| `schoolos-wordmark-mono-blue@2x.png` | 361x64 | Text-only contexts, footers, partner lines |
| `schoolos-wordmark-mono-blue@3x.png` | 542x96 | Text-only contexts, footers, partner lines |
| `schoolos-wordmark-mono-white.svg` | vector, viewBox 147.99x26.25 | Text-only contexts, footers, partner lines |
| `schoolos-wordmark-mono-white@1x.png` | 181x32 | Text-only contexts, footers, partner lines |
| `schoolos-wordmark-mono-white@2x.png` | 361x64 | Text-only contexts, footers, partner lines |
| `schoolos-wordmark-mono-white@3x.png` | 542x96 | Text-only contexts, footers, partner lines |
| `schoolos-wordmark-mono-black.svg` | vector, viewBox 147.99x26.25 | Text-only contexts, footers, partner lines |
| `schoolos-wordmark-mono-black@1x.png` | 181x32 | Text-only contexts, footers, partner lines |
| `schoolos-wordmark-mono-black@2x.png` | 361x64 | Text-only contexts, footers, partner lines |
| `schoolos-wordmark-mono-black@3x.png` | 542x96 | Text-only contexts, footers, partner lines |
| `schoolos-wordmark-currentcolor.svg` | vector, viewBox 147.99x26.25 | Text-only contexts, footers, partner lines |
| `schoolos-primary-light.svg` | vector, viewBox 209.99x56 | Default logo: app header, website nav, documents, email |
| `schoolos-primary-light@1x.png` | 180x48 | Default logo: app header, website nav, documents, email |
| `schoolos-primary-light@2x.png` | 360x96 | Default logo: app header, website nav, documents, email |
| `schoolos-primary-light@3x.png` | 540x144 | Default logo: app header, website nav, documents, email |
| `schoolos-primary-dark.svg` | vector, viewBox 209.99x56 | Default logo: app header, website nav, documents, email |
| `schoolos-primary-dark@1x.png` | 180x48 | Default logo: app header, website nav, documents, email |
| `schoolos-primary-dark@2x.png` | 360x96 | Default logo: app header, website nav, documents, email |
| `schoolos-primary-dark@3x.png` | 540x144 | Default logo: app header, website nav, documents, email |
| `schoolos-primary-mono-blue.svg` | vector, viewBox 209.99x56 | Default logo: app header, website nav, documents, email |
| `schoolos-primary-mono-blue@1x.png` | 180x48 | Default logo: app header, website nav, documents, email |
| `schoolos-primary-mono-blue@2x.png` | 360x96 | Default logo: app header, website nav, documents, email |
| `schoolos-primary-mono-blue@3x.png` | 540x144 | Default logo: app header, website nav, documents, email |
| `schoolos-primary-mono-white.svg` | vector, viewBox 209.99x56 | Default logo: app header, website nav, documents, email |
| `schoolos-primary-mono-white@1x.png` | 180x48 | Default logo: app header, website nav, documents, email |
| `schoolos-primary-mono-white@2x.png` | 360x96 | Default logo: app header, website nav, documents, email |
| `schoolos-primary-mono-white@3x.png` | 540x144 | Default logo: app header, website nav, documents, email |
| `schoolos-primary-mono-black.svg` | vector, viewBox 209.99x56 | Default logo: app header, website nav, documents, email |
| `schoolos-primary-mono-black@1x.png` | 180x48 | Default logo: app header, website nav, documents, email |
| `schoolos-primary-mono-black@2x.png` | 360x96 | Default logo: app header, website nav, documents, email |
| `schoolos-primary-mono-black@3x.png` | 540x144 | Default logo: app header, website nav, documents, email |
| `schoolos-primary-currentcolor.svg` | vector, viewBox 209.99x56 | Default logo: app header, website nav, documents, email |
| `schoolos-stacked-light.svg` | vector, viewBox 135.66x112.07 | Square or centered spaces: login card, splash, covers, slide titles |
| `schoolos-stacked-light@1x.png` | 146x120 | Square or centered spaces: login card, splash, covers, slide titles |
| `schoolos-stacked-light@2x.png` | 291x240 | Square or centered spaces: login card, splash, covers, slide titles |
| `schoolos-stacked-light@3x.png` | 436x360 | Square or centered spaces: login card, splash, covers, slide titles |
| `schoolos-stacked-dark.svg` | vector, viewBox 135.66x112.07 | Square or centered spaces: login card, splash, covers, slide titles |
| `schoolos-stacked-dark@1x.png` | 146x120 | Square or centered spaces: login card, splash, covers, slide titles |
| `schoolos-stacked-dark@2x.png` | 291x240 | Square or centered spaces: login card, splash, covers, slide titles |
| `schoolos-stacked-dark@3x.png` | 436x360 | Square or centered spaces: login card, splash, covers, slide titles |
| `schoolos-stacked-mono-blue.svg` | vector, viewBox 135.66x112.07 | Square or centered spaces: login card, splash, covers, slide titles |
| `schoolos-stacked-mono-blue@1x.png` | 146x120 | Square or centered spaces: login card, splash, covers, slide titles |
| `schoolos-stacked-mono-blue@2x.png` | 291x240 | Square or centered spaces: login card, splash, covers, slide titles |
| `schoolos-stacked-mono-blue@3x.png` | 436x360 | Square or centered spaces: login card, splash, covers, slide titles |
| `schoolos-stacked-mono-white.svg` | vector, viewBox 135.66x112.07 | Square or centered spaces: login card, splash, covers, slide titles |
| `schoolos-stacked-mono-white@1x.png` | 146x120 | Square or centered spaces: login card, splash, covers, slide titles |
| `schoolos-stacked-mono-white@2x.png` | 291x240 | Square or centered spaces: login card, splash, covers, slide titles |
| `schoolos-stacked-mono-white@3x.png` | 436x360 | Square or centered spaces: login card, splash, covers, slide titles |
| `schoolos-stacked-mono-black.svg` | vector, viewBox 135.66x112.07 | Square or centered spaces: login card, splash, covers, slide titles |
| `schoolos-stacked-mono-black@1x.png` | 146x120 | Square or centered spaces: login card, splash, covers, slide titles |
| `schoolos-stacked-mono-black@2x.png` | 291x240 | Square or centered spaces: login card, splash, covers, slide titles |
| `schoolos-stacked-mono-black@3x.png` | 436x360 | Square or centered spaces: login card, splash, covers, slide titles |
| `schoolos-stacked-currentcolor.svg` | vector, viewBox 135.66x112.07 | Square or centered spaces: login card, splash, covers, slide titles |
| `schoolos-monogram-light.svg` | vector, viewBox 64x64 | Alternative app icon, small round avatars, notification badges |
| `schoolos-monogram-light@1x.png` | 64x64 | Alternative app icon, small round avatars, notification badges |
| `schoolos-monogram-light@2x.png` | 128x128 | Alternative app icon, small round avatars, notification badges |
| `schoolos-monogram-light@3x.png` | 192x192 | Alternative app icon, small round avatars, notification badges |
| `schoolos-monogram-dark.svg` | vector, viewBox 64x64 | Alternative app icon, small round avatars, notification badges |
| `schoolos-monogram-dark@1x.png` | 64x64 | Alternative app icon, small round avatars, notification badges |
| `schoolos-monogram-dark@2x.png` | 128x128 | Alternative app icon, small round avatars, notification badges |
| `schoolos-monogram-dark@3x.png` | 192x192 | Alternative app icon, small round avatars, notification badges |
| `schoolos-monogram-mono-blue.svg` | vector, viewBox 64x64 | Alternative app icon, small round avatars, notification badges |
| `schoolos-monogram-mono-blue@1x.png` | 64x64 | Alternative app icon, small round avatars, notification badges |
| `schoolos-monogram-mono-blue@2x.png` | 128x128 | Alternative app icon, small round avatars, notification badges |
| `schoolos-monogram-mono-blue@3x.png` | 192x192 | Alternative app icon, small round avatars, notification badges |
| `schoolos-monogram-mono-white.svg` | vector, viewBox 64x64 | Alternative app icon, small round avatars, notification badges |
| `schoolos-monogram-mono-white@1x.png` | 64x64 | Alternative app icon, small round avatars, notification badges |
| `schoolos-monogram-mono-white@2x.png` | 128x128 | Alternative app icon, small round avatars, notification badges |
| `schoolos-monogram-mono-white@3x.png` | 192x192 | Alternative app icon, small round avatars, notification badges |
| `schoolos-monogram-mono-black.svg` | vector, viewBox 64x64 | Alternative app icon, small round avatars, notification badges |
| `schoolos-monogram-mono-black@1x.png` | 64x64 | Alternative app icon, small round avatars, notification badges |
| `schoolos-monogram-mono-black@2x.png` | 128x128 | Alternative app icon, small round avatars, notification badges |
| `schoolos-monogram-mono-black@3x.png` | 192x192 | Alternative app icon, small round avatars, notification badges |
| `schoolos-monogram-currentcolor.svg` | vector, viewBox 64x64 | Alternative app icon, small round avatars, notification badges |
| `schoolos-symbol-favicon-light.svg` | vector, viewBox 52x61 | Simplified mark for 16 to 32 px UI use (no check, thicker book) |
| `schoolos-symbol-favicon-dark.svg` | vector, viewBox 52x61 | Simplified mark for 16 to 32 px UI use (no check, thicker book) |
| `schoolos-symbol-favicon-mono-blue.svg` | vector, viewBox 52x61 | Simplified mark for 16 to 32 px UI use (no check, thicker book) |
| `schoolos-symbol-favicon-mono-white.svg` | vector, viewBox 52x61 | Simplified mark for 16 to 32 px UI use (no check, thicker book) |
| `schoolos-symbol-favicon-mono-black.svg` | vector, viewBox 52x61 | Simplified mark for 16 to 32 px UI use (no check, thicker book) |
| `schoolos-symbol-favicon-currentcolor.svg` | vector, viewBox 52x61 | Simplified mark for 16 to 32 px UI use (no check, thicker book) |

## Favicons and PWA (`public/brand/favicons/`)

| File | Size | Used for |
|---|---|---|
| `favicon.svg` | vector, viewBox 64x64 | <link rel="icon" type="image/svg+xml">; adapts to dark browser UI |
| `favicon-16x16.png` | 16x16 | Browser tab icon 16px |
| `favicon-32x32.png` | 32x32 | Browser tab icon 32px |
| `favicon-48x48.png` | 48x48 | Browser tab icon 48px |
| `favicon.ico` | 16, 32, 48 | Legacy and default /favicon.ico |
| `apple-touch-icon.png` | 180x180 | iOS home screen, 180px, full bleed, no transparency |
| `android-chrome-192x192.png` | 192x192 | Android/PWA icon, purpose any |
| `android-chrome-512x512.png` | 512x512 | Android/PWA icon, purpose any (splash) |
| `maskable-512x512.png` | 512x512 | PWA maskable icon, art inside central 80% circle |
| `schoolos-app-icon-1024.png` | 1024x1024 | 1024 master app icon (store listings, source for all exports) |
| `schoolos-app-icon-monogram-1024.png` | 1024x1024 | Optional alternative app icon using the S monogram |
| `safari-pinned-tab.svg` | vector, viewBox 64x64 | Safari pinned tab (mask-icon color #1E40AF) |
| `mstile-150x150.png` | 150x150 | Windows tile (TileColor #1E40AF set in browserconfig.xml) |
| `site.webmanifest` | - | PWA manifest; generate name/short_name from the brand config constant per tenant |
| `browserconfig.xml` | - | Windows/Edge legacy tile config |

## SEO and social (`public/brand/social/`)

| File | Size | Used for |
|---|---|---|
| `og-image.svg` | vector, viewBox 1200x630 | Open Graph (og:image), Facebook, Slack, Discord |
| `og-image.png` | 1200x630 | Open Graph (og:image), Facebook, Slack, Discord |
| `twitter-card.svg` | vector, viewBox 1200x600 | twitter:image, summary_large_image |
| `twitter-card.png` | 1200x600 | twitter:image, summary_large_image |
| `linkedin-share.svg` | vector, viewBox 1200x627 | LinkedIn link preview |
| `linkedin-share.png` | 1200x627 | LinkedIn link preview |
| `whatsapp-telegram-1080.svg` | vector, viewBox 1080x1080 | WhatsApp / Telegram square share |
| `whatsapp-telegram-1080.png` | 1080x1080 | WhatsApp / Telegram square share |
| `og-template.svg` | vector, viewBox 1200x630 | Reusable OG template, live text (needs Fira Sans or fallback); toggle #guides to show margins |
| `avatar-x-twitter-400.png` | 400x400 | x-twitter profile image, 400x400; platform crops to a circle, art sits in central 70% |
| `avatar-linkedin-400.png` | 400x400 | linkedin profile image, 400x400; platform crops to a circle, art sits in central 70% |
| `avatar-facebook-400.png` | 400x400 | facebook profile image, 400x400; platform crops to a circle, art sits in central 70% |
| `avatar-instagram-400.png` | 400x400 | instagram profile image, 400x400; platform crops to a circle, art sits in central 70% |
| `avatar-whatsapp-business-400.png` | 400x400 | whatsapp-business profile image, 400x400; platform crops to a circle, art sits in central 70% |
| `avatar-youtube-800.png` | 800x800 | youtube profile image, 800x800; platform crops to a circle, art sits in central 70% |
| `youtube-banner-2560x1440.svg` | vector, viewBox 2560x1440 | YouTube channel art; TV shows whole image, desktop crops to 2560x423, mobile to 1546x423 |
| `youtube-banner-2560x1440.png` | 2560x1440 | YouTube channel art; TV shows whole image, desktop crops to 2560x423, mobile to 1546x423 |
| `x-header-1500x500.svg` | vector, viewBox 1500x500 | X/Twitter header; avatar overlaps bottom-left, content centered right of it |
| `x-header-1500x500.png` | 1500x500 | X/Twitter header; avatar overlaps bottom-left, content centered right of it |
| `linkedin-company-banner-1128x191.svg` | vector, viewBox 1128x191 | LinkedIn company page banner; logo overlaps left ~270px |
| `linkedin-company-banner-1128x191.png` | 1128x191 | LinkedIn company page banner; logo overlaps left ~270px |
| `facebook-cover-820x312.svg` | vector, viewBox 820x312 | Facebook page cover; mobile crops to central 640x312 |
| `facebook-cover-820x312.png` | 820x312 | Facebook page cover; mobile crops to central 640x312 |

## In-product (`public/brand/product/`)

| File | Size | Used for |
|---|---|---|
| `schoolos-app-header-light.svg` | vector, viewBox 209.99x56 | Sidebar/header logo, render at 28 to 36 px tall |
| `schoolos-sidebar-collapsed-light.svg` | vector, viewBox 46x56 | Collapsed sidebar, 28 to 32 px |
| `login-hero-mark-light.svg` | vector, viewBox 320x320 | Login page hero, 200 to 320 px |
| `splash-mark-light.svg` | vector, viewBox 160x160 | Splash and loading screen (animated). Use the static file when prefers-reduced-motion is set |
| `splash-mark-static-light.svg` | vector, viewBox 160x160 | Reduced-motion fallback for the splash mark |
| `empty-state-mark-light.svg` | vector, viewBox 152x144 | Empty tables, lists and inboxes |
| `not-found-404-mark-light.svg` | vector, viewBox 152x144 | 404 and access-error pages |
| `schoolos-app-header-dark.svg` | vector, viewBox 209.99x56 | Sidebar/header logo, render at 28 to 36 px tall |
| `schoolos-sidebar-collapsed-dark.svg` | vector, viewBox 46x56 | Collapsed sidebar, 28 to 32 px |
| `login-hero-mark-dark.svg` | vector, viewBox 320x320 | Login page hero, 200 to 320 px |
| `splash-mark-dark.svg` | vector, viewBox 160x160 | Splash and loading screen (animated). Use the static file when prefers-reduced-motion is set |
| `splash-mark-static-dark.svg` | vector, viewBox 160x160 | Reduced-motion fallback for the splash mark |
| `empty-state-mark-dark.svg` | vector, viewBox 152x144 | Empty tables, lists and inboxes |
| `not-found-404-mark-dark.svg` | vector, viewBox 152x144 | 404 and access-error pages |
| `cbt-exam-badge-dark.svg` | vector, viewBox 188x44 | Shown in the exam-room header so students and invigilators know the secure environment is active |
| `cbt-exam-badge-light.svg` | vector, viewBox 188x44 | Shown in the exam-room header so students and invigilators know the secure environment is active |
| `school-crest-placeholder.svg` | vector, viewBox 96x96 | Fallback for tenant schools without an uploaded logo (SaaS mode). Never shows SchoolOS branding |
| `school-crest-placeholder-currentcolor.svg` | vector, viewBox 96x96 | Same placeholder, themable via CSS color |
| `email/email-header-600.svg` | vector, viewBox 600x96 | Email header, 600 px wide |
| `email/email-header-600@1x.png` | 600x96 | Email header at 600x96 (white background, flattened) |
| `email/email-header-600@2x.png` | 1200x192 | Email header retina; display at width="600" |
| `email/email-header-snippet.html` | - | Email image header plus fallback text logo |
| `invoice-header-color.svg` | vector, viewBox 794x64 | Invoice or receipt top band, A4 width |

## Print (`public/brand/print/`)

| File | Size | Used for |
|---|---|---|
| `report-card-header-mono.svg` | vector, viewBox 794x80 | A4 report card top band (794 px = 210 mm at 96 dpi). Place the school crest and name above it |
| `report-card-footer-mono.svg` | vector, viewBox 794x40 | A4 report card footer credit, pure black, print safe |
| `report-card-watermark-mono.svg` | vector, viewBox 600x700 | Centered page watermark at 6% black; raise to 8% for photocopy-heavy schools |
| `invoice-header-mono.svg` | vector, viewBox 794x64 | Invoice or receipt top band, A4 width |

## Source (`public/brand/source/`)

| File | Size | Used for |
|---|---|---|
| `favicon-raster-source.svg` | vector, viewBox 64x64 | Source for favicon PNG/ICO (uses #2563EB) |
| `app-icon-master-1024.svg` | vector, viewBox 1024x1024 | Source art for app-icon-master-1024 |
| `apple-touch-icon.svg` | vector, viewBox 1024x1024 | Source art for apple-touch-icon |
| `android-chrome-192x192.svg` | vector, viewBox 1024x1024 | Source art for android-chrome-192x192 |
| `android-chrome-512x512.svg` | vector, viewBox 1024x1024 | Source art for android-chrome-512x512 |
| `maskable-512x512.svg` | vector, viewBox 1024x1024 | Source art for maskable-512x512 |
| `app-icon-monogram-1024.svg` | vector, viewBox 1024x1024 | Source for alt monogram app icon |
| `mstile-150x150.svg` | vector, viewBox 150x150 | Source for mstile |
| `social-avatar.svg` | vector, viewBox 1024x1024 | Source for all profile avatars |
| `build_brand.py` | - | Regenerates every asset (needs Python, Pillow, fontTools, rsvg-convert, Fira Sans) |
| `FONT-NOTE.txt` | - | Font licence note |

## Root files

| File | Used for |
|---|---|
| `head-snippet.html` | Complete <head> block for the marketing site |
| `seo-copy.md` | Page titles and meta descriptions |
| `BRAND-GUIDELINES.md` | Clear space, minimum sizes, color, do and do not |
| `preview.html` | Contact sheet to eyeball the library in a browser |
| `brand-index.json` | Machine-readable index with alt text for every asset |
