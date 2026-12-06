import { describe, expect, it } from 'vitest';
import { templates, instantiate } from '../../templates';
import { bom, bomTotal, chunk, clientGroups } from '../derive';
import { addChild, cloneWithNewIds, listCircuits, moveSibling, phaseLoadsW, removeNode, totalModules } from '../tree';

const apt = templates.find((t) => t.id === 'apartment-1p')!;
const house = templates.find((t) => t.id === 'house-3p')!;

describe('tree derivations', () => {
  it('numbers circuits in tree order', () => {
    const rows = listCircuits(apt.panel.root);
    expect(rows.map((r) => r.no)).toEqual(rows.map((_, i) => i + 1));
    expect(rows[0].circuit.label).toContain('תאורה');
  });
  it('finds protection and RCD for each circuit', () => {
    for (const r of listCircuits(apt.panel.root)) {
      expect(r.protection?.type).toBe('mcb');
      expect(r.rcd?.rcdmA).toBe(30);
    }
  });
  it('spreads 3-phase loads evenly', () => {
    const p = phaseLoadsW(house.panel.root);
    expect(p.L1).toBeGreaterThan(0);
    expect(p.L2).toBeGreaterThan(0);
    expect(p.L3).toBeGreaterThan(0);
  });
  it('sums modules of all devices', () => {
    expect(totalModules(apt.panel.root)).toBe(1 + 2 + 2 + 2 + 10); // מא"ז ראשי 1P, מגן ברק, 2 פחתים, 10 מא"זים
  });
});

describe('tree operations', () => {
  it('add, move and remove', () => {
    const root = cloneWithNewIds(apt.panel.root);
    const extra = cloneWithNewIds(apt.panel.root.kind === 'device' ? apt.panel.root.children[1] : root);
    const r1 = addChild(root, root.id, extra);
    expect(listCircuits(r1).length).toBe(listCircuits(root).length * 1 + 6);
    const kids = r1.kind === 'device' ? r1.children : [];
    const r2 = moveSibling(r1, kids[kids.length - 1].id, -1);
    expect(r2.kind === 'device' && r2.children[kids.length - 2].id).toBe(extra.id);
    expect(listCircuits(removeNode(r2, extra.id)).length).toBe(listCircuits(root).length);
  });
  it('instantiate gives fresh ids', () => {
    const a = instantiate(apt);
    const b = instantiate(apt);
    expect(a.root.id).not.toBe(b.root.id);
    expect(listCircuits(a.root)[0].circuit.id).not.toBe(listCircuits(b.root)[0].circuit.id);
  });
});

describe('bom', () => {
  it('aggregates identical devices and cables', () => {
    const lines = bom(apt.panel);
    const mcb16 = lines.find((l) => l.description.includes('C16A'));
    expect(mcb16?.qty).toBe(8);
    const cable25 = lines.find((l) => l.key === 'cable-3x2.5');
    expect(cable25?.qty).toBe(8 * 15);
    expect(bomTotal(lines)).toBeUndefined();
  });
  it('applies price list by sku', () => {
    const sku = bom(apt.panel).find((l) => l.description.includes('C16A'))!.sku;
    const lines = bom(apt.panel, { [sku]: 20 });
    expect(lines.find((l) => l.sku === sku)?.total).toBe(160);
    expect(bomTotal(lines)).toBe(160);
  });
});

describe('client groups', () => {
  it('groups circuits by RCD', () => {
    const g = clientGroups(apt.panel);
    expect(g).toHaveLength(2);
    expect(g[0].title).toContain('פחת 1');
    expect(g.reduce((s, x) => s + x.rows.length, 0)).toBe(listCircuits(apt.panel.root).length);
  });
  it('puts unprotected circuits in their own group', () => {
    const pv = templates.find((t) => t.id === 'pv-battery')!;
    expect(clientGroups(pv.panel).some((g) => g.id === 'none')).toBe(true);
  });
});

describe('chunk', () => {
  it('splits and never returns empty', () => {
    expect(chunk([1, 2, 3], 2)).toEqual([[1, 2], [3]]);
    expect(chunk([], 2)).toEqual([[]]);
  });
});
