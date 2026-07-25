# Share Match Result to Instagram — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let any player share a completed match's result as a vertical 1080×1920 Instagram Story image, generated client-side and handed to the phone's share sheet (with a desktop download fallback).

**Architecture:** Pure data/caption helpers feed a presentational off-screen Svelte card component; a `modern-screenshot` util rasterizes that card to a PNG blob; a share util routes the blob to the Web Share API or a download. A button on `PostGameDetail.svelte` orchestrates it. No backend changes.

**Tech Stack:** SvelteKit + Svelte 5 runes, Tailwind v4, TypeScript, vitest, `modern-screenshot`.

## Global Constraints

- Frontend only — **no backend, DB, or API changes**. All data comes from the existing `Game`/`GameDetail` object.
- Svelte 5 runes (`$props`, `$state`), Tailwind v4, TypeScript. Match existing code style.
- All user-facing copy in **Spanish**.
- Card output must be exactly **1080×1920** PNG.
- Card visual = the approved mock: dark aubergine bg + radial glow + pride hairline; team titles as colored text ("Equipo {captain}", home=blush pink, away=emerald), big tabular score, info-blue `5v5` chip, amber MVP block, "Play with Pride" footer.
- Use the **system font stack** (no web-font embedding in v1).
- One new runtime dependency allowed: **`modern-screenshot`**.
- All work on branch `feat/share-result`. Commit after every task.

---

### Task 1: Pure story-data helpers

**Files:**
- Create: `frontend/src/lib/share/storyData.ts`
- Test: `frontend/src/lib/share/storyData.test.ts`

**Interfaces:**
- Consumes: `Game` from `$lib/api/client`.
- Produces:
  - `interface StoryCardProps { scoreHome: number; scoreAway: number; teamHome: string; teamAway: string; format: string; dateLabel: string; mvpName: string | null }`
  - `canShareResult(game: Game): boolean`
  - `toStoryCardProps(game: Game): StoryCardProps`
  - `formatStoryDate(iso: string): string`

- [ ] **Step 1: Write the failing test**

```ts
// frontend/src/lib/share/storyData.test.ts
import { describe, it, expect } from 'vitest';
import { canShareResult, toStoryCardProps, formatStoryDate } from './storyData';
import type { Game } from '$lib/api/client';

const base: Game = {
  id: 1, createdBy: 1, date: '2026-07-25T12:00:00Z', location: 'Polideportivo',
  format: '5v5', category: 'match', maxPlayers: 10, status: 'completed',
  scoreHome: 6, scoreAway: 2, result: '6-2', confirmedCount: 10, ballCount: 1,
  waitlistedCount: 0, minPlayers: 8, mvpWinnerName: 'Aitor',
  captainHomeName: 'Aitor', captainAwayName: 'Julián',
};

describe('canShareResult', () => {
  it('is true for a completed match with a score', () => {
    expect(canShareResult(base)).toBe(true);
  });
  it('is false for trainings, non-completed, or missing score', () => {
    expect(canShareResult({ ...base, category: 'training' })).toBe(false);
    expect(canShareResult({ ...base, status: 'upcoming' })).toBe(false);
    expect(canShareResult({ ...base, status: 'cancelled' })).toBe(false);
    expect(canShareResult({ ...base, scoreHome: null })).toBe(false);
  });
});

describe('toStoryCardProps', () => {
  it('maps a full match', () => {
    expect(toStoryCardProps(base)).toEqual({
      scoreHome: 6, scoreAway: 2, teamHome: 'Equipo Aitor', teamAway: 'Equipo Julián',
      format: '5v5', dateLabel: '25 JUL 2026', mvpName: 'Aitor',
    });
  });
  it('falls back when captains missing and drops empty MVP', () => {
    const p = toStoryCardProps({ ...base, captainHomeName: null, captainAwayName: '  ', mvpWinnerName: '' });
    expect(p.teamHome).toBe('Equipo Local');
    expect(p.teamAway).toBe('Equipo Visitante');
    expect(p.mvpName).toBeNull();
  });
});

describe('formatStoryDate', () => {
  it('formats as DD MON YYYY uppercase', () => {
    expect(formatStoryDate('2026-07-25T12:00:00Z')).toBe('25 JUL 2026');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/lib/share/storyData.test.ts`
Expected: FAIL — cannot resolve `./storyData`.

- [ ] **Step 3: Write minimal implementation**

```ts
// frontend/src/lib/share/storyData.ts
import type { Game } from '$lib/api/client';

export interface StoryCardProps {
  scoreHome: number;
  scoreAway: number;
  teamHome: string;
  teamAway: string;
  format: string;
  dateLabel: string;
  mvpName: string | null;
}

const MONTHS = ['ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SEP','OCT','NOV','DIC'];

export function formatStoryDate(iso: string): string {
  const d = new Date(iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z');
  return `${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function canShareResult(game: Game): boolean {
  return (
    game.category === 'match' &&
    game.status === 'completed' &&
    game.scoreHome != null &&
    game.scoreAway != null
  );
}

function teamName(captain: string | null | undefined, fallback: string): string {
  const c = captain?.trim();
  return c ? `Equipo ${c}` : `Equipo ${fallback}`;
}

export function toStoryCardProps(game: Game): StoryCardProps {
  return {
    scoreHome: game.scoreHome as number,
    scoreAway: game.scoreAway as number,
    teamHome: teamName(game.captainHomeName, 'Local'),
    teamAway: teamName(game.captainAwayName, 'Visitante'),
    format: game.format,
    dateLabel: formatStoryDate(game.date),
    mvpName: game.mvpWinnerName?.trim() || null,
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && npx vitest run src/lib/share/storyData.test.ts`
Expected: PASS (3 files/blocks green).

- [ ] **Step 5: Commit**

```bash
git add frontend/src/lib/share/storyData.ts frontend/src/lib/share/storyData.test.ts
git commit -m "feat(share): pure story-data helpers (gating, props mapping, date)"
```

---

### Task 2: Suggested caption

**Files:**
- Create: `frontend/src/lib/share/caption.ts`
- Test: `frontend/src/lib/share/caption.test.ts`

**Interfaces:**
- Consumes: `StoryCardProps` from `./storyData`.
- Produces: `buildCaption(props: StoryCardProps): string`

- [ ] **Step 1: Write the failing test**

```ts
// frontend/src/lib/share/caption.test.ts
import { describe, it, expect } from 'vitest';
import { buildCaption } from './caption';
import type { StoryCardProps } from './storyData';

const props: StoryCardProps = {
  scoreHome: 6, scoreAway: 2, teamHome: 'Equipo Aitor', teamAway: 'Equipo Julián',
  format: '5v5', dateLabel: '25 JUL 2026', mvpName: 'Aitor',
};

describe('buildCaption', () => {
  it('includes score, MVP, format and hashtags', () => {
    expect(buildCaption(props)).toBe(
      'Equipo Aitor 6–2 Equipo Julián ⚽\nMVP: Aitor · 5v5 · Fútbol Sala\n#PinkCard #GMadridFutbolSala'
    );
  });
  it('omits the MVP segment when there is no MVP', () => {
    expect(buildCaption({ ...props, mvpName: null })).toBe(
      'Equipo Aitor 6–2 Equipo Julián ⚽\n5v5 · Fútbol Sala\n#PinkCard #GMadridFutbolSala'
    );
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/lib/share/caption.test.ts`
Expected: FAIL — cannot resolve `./caption`.

- [ ] **Step 3: Write minimal implementation**

```ts
// frontend/src/lib/share/caption.ts
import type { StoryCardProps } from './storyData';

export function buildCaption(p: StoryCardProps): string {
  const meta = [p.mvpName ? `MVP: ${p.mvpName}` : null, p.format, 'Fútbol Sala']
    .filter(Boolean)
    .join(' · ');
  return [
    `${p.teamHome} ${p.scoreHome}–${p.scoreAway} ${p.teamAway} ⚽`,
    meta,
    '#PinkCard #GMadridFutbolSala',
  ].join('\n');
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && npx vitest run src/lib/share/caption.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/lib/share/caption.ts frontend/src/lib/share/caption.test.ts
git commit -m "feat(share): suggested Instagram caption builder"
```

---

### Task 3: `MatchStoryCard.svelte` presentational card

**Files:**
- Create: `frontend/src/lib/components/MatchStoryCard.svelte`

**Interfaces:**
- Consumes: `StoryCardProps` fields + `logoSrc: string`.
- Produces: a Svelte component `<MatchStoryCard {scoreHome} {scoreAway} {teamHome} {teamAway} {format} {dateLabel} {mvpName} {logoSrc} />` rendering a fixed **360×640** DOM node (captured at 3× → 1080×1920). Root element has `data-story-card` for capture targeting.

**Note:** No unit test (visual component). Verify by type-check and later by the Task 6 wiring. The card is a fixed-size (non-responsive) node meant to be rendered off-screen.

- [ ] **Step 1: Create the component**

```svelte
<!-- frontend/src/lib/components/MatchStoryCard.svelte -->
<script lang="ts">
  interface Props {
    scoreHome: number;
    scoreAway: number;
    teamHome: string;
    teamAway: string;
    format: string;
    dateLabel: string;
    mvpName: string | null;
    logoSrc: string;
  }
  let { scoreHome, scoreAway, teamHome, teamAway, format, dateLabel, mvpName, logoSrc }: Props = $props();

  function split(title: string): { lead: string; rest: string } {
    const [lead, ...rest] = title.split(' ');
    return { lead, rest: rest.join(' ') };
  }
  const home = $derived(split(teamHome));
  const away = $derived(split(teamAway));
</script>

<div class="card" data-story-card>
  <div class="pride-top"></div>

  <div class="brand">
    <div class="logo"><img src={logoSrc} alt="Pink Card" /></div>
    <div class="word">
      <div class="name">Pink <span class="c">Card</span></div>
      <div class="sub">GMadrid Fútbol Sala</div>
    </div>
  </div>

  <div class="eyebrow">
    <span class="label">Resultado</span>
    <span class="date">{dateLabel}</span>
  </div>

  <div class="hero">
    <div class="teams">
      <div class="team a"><div class="title"><span class="lead">{home.lead}</span> {home.rest}</div></div>
      <div class="score">{scoreHome}<span class="dash">–</span>{scoreAway}</div>
      <div class="team b"><div class="title"><span class="lead">{away.lead}</span> {away.rest}</div></div>
    </div>

    <div class="fmt">
      <span class="chip format">{format}</span>
      <span class="chip sala">Fútbol Sala</span>
    </div>

    {#if mvpName}
      <div class="mvp">
        <div class="star">★</div>
        <div class="txt"><div class="k">MVP del partido</div><div class="v">{mvpName}</div></div>
      </div>
    {/if}
  </div>

  <div class="foot">
    <div class="pride">
      <span class="flag">
        <span style="background:#e40303"></span><span style="background:#ff8c00"></span><span style="background:#ffed00"></span><span style="background:#008026"></span><span style="background:#004dff"></span><span style="background:#750787"></span>
      </span>
      Play with Pride
    </div>
    <div class="handle">pinkcard.app</div>
  </div>
</div>

<style>
  .card {
    position: relative; width: 360px; height: 640px; box-sizing: border-box;
    padding: 26px 24px 22px; overflow: hidden; color: #fff; isolation: isolate;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
    display: flex; flex-direction: column;
    background:
      radial-gradient(120% 60% at 50% -6%, #3a2130 0%, rgba(58,33,48,0) 60%),
      linear-gradient(180deg, #2a1826 0%, #160d14 100%);
  }
  .pride-top { position: absolute; top: 0; left: 0; right: 0; height: 5px;
    background: linear-gradient(90deg,#e40303,#ff8c00,#ffed00,#008026,#004dff,#750787); }

  .brand { display: flex; align-items: center; gap: 10px; }
  .logo { width: 40px; height: 40px; border-radius: 12px; flex: none; display: flex;
    align-items: center; justify-content: center; background: linear-gradient(180deg,#3a2130,#2b1a24); }
  .logo img { width: 30px; height: 30px; object-fit: contain; }
  .word { line-height: 1; }
  .word .name { font-size: 15px; font-weight: 800; letter-spacing: -0.01em; }
  .word .name .c { color: #f472b6; }
  .word .sub { font-size: 9.5px; letter-spacing: 0.12em; text-transform: uppercase; color: rgba(255,255,255,0.5); margin-top: 3px; }

  .eyebrow { display: flex; justify-content: space-between; align-items: center; margin-top: 26px; }
  .eyebrow .label { font-size: 11px; letter-spacing: 0.22em; text-transform: uppercase; color: rgba(255,255,255,0.62); }
  .eyebrow .date { font-size: 11px; letter-spacing: 0.08em; color: rgba(255,255,255,0.5); }

  .hero { flex: 1; display: flex; flex-direction: column; justify-content: center; }
  .teams { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 10px; }
  .team { text-align: center; }
  .team .title { display: flex; align-items: center; justify-content: center; flex-wrap: wrap;
    gap: 4px 7px; font-size: 16px; font-weight: 800; letter-spacing: -0.01em; line-height: 1.15; }
  .team.a .title { color: #f9a8d4; }
  .team.b .title { color: #8fd4b2; }
  .team .lead { font-weight: 600; opacity: 0.72; }
  .score { font-size: 58px; font-weight: 800; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .score .dash { opacity: 0.4; font-weight: 600; padding: 0 4px; }

  .fmt { display: flex; justify-content: center; gap: 8px; margin-top: 18px; }
  .chip { font-size: 11px; font-weight: 700; letter-spacing: 0.05em; padding: 5px 11px; border-radius: 999px; }
  .chip.format { background: rgba(91,134,201,0.2); color: #a9c4ee; border: 1px solid rgba(91,134,201,0.4); }
  .chip.sala { background: rgba(255,255,255,0.08); color: rgba(255,255,255,0.7); border: 1px solid rgba(255,255,255,0.12); }

  .mvp { margin-top: 20px; display: flex; align-items: center; gap: 12px;
    background: linear-gradient(180deg, rgba(245,181,68,0.14), rgba(245,181,68,0.05));
    border: 1px solid rgba(245,181,68,0.32); border-radius: 16px; padding: 12px 14px; }
  .mvp .star { width: 38px; height: 38px; border-radius: 11px; flex: none; display: flex;
    align-items: center; justify-content: center; background: rgba(245,181,68,0.18); color: #f5b544; font-size: 19px; }
  .mvp .txt { line-height: 1.2; }
  .mvp .txt .k { font-size: 10px; letter-spacing: 0.2em; text-transform: uppercase; color: #f5b544; }
  .mvp .txt .v { font-size: 17px; font-weight: 800; margin-top: 2px; }

  .foot { display: flex; align-items: center; justify-content: space-between; margin-top: 20px;
    padding-top: 14px; border-top: 1px solid rgba(255,255,255,0.08); }
  .foot .pride { display: flex; align-items: center; gap: 8px; font-size: 11px; color: rgba(255,255,255,0.62); }
  .foot .pride .flag { width: 26px; height: 14px; border-radius: 3px; overflow: hidden; display: flex; flex-direction: column; }
  .foot .pride .flag span { flex: 1; }
  .foot .handle { font-size: 11px; color: rgba(255,255,255,0.42); }
</style>
```

- [ ] **Step 2: Type-check**

Run: `cd frontend && npm run check`
Expected: no new errors from `MatchStoryCard.svelte`.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/lib/components/MatchStoryCard.svelte
git commit -m "feat(share): MatchStoryCard 1080x1920 result card component"
```

---

### Task 4: `generateStoryImage` (DOM → PNG)

**Files:**
- Create: `frontend/src/lib/share/generateStoryImage.ts`
- Modify: `frontend/package.json` (add dependency)

**Interfaces:**
- Consumes: `modern-screenshot`'s `domToBlob`.
- Produces: `generateStoryImage(node: HTMLElement): Promise<Blob>` — returns a PNG scaled so width = 1080 (a 360px-wide card → 1080×1920).

- [ ] **Step 1: Install the dependency**

Run: `cd frontend && npm install modern-screenshot`
Expected: `modern-screenshot` added to `dependencies` in `package.json`.

- [ ] **Step 2: Write the implementation**

```ts
// frontend/src/lib/share/generateStoryImage.ts
import { domToBlob } from 'modern-screenshot';

const TARGET_WIDTH = 1080;

/**
 * Rasterizes an off-screen MatchStoryCard node (360x640) to a 1080x1920 PNG.
 * Scale is derived from the node's own width so the card stays the single source of truth.
 */
export async function generateStoryImage(node: HTMLElement): Promise<Blob> {
  const width = node.offsetWidth || 360;
  const scale = TARGET_WIDTH / width;
  const blob = await domToBlob(node, { scale, type: 'image/png' });
  if (!blob) throw new Error('generateStoryImage: no blob produced');
  return blob;
}
```

- [ ] **Step 3: Type-check**

Run: `cd frontend && npm run check`
Expected: no errors; `modern-screenshot` types resolve.

- [ ] **Step 4: Commit**

```bash
git add frontend/package.json frontend/package-lock.json frontend/src/lib/share/generateStoryImage.ts
git commit -m "feat(share): generateStoryImage rasterizes card to 1080x1920 PNG"
```

---

### Task 5: `shareImage` (Web Share API + download fallback)

**Files:**
- Create: `frontend/src/lib/share/shareImage.ts`
- Test: `frontend/src/lib/share/shareImage.test.ts`

**Interfaces:**
- Produces:
  - `type ShareOutcome = 'shared' | 'downloaded' | 'cancelled'`
  - `chooseShareStrategy(file: File, nav: Pick<Navigator, 'share' | 'canShare'>): 'share' | 'download'`
  - `shareResult(opts: { blob: Blob; filename: string; caption: string }): Promise<ShareOutcome>`

- [ ] **Step 1: Write the failing test (pure strategy selection)**

```ts
// frontend/src/lib/share/shareImage.test.ts
import { describe, it, expect } from 'vitest';
import { chooseShareStrategy } from './shareImage';

const file = new File(['x'], 'x.png', { type: 'image/png' });

describe('chooseShareStrategy', () => {
  it('shares when share + canShare(files) are supported', () => {
    const nav = { share: async () => {}, canShare: () => true };
    expect(chooseShareStrategy(file, nav)).toBe('share');
  });
  it('downloads when canShare rejects files', () => {
    const nav = { share: async () => {}, canShare: () => false };
    expect(chooseShareStrategy(file, nav)).toBe('download');
  });
  it('downloads when share is missing', () => {
    const nav = { canShare: () => true } as any;
    expect(chooseShareStrategy(file, nav)).toBe('download');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/lib/share/shareImage.test.ts`
Expected: FAIL — cannot resolve `./shareImage`.

- [ ] **Step 3: Write minimal implementation**

```ts
// frontend/src/lib/share/shareImage.ts
export type ShareOutcome = 'shared' | 'downloaded' | 'cancelled';

export function chooseShareStrategy(
  file: File,
  nav: Pick<Navigator, 'share' | 'canShare'>,
): 'share' | 'download' {
  const hasShare = typeof nav.share === 'function';
  const canShareFiles = typeof nav.canShare === 'function' && nav.canShare({ files: [file] });
  return hasShare && canShareFiles ? 'share' : 'download';
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function shareResult(opts: {
  blob: Blob;
  filename: string;
  caption: string;
}): Promise<ShareOutcome> {
  const file = new File([opts.blob], opts.filename, { type: 'image/png' });

  if (chooseShareStrategy(file, navigator) === 'share') {
    try {
      await navigator.share({ files: [file], text: opts.caption });
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
      // any other share error → fall through to download
    }
  }

  downloadBlob(opts.blob, opts.filename);
  try {
    await navigator.clipboard?.writeText(opts.caption);
  } catch {
    // clipboard is best-effort
  }
  return 'downloaded';
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && npx vitest run src/lib/share/shareImage.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/lib/share/shareImage.ts frontend/src/lib/share/shareImage.test.ts
git commit -m "feat(share): shareResult via Web Share API with download fallback"
```

---

### Task 6: Wire the "Compartir resultado" button into `PostGameDetail.svelte`

**Files:**
- Modify: `frontend/src/lib/components/PostGameDetail.svelte`

**Interfaces:**
- Consumes: `canShareResult`, `toStoryCardProps` (`./storyData`), `buildCaption` (`./caption`), `generateStoryImage`, `shareResult`, `MatchStoryCard`, the existing `game` prop (a `GameDetail`), the navbar logo asset, and `showToast`.

**Note:** Visual + browser-API integration — verified manually (device matrix), not via unit test. The subagent must read the current file to place the button sensibly within the completed-match section.

- [ ] **Step 1: Add imports and share state to the `<script>` block**

Add these imports (adjust the relative path to `images` to match the file's existing logo import if present; `PostGameDetail.svelte` is in `src/lib/components/`, so the logo is `../../images/7853199.png`):

```ts
import { tick } from 'svelte';
import MatchStoryCard from '$lib/components/MatchStoryCard.svelte';
import { canShareResult, toStoryCardProps, type StoryCardProps } from '$lib/share/storyData';
import { buildCaption } from '$lib/share/caption';
import { generateStoryImage } from '$lib/share/generateStoryImage';
import { shareResult } from '$lib/share/shareImage';
import { showToast } from '$lib/components/Toast.svelte';
import shareLogo from '../../images/7853199.png';
```

Add reactive state and the handler (inside `<script>`, referencing the existing `game` prop):

```ts
let sharing = $state(false);
let captureEl = $state<HTMLElement | undefined>();
let cardProps = $state<StoryCardProps | null>(null);

async function handleShareResult() {
  if (sharing) return;
  sharing = true;
  cardProps = toStoryCardProps(game);
  await tick(); // mount the off-screen card
  try {
    if (!captureEl) throw new Error('capture node missing');
    const blob = await generateStoryImage(captureEl);
    const outcome = await shareResult({
      blob,
      filename: `pinkcard-partido-${game.id}.png`,
      caption: buildCaption(cardProps),
    });
    if (outcome === 'shared') showToast('¡Listo para compartir!', 'success');
    else if (outcome === 'downloaded') showToast('Imagen descargada — súbela a Instagram', 'success');
    // 'cancelled' → no toast
  } catch (e) {
    console.error('share result failed', e);
    showToast('No se pudo generar la imagen', 'error');
  } finally {
    cardProps = null;
    sharing = false;
  }
}
```

- [ ] **Step 2: Add the button in the completed-match section of the markup**

Place near the score/result header (inside the block already gated for completed, non-cancelled matches). Use the app's primary-button style:

```svelte
{#if canShareResult(game)}
  <button
    onclick={handleShareResult}
    disabled={sharing}
    class="w-full mt-4 py-3 bg-blush-600 dark:bg-blush-700 text-white font-medium rounded-lg hover:bg-blush-700 dark:hover:bg-blush-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
  >
    {#if sharing}
      <div class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
      Generando…
    {:else}
      📷 Compartir resultado
    {/if}
  </button>
{/if}
```

- [ ] **Step 3: Add the off-screen capture container at the end of the component markup**

```svelte
{#if cardProps}
  <div style="position:fixed; left:-99999px; top:0; width:360px; pointer-events:none; opacity:1; z-index:-1;" aria-hidden="true">
    <div bind:this={captureEl}>
      <MatchStoryCard
        scoreHome={cardProps.scoreHome}
        scoreAway={cardProps.scoreAway}
        teamHome={cardProps.teamHome}
        teamAway={cardProps.teamAway}
        format={cardProps.format}
        dateLabel={cardProps.dateLabel}
        mvpName={cardProps.mvpName}
        logoSrc={shareLogo}
      />
    </div>
  </div>
{/if}
```

- [ ] **Step 4: Type-check and run the full unit suite**

Run: `cd frontend && npm run check && npx vitest run`
Expected: no new type errors; all share unit tests pass.

- [ ] **Step 5: Manual verification (device matrix)**

Start the dev server (`cd frontend && npm run dev`), open a **completed match** detail:
1. Desktop Chrome/Firefox → click "Compartir resultado" → a `pinkcard-partido-<id>.png` downloads; open it and confirm it is **1080×1920**, logo/colours/fonts render, score + "Equipo {captain}" + MVP correct; caption is on the clipboard.
2. Verify a match **without an MVP** omits the amber block and still generates.
3. Verify a **training** and an **upcoming/cancelled** game show **no** button.
4. (If a phone is available) iOS Safari / Android Chrome → the OS share sheet opens with Instagram present.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/lib/components/PostGameDetail.svelte
git commit -m "feat(share): Compartir resultado button on completed match detail"
```

---

## Self-Review

**Spec coverage:**
- Image generation + Web Share + download fallback → Tasks 4, 5. ✅
- Card content/design (score, Equipo {captain}, format, MVP, pride, branding) → Task 3. ✅
- Data mapping + gating (match/completed/score) + fallbacks (captains, MVP absent) → Task 1. ✅
- Caption / clipboard → Tasks 2, 5. ✅
- Entry point on `PostGameDetail`, all players → Task 6. ✅
- No backend changes → honored (all tasks frontend). ✅
- Error handling (generation failure, AbortError cancel, unsupported) → Tasks 5, 6. ✅
- Deferred items (light variant, feed 1:1, training cards, goal scorers, server-side) → not implemented, matches spec. ✅
- MVP tie: `mvpWinnerName` carries whatever the API returns (joined names or single); card/caption render it verbatim — acceptable for v1, no special task needed.

**Placeholder scan:** none — every code step is complete.

**Type consistency:** `StoryCardProps` shape is identical across Tasks 1/2/3/6; `canShareResult`, `toStoryCardProps`, `buildCaption`, `generateStoryImage`, `shareResult`, `chooseShareStrategy` signatures match their call sites. ✅
