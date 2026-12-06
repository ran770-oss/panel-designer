import { describe, expect, it } from 'vitest';
import { parseRatings } from './import-catalog.mjs';

describe('parseRatings (MCCB)', () => {
  it('explicit list', () => expect(parseRatings('16,20,25,32', 125)).toEqual([16, 20, 25, 32]));
  it('range with en dash', () => expect(parseRatings('16–160', 160)).toEqual([16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160]));
  it('"up to" uses 16 as lower bound', () => expect(parseRatings('עד 250', 250)).toEqual([16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250]));
  it('first range wins when text has two', () => expect(parseRatings('25–160 (TM), 40–160 (LSI)', 160)[0]).toBe(25));
  it('high range', () => expect(parseRatings('250–630', 630)).toEqual([250, 320, 400, 500, 630]));
});

import { defaultIdn, parseIdn, parseRcdType, skuForPoles } from './import-catalog.mjs';

describe('RCD parsing', () => {
  it('single type is certain', () => expect(parseRcdType('A')).toEqual({ type: 'A', uncertain: false }));
  it('takes the weakest type when several are listed', () => {
    expect(parseRcdType('AC/A — לאמת')).toEqual({ type: 'AC', uncertain: true });
    expect(parseRcdType('A / B')).toEqual({ type: 'A', uncertain: true });
    expect(parseRcdType('AC (ברירת מחדל) / A').type).toBe('AC');
  });
  it('A-SI is not read as A', () => expect(parseRcdType('A-SI').type).toBe('A-SI'));
  it('missing type is uncertain', () => expect(parseRcdType('')).toEqual({ type: undefined, uncertain: true }));
  it('idn list and open range', () => {
    expect(parseIdn([30, 100, 300])).toEqual([30, 100, 300]);
    expect(parseIdn([30, '…', 30000])).toEqual([30, 100, 300, 500, 1000, 3000, 10000, 30000]);
    expect(parseIdn(null)).toEqual([]);
  });
  it('default sensitivity prefers 300mA', () => {
    expect(defaultIdn([30, 100, 300, 1000])).toBe(300);
    expect(defaultIdn([30, 100])).toBe(30);
    expect(defaultIdn([])).toBeUndefined();
  });
  it('picks SKU variant by poles', () => {
    expect(skuForPoles('HBA160H (3P), HBA161H (4P)', 4)).toBe('HBA161H');
    expect(skuForPoles('HBT160H', 4)).toBe('HBT160H');
    expect(skuForPoles('LV429491 (NSX100/160 4P)', 3)).toBe('');
    expect(skuForPoles('RH99P (פנל) / RH99M (DIN)', 4)).toBe('');
  });
  it('explicit rating values', () => expect(parseRatings('160 / 250', 250)).toEqual([160, 250]));
});
