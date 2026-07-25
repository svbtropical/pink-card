# Share Match Result to Instagram — Design Spec

**Date:** 2026-07-25
**Branch target:** feature branch off `main` (e.g. `feat/share-result`)
**Status:** Approved design, ready for implementation plan

## Goal

Let any logged-in player share the result of a **completed match** as a good-looking
**vertical image (Instagram Story, 1080×1920)** straight from the match detail page.
Tapping "Compartir resultado" generates the image and hands it to the phone's native
share sheet, where the player picks Instagram (Stories / Feed / Direct) — with a
download fallback on desktop / unsupported browsers.

## Why this shape (the Instagram constraint)

Instagram — unlike Twitter/WhatsApp/Facebook — has **no web share intent**: a website
cannot open a prefilled Instagram post via URL, and the Graph API only publishes to a
Business account *you* own (needs Meta app review), not to each player's personal
account. The only path that works from a web app is:

1. **Generate an image** of the result client-side, then
2. **Hand it to the OS share sheet** via the **Web Share API** (`navigator.share({ files })`),
   where Instagram appears as a target. Plain text/links do nothing on Instagram — it
   must be an image.

## Scope (v1)

**In:**
- Match results only (`category === 'match'`, `status === 'completed'`).
- One layout: vertical Story **1080×1920**, **dark** aubergine theme (the approved mock).
- Entry point: a "Compartir resultado" button on the **post-game detail** view
  (`PostGameDetail.svelte`), visible to **all logged-in players**.
- Web Share API with **download fallback**; optional caption copied to clipboard.

**Out (future):**
- Light variant; square 1:1 feed layout; training-session cards; goal scorers on the card;
- server-side / OpenGraph image generation; a Feed↔Story toggle.

## Card content (the approved design)

All fields come from the `GameDetail` object `PostGameDetail` already loads — **no backend
changes**.

| Element | Source field |
|---|---|
| Brand: Pink Card logo + wordmark + "GMadrid Fútbol Sala" | static assets |
| Eyebrow: "Resultado" + date | `date` |
| Result hero: `Equipo {captainHome}`  `scoreHome – scoreAway`  `Equipo {captainAway}` | `captainHomeName`, `scoreHome`, `scoreAway`, `captainAwayName` |
| Format chip: `5v5` + "Fútbol Sala" | `format` |
| MVP block (amber): "MVP del partido" + name | `mvpWinnerName` |
| Pride footer: "Play with Pride" + flag | static |

Design tokens match the app: blush pink (home / `Equipo A`), emerald (away / `Equipo B`),
info blue (format chip), amber (MVP), deep-aubergine background with radial glow + pride
hairline. Team titles are colored text ("Equipo Aitor" pink, "Equipo Julián" emerald),
no dots/pills.

**Fallbacks for missing data:**
- Captain name null → show `Equipo Local` / `Equipo Visitante`.
- `mvpWinnerName` null/empty → **omit the MVP block** entirely (card reflows).
- MVP tie (multiple names) → show the joined names, or "MVP compartido" if too long.
- Score null despite `completed` → button disabled (shouldn't happen; see gating).

## Architecture

Four focused units, all frontend:

1. **`MatchStoryCard.svelte`** — pure presentational component that renders the
   1080×1920 card from props (`{ scoreHome, scoreAway, captainHome, captainAway, format,
   date, mvpName }`). Styled to the approved mock. No data fetching, no side effects.
   Rendered **off-screen** (a container positioned far off-viewport) only during capture.

2. **`lib/share/generateStoryImage.ts`** — `generateStoryImage(node: HTMLElement):
   Promise<Blob>`. Uses **`modern-screenshot`** (`domToBlob`) to rasterize the off-screen
   card node to a PNG at exactly 1080×1920. Handles font embedding (see below).
   Recommended over `html-to-image` for more reliable font/emoji handling; either works.

3. **`lib/share/shareImage.ts`** — `shareResult({ blob, filename, caption }):
   Promise<'shared' | 'downloaded' | 'cancelled'>`.
   - Feature-detect: build a `File` from the blob; if
     `navigator.canShare?.({ files: [file] })` → `await navigator.share({ files:[file],
     title, text: caption })` → `'shared'` (catch `AbortError` → `'cancelled'`).
   - Else → trigger a download of the PNG (anchor with `URL.createObjectURL`) and copy
     `caption` to clipboard → `'downloaded'`.

4. **`lib/share/caption.ts`** — pure `buildCaption(game): string` producing the
   suggested text (e.g. `"Equipo Aitor 6–2 Equipo Julián ⚽ MVP: Aitor · 5v5 ·
   #PinkCard #GMadridFutbolSala"`). Unit-testable.

**Wiring:** `PostGameDetail.svelte` gets a "Compartir resultado" button (shown when
`status === 'completed' && category === 'match' && scoreHome != null`). On click:
render `MatchStoryCard` off-screen with the game's data → `generateStoryImage(node)` →
`shareResult(...)` → toast the outcome ("¡Listo para compartir!" / "Imagen descargada" /
silent on cancel). Button shows a spinner while generating.

## Data flow

```
PostGameDetail (GameDetail)
   → props → <MatchStoryCard> (off-screen, 1080×1920)
   → generateStoryImage(node)  → PNG Blob
   → shareResult({blob, filename, caption})
        ├─ mobile: navigator.share(files) → Instagram in share sheet
        └─ desktop/unsupported: download PNG + copy caption
```

## Fonts

The rasterizer must have the font available or text falls back silently. Bundle the one
display family used on the card as a **`@font-face` data-URI** (woff2) scoped to
`MatchStoryCard`, and pass `modern-screenshot`'s font/embed option so the capture is
deterministic across browsers. (If the app already loads a suitable webfont, reuse it.)

## Error handling

| Case | Behavior |
|---|---|
| Generation throws | toast "No se pudo generar la imagen", re-enable button, `console.error` |
| `navigator.share` `AbortError` (user cancels) | silent, no toast, re-enable |
| Web Share unsupported (desktop) | download PNG + "Imagen descargada — súbela a Instagram" |
| `canShare({files})` false but `share` exists | treat as unsupported → download path |
| Missing MVP / captain | render fallbacks above; never block sharing |
| Button on non-completed / non-match / no score | button not rendered |

## Testing

- **Unit:** `buildCaption()` and any data→props mapping helper (pure functions):
  normal match, MVP tie, missing MVP, missing captains.
- **Manual device matrix** (DOM-to-image + share sheet can't be unit-tested well):
  iOS Safari (share → IG Stories), Android Chrome (share → IG), desktop Chrome/Firefox
  (download fallback + clipboard). Verify the PNG is exactly 1080×1920, logo/fonts/colors
  render, and long captain names don't overflow.

## Dependencies

- `modern-screenshot` (~small, MIT) — DOM→PNG. Only new runtime dependency.

## Out of scope / explicitly deferred

Light theme variant, 1:1 feed layout, training cards, per-player goal scorers on the card,
server-side OG images, and a format toggle. All are additive on top of this v1.
