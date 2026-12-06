import type { Circuit, Device, Node, Panel, Phase } from './types';

let counter = 0;
export function uid(prefix = 'n'): string {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function childrenOf(n: Node): Node[] {
  switch (n.kind) {
    case 'device':
    case 'group':
      return n.children;
    case 'transfer':
      return [n.child];
    case 'circuit':
      return [];
  }
}

export function walk(root: Node, fn: (n: Node, ancestors: Node[]) => void, ancestors: Node[] = []): void {
  fn(root, ancestors);
  for (const c of childrenOf(root)) walk(c, fn, [...ancestors, root]);
}

export function findNode(root: Node, id: string): Node | undefined {
  let found: Node | undefined;
  walk(root, (n) => {
    if (n.id === id) found = n;
  });
  return found;
}

export function ancestorsOf(root: Node, id: string): Node[] {
  let res: Node[] = [];
  walk(root, (n, anc) => {
    if (n.id === id) res = anc;
  });
  return res;
}

/** מיפוי עץ אימיוטבילי */
export function mapTree(n: Node, fn: (n: Node) => Node): Node {
  const m = fn(n);
  switch (m.kind) {
    case 'device':
    case 'group':
      return { ...m, children: m.children.map((c) => mapTree(c, fn)) };
    case 'transfer':
      return { ...m, child: mapTree(m.child, fn) };
    case 'circuit':
      return m;
  }
}

export function updateNode(root: Node, id: string, patch: (n: Node) => Node): Node {
  return mapTree(root, (n) => (n.id === id ? patch(n) : n));
}

export function canHaveChildren(n: Node): boolean {
  return n.kind === 'device' || n.kind === 'group';
}

export function addChild(root: Node, parentId: string, child: Node, index?: number): Node {
  return updateNode(root, parentId, (n) => {
    if (n.kind !== 'device' && n.kind !== 'group') return n;
    const children = [...n.children];
    children.splice(index ?? children.length, 0, child);
    return { ...n, children };
  });
}

export function removeNode(root: Node, id: string): Node {
  if (root.id === id) return root; // לא מוחקים את השורש
  return mapTree(root, (n) => {
    if (n.kind === 'device' || n.kind === 'group') {
      return { ...n, children: n.children.filter((c) => c.id !== id) };
    }
    return n;
  });
}

/** מפסק סופי: מגן על מעגלים בלבד (לא מזין רכיבים אחרים) */
const FINAL = new Set(['mcb', 'rcbo', 'mccb', 'mccb-rcd', 'contactor']);
export function isFinalBreaker(n: Node): boolean {
  return n.kind === 'device' && FINAL.has(n.device.type) && n.children.every((c) => c.kind === 'circuit');
}

/**
 * היכן להוסיף מפסק/פחת חדש — תמיד במקביל:
 * מעגל או מפסק סופי נבחרו → ליד אותו מפסק (אח שלו, מיד אחריו);
 * פחת / ראשי / קבוצה / מפסק מזין → כבן נוסף שלו, במקביל לבנים הקיימים.
 */
export function parallelSlot(root: Node, selId: string): { parentId: string; index?: number } | undefined {
  const sel = findNode(root, selId);
  if (!sel) return undefined;
  let anchor: Node = sel;
  let anc = ancestorsOf(root, selId);
  if (sel.kind === 'circuit') {
    const prot = anc.at(-1);
    if (!prot) return undefined;
    if (!isFinalBreaker(prot)) return { parentId: prot.id, index: childrenOf(prot).indexOf(sel) + 1 };
    anchor = prot;
    anc = anc.slice(0, -1);
  }
  if (anchor.id !== root.id && isFinalBreaker(anchor)) {
    const parent = anc.at(-1);
    if (parent && canHaveChildren(parent)) return { parentId: parent.id, index: childrenOf(parent).indexOf(anchor) + 1 };
  }
  return canHaveChildren(anchor) ? { parentId: anchor.id } : undefined;
}

/** הזזת צומת למעלה/למטה בין אחיו */
export function moveSibling(root: Node, id: string, delta: -1 | 1): Node {
  return mapTree(root, (n) => {
    if (n.kind !== 'device' && n.kind !== 'group') return n;
    const i = n.children.findIndex((c) => c.id === id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= n.children.length) return n;
    const children = [...n.children];
    [children[i], children[j]] = [children[j], children[i]];
    return { ...n, children };
  });
}

/** שכפול עמוק עם מזהים חדשים */
export function cloneWithNewIds(n: Node): Node {
  return mapTree(structuredClone(n), (m) =>
    m.kind === 'circuit' ? { ...m, id: uid('c'), circuit: { ...m.circuit, id: uid('cir') } } : { ...m, id: uid() },
  );
}

// ---- בונים (משמשים תבניות ועורך) ----

export const dev = (device: Device, children: Node[] = []): Node => ({ id: uid(), kind: 'device', device, children });
export const group = (children: Node[], topology: 'series' | 'parallel' = 'parallel'): Node => ({
  id: uid(),
  kind: 'group',
  topology,
  children,
});
export const circ = (c: Omit<Circuit, 'id'>): Node => ({ id: uid('c'), kind: 'circuit', circuit: { ...c, id: uid('cir') } });

// ---- גזירות מהעץ ----

export interface CircuitRow {
  no: number;
  node: Extract<Node, { kind: 'circuit' }>;
  circuit: Circuit;
  /** ההגנה הישירה (ה-device הקרוב) */
  protection?: Device;
  /** הפחת שמגן על המעגל (אם יש) */
  rcd?: Device;
  path: Node[];
}

/** רכיבים שמספקים הגנת פחת למה שמתחתיהם */
export const RCD_DEVICE_TYPES: Device['type'][] = ['rcd', 'rcbo', 'mccb-rcd', 'el-relay'];
export const isRcd = (d: Device) => RCD_DEVICE_TYPES.includes(d.type);

/** תיאור רגישות פחת לפלט: "30mA A", "300mA A S", או "?mA" כשלא ידוע */
export const rcdText = (d: Device) => `${d.rcdmA ?? '?'}mA ${d.rcdType ?? ''}${d.rcdDelayed ? ' S' : ''}`.trim();

export function nearestDevice(ancestors: Node[]): Device | undefined {
  for (let i = ancestors.length - 1; i >= 0; i--) {
    const a = ancestors[i];
    if (a.kind === 'device') return a.device;
  }
  return undefined;
}

export function rcdOf(ancestors: Node[]): Device | undefined {
  for (let i = ancestors.length - 1; i >= 0; i--) {
    const a = ancestors[i];
    if (a.kind === 'device' && isRcd(a.device)) return a.device;
  }
  return undefined;
}

export function listCircuits(root: Node): CircuitRow[] {
  const rows: CircuitRow[] = [];
  walk(root, (n, anc) => {
    if (n.kind === 'circuit') {
      rows.push({ no: rows.length + 1, node: n, circuit: n.circuit, protection: nearestDevice(anc), rcd: rcdOf(anc), path: anc });
    }
  });
  return rows;
}

export function listDevices(root: Node): { node: Extract<Node, { kind: 'device' | 'transfer' }>; device: Device }[] {
  const out: { node: Extract<Node, { kind: 'device' | 'transfer' }>; device: Device }[] = [];
  walk(root, (n) => {
    if (n.kind === 'device' || n.kind === 'transfer') out.push({ node: n, device: n.device });
  });
  return out;
}

export function totalModules(root: Node): number {
  return listDevices(root).reduce((s, d) => s + d.device.modules, 0);
}

export function totalPowerW(root: Node): number {
  return listCircuits(root).reduce((s, r) => s + (r.circuit.loadType === 'pv-inverter' ? 0 : r.circuit.powerW), 0);
}

export function phaseLoadsW(root: Node): Record<Phase, number> {
  const res: Record<Phase, number> = { L1: 0, L2: 0, L3: 0 };
  for (const r of listCircuits(root)) {
    if (r.circuit.loadType === 'pv-inverter') continue;
    if (r.circuit.phase === 'L123') {
      res.L1 += r.circuit.powerW / 3;
      res.L2 += r.circuit.powerW / 3;
      res.L3 += r.circuit.powerW / 3;
    } else res[r.circuit.phase] += r.circuit.powerW;
  }
  return res;
}

/** זרם משוער של מעגל (A) */
export function circuitCurrentA(c: Circuit, voltage = 230): number {
  if (c.phase === 'L123') return c.powerW / (Math.sqrt(3) * 400);
  return c.powerW / voltage;
}

export function panelSummary(p: Panel) {
  return {
    circuits: listCircuits(p.root).length,
    modules: totalModules(p.root),
    powerW: totalPowerW(p.root),
    phases: phaseLoadsW(p.root),
  };
}

/** החלת פונקציה על כל רכיב בעץ (device / transfer) */
export function mapDevices(root: Node, fn: (d: Device) => Device): Node {
  return mapTree(root, (n) => (n.kind === 'device' || n.kind === 'transfer' ? { ...n, device: fn(n.device) } : n));
}
