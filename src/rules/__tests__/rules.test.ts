import { describe, expect, it } from 'vitest';
import type { Cable, LoadType, Node, Panel, Phase } from '../../model/types';
import { findDevice } from '../../catalog';
import { circ, dev } from '../../model/tree';
import {
  breakingCapacityRule,
  cableI2Rule,
  cableIzRule,
  cableMinSectionRule,
  cableShortcutRule,
  i2Ok,
  refLabel,
  enclosureModulesRule,
  loadVsConnectionRule,
  mcbHeightRule,
  phaseBalanceRule,
  rcdRequiredRule,
  rules,
  runRules,
  selectivityRule,
  transferInterlockRule,
} from '../engine';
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
const c = (loadType: LoadType, powerW: number, mm2: number, phase: Phase | 'L123' = 'L1') =>
  circ({ label: 'x', loadType, powerW, cable: { mm2, cores: 3, lengthM: 10 }, phase });
const mcb = (a: number, children: Node[], poles = 1, brand = 'גנרי') =>
  dev(findDevice('mcb', { poles, ratingA: a, curve: 'C' }, brand), children);
const rcd = (children: Node[], mA = 30, t: 'A' | 'AC' = 'A', poles = 2) =>
  dev(findDevice('rcd', { poles, ratingA: 40, rcdmA: mA, rcdType: t }), children);
const main = (a: number, children: Node[], poles = 1) => dev(findDevice('main-switch', { poles, ratingA: a }), children);

const cx = (mm2: number, extra: Partial<Cable> = {}) =>
  circ({ label: 'x', loadType: 'other', powerW: 100, cable: { mm2, cores: 3, lengthM: 10, ...extra }, phase: 'L1' });

describe('cable.ib_in_iz', () => {
  it('passes when breaker fits cable', () => {
    expect(cableIzRule.check(mk(main(40, [mcb(16, [c('other', 1000, 2.5)])])))).toEqual([]);
  });
  it("flags breaker above I'z (conservative table when no method)", () => {
    // 1.5 ממ"ר נחושת 70°C חד-פאזי: המינימום בטבלאות 13A
    const r = cableIzRule.check(mk(main(40, [mcb(16, [c('other', 1000, 1.5)])])));
    expect(r).toHaveLength(1);
    expect(r[0].severity).toBe('error');
    expect(r[0].message).toContain('13');
  });
  it('uses the chosen installation method', () => {
    // שיטה י"ב → טבלה 70.5: 2.5 ממ"ר = 25A
    expect(cableIzRule.check(mk(main(40, [mcb(25, [cx(2.5, { method: 'י"ב' })])])))).toEqual([]);
    expect(cableIzRule.check(mk(main(40, [mcb(32, [cx(2.5, { method: 'י"ב' })])])))).toHaveLength(1);
  });
  it('flags load current above breaker (Ib > In)', () => {
    const r = cableIzRule.check(mk(main(40, [mcb(10, [c('other', 3000, 2.5)])])));
    expect(r).toHaveLength(1);
    expect(r[0].message).toContain('13');
  });
  it('flags circuit with no overcurrent protection', () => {
    expect(cableIzRule.check(mk(rcd([c('other', 100, 2.5)])))).toHaveLength(1);
  });
  it('warns on cable size missing from table', () => {
    const r = cableIzRule.check(mk(main(40, [mcb(16, [c('other', 100, 3)])])));
    expect(r[0].severity).toBe('warning');
  });
  it('carries a section reference and an unverified flag', () => {
    const [i] = cableIzRule.check(mk(main(40, [mcb(16, [c('other', 1000, 1.5)])])));
    expect(i.ref).toEqual({ source: 'IL-REG-LOAD-2014', section: '6(א)' });
    expect(i.verified).toBe(false);
    expect(refLabel(i.ref!)).toBe('תקנות העמסה 2014, תקנה 6(א)');
  });
});

describe('cable.i2_145', () => {
  it("I2 ≤ 1.45·I'z", () => {
    expect(i2Ok(1.45 * 16, 16)).toBe(true);
    expect(i2Ok(1.75 * 16, 16)).toBe(false);
  });
  it("MCB that fits I'z also passes I2", () => {
    expect(cableI2Rule.check(mk(main(40, [mcb(16, [c('other', 1000, 2.5)])])))).toEqual([]);
  });
});

describe('cable.max_breaker_1_5_2_5', () => {
  it('flags 20A on 2.5mm² copper 70°C even when the table allows it', () => {
    const r = cableShortcutRule.check(mk(main(40, [mcb(20, [cx(2.5, { method: 'י"ב' })])])));
    expect(r).toHaveLength(1);
    expect(r[0].ref?.section).toBe('6(ו)');
  });
  it('applies only to dwellings (unset = dwelling)', () => {
    const root = main(40, [mcb(20, [cx(2.5, { method: 'י"ב' })])]);
    expect(cableShortcutRule.check(mk(root, { dwelling: true }))).toHaveLength(1);
    expect(cableShortcutRule.check(mk(root, { dwelling: false }))).toEqual([]);
  });
  it('commercial template is not a dwelling, apartment template is', () => {
    expect(templates.find((t) => t.id === 'commercial-small')!.panel.dwelling).toBe(false);
    expect(templates.find((t) => t.id === 'apartment-1p')!.panel.dwelling).toBe(true);
  });
  it('does not apply to 90°C insulation', () => {
    expect(cableShortcutRule.check(mk(main(40, [mcb(20, [cx(2.5, { method: 'י"ב', insulationC: 90 })])])))).toEqual([]);
  });
});

describe('cable.min_section_final', () => {
  it('passes 1.5mm² copper', () => {
    expect(cableMinSectionRule.check(mk(main(40, [mcb(10, [cx(1.5)])])))).toEqual([]);
  });
  it('flags 1mm² copper and 4mm² aluminium', () => {
    expect(cableMinSectionRule.check(mk(main(40, [mcb(6, [cx(1)])])))).toHaveLength(1);
    const r = cableMinSectionRule.check(mk(main(40, [mcb(16, [cx(4, { material: 'al' })])])));
    expect(r).toHaveLength(1);
    expect(r[0].ref?.source).toBe('IL-REG-FINAL-1984');
  });
});

describe('rcd-required', () => {
  it('flags sockets without RCD', () => {
    expect(rcdRequiredRule.check(mk(main(40, [mcb(16, [c('sockets', 1000, 2.5)])])))).toHaveLength(1);
  });
  it('passes sockets under 30mA RCD', () => {
    expect(rcdRequiredRule.check(mk(main(40, [rcd([mcb(16, [c('sockets', 1000, 2.5)])])])))).toEqual([]);
  });
  it('flags 300mA where 30mA needed', () => {
    expect(rcdRequiredRule.check(mk(main(40, [rcd([mcb(16, [c('sockets', 1000, 2.5)])], 300)])))).toHaveLength(1);
  });
  it('warns on AC-type RCD for EV charger', () => {
    const r = rcdRequiredRule.check(mk(main(40, [rcd([mcb(16, [c('ev-charger', 3000, 2.5)])], 30, 'AC')])));
    expect(r).toHaveLength(1);
    expect(r[0].severity).toBe('warning');
  });
  it('ignores load types with no requirement', () => {
    expect(rcdRequiredRule.check(mk(main(40, [mcb(16, [c('other', 1000, 2.5)])])))).toEqual([]);
  });
});

describe('load-vs-connection', () => {
  it('passes under capacity', () => {
    expect(loadVsConnectionRule.check(mk(main(40, [mcb(16, [c('other', 5000, 2.5)])])))).toEqual([]);
  });
  it('flags over capacity', () => {
    const root = main(40, [mcb(32, [c('other', 20000, 6)])]);
    expect(loadVsConnectionRule.check(mk(root))).toHaveLength(1);
  });
  it('ignores PV generation in load sum', () => {
    const root = main(40, [mcb(32, [c('pv-inverter', 50000, 6)])]);
    expect(loadVsConnectionRule.check(mk(root))).toEqual([]);
  });
});

describe('phase-balance', () => {
  const p3 = { supply: { type: 'grid' as const, phases: 3 as const, connectionSizeA: 40, voltage: 400 } };
  it('passes balanced 3-phase panel', () => {
    const root = main(40, [mcb(16, [c('other', 1000, 2.5, 'L1')]), mcb(16, [c('other', 1000, 2.5, 'L2')]), mcb(16, [c('other', 1000, 2.5, 'L3')])], 3);
    expect(phaseBalanceRule.check(mk(root, p3))).toEqual([]);
  });
  it('flags unbalanced 3-phase panel', () => {
    const root = main(40, [mcb(16, [c('other', 3000, 2.5, 'L1')]), mcb(16, [c('other', 500, 2.5, 'L2')])], 3);
    expect(phaseBalanceRule.check(mk(root, p3))).toHaveLength(1);
  });
  it('flags 3-phase circuit on single-phase panel', () => {
    const r = phaseBalanceRule.check(mk(main(40, [mcb(16, [c('other', 3000, 2.5, 'L123')])])));
    expect(r[0].severity).toBe('error');
  });
});

describe('selectivity', () => {
  it('passes descending ratings', () => {
    expect(selectivityRule.check(mk(main(40, [mcb(32, [mcb(16, [c('other', 100, 2.5)])])])))).toEqual([]);
  });
  it('flags equal MCB below MCB', () => {
    expect(selectivityRule.check(mk(main(40, [mcb(16, [mcb(16, [c('other', 100, 2.5)])])])))).toHaveLength(1);
  });
  it('flags MCB above main switch rating', () => {
    expect(selectivityRule.check(mk(main(25, [mcb(32, [c('other', 100, 6)])])))).toHaveLength(1);
  });
  it('looks through RCDs to the upstream breaker', () => {
    expect(selectivityRule.check(mk(main(25, [rcd([mcb(32, [c('other', 100, 6)])])])))).toHaveLength(1);
  });
});

describe('breaking-capacity', () => {
  it('passes 6kA on default single-phase', () => {
    expect(breakingCapacityRule.check(mk(main(40, [mcb(16, [c('other', 100, 2.5)])])))).toEqual([]);
  });
  it('flags 6kA breaker on 10kA supply', () => {
    const p = mk(main(40, [mcb(16, [c('other', 100, 2.5)])]), {
      supply: { type: 'grid', phases: 1, connectionSizeA: 40, voltage: 230, shortCircuitKA: 10 },
    });
    expect(breakingCapacityRule.check(p)).toHaveLength(1);
  });
});

describe('enclosure-modules', () => {
  it('passes when modules fit', () => {
    expect(enclosureModulesRule.check(mk(main(40, [mcb(16, [])]), { enclosure: { rows: 1, modulesPerRow: 12 } }))).toEqual([]);
  });
  it('flags overflow', () => {
    const root = main(40, Array.from({ length: 12 }, () => mcb(16, [])));
    expect(enclosureModulesRule.check(mk(root, { enclosure: { rows: 1, modulesPerRow: 12 } }))).toHaveLength(1);
  });
  it('skips when no enclosure defined', () => {
    expect(enclosureModulesRule.check(mk(main(40, [])))).toEqual([]);
  });
});

describe('panel.mcb_height', () => {
  const at = (top?: number, bottom?: number, dwelling?: boolean) =>
    mk(main(40, []), { mcbCenterCm: { top, bottom }, dwelling });
  it('passes 140–200cm in a dwelling, edges included', () => {
    expect(mcbHeightRule.check(at(200, 140))).toEqual([]);
  });
  it('flags top row above 200cm and bottom row below 140cm', () => {
    expect(mcbHeightRule.check(at(205, 150))).toHaveLength(1);
    expect(mcbHeightRule.check(at(190, 120))).toHaveLength(1);
    expect(mcbHeightRule.check(at(210, 130))).toHaveLength(2);
  });
  it('non-dwelling panels: 50–200cm (16(ב))', () => {
    expect(mcbHeightRule.check(at(200, 50, false))).toEqual([]);
    const r = mcbHeightRule.check(at(230, 40, false));
    expect(r).toHaveLength(2);
    expect(r.every((i) => i.ref?.section === '16(ב)')).toBe(true);
  });
  it('dwelling minimum cites 27(ד), maximum cites 16(ב)', () => {
    const [low] = mcbHeightRule.check(at(130));
    expect(low.ref).toEqual({ source: 'IL-REG-PANEL-1991', section: '27(ד)' });
    expect(refLabel(low.ref!)).toBe('תקנות התקנת לוחות 1991, תקנה 27(ד)');
    expect(mcbHeightRule.check(at(210))[0].ref?.section).toBe('16(ב)');
  });
  it('skips when no height entered', () => {
    expect(mcbHeightRule.check(mk(main(40, [])))).toEqual([]);
  });
  it('is marked unverified', () => {
    expect(mcbHeightRule.check(at(250))[0].verified).toBe(false);
  });
});

describe('transfer-interlock', () => {
  const grid = { type: 'grid' as const, phases: 3 as const, connectionSizeA: 40, voltage: 400 };
  const gen = { ...grid, type: 'generator' as const };
  const tr = (interlock: boolean, sources = [grid, gen]): Node => ({
    id: 't',
    kind: 'transfer',
    sources,
    device: { ...findDevice('ats', { poles: 4, ratingA: 63 }), interlock },
    child: main(40, [], 3),
  });
  it('passes ATS with interlock and two sources', () => {
    expect(transferInterlockRule.check(mk(tr(true)))).toEqual([]);
  });
  it('flags missing interlock', () => {
    expect(transferInterlockRule.check(mk(tr(false)))).toHaveLength(1);
  });
  it('flags single source', () => {
    expect(transferInterlockRule.check(mk(tr(true, [grid])))).toHaveLength(1);
  });
});

describe('rule registry', () => {
  it('every rule has id, Hebrew title and severity', () => {
    for (const r of rules) {
      expect(r.id).toBeTruthy();
      expect(r.title).toMatch(/[֐-׿]/);
      expect(['error', 'warning']).toContain(r.severity);
    }
  });
});

describe('blank panels', () => {
  for (const t of blankTemplates) {
    it(`${t.title}: main MCB only, no circuits, no issues`, () => {
      const root = t.panel.root;
      expect(root.kind === 'device' && root.device.type).toBe('mcb');
      expect(root.kind === 'device' && root.device.poles).toBe(t.panel.supply.phases);
      expect(root.kind === 'device' && root.children).toEqual([]);
      expect(runRules(t.panel)).toEqual([]);
    });
  }
  it('instantiates with fresh ids', () => {
    const a = instantiate(blankTemplates[0]);
    expect(a.root.id).not.toBe(instantiate(blankTemplates[0]).root.id);
  });
});

describe('templates', () => {
  it('there are six templates', () => expect(templates).toHaveLength(6));
  for (const t of templates) {
    it(`${t.title} has no issues`, () => {
      expect(runRules(t.panel)).toEqual([]);
    });
  }
});

describe('new RCD device types', () => {
  const sockets = () => mcb(16, [c('sockets', 1000, 2.5)]);
  it('main breaker with RCD protects circuits below it', () => {
    const d = findDevice('mccb-rcd', { poles: 4, ratingA: 160, rcdmA: 30 }, 'Hager');
    expect(rcdRequiredRule.check(mk(dev(d, [sockets()])))).toEqual([]);
  });
  it('main breaker with RCD is an overcurrent device for selectivity', () => {
    const d = findDevice('mccb-rcd', { poles: 4, ratingA: 160 }, 'Hager');
    expect(selectivityRule.check(mk(dev({ ...d, ratingA: 16 }, [sockets()])))).toHaveLength(1);
  });
  it('external relay with 30mA protects circuits below it', () => {
    const relay = { ...findDevice('el-relay', {}, 'Schneider'), rcdmA: 30 };
    expect(rcdRequiredRule.check(mk(dev(relay, [main(40, [sockets()])])))).toEqual([]);
  });
  it('unknown sensitivity gives a warning, not a pass', () => {
    const d = { ...findDevice('mccb-rcd', { poles: 4, ratingA: 160 }, 'Hager'), rcdmA: undefined };
    const r = rcdRequiredRule.check(mk(dev(d, [sockets()])));
    expect(r).toHaveLength(1);
    expect(r[0].severity).toBe('warning');
  });
  it('A-SI satisfies type A requirement', () => {
    const asi = { ...findDevice('rcd', { poles: 2, ratingA: 40, rcdmA: 30, rcdType: 'A' }), rcdType: 'A-SI' as const };
    expect(rcdRequiredRule.check(mk(main(40, [dev(asi, [mcb(16, [c('ev-charger', 3000, 2.5)])])])))).toEqual([]);
  });
});
