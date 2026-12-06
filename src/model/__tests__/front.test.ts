import { describe, expect, it } from 'vitest';
import type { Node, Panel } from '../types';
import { findDevice } from '../../catalog';
import { circ, dev } from '../tree';
import { arrangeFront, frontGroups, STANDARD_ENCLOSURES, suggestEnclosure, type FrontLayout } from '../front';
import { blankTemplates, instantiate, templates } from '../../templates';

const mk = (root: Node, over: Partial<Panel> = {}): Panel => ({
  id: 'p',
  name: 't',
  location: '',
  earthing: 'TN-C-S',
  supply: { type: 'grid', phases: 1, connectionSizeA: 40, voltage: 230 },
  root,
  ...over,
});
const c = (label = 'x') => circ({ label, loadType: 'other', powerW: 100, cable: { mm2: 2.5, cores: 3, lengthM: 10 }, phase: 'L1' });
const mcb = (a = 16, label = 'x') => dev(findDevice('mcb', { poles: 1, ratingA: a, curve: 'C' }), [c(label)]);
const rcd = (children: Node[]) => dev(findDevice('rcd', { poles: 2, ratingA: 40, rcdmA: 30, rcdType: 'A' }), children);
const spd = () => dev(findDevice('spd', {}));
const main = (children: Node[]) => dev(findDevice('mcb', { poles: 1, ratingA: 40, curve: 'C' }), children);
const contactor = (children: Node[] = []) => dev(findDevice('contactor', {}), children);

/** בלי חפיפות ובלי חריגה מרוחב השורה */
function assertValid(L: FrontLayout) {
  const occ = new Map<string, string>();
  for (const p of L.placed) {
    expect(p.col).toBeGreaterThanOrEqual(0);
    expect(p.col + p.modules).toBeLessThanOrEqual(L.modulesPerRow);
    for (let i = 0; i < p.modules; i++) {
      const k = `${p.row}:${p.col + i}`;
      expect(occ.has(k), `overlap at ${k}`).toBe(false);
      occ.set(k, p.nodeId);
    }
  }
}
const rowOf = (L: FrontLayout, id: string) => L.placed.find((p) => p.nodeId === id)!;

describe('frontGroups', () => {
  it('head = main + spd, then one group per rcd in tree order', () => {
    const a = [mcb(10, 'a1'), mcb(16, 'a2')];
    const b = [mcb(16, 'b1')];
    const root = main([spd(), rcd(a), rcd(b)]);
    const g = frontGroups(root);
    expect(g.map((x) => x.kind)).toEqual(['head', 'group', 'group']);
    expect(g[0].blocks.map((b) => b.device.type)).toEqual(['mcb', 'spd']);
    expect(g[1].blocks.map((b) => b.device.type)).toEqual(['rcd', 'mcb', 'mcb']);
    expect(g[1].blocks[1].circuitNos).toEqual([1]);
    expect(g[1].blocks[1].label).toBe('a1');
    expect(g[2].blocks[1].circuitNos).toEqual([3]);
  });
  it('contactors go to a separate control group', () => {
    const g = frontGroups(main([rcd([mcb(), contactor([c()])])]));
    expect(g.map((x) => x.kind)).toEqual(['head', 'group', 'control']);
    expect(g[2].blocks[0].device.type).toBe('contactor');
  });
  it('loose mcbs under main stay together as one group', () => {
    const g = frontGroups(main([mcb(), mcb()]));
    expect(g.map((x) => x.kind)).toEqual(['head', 'group']);
    expect(g[1].blocks).toHaveLength(2);
  });
});

describe('arrangeFront', () => {
  const root = () => main([spd(), rcd([mcb(), mcb(), mcb(), mcb()]), rcd([mcb(), mcb(), mcb()])]);

  it('main on top-right starts row 0 at col 0', () => {
    const p = mk(root());
    const L = arrangeFront(p, { rows: 2, modulesPerRow: 12 }, { mainV: 'top', mainH: 'right' });
    assertValid(L);
    expect(rowOf(L, p.root.id)).toMatchObject({ row: 0, col: 0 });
  });
  it('main on top-left ends at the last module', () => {
    const p = mk(root());
    const L = arrangeFront(p, { rows: 2, modulesPerRow: 12 }, { mainV: 'top', mainH: 'left' });
    assertValid(L);
    const m = rowOf(L, p.root.id);
    // ראשי (1) + מגן ברק (2) = 3 מודולים בקצה השמאלי
    expect(m).toMatchObject({ row: 0, col: 9 });
  });
  it('main centered on bottom row', () => {
    const p = mk(root());
    const L = arrangeFront(p, { rows: 3, modulesPerRow: 12 }, { mainV: 'bottom', mainH: 'center' });
    assertValid(L);
    const m = rowOf(L, p.root.id);
    expect(m.row).toBe(2);
    expect(m.col).toBe(Math.floor((12 - 3) / 2));
  });
  it('does not break an rcd group across rows when it fits in one', () => {
    const p = mk(root());
    const L = arrangeFront(p, { rows: 3, modulesPerRow: 12 }, { mainV: 'top', mainH: 'right', groupPerRow: false });
    assertValid(L);
    for (const g of [1, 2]) {
      const rows = new Set(L.placed.filter((x) => x.group === g).map((x) => x.row));
      expect(rows.size).toBe(1);
    }
    expect(L.overflowRows).toBe(0);
  });
  it('groupPerRow puts each rcd group on its own row', () => {
    const p = mk(root());
    const L = arrangeFront(p, { rows: 3, modulesPerRow: 12 }, { mainV: 'top', mainH: 'right', groupPerRow: true });
    assertValid(L);
    const rowsOf = (g: number) => [...new Set(L.placed.filter((x) => x.group === g).map((x) => x.row))];
    expect(rowsOf(0)).toEqual([0]);
    expect(rowsOf(1)).toEqual([1]);
    expect(rowsOf(2)).toEqual([2]);
  });
  it('controls on their own row', () => {
    const p = mk(main([rcd([mcb(), contactor([c()])])]));
    const L = arrangeFront(p, { rows: 3, modulesPerRow: 12 }, { mainV: 'top', mainH: 'right', controlsOwnRow: true });
    assertValid(L);
    const ct = L.placed.find((x) => x.role === 'control')!;
    const others = L.placed.filter((x) => x.role !== 'control').map((x) => x.row);
    expect(others).not.toContain(ct.row);
  });
  it('splits a group larger than a row and reports overflow', () => {
    const many = Array.from({ length: 14 }, () => mcb());
    const p = mk(main([rcd(many)]));
    const L = arrangeFront(p, { rows: 1, modulesPerRow: 12 }, { mainV: 'top', mainH: 'right' });
    assertValid(L);
    expect(L.overflowRows).toBeGreaterThan(0);
    expect(L.placed).toHaveLength(16);
  });
});

describe('suggestEnclosure', () => {
  it('smallest standard box with spare', () => {
    // 1 + 2 + 2 + 4 = 9 מודולים → 12 נותן 25% פנוי
    const p = mk(main([spd(), rcd([mcb(), mcb(), mcb(), mcb()])]));
    expect(suggestEnclosure(p, { sparePct: 20, mainH: 'right' })?.modules).toBe(12);
    // 9/13 → 31% פנוי (Pragma 1×13)
    expect(suggestEnclosure(p, { sparePct: 30, mainH: 'right' })?.modules).toBe(13);
    expect(suggestEnclosure(p, { sparePct: 40, mainH: 'right' })?.modules).toBe(18);
  });
  it('every template gets a valid arrangement in its suggested box', () => {
    for (const t of [...blankTemplates, ...templates]) {
      const p = instantiate(t);
      for (const mainV of ['top', 'bottom'] as const)
        for (const mainH of ['right', 'center', 'left'] as const) {
          const s = suggestEnclosure(p, { mainV, mainH });
          expect(s, `${t.id} ${mainV}-${mainH}`).toBeDefined();
          const L = arrangeFront(p, s!, { mainV, mainH });
          assertValid(L);
          expect(L.overflowRows).toBe(0);
          // כל רכיב בעץ מופיע פעם אחת
          expect(new Set(L.placed.map((x) => x.nodeId)).size).toBe(L.placed.length);
        }
    }
  });
  it('standard sizes are consistent', () => {
    for (const s of STANDARD_ENCLOSURES) {
      expect(s.rows * s.modulesPerRow).toBe(s.modules);
      expect(s.source).toBeTruthy();
    }
    expect(new Set(STANDARD_ENCLOSURES.map((s) => s.id)).size).toBe(STANDARD_ENCLOSURES.length);
    // מסודר לפי מספר מודולים — ההצעה לוקחת את הקטן שמתאים
    const m = STANDARD_ENCLOSURES.map((s) => s.modules);
    expect([...m].sort((a, b) => a - b)).toEqual(m);
    // 110 הוסר — לא נמצא דגם יצרן (גם לא ב-Hager)
    expect(STANDARD_ENCLOSURES.find((s) => s.modules === 110)).toBeUndefined();
  });
});
