import { describe, expect, it } from 'vitest';
import { catalog, enclosures, findItem, getCatalogItem, itemLabel } from '..';
import { bom } from '../../model/derive';
import { templates } from '../../templates';
import { breakingCapacityRule } from '../../rules/engine';
import { findDevice } from '..';
import { dev } from '../../model/tree';

describe('vendor catalog import', () => {
  it('contains real MCBs per brand with provenance', () => {
    const abb = catalog.filter((c) => c.type === 'mcb' && c.brand === 'ABB');
    expect(abb.length).toBeGreaterThan(100);
    const sh = getCatalogItem('ABB|SH200|1P|B10')!;
    expect(sh.sku).toBe('SH201-B10');
    expect(sh.verified).toBe(true);
    expect(sh.skuVerified).toBe(true);
    expect(sh.specs.breakingKA).toBe(6);
    expect(sh.source).toMatch(/^https?:/);
  });
  it('items without SKU are never marked sku-verified', () => {
    for (const c of catalog) if (!c.sku) expect(c.skuVerified).toBe(false);
  });
  it('placeholder items are marked unverified', () => {
    const ats = catalog.find((c) => c.type === 'ats' && c.brand === 'Schneider')!;
    expect(ats.verified).toBe(false);
    expect(ats.skuVerified).toBe(false);
    expect(ats.series).toBe('פריט זמני');
  });
  it('Hager 80–125A takes 1.5 modules per pole', () => {
    const big = catalog.find((c) => c.brand === 'Hager' && c.type === 'mcb' && c.specs.ratingA === 100 && c.specs.poles === 3)!;
    expect(big.modules).toBe(4.5);
  });
  it('label falls back to spec when SKU missing', () => {
    const se = catalog.find((c) => c.brand === 'Schneider' && c.type === 'mcb' && !c.sku)!;
    expect(itemLabel(se)).toMatch(/^\dP /);
  });
  it('enclosures imported with rows for modular boxes', () => {
    const volta = enclosures.find((e) => e.sku === 'VU48ET')!;
    expect(volta.rows).toBe(4);
    expect(volta.modulesPerRow).toBe(12);
  });
});

describe('findItem ranking', () => {
  it('prefers verified data and the lowest adequate breaking capacity', () => {
    const it6 = findItem('mcb', { poles: 1, ratingA: 16, curve: 'C' }, 'ABB')!;
    expect(it6.verified).toBe(true);
    expect(it6.specs.breakingKA).toBe(6);
    const it10 = findItem('mcb', { poles: 1, ratingA: 16, curve: 'C', minBreakingKA: 10 }, 'ABB')!;
    expect(it10.specs.breakingKA).toBeGreaterThanOrEqual(10);
    expect(it10.series).toBe('S200M');
  });
});

describe('templates use vendor items where available', () => {
  it('3-phase templates use ≥10kA vendor MCBs', () => {
    const house = templates.find((t) => t.id === 'house-3p')!;
    const lines = bom(house.panel);
    const mcbs = lines.filter((l) => l.description.startsWith('מא"ז') && l.brand === 'Schneider');
    expect(mcbs.length).toBeGreaterThan(0);
    for (const l of mcbs) expect(l.description).toContain('iC60H');
  });
});

describe('breaking capacity unknown', () => {
  it('warns when catalog has no kA value', () => {
    const p200 = catalog.find((c) => c.series === 'S200P')!;
    const d = { ...findDevice('mcb', { poles: 1, ratingA: 16 }), catalogId: p200.id, breakingKA: undefined };
    const r = breakingCapacityRule.check({
      id: 'p',
      name: '',
      location: '',
      earthing: 'TN-C-S',
      supply: { type: 'grid', phases: 1, connectionSizeA: 40, voltage: 230 },
      root: dev(d),
    });
    expect(r).toHaveLength(1);
    expect(r[0].severity).toBe('warning');
  });
});

describe('bom marks unverified SKUs', () => {
  it('flags placeholder and missing SKUs', () => {
    const house = templates.find((t) => t.id === 'house-3p')!;
    const lines = bom(house.panel);
    expect(lines.some((l) => l.skuVerified === false)).toBe(true);
    expect(lines.filter((l) => l.key.startsWith('cable-')).every((l) => l.skuVerified === undefined)).toBe(true);
  });
});

describe('legacy catalog ids', () => {
  it('maps a removed brand MCB id to a real item of the same brand and rating', async () => {
    const { migrateDevice } = await import('..');
    const old = { catalogId: 'abb-mcb-1p-C16', type: 'mcb' as const, poles: 1, ratingA: 16, curve: 'C' as const, breakingKA: 10, modules: 1 };
    const d = migrateDevice(old);
    expect(getCatalogItem(d.catalogId)?.brand).toBe('ABB');
    expect(d.ratingA).toBe(16);
    expect(d.breakingKA).toBeGreaterThanOrEqual(10);
  });
  it('leaves valid ids untouched', async () => {
    const { migrateDevice } = await import('..');
    const d = findDevice('mcb', { poles: 1, ratingA: 16, curve: 'C' });
    expect(migrateDevice(d)).toBe(d);
  });
});

describe('RCD catalog', () => {
  it('real RCCBs replace placeholders for vendor brands', () => {
    expect(catalog.some((c) => c.type === 'rcd' && c.id.startsWith('schneider-'))).toBe(false);
    const f200 = getCatalogItem('ABB|F200|2P|25A|30mA|AC')!;
    expect(f200.sku).toBe('F202AC-25/0.03');
    expect(f200.skuVerified).toBe(true);
  });
  it('main breaker with RCD has adjustable sensitivity and 300mA default', () => {
    const hbt = catalog.find((c) => c.type === 'mccb-rcd' && c.sku === 'HBT160H')!;
    expect(hbt.rcdSettingsmA).toContain(30);
    expect(hbt.specs.rcdmA).toBe(300);
  });
  it('unknown sensitivity stays undefined', () => {
    const hba = catalog.find((c) => c.type === 'mccb-rcd' && c.sku === 'HBA161H')!;
    expect(hba.specs.rcdmA).toBeUndefined();
    expect(hba.note).toContain('רגישות לא ידועה');
  });
});
