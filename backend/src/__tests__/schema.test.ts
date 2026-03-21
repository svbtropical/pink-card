import { describe, it, expect } from 'vitest';

describe('Phase 3 Schema Tables', () => {
  it('exports playerGoals table with correct columns', async () => {
    const schema = await import('../db/schema.js');
    expect(schema.playerGoals).toBeDefined();
    // Verify key columns exist on the table config
    const cols = Object.keys((schema.playerGoals as any)[Symbol.for('drizzle:Columns')] ?? {});
    expect(cols).toContain('id');
    expect(cols).toContain('gameId');
    expect(cols).toContain('userId');
    expect(cols).toContain('goals');
  });

  it('exports mvpVotes table with correct columns', async () => {
    const schema = await import('../db/schema.js');
    expect(schema.mvpVotes).toBeDefined();
    const cols = Object.keys((schema.mvpVotes as any)[Symbol.for('drizzle:Columns')] ?? {});
    expect(cols).toContain('id');
    expect(cols).toContain('gameId');
    expect(cols).toContain('voterId');
    expect(cols).toContain('voteeId');
  });

  it('exports seasons table with correct columns', async () => {
    const schema = await import('../db/schema.js');
    expect(schema.seasons).toBeDefined();
    const cols = Object.keys((schema.seasons as any)[Symbol.for('drizzle:Columns')] ?? {});
    expect(cols).toContain('id');
    expect(cols).toContain('name');
    expect(cols).toContain('startDate');
    expect(cols).toContain('endDate');
    expect(cols).toContain('createdBy');
  });

  it('exports scoreChangeHistory table with correct columns', async () => {
    const schema = await import('../db/schema.js');
    expect(schema.scoreChangeHistory).toBeDefined();
    const cols = Object.keys((schema.scoreChangeHistory as any)[Symbol.for('drizzle:Columns')] ?? {});
    expect(cols).toContain('id');
    expect(cols).toContain('gameId');
    expect(cols).toContain('changedBy');
    expect(cols).toContain('fieldChanged');
    expect(cols).toContain('oldValue');
    expect(cols).toContain('newValue');
    expect(cols).toContain('targetUserId');
  });
});
