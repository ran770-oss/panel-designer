import type { Panel } from '../model/types';
import { cloneWithNewIds, dev, uid } from '../model/tree';
import { findDevice, findItem } from '../catalog';
import { he } from '../i18n/he';
import limits from '../rules/data/limits.json';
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

/** לוח ריק: מא"ז ראשי גנרי C40A בלבד (1P או 3P). גודל החיבור והרכיבים — בעריכה */
const ka = (phases: 1 | 3) =>
  phases === 3 ? limits.values.defaultShortCircuitKA3P.value : limits.values.defaultShortCircuitKA1P.value;

/**
 * מא"ז ראשי C40A עם כושר ניתוק לפחות כזרם הקצר המשוער ברירת המחדל.
 * בקטלוג הגנרי אין 3P עם 10kA — אז כמו בתבנית הבית התלת-פאזי: Schneider.
 */
function mainMcb(phases: 1 | 3) {
  const q = { poles: phases, ratingA: 40, curve: 'C' as const, minBreakingKA: ka(phases) };
  return findItem('mcb', q, 'גנרי') ? findDevice('mcb', q, 'גנרי') : findDevice('mcb', q, 'Schneider');
}

function blank(phases: 1 | 3): Template {
  const t = he.ui.blankPanel;
  return {
    id: `blank-${phases}p`,
    title: phases === 1 ? t.title1 : t.title3,
    description: t.description(phases),
    panel: {
      id: `blank-${phases}p`,
      name: t.panelName,
      location: '',
      supply: { type: 'grid', phases, connectionSizeA: 40, voltage: phases === 3 ? 400 : 230 },
      earthing: 'TN-C-S',
      dwelling: true,
      root: dev(mainMcb(phases)),
    },
  };
}

export const blankTemplates: Template[] = [blank(1), blank(3)];

/** עותק עצמאי של תבנית עם מזהים חדשים */
export function instantiate(t: Template): Panel {
  return { ...structuredClone(t.panel), id: uid('p'), root: cloneWithNewIds(t.panel.root) };
}
