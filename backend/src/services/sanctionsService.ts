import { db } from '../db/index.js';
import { sanctions, bans, games, gamePlayers } from '../db/schema.js';
import { eq, and, isNull, asc, inArray } from 'drizzle-orm';
import { pointsFor, sumPoints, reachesThreshold, banEndDate, gamesRemaining, GAMES_BAN, SEVERE_BAN_DAYS, type SanctionLevel } from './sanctionsLogic.js';

type Ban = typeof bans.$inferSelect;
type Sanction = typeof sanctions.$inferSelect;

function nowDb(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

// SQLite datetime('now') => "YYYY-MM-DD HH:mm:ss" (UTC, no zone); game dates may be full ISO.
// Normalize both so Date comparison is timezone-correct.
function parseDbDate(s: string): Date {
  return new Date(s.includes('T') ? s : s.replace(' ', 'T') + 'Z');
}

// Count team games that have completed at/after a ban's start (the 2-game counter).
async function completedGamesSince(tx: any, startISO: string): Promise<number> {
  const rows = await tx.select({ date: games.date }).from(games).where(eq(games.status, 'completed'));
  const start = parseDbDate(startISO);
  return rows.filter((r: { date: string }) => parseDbDate(r.date) >= start).length;
}

async function isBanActive(tx: any, ban: Ban): Promise<boolean> {
  if (ban.liftedAt) return false;
  if (ban.type === 'permanent') return true;
  if (ban.type === 'time') return ban.endAt !== null && parseDbDate(ban.endAt) > new Date();
  // games ban: active while fewer than gamesRequired games have completed since it started
  const done = await completedGamesSince(tx, ban.startAt);
  return done < (ban.gamesRequired ?? 0);
}

// Most restrictive active ban (permanent > time > games), or null.
async function findActiveBan(tx: any, userId: number): Promise<Ban | null> {
  const rows: Ban[] = await tx.select().from(bans)
    .where(and(eq(bans.userId, userId), isNull(bans.liftedAt)));
  const active: Ban[] = [];
  for (const b of rows) if (await isBanActive(tx, b)) active.push(b);
  if (!active.length) return null;
  const rank = { permanent: 3, time: 2, games: 1 } as const;
  return active.sort((a, b) => rank[b.type] - rank[a.type])[0];
}

async function activeSanctions(tx: any, userId: number): Promise<Sanction[]> {
  return tx.select().from(sanctions)
    .where(and(eq(sanctions.userId, userId), isNull(sanctions.banId)));
}

// Remove a banned user from every upcoming game and auto-promote the waitlist.
// Mirrors the leave logic in routes/roster.ts.
async function dropFromUpcomingGames(tx: any, userId: number): Promise<number[]> {
  const affectedGameIds: number[] = [];
  const entries = await tx.select({ id: gamePlayers.id, gameId: gamePlayers.gameId, status: gamePlayers.status })
    .from(gamePlayers)
    .innerJoin(games, eq(gamePlayers.gameId, games.id))
    .where(and(eq(gamePlayers.userId, userId), eq(games.status, 'upcoming')));

  for (const entry of entries) {
    await tx.delete(gamePlayers).where(eq(gamePlayers.id, entry.id));
    affectedGameIds.push(entry.gameId);
    if (entry.status === 'confirmed') {
      const [first] = await tx.select().from(gamePlayers)
        .where(and(eq(gamePlayers.gameId, entry.gameId), eq(gamePlayers.status, 'waitlisted')))
        .orderBy(asc(gamePlayers.waitlistPosition)).limit(1);
      if (first) {
        await tx.update(gamePlayers).set({ status: 'confirmed', waitlistPosition: null })
          .where(eq(gamePlayers.id, first.id));
        const rest = await tx.select().from(gamePlayers)
          .where(and(eq(gamePlayers.gameId, entry.gameId), eq(gamePlayers.status, 'waitlisted')))
          .orderBy(asc(gamePlayers.waitlistPosition));
        for (let i = 0; i < rest.length; i++) {
          await tx.update(gamePlayers).set({ waitlistPosition: i + 1 }).where(eq(gamePlayers.id, rest[i].id));
        }
      }
    }
  }
  return affectedGameIds;
}

export type BanStatus = {
  activePoints: number; isBanned: boolean; isExpelled: boolean;
  currentBan: Ban | null; gamesRemaining: number | null; // gamesRemaining set only for a games ban
};

export async function getStatus(userId: number): Promise<BanStatus> {
  const active = await activeSanctions(db, userId);
  const currentBan = await findActiveBan(db, userId);
  let remaining: number | null = null;
  if (currentBan && currentBan.type === 'games') {
    const done = await completedGamesSince(db, currentBan.startAt);
    remaining = gamesRemaining(currentBan.gamesRequired ?? 0, done);
  }
  return {
    activePoints: sumPoints(active),
    isBanned: currentBan !== null,
    isExpelled: currentBan !== null && currentBan.type === 'permanent',
    currentBan,
    gamesRemaining: remaining,
  };
}

export async function issueSanction(input: {
  userId: number; level: SanctionLevel; reason: string; isExpulsion: boolean; issuedBy: number;
}): Promise<{ sanction: Sanction; ban: Ban | null }> {
  const points = pointsFor(input.level);
  const expulsion = input.level === 'severe' && input.isExpulsion;

  return db.transaction(async (tx) => {
    const [sanction] = await tx.insert(sanctions).values({
      userId: input.userId, level: input.level, points,
      reason: input.reason, isExpulsion: expulsion, issuedBy: input.issuedBy,
    }).returning();

    let ban: Ban | null = null;
    const start = nowDb();

    if (expulsion) {
      // Severe + expulsion -> permanent ban
      [ban] = await tx.insert(bans).values({
        userId: input.userId, type: 'permanent', reason: input.reason,
        startAt: start, endAt: null, gamesRequired: null, createdBy: input.issuedBy,
      }).returning();
    } else if (input.level === 'severe') {
      // Severe -> 30-day time ban (independent of accumulated points)
      [ban] = await tx.insert(bans).values({
        userId: input.userId, type: 'time', reason: input.reason,
        startAt: start, endAt: banEndDate(start, SEVERE_BAN_DAYS), gamesRequired: null, createdBy: input.issuedBy,
      }).returning();
    } else {
      // Small/medium -> games ban when active points reach the threshold (3)
      const active = await activeSanctions(tx, input.userId);
      if (reachesThreshold(sumPoints(active))) {
        [ban] = await tx.insert(bans).values({
          userId: input.userId, type: 'games',
          reason: `Acumulación de ${sumPoints(active)} puntos de sanción`,
          startAt: start, gamesRequired: GAMES_BAN, endAt: null, createdBy: null,
        }).returning();
      }
    }

    if (ban) {
      // Consume all currently-active sanctions (incl. the one just inserted) into this ban
      const active = await activeSanctions(tx, input.userId);
      const ids = active.map(s => s.id);
      if (ids.length) {
        await tx.update(sanctions).set({ banId: ban.id }).where(inArray(sanctions.id, ids));
      }
      await dropFromUpcomingGames(tx, input.userId);
    }

    return { sanction, ban };
  });
}

export async function deleteSanction(id: number): Promise<{ ok: boolean; reason?: string }> {
  const [row] = await db.select().from(sanctions).where(eq(sanctions.id, id));
  if (!row) return { ok: false, reason: 'not_found' };
  if (row.banId !== null) return { ok: false, reason: 'consumed' };
  await db.delete(sanctions).where(eq(sanctions.id, id));
  return { ok: true };
}

export async function liftBan(banId: number, adminId: number): Promise<Ban | null> {
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const [updated] = await db.update(bans)
    .set({ liftedAt: now, liftedBy: adminId })
    .where(and(eq(bans.id, banId), isNull(bans.liftedAt)))
    .returning();
  return updated ?? null;
}

export async function getUserHistory(userId: number) {
  const s: Sanction[] = await db.select().from(sanctions)
    .where(eq(sanctions.userId, userId)).orderBy(asc(sanctions.createdAt));
  const b: Ban[] = await db.select().from(bans)
    .where(eq(bans.userId, userId)).orderBy(asc(bans.createdAt));
  const active = s.filter(x => x.banId === null);
  return {
    sanctions: s, bans: b,
    activePoints: sumPoints(active),
    lifetimePoints: sumPoints(s),
    timesBanned: b.length,
  };
}
