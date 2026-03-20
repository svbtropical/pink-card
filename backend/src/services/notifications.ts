import { db } from '../db/index.js';
import { users, games, gamePlayers } from '../db/schema.js';
import { eq, and, ne, count, or, isNotNull } from 'drizzle-orm';
import { getMinPlayers } from '../routes/games.js';
import {
  sendBatchNotification,
  buildNewGameHtml,
  buildThresholdReachedHtml,
  buildThresholdDroppedHtml,
  buildWaitlistPromotionHtml,
  generateUnsubscribeToken,
  getResendClient,
  fromEmail,
} from './email.js';

// --- Debounce ---

const debounceTimers = new Map<string, ReturnType<typeof setTimeout>>();

export function debounceNotification(key: string, delayMs: number, callback: () => Promise<void>): void {
  const existing = debounceTimers.get(key);
  if (existing) {
    clearTimeout(existing);
  }

  const timer = setTimeout(async () => {
    debounceTimers.delete(key);
    try {
      await callback();
    } catch (err) {
      console.error(`[NOTF] Debounced notification failed for key=${key}:`, err);
    }
  }, delayMs);

  debounceTimers.set(key, timer);
}

// For testing: clear all timers
export function clearAllDebounceTimers(): void {
  for (const timer of debounceTimers.values()) {
    clearTimeout(timer);
  }
  debounceTimers.clear();
}

// --- Game type ---

interface GameRow {
  id: number;
  date: string;
  location: string;
  format: string;
  category: string;
  [key: string]: any;
}

// --- Recipient queries ---

async function getOptedInVerifiedUsers(excludeUserId: number): Promise<{ id: number; email: string }[]> {
  const rows = await db
    .select({ id: users.id, email: users.email })
    .from(users)
    .where(
      and(
        eq(users.emailNotifications, true),
        or(
          eq(users.emailVerified, true),
          isNotNull(users.googleId)
        ),
        ne(users.id, excludeUserId)
      )
    );
  return rows;
}

async function getConfirmedPlayersOptedIn(gameId: number, excludeUserId: number): Promise<{ id: number; email: string }[]> {
  const rows = await db
    .select({ id: users.id, email: users.email })
    .from(gamePlayers)
    .innerJoin(users, eq(gamePlayers.userId, users.id))
    .where(
      and(
        eq(gamePlayers.gameId, gameId),
        eq(gamePlayers.status, 'confirmed'),
        eq(users.emailNotifications, true),
        ne(users.id, excludeUserId)
      )
    );
  return rows;
}

// --- Notification triggers ---

export async function notifyNewGame(game: GameRow, creatorUserId: number): Promise<void> {
  const recipients = await getOptedInVerifiedUsers(creatorUserId);
  const label = game.category === 'training' ? 'entrenamiento' : 'partido';
  await sendBatchNotification(
    recipients,
    `Nuevo ${label} - Partio a do Gole`,
    (token) => buildNewGameHtml(game, token)
  );
}

export async function notifyThresholdReached(gameId: number, excludeUserId: number): Promise<void> {
  // Re-query game state to ensure threshold is still met
  const [game] = await db.select().from(games).where(eq(games.id, gameId));
  if (!game) return;

  const minPlayers = getMinPlayers(game.format);

  const [{ confirmedCount }] = await db
    .select({ confirmedCount: count() })
    .from(gamePlayers)
    .where(and(eq(gamePlayers.gameId, gameId), eq(gamePlayers.status, 'confirmed')));

  if (Number(confirmedCount) < minPlayers) return; // Threshold no longer met

  const recipients = await getConfirmedPlayersOptedIn(gameId, excludeUserId);
  await sendBatchNotification(
    recipients,
    'Ya somos suficientes - Partio a do Gole',
    (token) => buildThresholdReachedHtml(game, token)
  );
}

export async function notifyThresholdDropped(gameId: number, excludeUserId: number): Promise<void> {
  // Re-query game state to ensure threshold is still unmet
  const [game] = await db.select().from(games).where(eq(games.id, gameId));
  if (!game) return;

  const minPlayers = getMinPlayers(game.format);

  const [{ confirmedCount }] = await db
    .select({ confirmedCount: count() })
    .from(gamePlayers)
    .where(and(eq(gamePlayers.gameId, gameId), eq(gamePlayers.status, 'confirmed')));

  if (Number(confirmedCount) >= minPlayers) return; // Threshold actually met

  const recipients = await getConfirmedPlayersOptedIn(gameId, excludeUserId);
  await sendBatchNotification(
    recipients,
    'Necesitamos mas jugadores - Partio a do Gole',
    (token) => buildThresholdDroppedHtml(game, token)
  );
}

export async function notifyWaitlistPromotion(gameId: number, promotedUserId: number): Promise<void> {
  // Query the promoted user
  const [user] = await db
    .select({ id: users.id, email: users.email, emailNotifications: users.emailNotifications })
    .from(users)
    .where(eq(users.id, promotedUserId));

  if (!user || !user.emailNotifications) return;

  const [game] = await db.select().from(games).where(eq(games.id, gameId));
  if (!game) return;

  const client = getResendClient();
  const token = generateUnsubscribeToken(user.id);
  const html = buildWaitlistPromotionHtml(game, token);

  if (!client) {
    console.log(`[DEV] Would send waitlist promotion email to ${user.email}: "Tienes plaza confirmada - Partio a do Gole"`);
    return;
  }

  await client.emails.send({
    from: fromEmail,
    to: user.email,
    subject: 'Tienes plaza confirmada - Partio a do Gole',
    html,
  });
}
