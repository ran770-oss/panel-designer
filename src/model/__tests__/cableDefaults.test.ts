import { describe, expect, it } from 'vitest';
import { defaultCableMm2, withDevice } from '../cableDefaults';
import { findDevice } from '../../catalog';
import type { Node } from '../types';

describe('חתך כבל ברירת מחדל לפי זרם המפסק', () => {
  it('הטבלה של המשתמש', () => {
    expect([6, 10, 16, 20, 25, 32, 40, 50, 63, 80].map(defaultCableMm2)).toEqual([1.5, 1.5, 2.5, 4, 6, 10, 10, 16, 16, 25]);
    expect(defaultCableMm2(100)).toBeUndefined();
  });

  const node = (ratingA: number, mm2: number): Node => ({
    id: 'd',
    kind: 'device',
    device: findDevice('mcb', { poles: 1, ratingA, curve: 'C' }),
    children: [{ id: 'c', kind: 'circuit', circuit: { id: 'c', label: 'x', loadType: 'other', powerW: 0, phase: 'L1', cable: { mm2, cores: 3, lengthM: 10 } } }],
  });
  const mm2Of = (n: Node) => (n.kind === 'device' && n.children[0].kind === 'circuit' ? n.children[0].circuit.cable.mm2 : NaN);

  it('שינוי זרם מעדכן חתך שהיה על ברירת המחדל', () => {
    expect(mm2Of(withDevice(node(16, 2.5), findDevice('mcb', { poles: 1, ratingA: 25, curve: 'C' })))).toBe(6);
  });

  it('חתך שנבחר ידנית לא משתנה', () => {
    expect(mm2Of(withDevice(node(16, 4), findDevice('mcb', { poles: 1, ratingA: 25, curve: 'C' })))).toBe(4);
  });
});
