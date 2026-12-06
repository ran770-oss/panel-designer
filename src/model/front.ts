// חזית לוח — סידור הרכיבים על פסי DIN לפי שורות. נגזר מהעץ בלבד.
import type { Device, Enclosure, FrontOptions, Node, Panel } from './types';
import { listCircuits } from './tree';
import { he } from '../i18n/he';
import stdData from '../catalog/standard-enclosures.json';

export const FRONT_DEFAULTS: Required<FrontOptions> = {
  mainV: 'top',
  mainH: 'center',
  groupPerRow: false,
  controlsOwnRow: true,
  sparePct: 20,
};

export const frontOptions = (p: Panel): Required<FrontOptions> => ({ ...FRONT_DEFAULTS, ...p.front });

/** רכיבי פיקוד — מגענים, טיימרים, ממסרים */
export const CONTROL_TYPES: Device['type'][] = ['contactor'];
const isControl = (d: Device) => CONTROL_TYPES.includes(d.type);

/** גדלי קופסה סטנדרטיים (שורות × מודולים בשורה), עם מקור. הסדר = סדר ההעדפה בהצעה */
export interface StandardEnclosure {
  id: string;
  modules: number;
  rows: number;
  modulesPerRow: number;
  verified: boolean;
  source: string;
}
export const STANDARD_ENCLOSURES: StandardEnclosure[] = stdData.sizes;

export type BlockRole = 'main' | 'protection' | 'control';

export interface FrontBlock {
  nodeId: string;
  device: Device;
  modules: number;
  role: BlockRole;
  /** מספרי המעגלים שמוזנים ישירות מהרכיב */
  circuitNos: number[];
  /** שם המעגל, או סוג הרכיב כשאין לו מעגל ישיר */
  label: string;
}

export interface FrontGroup {
  kind: 'head' | 'group' | 'control';
  blocks: FrontBlock[];
  modules: number;
}

export interface PlacedBlock extends FrontBlock {
  row: number;
  /** מיקום במודולים מתחילת השורה — מימין (RTL) */
  col: number;
  group: number;
}

export interface FrontLayout {
  rows: number;
  modulesPerRow: number;
  placed: PlacedBlock[];
  usedModules: number;
  capacity: number;
  /** שורות נוספות שנדרשו מעבר לקופסה (0 = הכל נכנס) */
  overflowRows: number;
  /** השורות בפועל (כולל חריגה) */
  totalRows: number;
}

/** מעגלים שמוזנים ישירות מהצומת (דרך קבוצות, לא דרך רכיב אחר) */
function directCircuits(n: Node): Extract<Node, { kind: 'circuit' }>[] {
  const kids = n.kind === 'device' || n.kind === 'group' ? n.children : n.kind === 'transfer' ? [n.child] : [];
  return kids.flatMap((c) => (c.kind === 'circuit' ? [c] : c.kind === 'group' ? directCircuits(c) : []));
}

/** צמתי רכיבים ישירים (דרך קבוצות) */
function directDevices(kids: Node[]): Extract<Node, { kind: 'device' | 'transfer' }>[] {
  return kids.flatMap((c) => (c.kind === 'device' || c.kind === 'transfer' ? [c] : c.kind === 'group' ? directDevices(c.children) : []));
}

const hasDeviceKids = (n: Node) =>
  n.kind === 'transfer' || (n.kind === 'device' && directDevices(n.children).length > 0);

/** פירוק העץ לקבוצות שלא שוברים: ראש (ראשי + מגן ברק), קבוצות פחת, פיקוד */
export function frontGroups(root: Node): FrontGroup[] {
  const no = new Map(listCircuits(root).map((r) => [r.node.id, r.no]));
  let rcdNo = 0;
  const block = (n: Extract<Node, { kind: 'device' | 'transfer' }>, role: BlockRole): FrontBlock => {
    const cs = directCircuits(n);
    const t = n.device.type;
    const name =
      role === 'main' && n.kind === 'device' && (t === 'mcb' || t === 'mccb' || t === 'main-switch')
        ? he.ui.front.main
        : t === 'rcd' || t === 'mccb-rcd' || t === 'el-relay'
          ? `${he.ui.front.rcd} ${++rcdNo}`
          : he.deviceType[t];
    return {
      nodeId: n.id,
      device: n.device,
      modules: n.device.modules,
      role,
      circuitNos: cs.map((c) => no.get(c.id)!).filter(Boolean),
      label: cs.length ? cs.map((c) => c.circuit.label).join(' / ') : name,
    };
  };
  const head: FrontBlock[] = [];
  const controls: FrontBlock[] = [];
  const groups: FrontGroup[] = [];

  // ראש הלוח: מערכת החלפה ומפסק ראשי
  let top: Node[] = [root];
  for (;;) {
    const devs = directDevices(top);
    const circs = top.flatMap((t) => (t.kind === 'circuit' ? [t] : t.kind === 'group' ? directCircuits(t) : []));
    if (devs.length !== 1 || circs.length > 0) break;
    const d = devs[0];
    head.push(block(d, 'main'));
    top = d.kind === 'transfer' ? [d.child] : d.children;
    if (d.kind === 'device') break;
  }

  /** כל הרכיבים בתת-עץ, לפי סדר העץ */
  const collect = (n: Extract<Node, { kind: 'device' | 'transfer' }>, out: FrontBlock[]) => {
    if (isControl(n.device)) controls.push(block(n, 'control'));
    else out.push(block(n, 'protection'));
    for (const c of directDevices(n.kind === 'transfer' ? [n.child] : n.children)) collect(c, out);
  };

  let loose: FrontBlock[] = []; // מא"זים ישירות מתחת לראשי, בלי פחת — נשמרים יחד
  const flushLoose = () => {
    if (loose.length) groups.push(mkGroup('group', loose));
    loose = [];
  };
  for (const d of directDevices(top)) {
    if (isControl(d.device)) controls.push(block(d, 'control'));
    else if (hasDeviceKids(d)) {
      flushLoose();
      const out: FrontBlock[] = [];
      collect(d, out);
      groups.push(mkGroup('group', out));
    } else if (directCircuits(d).length === 0) head.push(block(d, 'main')); // מגן ברק, מונה
    else loose.push(block(d, 'protection'));
  }
  flushLoose();

  const res: FrontGroup[] = [];
  if (head.length) res.push(mkGroup('head', head));
  res.push(...groups);
  if (controls.length) res.push(mkGroup('control', controls));
  return res;
}

const mkGroup = (kind: FrontGroup['kind'], blocks: FrontBlock[]): FrontGroup => ({
  kind,
  blocks,
  modules: blocks.reduce((s, b) => s + b.modules, 0),
});

interface Seg {
  row: number;
  start: number;
  end: number;
  pos: number;
}

/** סידור על קופסה נתונה */
export function arrangeFront(panel: Panel, enc: Enclosure, opts: FrontOptions = frontOptions(panel)): FrontLayout {
  const o = { ...FRONT_DEFAULTS, ...opts };
  const R = Math.max(1, Math.floor(enc.rows || 1));
  const M = Math.max(1, Math.floor(enc.modulesPerRow || 1));
  const all = frontGroups(panel.root);
  const head = all[0]?.kind === 'head' ? all[0] : undefined;
  const rest = head ? all.slice(1) : all;
  const placed: PlacedBlock[] = [];

  const segs: Seg[] = [];
  const full = (row: number): Seg => ({ row, start: 0, end: M, pos: 0 });
  const headRow = o.mainV === 'top' ? 0 : R - 1;
  let queue = rest;
  if (head && head.modules <= M) {
    const H = head.modules;
    const hs = o.mainH === 'right' ? 0 : o.mainH === 'left' ? M - H : Math.floor((M - H) / 2);
    let c = hs;
    for (const b of head.blocks) {
      placed.push({ ...b, row: headRow, col: c, group: 0 });
      c += b.modules;
    }
    const headSegs = [
      { row: headRow, start: 0, end: hs, pos: 0 },
      { row: headRow, start: hs + H, end: M, pos: hs + H },
    ].filter((s) => s.end > s.start);
    const others = Array.from({ length: R }, (_, r) => r).filter((r) => r !== headRow).map(full);
    segs.push(...(o.mainV === 'top' ? [...headSegs, ...others] : [...others, ...headSegs]));
  } else {
    // ראש רחב משורה — נארז כקבוצה רגילה מתחילת הלוח
    if (head) queue = all;
    segs.push(...Array.from({ length: R }, (_, r) => full(r)));
  }

  const usedRows = new Set(placed.map((p) => p.row));
  let si = 0;
  let extra = R;
  const newSeg = () => {
    segs.push(full(extra++));
    return segs.length - 1;
  };
  const freshRowSeg = (from: number) => {
    for (let i = from; i < segs.length; i++) if (!usedRows.has(segs[i].row) && segs[i].pos === segs[i].start) return i;
    return newSeg();
  };
  const fitSeg = (from: number, need: number) => {
    for (let i = from; i < segs.length; i++) if (segs[i].end - segs[i].pos >= need) return i;
    return newSeg();
  };
  const put = (b: FrontBlock, g: number) => {
    if (segs[si].end - segs[si].pos < b.modules) si = fitSeg(si + 1, Math.min(b.modules, M));
    const s = segs[si];
    placed.push({ ...b, row: s.row, col: s.pos, group: g });
    s.pos += b.modules;
    usedRows.add(s.row);
  };

  queue.forEach((g, k) => {
    const gi = all.indexOf(g);
    const newRow = (g.kind === 'group' && o.groupPerRow) || (g.kind === 'control' && o.controlsOwnRow);
    if (si >= segs.length) si = newSeg();
    if (newRow) si = freshRowSeg(si);
    else if (segs[si].end - segs[si].pos < g.modules && g.modules <= M) si = fitSeg(si, g.modules);
    for (const b of g.blocks) put(b, gi);
    void k;
  });

  const totalRows = Math.max(R, ...placed.map((p) => p.row + 1));
  const usedModules = placed.reduce((s, p) => s + p.modules, 0);
  return { rows: R, modulesPerRow: M, placed, usedModules, capacity: R * M, overflowRows: totalRows - R, totalRows };
}

/** הקופסה הסטנדרטית הקטנה שהכל נכנס אליה עם אחוז הרזרבה */
export function suggestEnclosure(panel: Panel, opts: FrontOptions = frontOptions(panel)) {
  const o = { ...FRONT_DEFAULTS, ...opts };
  for (const s of STANDARD_ENCLOSURES) {
    const L = arrangeFront(panel, s, o);
    if (L.overflowRows === 0 && (L.capacity - L.usedModules) / L.capacity >= o.sparePct / 100) return s;
  }
  return undefined;
}

/** הקופסה שמוצגת: זו שבלוח, ואם לא הוגדרה — ההצעה */
export function effectiveEnclosure(panel: Panel): Enclosure {
  return panel.enclosure ?? suggestEnclosure(panel) ?? STANDARD_ENCLOSURES.at(-1)!;
}
