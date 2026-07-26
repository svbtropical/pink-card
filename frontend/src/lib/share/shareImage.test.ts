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
