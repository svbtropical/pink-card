import { describe, it, expect } from 'vitest';
import { chooseTextShareStrategy, shareText } from './shareText';

describe('chooseTextShareStrategy', () => {
  it('uses the share sheet when the browser offers one', () => {
    expect(chooseTextShareStrategy({ share: async () => {} } as any)).toBe('share');
  });

  it('falls back to the clipboard when there is no share sheet', () => {
    expect(chooseTextShareStrategy({} as any)).toBe('clipboard');
  });
});

describe('shareText', () => {
  it('reports a share that went through', async () => {
    const shared: string[] = [];
    const nav = { share: async (d: { text: string }) => { shared.push(d.text); } } as any;

    const outcome = await shareText('equipos', nav, { writeText: async () => {} });

    expect(outcome).toBe('shared');
    expect(shared).toEqual(['equipos']);
  });

  it('reports a cancel when the user dismisses the share sheet', async () => {
    const nav = {
      share: async () => { throw new DOMException('no', 'AbortError'); },
    } as any;

    expect(await shareText('equipos', nav, { writeText: async () => {} })).toBe('cancelled');
  });

  it('copies to the clipboard when the browser has no share sheet', async () => {
    const copied: string[] = [];

    const outcome = await shareText('equipos', {} as any, {
      writeText: async (t: string) => { copied.push(t); },
    });

    expect(outcome).toBe('copied');
    expect(copied).toEqual(['equipos']);
  });

  it('copies to the clipboard when sharing fails for any other reason', async () => {
    const copied: string[] = [];
    const nav = { share: async () => { throw new Error('boom'); } } as any;

    const outcome = await shareText('equipos', nav, {
      writeText: async (t: string) => { copied.push(t); },
    });

    expect(outcome).toBe('copied');
    expect(copied).toEqual(['equipos']);
  });

  it('says so when it can neither share nor copy', async () => {
    const nav = { share: async () => { throw new Error('boom'); } } as any;

    const outcome = await shareText('equipos', nav, {
      writeText: async () => { throw new Error('denied'); },
    });

    expect(outcome).toBe('unavailable');
  });
});
