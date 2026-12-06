import { describe, expect, it } from 'vitest';
import { breakingOptions, findDevice, fitBreakingKA, getCatalogItem, withBreakingKA } from '..';

describe('כושר ניתוק', () => {
  it('מא"ז גנרי: 6 או 10kA, ניתן לבחירה', () => {
    const d = findDevice('mcb', { poles: 1, ratingA: 16, curve: 'C' });
    expect(breakingOptions(d)).toEqual([6, 10]);
    expect(withBreakingKA(d, 10).breakingKA).toBe(10);
    expect(withBreakingKA(d, 10).catalogId).toBe(d.catalogId);
  });

  it('מאמ"ת גנרי: מגוון ערכים', () => {
    const d = findDevice('mccb', { poles: 3, ratingA: 100 });
    expect(breakingOptions(d)).toEqual(expect.arrayContaining([16, 25, 36, 50, 70, 100, 150]));
  });

  it('מא"ז של יצרן: מעבר לפריט עם כושר הניתוק שנבחר', () => {
    const d6 = findDevice('mcb', { poles: 1, ratingA: 16, curve: 'C' }, 'Schneider');
    const d10 = withBreakingKA(d6, 10);
    expect(d10.breakingKA).toBe(10);
    expect(getCatalogItem(d10.catalogId)?.specs.breakingKA).toBe(10);
  });

  it('מא"ז חדש בלוח תלת-פאזי עולה ל-10kA', () => {
    const d = findDevice('mcb', { poles: 1, ratingA: 16, curve: 'C' });
    expect(fitBreakingKA(d, 10).breakingKA).toBe(10);
    expect(fitBreakingKA(d, 6).breakingKA).toBe(6);
  });
});
