import type { Device, Node } from './types';

/**
 * חתך כבל ברירת מחדל ביציאה לפי זרם המפסק (נחושת) — הגדרת המשתמש (6.12.2026):
 * עד 10A → 1.5, 16A → 2.5, 20A → 4, 25A → 6, 32–40A → 10, 50–63A → 16, 80A → 25 ממ"ר.
 * זו נקודת התחלה בלבד; הבדיקות (Iz, 1.45) עדיין רצות על הערך שנבחר.
 */
const TABLE: [maxA: number, mm2: number][] = [
  [10, 1.5],
  [16, 2.5],
  [20, 4],
  [25, 6],
  [40, 10],
  [63, 16],
  [80, 25],
];

export function defaultCableMm2(ratingA: number): number | undefined {
  return TABLE.find(([a]) => ratingA <= a)?.[1];
}

const PROTECTS = new Set(['mcb', 'rcbo', 'mccb', 'mccb-rcd']);

/**
 * עדכון רכיב בעץ. כשזרם מפסק משתנה — מעגלי היציאה שלו שהיו על חתך ברירת המחדל הישן
 * עוברים לחתך החדש. חתך שהמשתמש שינה ידנית נשאר כמו שהוא.
 */
export function withDevice(n: Node, device: Device): Node {
  if (n.kind !== 'device') return n.kind === 'transfer' ? { ...n, device } : n;
  const old = n.device;
  if (old.ratingA === device.ratingA || !PROTECTS.has(device.type)) return { ...n, device };
  const from = defaultCableMm2(old.ratingA);
  const to = defaultCableMm2(device.ratingA);
  if (to === undefined) return { ...n, device };
  const children = n.children.map((c) =>
    c.kind === 'circuit' && c.circuit.cable.mm2 === from ? { ...c, circuit: { ...c.circuit, cable: { ...c.circuit.cable, mm2: to } } } : c,
  );
  return { ...n, device, children };
}
