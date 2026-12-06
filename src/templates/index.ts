import type { Panel } from '../model/types';
import { cloneWithNewIds, uid } from '../model/tree';
import apartment from './apartment-1p.json';
import house from './house-3p.json';
import commercial from './commercial-small.json';
import generator from './generator-ats.json';
import pv from './pv-battery.json';
import ev from './ev-charger.json';

export interface Template {
  id: string;
  title: string;
  description: string;
  panel: Panel;
}

export const templates = [apartment, house, commercial, generator, pv, ev] as unknown as Template[];

/** עותק עצמאי של תבנית עם מזהים חדשים */
export function instantiate(t: Template): Panel {
  return { ...structuredClone(t.panel), id: uid('p'), root: cloneWithNewIds(t.panel.root) };
}
