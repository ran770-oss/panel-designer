import skill from '../../../skills/il-eu-electrical-standards/data/il_conductor_iz.json';
import { describe, expect, it } from 'vitest';
import { ALL_METHODS, conductorData, i2Factor, izFor, minSectionMm2, shortcutMaxA } from '../conductors';

const cu = (mm2: number, extra = {}) => ({ mm2, cores: 3, lengthM: 10, ...extra });

describe('conductor data', () => {
  it('is identical to the skill copy', () => {
    expect(conductorData).toEqual(skill);
  });
  it('is marked unverified', () => expect(conductorData.verified).toBe(false));
  it('lists methods in Hebrew order', () => {
    expect(ALL_METHODS[0]).toBe('א');
    expect(ALL_METHODS.at(-1)).toBe('ל"א');
    expect(ALL_METHODS.indexOf('י"א')).toBeGreaterThan(ALL_METHODS.indexOf('י'));
  });
});

describe('izFor', () => {
  it('method א → table 70.1', () => {
    const z = izFor(cu(2.5, { method: 'א' }), false);
    expect(z).toMatchObject({ iz: 18, izc: 18, factor: 1, tables: ['70.1'], conservative: false });
  });
  it('3 loaded conductors use the 3ph column', () => expect(izFor(cu(2.5, { method: 'א' }), true).iz).toBe(17));
  it('90°C insulation uses 90.x tables', () => expect(izFor(cu(2.5, { method: 'א', insulationC: 90 }), false).iz).toBe(25));
  it('method in two tables takes the lower value', () => {
    // י"ח ב-70.3 (23) וב-70.4 (22)
    expect(izFor(cu(2.5, { method: 'י"ח' }), false)).toMatchObject({ iz: 22, tables: ['70.4'] });
  });
  it('no method → lowest of all 70°C tables', () => {
    expect(izFor(cu(1.5), false)).toMatchObject({ iz: 13, tables: ['70.2'], conservative: true });
    expect(izFor(cu(6), true).iz).toBe(27);
  });
  it('air temperature correction rounds up to the next table temperature', () => {
    const z = izFor(cu(2.5, { method: 'א', ambientC: 42 }), false);
    expect(z.factor).toBe(0.84); // 45°C, PVC
    expect(z.izc).toBe(15.1);
  });
  it('ground tables use ground temperature factors', () => {
    const z = izFor(cu(2.5, { method: 'ל', ambientC: 40 }), false);
    expect(z).toMatchObject({ medium: 'ground', iz: 26, factor: 0.87 });
  });
  it('grouping in air: bunched default, next listed count', () => {
    expect(izFor(cu(2.5, { method: 'א', groupedCircuits: 3 }), false).factor).toBe(0.7);
    expect(izFor(cu(2.5, { method: 'א', groupedCircuits: 10 }), false).factor).toBe(0.45); // 12
  });
  it('grouping row with no value beyond 9 uses the last known factor', () => {
    const z = izFor(cu(2.5, { method: 'א', groupedCircuits: 14, grouping: '4_single_layer_perforated_tray' }), false);
    expect(z.factor).toBe(0.72);
  });
  it('buried grouping uses touching spacing', () => {
    expect(izFor(cu(2.5, { method: 'ל', groupedCircuits: 3 }), false).factor).toBe(0.65);
  });
  it('combines factors', () => {
    expect(izFor(cu(2.5, { method: 'א', ambientC: 40, groupedCircuits: 2 }), false).factor).toBe(0.744);
  });
  it('temperature beyond PVC range has no result', () => {
    expect(izFor(cu(2.5, { method: 'א', ambientC: 70 }), false).missing).toBe('temp');
  });
  it('unknown size and aluminium below 6mm²', () => {
    expect(izFor(cu(3), false).missing).toBe('size');
    expect(izFor(cu(4, { material: 'al' }), false).missing).toBe('size');
  });
  it('unknown method has no table', () => expect(izFor(cu(2.5, { method: 'ל"ב' }), false).missing).toBe('method'));
  it('methods כ and כ"ב use table 70.3 (third annex)', () => {
    expect(izFor(cu(2.5, { method: 'כ' }), false)).toMatchObject({ iz: 23, tables: ['70.3'] });
    expect(izFor(cu(2.5, { method: 'כ"ב' }), false).tables).toEqual(['70.3']);
  });
  it('every method has a description', () => {
    for (const m of ALL_METHODS) expect(conductorData.methods[m]).toBeTruthy();
  });
  it('ground temperature factors follow the regulation text (table 2)', () => {
    expect(izFor(cu(2.5, { method: 'ל', ambientC: 45 }), false).factor).toBe(0.79);
    expect(izFor(cu(2.5, { method: 'ל', ambientC: 60, insulationC: 90 }), false).factor).toBe(0.71);
  });
  it('flags a suspicious table value', () => {
    expect(izFor(cu(240, { method: 'ל', material: 'al' }), true).anomalies).toHaveLength(1);
    expect(izFor(cu(240, { method: 'ל', material: 'al' }), false).anomalies).toHaveLength(0);
  });
});

describe('protection helpers', () => {
  it('I2 factors by device', () => {
    expect(i2Factor('mcb')).toBe(1.45);
    expect(i2Factor('rcbo')).toBe(1.45);
    expect(i2Factor('mccb')).toBe(1.3);
    expect(i2Factor('main-switch')).toBeUndefined();
  });
  it('1.5 / 2.5 shortcut only for copper 70°C', () => {
    expect(shortcutMaxA(cu(1.5))).toBe(10);
    expect(shortcutMaxA(cu(2.5))).toBe(16);
    expect(shortcutMaxA(cu(4))).toBeUndefined();
    expect(shortcutMaxA(cu(2.5, { insulationC: 90 }))).toBeUndefined();
  });
  it('minimum section by material', () => {
    expect(minSectionMm2(cu(1))).toBe(1.5);
    expect(minSectionMm2(cu(1, { material: 'al' }))).toBe(6);
  });
});
