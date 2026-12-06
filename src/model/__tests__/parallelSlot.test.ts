import { describe, expect, it } from 'vitest';
import { circ, dev, parallelSlot } from '../tree';
import { findDevice } from '../../catalog';
import type { Node } from '../types';

const c = () => circ({ label: 'x', loadType: 'other', powerW: 0, cable: { mm2: 2.5, cores: 3, lengthM: 10 }, phase: 'L1' });
const mcb = (children: Node[] = [c()]) => dev(findDevice('mcb', { poles: 1, ratingA: 16, curve: 'C' }), children);

function panel() {
  const m1 = mcb();
  const m2 = mcb();
  const rcd = dev(findDevice('rcd', { poles: 2, ratingA: 40, rcdmA: 30, rcdType: 'A' }), [m1, m2]);
  const root = dev(findDevice('mcb', { poles: 1, ratingA: 40, curve: 'C' }), [rcd]);
  return { root, rcd, m1, m2 };
}

describe('הוספה במקביל', () => {
  it('מא"ז סופי נבחר → אח שלו מיד אחריו (לא בטור מתחתיו)', () => {
    const { root, rcd, m1 } = panel();
    expect(parallelSlot(root, m1.id)).toEqual({ parentId: rcd.id, index: 1 });
  });

  it('מעגל נבחר → ליד המא"ז שלו', () => {
    const { root, rcd, m2 } = panel();
    const cid = (m2 as Extract<Node, { kind: 'device' }>).children[0].id;
    expect(parallelSlot(root, cid)).toEqual({ parentId: rcd.id, index: 2 });
  });

  it('פחת נבחר → בן נוסף שלו', () => {
    const { root, rcd } = panel();
    expect(parallelSlot(root, rcd.id)).toEqual({ parentId: rcd.id });
  });

  it('לוח ריק: הראשי עם מעגל בלבד → מתחת לראשי', () => {
    const root = mcb();
    expect(parallelSlot(root, root.id)).toEqual({ parentId: root.id });
  });
});
