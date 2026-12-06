import { RCD_TYPES, type Device, type Node, type Panel } from '../model/types';
import { circuitCurrentA, listCircuits, phaseLoadsW, totalModules, walk } from '../model/tree';
import { he } from '../i18n/he';
import { REFS, conductorData, i2Factor, izFor, minSectionMm2, shortcutMaxA, type RefKey } from './conductors';
import rcdRequired from './data/rcd-required.json';
import limits from './data/limits.json';
import mounting from './data/mounting-height.json';

export type Severity = 'error' | 'warning';

export interface Reference {
  /** מזהה מקור לפי הסקיל il-eu-electrical-standards */
  source: string;
  section: string;
}

export interface Issue {
  ruleId: string;
  severity: Severity;
  message: string;
  nodeId?: string;
  /** הפניה לסעיף — מוצגת בסוגריים */
  ref?: Reference;
  /** false = הנתונים שעליהם נשען הכלל לא אומתו מול הנוסח הרשמי */
  verified?: boolean;
}

export interface Rule {
  id: string;
  title: string;
  severity: Severity;
  /** הפניה לסעיף בתקנות — null עד שיימצא מקור */
  reference: Reference | null;
  /** הנתונים אומתו מול הנוסח הרשמי */
  verified?: boolean;
  check(panel: Panel): Issue[];
}

const L = limits.values;
const OVERCURRENT: Device['type'][] = ['mcb', 'rcbo', 'mccb', 'mccb-rcd', 'main-switch'];
const RCD_ORDER: readonly string[] = RCD_TYPES;

const issue = (rule: Rule, message: string, nodeId?: string, severity = rule.severity): Issue => ({
  ruleId: rule.id,
  severity,
  message,
  nodeId,
  ref: rule.reference ?? undefined,
  verified: rule.verified ?? false,
});

const round1 = (x: number) => Math.round(x * 10) / 10;
/** I2 ≤ 1.45 × I'z */
export const i2Ok = (i2: number, izc: number) => i2 <= 1.45 * izc + 1e-9;

// ---------------------------------------------------------------

const protectionOf = (path: Node[]) =>
  path
    .slice()
    .reverse()
    .find((n): n is Extract<Node, { kind: 'device' }> => n.kind === 'device' && OVERCURRENT.includes(n.device.type));

const cableRule = (key: RefKey, id: string, severity: Severity, check: (this: Rule, panel: Panel) => Issue[]): Rule => ({
  id,
  title: he.rules[id as keyof typeof he.rules].title,
  severity,
  reference: REFS[key],
  verified: conductorData.verified,
  check,
});

/** Ib ≤ In ≤ I'z (תקנות העמסה 2014, תקנה 6(א)) */
export const cableIzRule: Rule = cableRule('ibInIz', 'cable.ib_in_iz', 'error', function (panel) {
  const t = he.rules['cable.ib_in_iz'];
  const out: Issue[] = [];
  for (const r of listCircuits(panel.root)) {
    const c = r.circuit;
    const prot = protectionOf(r.path);
    if (!prot) {
      out.push(issue(this, t.noProtection(c.label), r.node.id));
      continue;
    }
    const In = prot.device.ratingA;
    const ib = circuitCurrentA(c, panel.supply.voltage === 400 ? 230 : panel.supply.voltage);
    if (ib > In) out.push(issue(this, t.ibOverIn(c.label, round1(ib), In), r.node.id));
    const z = izFor(c.cable, c.phase === 'L123');
    if (z.izc === undefined) {
      out.push(issue(this, t.missing[z.missing ?? 'size'](c.label, c.cable.mm2), r.node.id, 'warning'));
      continue;
    }
    if (In > z.izc) {
      out.push(issue(this, t.inOverIz(c.label, he.deviceType[prot.device.type], In, c.cable.mm2, z.izc, z.conservative), r.node.id));
    }
    for (const a of z.anomalies) out.push(issue(this, t.anomaly(c.label, a), r.node.id, 'warning'));
  }
  return out;
});

/** I2 ≤ 1.45 × I'z (תקנה 6(א)). במא"ז ובמאמ"ת מתקיים כש-In ≤ I'z; נשאר כבדיקה מפורשת */
export const cableI2Rule: Rule = cableRule('i2', 'cable.i2_145', 'error', function (panel) {
  const out: Issue[] = [];
  for (const r of listCircuits(panel.root)) {
    const prot = protectionOf(r.path);
    if (!prot) continue;
    const f = i2Factor(prot.device.type);
    const z = izFor(r.circuit.cable, r.circuit.phase === 'L123');
    // כשה-In כבר גדול מ-I'z — השגיאה מדווחת ב-cable.ib_in_iz; לא לכפול
    if (f === undefined || z.izc === undefined || prot.device.ratingA > z.izc) continue;
    const i2 = f * prot.device.ratingA;
    if (!i2Ok(i2, z.izc)) out.push(issue(this, he.rules['cable.i2_145'].msg(r.circuit.label, round1(i2), round1(1.45 * z.izc)), r.node.id));
  }
  return out;
});

/** כלל הקיצור בדירה: נחושת 70°C — 1.5 ממ"ר עד 10A, 2.5 ממ"ר עד 16A (תקנה 6(ו)). חל רק על לוח דירתי */
export const cableShortcutRule: Rule = cableRule('shortcut', 'cable.max_breaker_1_5_2_5', 'warning', function (panel) {
  const out: Issue[] = [];
  if (panel.dwelling === false) return out;
  for (const r of listCircuits(panel.root)) {
    const prot = protectionOf(r.path);
    const max = shortcutMaxA(r.circuit.cable);
    if (!prot || max === undefined || prot.device.ratingA <= max) continue;
    out.push(issue(this, he.rules['cable.max_breaker_1_5_2_5'].msg(r.circuit.label, prot.device.ratingA, r.circuit.cable.mm2, max), r.node.id));
  }
  return out;
});

/** חתך מזערי במעגל סופי (תקנות מעגלים סופיים 1984, תקנה 9) */
export const cableMinSectionRule: Rule = cableRule('minSection', 'cable.min_section_final', 'error', function (panel) {
  const out: Issue[] = [];
  for (const r of listCircuits(panel.root)) {
    const min = minSectionMm2(r.circuit.cable);
    if (r.circuit.cable.mm2 < min) {
      out.push(issue(this, he.rules['cable.min_section_final'].msg(r.circuit.label, r.circuit.cable.mm2, min), r.node.id));
    }
  }
  return out;
});

export const rcdRequiredRule: Rule = {
  id: 'rcd-required',
  title: he.rules['rcd-required'].title,
  severity: 'error',
  reference: null,
  check(panel) {
    const t = he.rules['rcd-required'];
    const out: Issue[] = [];
    for (const r of listCircuits(panel.root)) {
      const req = rcdRequired.values.find((v) => v.loadType === r.circuit.loadType);
      if (!req) continue;
      const label = r.circuit.label;
      if (!r.rcd) {
        out.push(issue(this, t.missing(label), r.node.id));
        continue;
      }
      if (r.rcd.rcdmA === undefined) {
        out.push(issue(this, t.unknown(label), r.node.id, 'warning'));
      } else if (r.rcd.rcdmA > req.maxmA) {
        out.push(issue(this, t.sensitivity(label, r.rcd.rcdmA ?? 0, req.maxmA), r.node.id));
      }
      const minType = 'minType' in req ? (req.minType as string) : undefined;
      if (minType && RCD_ORDER.indexOf(r.rcd.rcdType ?? 'AC') < RCD_ORDER.indexOf(minType)) {
        out.push(issue(this, t.type(label, r.rcd.rcdType ?? 'AC', minType), r.node.id, 'warning'));
      }
    }
    return out;
  },
};

export const loadVsConnectionRule: Rule = {
  id: 'load-vs-connection',
  title: he.rules['load-vs-connection'].title,
  severity: 'warning',
  reference: null,
  check(panel) {
    const s = panel.supply;
    const capW = s.connectionSizeA * 230 * s.phases;
    const loads = phaseLoadsW(panel.root);
    const total = (loads.L1 + loads.L2 + loads.L3) * L.demandFactor.value;
    if (total > capW) {
      return [issue(this, he.rules['load-vs-connection'].msg((total / 1000).toFixed(1), (capW / 1000).toFixed(1)))];
    }
    return [];
  },
};

export const phaseBalanceRule: Rule = {
  id: 'phase-balance',
  title: he.rules['phase-balance'].title,
  severity: 'warning',
  reference: null,
  check(panel) {
    const t = he.rules['phase-balance'];
    if (panel.supply.phases === 1) {
      return listCircuits(panel.root)
        .filter((r) => r.circuit.phase === 'L123')
        .map((r) => issue(this, t.singleOn3(r.circuit.label), r.node.id, 'error'));
    }
    const p = phaseLoadsW(panel.root);
    const vals = [p.L1, p.L2, p.L3];
    const avg = (vals[0] + vals[1] + vals[2]) / 3;
    if (avg === 0) return [];
    const maxDev = Math.max(...vals.map((v) => Math.abs(v - avg))) / avg;
    const pct = Math.round(maxDev * 100);
    return pct > L.phaseImbalanceMaxPct.value ? [issue(this, t.msg(pct))] : [];
  },
};

export const selectivityRule: Rule = {
  id: 'selectivity',
  title: he.rules.selectivity.title,
  severity: 'warning',
  reference: null,
  check(panel) {
    const out: Issue[] = [];
    walk(panel.root, (n, anc) => {
      if (n.kind !== 'device' || !OVERCURRENT.includes(n.device.type)) return;
      const parent = anc
        .slice()
        .reverse()
        .find((a) => (a.kind === 'device' || a.kind === 'transfer') && OVERCURRENT.includes(a.device.type));
      if (!parent || (parent.kind !== 'device' && parent.kind !== 'transfer')) return;
      // מתחת למנתק מותר זרם שווה; מא"ז/מאמ"ת מתחת למא"ז/מאמ"ת חייב להיות קטן ממש (הגנת זרם יתר, לא פחת)
      const ok = parent.device.type === 'main-switch'
        ? n.device.ratingA <= parent.device.ratingA
        : n.device.ratingA < parent.device.ratingA;
      if (!ok) out.push(issue(this, he.rules.selectivity.msg(n.device.ratingA, parent.device.ratingA), n.id));
    });
    return out;
  },
};

/** זרם הקצר שכושר הניתוק צריך לעמוד בו: מה שהוזן, אחרת ברירת מחדל לפי מספר הפאזות */
export function shortCircuitNeedKA(panel: Panel): number {
  return panel.supply.shortCircuitKA ?? (panel.supply.phases === 3 ? L.defaultShortCircuitKA3P.value : L.defaultShortCircuitKA1P.value);
}

export const breakingCapacityRule: Rule = {
  id: 'breaking-capacity',
  title: he.rules['breaking-capacity'].title,
  severity: 'error',
  reference: null,
  check(panel) {
    const need = shortCircuitNeedKA(panel);
    const out: Issue[] = [];
    walk(panel.root, (n) => {
      if (n.kind !== 'device') return;
      if (n.device.breakingKA === undefined) {
        if (['mcb', 'mccb', 'mccb-rcd', 'rcbo'].includes(n.device.type)) {
          out.push(issue(this, he.rules['breaking-capacity'].unknown(he.deviceType[n.device.type]), n.id, 'warning'));
        }
        return;
      }
      if (n.device.breakingKA < need) out.push(issue(this, he.rules['breaking-capacity'].msg(n.device.breakingKA, need), n.id));
    });
    return out;
  },
};

export const enclosureModulesRule: Rule = {
  id: 'enclosure-modules',
  title: he.rules['enclosure-modules'].title,
  severity: 'error',
  reference: null,
  check(panel) {
    if (!panel.enclosure) return [];
    const cap = panel.enclosure.rows * panel.enclosure.modulesPerRow;
    const used = totalModules(panel.root);
    return used > cap ? [issue(this, he.rules['enclosure-modules'].msg(used, cap))] : [];
  },
};

/** גבולות גובה אמצעי ההפעלה ללוח: 50–200 ס"מ (16(ב)); בדירת מגורים לפחות 140 ס"מ (27(ד)) */
export function operatingHeightLimits(panel: Panel) {
  const g = mounting.general;
  const d = mounting.dwelling;
  const dwelling = panel.dwelling !== false;
  return {
    min: dwelling ? d.min : g.min,
    max: g.max,
    minRef: (dwelling ? d.ref : g.ref) as Reference,
    maxRef: g.ref as Reference,
    verified: g.verified && (!dwelling || d.verified),
  };
}

export const mcbHeightRule: Rule = {
  id: 'panel.operating_height',
  title: he.rules['panel.operating_height'].title,
  severity: 'error',
  reference: mounting.general.ref as Reference,
  verified: mounting.general.verified && mounting.dwelling.verified,
  check(panel) {
    if (!panel.mcbCenterCm) return [];
    const L = operatingHeightLimits(panel);
    const t = he.rules['panel.operating_height'];
    const dwelling = panel.dwelling !== false;
    const out: Issue[] = [];
    const heights = [panel.mcbCenterCm.top, panel.mcbCenterCm.bottom].filter((h): h is number => h !== undefined);
    for (const h of heights) {
      if (h > L.max) out.push({ ...issue(this, t.tooHigh(h, L.max)), ref: L.maxRef, verified: L.verified });
      if (h < L.min) out.push({ ...issue(this, t.tooLow(h, L.min, dwelling)), ref: L.minRef, verified: L.verified });
    }
    return out;
  },
};

export const transferInterlockRule: Rule = {
  id: 'transfer-interlock',
  title: he.rules['transfer-interlock'].title,
  severity: 'error',
  reference: null,
  check(panel) {
    const t = he.rules['transfer-interlock'];
    const out: Issue[] = [];
    walk(panel.root, (n) => {
      if (n.kind !== 'transfer') return;
      if (n.device.type !== 'ats' && n.device.type !== 'manual-transfer') out.push(issue(this, t.wrongDevice, n.id));
      if (n.sources.length < 2) out.push(issue(this, t.sources, n.id));
      if (!n.device.interlock) out.push(issue(this, t.noInterlock, n.id));
    });
    return out;
  },
};

export const rules: Rule[] = [
  cableIzRule,
  cableI2Rule,
  cableShortcutRule,
  cableMinSectionRule,
  rcdRequiredRule,
  loadVsConnectionRule,
  phaseBalanceRule,
  selectivityRule,
  breakingCapacityRule,
  enclosureModulesRule,
  mcbHeightRule,
  transferInterlockRule,
];

export function runRules(panel: Panel): Issue[] {
  return rules.flatMap((r) => r.check(panel));
}

/** האם יש בקבצי הנתונים ערכים שלא אומתו */
export function hasUnverifiedData(): boolean {
  const vals = [
    conductorData.verified,
    mounting.general.verified,
    mounting.dwelling.verified,
    ...rcdRequired.values.map((v) => v.verified),
    ...Object.values(L).map((v) => v.verified),
  ];
  return vals.some((v) => !v);
}


/** טקסט ההפניה לתצוגה: "תקנות העמסה 2014, תקנה 6(א)" */
export function refLabel(ref: Reference): string {
  return he.refText(he.refs[ref.source] ?? ref.source, ref.section);
}
