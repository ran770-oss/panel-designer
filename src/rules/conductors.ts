/**
 * העמסת מוליכים לפי תקנות החשמל (העמסה והגנה על מוליכים מבודדים וכבלים במתח נמוך), התשע"ד-2014.
 * כל המספרים מגיעים מ-data/il-conductor-iz.json (עותק של הסקיל il-eu-electrical-standards). אין כאן ערכים.
 */
import type { Cable, Device } from '../model/types';
import raw from './data/il-conductor-iz.json';

interface Row {
  mm2: number;
  cu_1ph: number | null;
  cu_3ph: number | null;
  al_1ph: number | null;
  al_3ph: number | null;
}
interface Table {
  methods: string[];
  medium: 'air' | 'ground';
  ref_c: number;
  insulation_c: number;
  rows: Row[];
  anomalies?: string[];
}
interface Data {
  verified: boolean;
  /** תיאור כל שיטת התקנה לפי התוספת השלישית */
  methods: Record<string, string>;
  source: string;
  tables: Record<string, Table>;
  correction: {
    t1_air_temp: { by_c: Record<string, (number | null)[]> };
    t2_ground_temp: { by_c: Record<string, (number | null)[]> };
    t4_grouping: { n_circuits: number[]; rows: Record<string, (number | null)[]> };
    t5_buried_direct: { rows: Record<string, number[]> };
  };
  rules: {
    I2_factor: { mcb: number; adjustable_cb: number };
    max_breaker_by_size_70C: Record<string, number | string>;
    min_final_circuit_mm2: { cu: number; al: number };
  };
}

export const conductorData = raw as unknown as Data;
const D = conductorData;

/** מקור לכל כלל — מזהה לפי הסקיל + סעיף. הטקסט לתצוגה ב-he.refs */
export const REFS = {
  ibInIz: { source: 'IL-REG-LOAD-2014', section: '6(א)' },
  i2: { source: 'IL-REG-LOAD-2014', section: '6(א)' },
  shortcut: { source: 'IL-REG-LOAD-2014', section: '6(ו)' },
  minSection: { source: 'IL-REG-FINAL-1984', section: '9' },
} as const;
export type RefKey = keyof typeof REFS;

/** כל שיטות ההתקנה שמופיעות בטבלאות, לפי סדר האלף-בית העברי */
export const ALL_METHODS: string[] = (() => {
  const order = 'אבגדהוזחטיכל';
  const val = (m: string) => {
    const s = m.replace(/["׳']/g, '');
    const tens = { י: 10, כ: 20, ל: 30 }[s[0]] ?? 0;
    const ones = tens ? (s.length > 1 ? order.indexOf(s[1]) + 1 : 0) : order.indexOf(s[0]) + 1;
    return tens + ones;
  };
  const set = new Set(Object.values(D.tables).flatMap((t) => t.methods));
  return [...set].sort((a, b) => val(a) - val(b));
})();

export const GROUPING_ROWS = Object.keys(D.correction.t4_grouping.rows);
const BUNCHED = GROUPING_ROWS[0];

const withDefaults = (c: Cable) => ({
  material: c.material ?? 'cu',
  insulationC: c.insulationC ?? 70,
  method: c.method || undefined,
  groupedCircuits: Math.max(1, c.groupedCircuits ?? 1),
  grouping: c.grouping && GROUPING_ROWS.includes(c.grouping) ? c.grouping : BUNCHED,
  ambientC: c.ambientC,
});

/** הערך הבא בטבלה שגדול או שווה (מחמיר: טמפ' גבוהה יותר / יותר מעגלים) */
function ceilKey(keys: number[], v: number): number | undefined {
  return keys.find((k) => k >= v);
}

export interface IzResult {
  /** Iz מהטבלה (לפני מקדמים); undefined אם אין נתון */
  iz?: number;
  /** מכפלת מקדמי התיקון */
  factor: number;
  /** I'z = factor × Iz */
  izc?: number;
  /** הטבלאות שמהן נלקח הערך */
  tables: string[];
  medium?: 'air' | 'ground';
  /** לא נבחרה שיטה — נלקח המינימום מכל הטבלאות */
  conservative: boolean;
  /** סיבה לכך שאין תוצאה */
  missing?: 'size' | 'method' | 'temp';
  anomalies: string[];
}

/**
 * Iz ו-I'z לכבל. three = שלושה מוליכים עמוסים (מעגל תלת-פאזי).
 * כשאין שיטת התקנה — הערך הנמוך מכל הטבלאות באותו בידוד (מחמיר, ללא ניחוש).
 * כששיטה מופיעה בכמה טבלאות — הנמוך מביניהן.
 */
export function izFor(cable: Cable, three: boolean): IzResult {
  const c = withDefaults(cable);
  const col = `${c.material}_${three ? '3ph' : '1ph'}` as keyof Row;
  const candidates = Object.entries(D.tables).filter(
    ([, t]) => t.insulation_c === c.insulationC && (!c.method || t.methods.includes(c.method)),
  );
  const base: IzResult = { factor: 1, tables: [], conservative: !c.method, anomalies: [] };
  if (!candidates.length) return { ...base, missing: 'method' };

  let best: { id: string; t: Table; iz: number } | undefined;
  for (const [id, t] of candidates) {
    const v = t.rows.find((r) => r.mm2 === cable.mm2)?.[col] as number | null | undefined;
    if (v == null) continue;
    if (!best || v < best.iz) best = { id, t, iz: v };
  }
  if (!best) return { ...base, missing: 'size' };
  // הערות "נראה שגוי" שחלות בדיוק על התא שנבחר
  const anomalies = (best.t.anomalies ?? []).filter((a) => a.startsWith(`${cable.mm2}mm2 ${col}`));

  // מקדמי תיקון
  let factor = 1;
  const ins = c.insulationC === 90 ? 1 : 0;
  if (c.ambientC !== undefined) {
    const tbl = best.t.medium === 'air' ? D.correction.t1_air_temp.by_c : D.correction.t2_ground_temp.by_c;
    const key = ceilKey(Object.keys(tbl).map(Number).sort((a, b) => a - b), c.ambientC);
    const f = key === undefined ? null : tbl[String(key)][ins];
    if (f == null) return { ...base, iz: best.iz, tables: [best.id], medium: best.t.medium, missing: 'temp', anomalies };
    factor *= f;
  }
  if (c.groupedCircuits > 1) {
    if (best.t.medium === 'air') {
      const g = D.correction.t4_grouping;
      const row = g.rows[c.grouping];
      const idx = g.n_circuits.findIndex((n) => n >= c.groupedCircuits);
      // מעבר לטווח / תא ריק — המקדם האחרון הידוע (לפי הערת הטבלה)
      const vals = row.slice(0, idx === -1 ? row.length : idx + 1).filter((v): v is number => v != null);
      factor *= vals[vals.length - 1];
    } else {
      // טמון ישירות, צמודים (מרווח 0) — המחמיר
      const rows = D.correction.t5_buried_direct.rows;
      const keys = Object.keys(rows).map(Number).sort((a, b) => a - b);
      const key = ceilKey(keys, c.groupedCircuits) ?? keys[keys.length - 1];
      factor *= rows[String(key)][0];
    }
  }
  factor = Math.round(factor * 1000) / 1000;
  return {
    ...base,
    iz: best.iz,
    factor,
    izc: Math.round(best.iz * factor * 10) / 10,
    tables: [best.id],
    medium: best.t.medium,
    anomalies,
  };
}

/** מקדם I2 (זרם הפעולה המובטח) לפי סוג המבטח; undefined = רכיב שאינו מבטח (מנתק) */
export function i2Factor(type: Device['type']): number | undefined {
  const f = D.rules.I2_factor;
  if (type === 'mcb' || type === 'rcbo') return f.mcb;
  if (type === 'mccb' || type === 'mccb-rcd') return f.adjustable_cb;
  return undefined;
}

/** כלל הקיצור לנחושת 70°C (1.5 → 10A, 2.5 → 16A) */
export function shortcutMaxA(cable: Cable): number | undefined {
  const c = withDefaults(cable);
  if (c.material !== 'cu' || c.insulationC !== 70) return undefined;
  const v = D.rules.max_breaker_by_size_70C[String(cable.mm2)];
  return typeof v === 'number' ? v : undefined;
}

export function minSectionMm2(cable: Cable): number {
  return D.rules.min_final_circuit_mm2[withDefaults(cable).material];
}
