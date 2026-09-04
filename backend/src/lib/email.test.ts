import { describe, it, expect } from 'vitest';
import { normalizeEmail, emailMatches } from './email.js';
import { createTestDb, seedPlayer } from '../__tests__/helpers/testDb.js';
import { users } from '../db/schema.js';

describe('normalizeEmail', () => {
  it('lowercases the address', () => {
    expect(normalizeEmail('John@Gmail.com')).toBe('john@gmail.com');
  });

  it('trims surrounding whitespace', () => {
    expect(normalizeEmail('  john@gmail.com  ')).toBe('john@gmail.com');
  });

  it('leaves an already-normal address unchanged', () => {
    expect(normalizeEmail('john@gmail.com')).toBe('john@gmail.com');
  });

  it('does NOT strip gmail dots or +tags', () => {
    // Deliberate: dots and +tags are only equivalent on some providers, and
    // stripping them for every domain would merge genuinely distinct accounts.
    // They are reported by the list-users script instead.
    expect(normalizeEmail('John.Doe+futbol@Gmail.com')).toBe('john.doe+futbol@gmail.com');
  });
});

describe('emailMatches (case-insensitive lookup)', () => {
  it('finds a row stored with different capitalisation', async () => {
    const { db } = await createTestDb();
    await db.insert(users).values({
      id: 1,
      email: 'John@Gmail.com',
      displayName: 'John',
      emailVerified: true,
    });

    const found = await db.select().from(users).where(emailMatches('john@gmail.com'));

    expect(found).toHaveLength(1);
    expect(found[0].email).toBe('John@Gmail.com');
  });

  it('normalizes the needle before comparing', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });

    const found = await db.select().from(users).where(emailMatches('  PLAYER1@TEST.LOCAL  '));

    expect(found).toHaveLength(1);
    expect(found[0].id).toBe(1);
  });

  it('does not match a different address', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });

    const found = await db.select().from(users).where(emailMatches('someone@else.com'));

    expect(found).toHaveLength(0);
  });
});
