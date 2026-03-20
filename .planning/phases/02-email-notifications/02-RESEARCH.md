# Phase 2: Email Notifications - Research

**Researched:** 2026-03-20
**Domain:** Transactional email notifications (Resend API + Express backend hooks + SvelteKit settings UI)
**Confidence:** HIGH

## Summary

Phase 2 adds four notification types triggered by game lifecycle events: new game created (NOTF-01), threshold reached (NOTF-02), threshold dropped (NOTF-03), and waitlist promotion (NOTF-04). The existing codebase already has Resend integrated for auth emails with a dev-mode console.log fallback, an EventEmitter-based SSE system for roster broadcasts, and a token service. The implementation extends these patterns rather than introducing new infrastructure.

The primary challenge is debouncing threshold/waitlist notifications during rapid roster changes (30-60s window) and implementing one-click unsubscribe with signed tokens. The Resend batch API (`resend.batch.send()`) handles multi-recipient sends efficiently (up to 100 emails per call), which covers all notification scenarios for this team-sized app.

**Primary recommendation:** Extend the existing `email.ts` service with notification functions, hook into roster/game routes after transaction commits (fire-and-forget), use in-memory `setTimeout` debouncing for threshold events, and add a simple `emailNotifications` boolean column to the users table for global opt-out.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- All emails written in Spanish with casual/friendly tone
- Simple HTML format: heading, short text, CTA button -- matching existing auth email pattern
- Each email includes key game details inline: date, time, location, format (e.g., "5v5 entrenamiento")
- Each email includes a direct CTA link to the specific game page (e.g., /games/42)
- NOTF-01 (new game): fires immediately when admin creates the game; recipients = all verified users excluding the creating admin
- NOTF-02/NOTF-03 (threshold): debounce with 30-60s window; recipients = all confirmed players for that game excluding the triggering player
- NOTF-04 (waitlist promotion): same debounce window; recipient = the specific promoted player
- All emails sent fire-and-forget (async) -- API response returns immediately, failures logged but don't block
- Google OAuth users receive notifications using their Google email address (considered verified)
- Simple global opt-out (all-or-nothing) in v1
- One-click unsubscribe link in every email footer using a signed token (no login required)
- Minimal user settings/profile page with a notification toggle (on/off)
- Re-subscribable from settings page

### Claude's Discretion
- Exact debounce implementation approach (in-memory timer, setTimeout, etc.)
- Email HTML template structure and styling details
- Signed token implementation for unsubscribe links
- Settings page layout and navigation integration
- Error logging strategy for failed email sends

### Deferred Ideas (OUT OF SCOPE)
- Per-notification-type preferences (toggle each type individually) -- v2 NOTF-06
- Web push notifications via service workers -- v2 NOTF-05
- Email for game cancellation/edit -- not in current requirements
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| NOTF-01 | Email sent to all team members when a new game call is created | Extend `email.ts` with `sendNewGameNotification()`; hook into `games.ts` POST handler after `db.insert`; query all verified users excluding creator; use `resend.batch.send()` for multi-recipient |
| NOTF-02 | Email sent when minimum player threshold is reached for a game | Hook into `roster.ts` join handler; calculate threshold crossing by comparing before/after confirmed count against `getMinPlayers(format)`; debounce with in-memory timer keyed by `gameId:threshold-reached` |
| NOTF-03 | Email sent when player count drops below minimum threshold | Hook into `roster.ts` leave handler; same threshold crossing detection but in reverse direction; debounce with same timer pattern keyed by `gameId:threshold-dropped` |
| NOTF-04 | Email sent to a player when promoted from waitlist to roster | Hook into `roster.ts` leave handler's auto-promotion block; send to the specific promoted player; debounce with timer keyed by `gameId:promotion:userId` |
</phase_requirements>

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| resend | ^6.9.3 | Email delivery API | Already installed and used for auth emails; batch API supports up to 100 emails per call |
| drizzle-orm | ^0.45.1 | Database queries for recipients, opt-out flag | Already the project ORM; add `emailNotifications` column to users table |
| nanoid | ^5.1.6 | Generate signed unsubscribe tokens | Already installed; used by token service |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| date-fns | ^4.1.0 | Format game dates/times in Spanish for email content | Already installed; use `format()` with Spanish locale |
| zod | ^4.3.6 | Validate settings update request body | Already installed; standard validation pattern |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| In-memory debounce | Bull/BullMQ queue | Overkill for team-sized app (~20 users); adds Redis dependency |
| Inline HTML templates | React Email / MJML | Unnecessary complexity for 4 simple email types; existing pattern uses inline HTML |
| HMAC signed tokens | JWT for unsubscribe | HMAC is simpler, no expiry needed for unsubscribe; JWT adds unnecessary dependency |

**Installation:**
```bash
npm install date-fns-locale  # NOT needed -- date-fns v4 includes locale/es
```
No new packages required. Everything needed is already installed.

## Architecture Patterns

### Recommended Project Structure
```
backend/src/
  services/
    email.ts              # EXTEND: add notification functions + HTML templates
    notifications.ts      # NEW: debounce logic, trigger orchestration, recipient queries
    tokens.ts             # EXTEND: add 'unsubscribe' token type
  routes/
    games.ts              # MODIFY: hook NOTF-01 after game creation
    roster.ts             # MODIFY: hook NOTF-02/03/04 after roster changes
    settings.ts           # NEW: GET/PATCH /api/settings/notifications + unsubscribe endpoint
  db/
    schema.ts             # MODIFY: add emailNotifications column to users table
frontend/src/
  routes/
    settings/
      +page.svelte        # NEW: notification preferences toggle
    unsubscribe/
      +page.svelte        # NEW: one-click unsubscribe landing page
  lib/
    components/
      NavBar.svelte       # MODIFY: add Settings link
```

### Pattern 1: Fire-and-Forget Notification Hook
**What:** Call notification triggers after transaction commits without awaiting the result
**When to use:** All four notification types
**Example:**
```typescript
// In games.ts POST handler, after db.insert:
const [game] = await db.insert(games).values({ ... }).returning();
res.status(201).json(game);

// Fire-and-forget -- don't await
notifyNewGame(game, req.user!.id).catch(err =>
  console.error('[NOTF] Failed to send new game notification:', err)
);
```

### Pattern 2: In-Memory Debounce with setTimeout
**What:** Prevent duplicate threshold/promotion emails during rapid roster changes
**When to use:** NOTF-02, NOTF-03, NOTF-04
**Example:**
```typescript
const pendingNotifications = new Map<string, NodeJS.Timeout>();

export function debounceNotification(
  key: string,
  delayMs: number,
  callback: () => Promise<void>
) {
  const existing = pendingNotifications.get(key);
  if (existing) clearTimeout(existing);

  const timer = setTimeout(async () => {
    pendingNotifications.delete(key);
    try {
      await callback();
    } catch (err) {
      console.error(`[NOTF] Debounced notification failed (${key}):`, err);
    }
  }, delayMs);

  pendingNotifications.set(key, timer);
}

// Usage in roster.ts:
debounceNotification(`threshold-reached:${gameId}`, 30000, () =>
  sendThresholdReachedEmail(gameId, excludeUserId)
);
```

### Pattern 3: HMAC-Signed Unsubscribe Token
**What:** Stateless signed URL for one-click unsubscribe without login
**When to use:** Every email footer
**Example:**
```typescript
import { createHmac } from 'crypto';

const UNSUBSCRIBE_SECRET = process.env.SESSION_SECRET || 'dev-secret';

export function generateUnsubscribeToken(userId: number): string {
  const payload = `unsub:${userId}`;
  const sig = createHmac('sha256', UNSUBSCRIBE_SECRET)
    .update(payload)
    .digest('hex');
  return `${userId}:${sig}`;
}

export function verifyUnsubscribeToken(token: string): number | null {
  const [userIdStr, sig] = token.split(':');
  const userId = parseInt(userIdStr, 10);
  if (isNaN(userId)) return null;

  const expected = createHmac('sha256', UNSUBSCRIBE_SECRET)
    .update(`unsub:${userId}`)
    .digest('hex');
  return sig === expected ? userId : null;
}
```

### Pattern 4: Batch Send for Multi-Recipient Notifications
**What:** Use Resend batch API instead of looping individual sends
**When to use:** NOTF-01 (all team), NOTF-02/03 (all confirmed players)
**Example:**
```typescript
// Resend batch.send() -- up to 100 emails per call
const emails = recipients.map(user => ({
  from: fromEmail,
  to: user.email,
  subject: 'Nuevo partido creado',
  html: buildNewGameHtml(game, generateUnsubscribeToken(user.id)),
}));

const client = getResendClient();
if (!client) {
  console.log(`[DEV] Would send ${emails.length} notification emails`);
  return;
}
await client.batch.send(emails);
```

### Anti-Patterns to Avoid
- **Sending emails inside the DB transaction:** Never. Send after transaction commits. If the transaction rolls back, you'd have sent false notifications.
- **Awaiting email sends in request handlers:** The user's API response should not wait for emails to deliver. Use fire-and-forget with `.catch()` for error logging.
- **Per-recipient API calls in a loop:** Use `resend.batch.send()` instead. One API call vs N calls.
- **Storing unsubscribe tokens in DB:** HMAC-signed tokens are stateless and don't need DB storage. No expiry table to clean up.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Multi-recipient email delivery | Loop of individual `resend.emails.send()` calls | `resend.batch.send()` | Built-in batching, one API call, handles up to 100 emails |
| Email HTML rendering | Complex template engine | Inline HTML string functions | Only 4 simple templates; existing auth emails use inline HTML |
| Job queue for email delivery | Custom Redis/DB queue system | `setTimeout` + fire-and-forget | Team has ~20 members; in-memory timers are sufficient |
| Unsubscribe token verification | DB-stored tokens with cleanup | HMAC-signed stateless tokens | No DB writes, no cleanup jobs, cryptographically secure |

**Key insight:** This is a small team app (~20 users). Enterprise patterns like job queues, template engines, and email delivery tracking add complexity with zero benefit at this scale.

## Common Pitfalls

### Pitfall 1: Threshold Email Spam During Rapid Roster Changes
**What goes wrong:** Player joins (threshold reached, email sent), another player leaves immediately (threshold dropped, email sent), first player re-joins (threshold reached again, another email sent) -- 3 emails in 30 seconds for the same game.
**Why it happens:** Threshold crossings happen on every join/leave without debouncing.
**How to avoid:** Debounce threshold notifications with a 30-second window. Each new crossing resets the timer. Only the final state after the window sends an email.
**Warning signs:** Users complaining about email spam or multiple threshold emails for the same game in logs.

### Pitfall 2: Sending Notifications to Opted-Out Users
**What goes wrong:** User unsubscribes but still receives emails.
**Why it happens:** Recipient query doesn't filter by `emailNotifications` flag.
**How to avoid:** Every recipient query MUST include `WHERE emailNotifications = true` (or equivalent). Add this to ALL notification functions.
**Warning signs:** Unsubscribed users reporting continued emails.

### Pitfall 3: Sending Threshold Email to the Player Who Triggered It
**What goes wrong:** Player joins and is the one to hit the threshold. They receive a "threshold reached" email for their own action.
**Why it happens:** Not excluding the triggering user from recipients.
**How to avoid:** Pass `excludeUserId` to every notification function. The CONTEXT.md explicitly requires this.
**Warning signs:** Players receiving notifications about their own actions.

### Pitfall 4: Race Condition Between Debounce Timer and DB State
**What goes wrong:** Timer fires but the game state has changed since the timer was set (e.g., threshold no longer met).
**Why it happens:** Debounce callback uses stale state from when it was queued.
**How to avoid:** Re-query the current game state inside the debounce callback, not when scheduling. If threshold is no longer crossed, skip the email.
**Warning signs:** Emails saying "threshold reached" when count is actually below threshold.

### Pitfall 5: Drizzle Migration for New Column on Existing Table
**What goes wrong:** Adding `emailNotifications` column fails because existing rows have no default value.
**Why it happens:** SQLite requires a default for new non-null columns on existing tables.
**How to avoid:** Define the column as `integer('email_notifications', { mode: 'boolean' }).notNull().default(true)`. The default ensures existing rows get `true` (opted-in by default).
**Warning signs:** Migration fails with "NOT NULL constraint failed."

## Code Examples

### Recipient Query for NOTF-01 (New Game -- All Verified Users)
```typescript
// Get all verified users who have notifications enabled, excluding the creator
const recipients = await db
  .select({ id: users.id, email: users.email, displayName: users.displayName })
  .from(users)
  .where(
    and(
      eq(users.emailNotifications, true),
      or(
        eq(users.emailVerified, true),
        sql`${users.googleId} IS NOT NULL`
      )
    )
  );

// Filter out the admin who created the game
const filtered = recipients.filter(u => u.id !== creatorUserId);
```

### Threshold Crossing Detection
```typescript
// In roster join handler, after inserting the player:
const minPlayers = getMinPlayers(game.format);
const prevCount = confirmedCountBeforeJoin;  // from the count query before insert
const newCount = prevCount + 1;  // this join just confirmed

if (prevCount < minPlayers && newCount >= minPlayers) {
  // Threshold just crossed upward -- NOTF-02
  debounceNotification(`threshold-reached:${gameId}`, 30000, () =>
    sendThresholdReachedEmail(gameId, userId)
  );
}

// In roster leave handler, after deleting the player:
if (prevCount >= minPlayers && newCount < minPlayers) {
  // Threshold just crossed downward -- NOTF-03
  debounceNotification(`threshold-dropped:${gameId}`, 30000, () =>
    sendThresholdDroppedEmail(gameId, userId)
  );
}
```

### Email HTML Template Pattern (Spanish, Casual)
```typescript
function buildNewGameHtml(game: GameRow, unsubscribeToken: string): string {
  const gameDate = format(new Date(game.date), "EEEE d 'de' MMMM, HH:mm", { locale: es });
  const categoryLabel = game.category === 'training' ? 'entrenamiento' : 'partido';
  const gameUrl = `${frontendUrl}/games/${game.id}`;
  const unsubUrl = `${frontendUrl}/unsubscribe?token=${unsubscribeToken}`;

  return `
    <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
      <h2 style="color: #15803d;">Nuevo ${categoryLabel} creado</h2>
      <p>Se ha creado un nuevo ${game.format} ${categoryLabel}:</p>
      <div style="background: #f0fdf4; padding: 16px; border-radius: 8px; margin: 16px 0;">
        <p style="margin: 4px 0;"><strong>Fecha:</strong> ${gameDate}</p>
        <p style="margin: 4px 0;"><strong>Lugar:</strong> ${game.location}</p>
        <p style="margin: 4px 0;"><strong>Formato:</strong> ${game.format} ${categoryLabel}</p>
      </div>
      <a href="${gameUrl}" style="display: inline-block; background: #16a34a; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: bold;">
        Ver partido
      </a>
      <hr style="margin-top: 32px; border: none; border-top: 1px solid #e5e7eb;" />
      <p style="font-size: 12px; color: #9ca3af;">
        Partio a do Gole |
        <a href="${unsubUrl}" style="color: #9ca3af;">Dejar de recibir emails</a>
      </p>
    </div>
  `;
}
```

### Unsubscribe Endpoint
```typescript
// GET /api/notifications/unsubscribe?token=xxx
router.get('/unsubscribe', async (req, res) => {
  const token = req.query.token as string;
  if (!token) return res.status(400).json({ message: 'Token required' });

  const userId = verifyUnsubscribeToken(token);
  if (!userId) return res.status(400).json({ message: 'Invalid token' });

  await db.update(users)
    .set({ emailNotifications: false })
    .where(eq(users.id, userId));

  res.json({ message: 'Unsubscribed successfully' });
});
```

### Settings Page API
```typescript
// GET /api/settings/notifications -- requires auth
router.get('/notifications', isAuthenticated, async (req, res) => {
  const [user] = await db.select({ emailNotifications: users.emailNotifications })
    .from(users)
    .where(eq(users.id, req.user!.id));
  res.json({ emailNotifications: user.emailNotifications });
});

// PATCH /api/settings/notifications -- requires auth
router.patch('/notifications', isAuthenticated, validate(z.object({
  emailNotifications: z.boolean(),
})), async (req, res) => {
  await db.update(users)
    .set({ emailNotifications: req.body.emailNotifications })
    .where(eq(users.id, req.user!.id));
  res.json({ emailNotifications: req.body.emailNotifications });
});
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Individual `resend.emails.send()` in loop | `resend.batch.send()` for multi-recipient | Resend SDK v4+ | Single API call instead of N calls |
| DB-stored unsubscribe tokens | HMAC-signed stateless tokens | Standard practice | No DB table, no cleanup, instant verification |
| Complex email template engines | Inline HTML for simple transactional emails | N/A | Appropriate for 4 simple template types |

**Deprecated/outdated:**
- Resend `emails.send()` with array `to` field: Works but sends one email to multiple visible recipients. Use `batch.send()` instead for individual emails per recipient.

## Open Questions

1. **date-fns Spanish locale import path**
   - What we know: date-fns v4 restructured locale imports
   - What's unclear: Exact import path -- likely `date-fns/locale/es` or `import { es } from 'date-fns/locale'`
   - Recommendation: Verify at implementation time; both forms should work in v4

2. **Debounce timer persistence across server restarts**
   - What we know: In-memory timers are lost on restart
   - What's unclear: Whether this matters for this use case
   - Recommendation: Accept the trade-off. Server restarts during a 30s debounce window are extremely rare, and the consequence is just a missed notification (not data loss).

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest 2.x |
| Config file | `backend/vitest.config.ts` |
| Quick run command | `cd backend && npx vitest run` |
| Full suite command | `cd backend && npx vitest run` |

### Phase Requirements to Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| NOTF-01 | New game notification sends to all verified users (excl. creator) | unit | `cd backend && npx vitest run src/__tests__/notifications.test.ts -t "new game"` | No -- Wave 0 |
| NOTF-02 | Threshold reached notification sends to confirmed players | unit | `cd backend && npx vitest run src/__tests__/notifications.test.ts -t "threshold reached"` | No -- Wave 0 |
| NOTF-03 | Threshold dropped notification sends to confirmed players | unit | `cd backend && npx vitest run src/__tests__/notifications.test.ts -t "threshold dropped"` | No -- Wave 0 |
| NOTF-04 | Waitlist promotion notification sends to promoted player | unit | `cd backend && npx vitest run src/__tests__/notifications.test.ts -t "waitlist promotion"` | No -- Wave 0 |
| OPT-OUT | Opted-out users excluded from all notifications | unit | `cd backend && npx vitest run src/__tests__/notifications.test.ts -t "opt-out"` | No -- Wave 0 |
| UNSUB | Unsubscribe endpoint validates HMAC token and updates DB | unit | `cd backend && npx vitest run src/__tests__/notifications.test.ts -t "unsubscribe"` | No -- Wave 0 |
| DEBOUNCE | Debounce prevents duplicate threshold emails | unit | `cd backend && npx vitest run src/__tests__/notifications.test.ts -t "debounce"` | No -- Wave 0 |
| SETTINGS-API | Settings endpoint toggles notification preference | unit | `cd backend && npx vitest run src/__tests__/notifications.test.ts -t "settings"` | No -- Wave 0 |
| SETTINGS-UI | Settings page renders toggle and saves preference | manual-only | Visual check in browser | N/A |

### Sampling Rate
- **Per task commit:** `cd backend && npx vitest run`
- **Per wave merge:** `cd backend && npx vitest run`
- **Phase gate:** Full suite green before `/gsd:verify-work`

### Wave 0 Gaps
- [ ] `backend/src/__tests__/notifications.test.ts` -- covers NOTF-01, NOTF-02, NOTF-03, NOTF-04, opt-out, unsubscribe, debounce, settings
- [ ] Mock pattern: follow existing `services.test.ts` approach (vi.mock db and resend modules)

## Sources

### Primary (HIGH confidence)
- Project codebase -- `backend/src/services/email.ts`, `roster.ts`, `games.ts`, `schema.ts`, `tokens.ts`, `sse.ts`
- [Resend Batch API docs](https://resend.com/docs/api-reference/emails/send-batch-emails) -- batch.send() up to 100 emails, SDK v6.x
- Resend SDK v6.9.3 installed in project

### Secondary (MEDIUM confidence)
- [Resend batch API blog post](https://resend.com/blog/introducing-the-batch-emails-api) -- batch feature announcement and patterns

### Tertiary (LOW confidence)
- date-fns v4 Spanish locale import path -- needs verification at implementation time

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH -- all libraries already installed, Resend batch API verified against official docs
- Architecture: HIGH -- follows established project patterns (fire-and-forget, dev fallback, Drizzle migrations)
- Pitfalls: HIGH -- threshold spam and debounce are well-understood problems; patterns documented with concrete solutions
- Validation: HIGH -- existing test infrastructure (Vitest + vi.mock pattern) covers all testing needs

**Research date:** 2026-03-20
**Valid until:** 2026-04-20 (stable -- no fast-moving dependencies)
