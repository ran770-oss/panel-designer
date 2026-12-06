import type { Device, Enclosure, Panel } from '../model/types';
import { arrangeFront, frontOptions, type FrontLayout, type PlacedBlock } from '../model/front';
import { he } from '../i18n/he';
import { T } from './common';
import { rcdText } from '../model/tree';

// יחידות שרטוט: מודול = 9 (18 מ"מ בקנה מידה 1:2)
const MOD = 9;
const ROW_H = 52; // גובה רכיב
const ROW_GAP = 16;
const PAD = 12; // שולי הקופסה
const LABEL_W = 10; // עמודת מספרי שורות

const S = { stroke: 'currentColor', strokeWidth: 0.35, fill: 'none' } as const;

export function frontSize(L: FrontLayout) {
  return {
    w: L.modulesPerRow * MOD + 2 * PAD + LABEL_W,
    h: L.totalRows * (ROW_H + ROW_GAP) - ROW_GAP + 2 * PAD + 14,
  };
}

/** תווית זרם קצרה לחזית */
function rating(d: Device): string {
  const p = d.poles > 1 ? `${d.poles}P ` : '';
  switch (d.type) {
    case 'mcb':
    case 'rcbo':
      return `${p}${d.curve ?? ''}${d.ratingA}`;
    case 'rcd':
    case 'mccb-rcd':
      return `${p}${d.ratingA}A`;
    case 'el-relay':
      return d.rcdmA ? `${d.rcdmA}mA` : 'EL';
    case 'spd':
      return `${p}SPD`;
    default:
      return d.ratingA ? `${p}${d.ratingA}A` : `${p}`.trim();
  }
}

function Block({ b, x, y, rowNo }: { b: PlacedBlock; x: number; y: number; rowNo: number }) {
  const w = b.modules * MOD;
  const d = b.device;
  const cx = x + w / 2;
  const fill = b.role === 'main' ? '#e4e4e4' : b.role === 'control' ? '#f2f2f2' : '#fff';
  const nos = b.circuitNos.length > 1 ? `${b.circuitNos[0]}–${b.circuitNos.at(-1)}` : b.circuitNos[0];
  const rcd = d.type === 'rcd' || d.type === 'rcbo' || d.type === 'mccb-rcd' ? rcdText(d) : '';
  void rowNo;
  return (
    <g data-node-id={b.nodeId}>
      <rect x={x + 0.3} y={y} width={w - 0.6} height={ROW_H} rx={1} fill={fill} stroke="#000" strokeWidth={0.4} />
      {/* ידית */}
      <rect x={cx - Math.min(w / 2 - 2, 3)} y={y + 17} width={Math.min(w - 4, 6)} height={9} rx={0.8} {...S} strokeWidth={0.3} />
      <line x1={x + 1.5} y1={y + 21.5} x2={x + w - 1.5} y2={y + 21.5} stroke="#000" strokeWidth={0.15} strokeDasharray="0.6 0.6" />
      {nos !== undefined ? (
        <g>
          <circle cx={cx} cy={y + 5} r={3.2} fill="#fff" stroke="#000" strokeWidth={0.3} />
          <T x={cx} y={y + 6.1} size={nos.toString().length > 2 ? 2 : 2.8} align="middle" weight={700}>{nos}</T>
        </g>
      ) : (
        <T x={cx} y={y + 6} size={2.4} align="middle" weight={700}>{b.role === 'main' && b.label === he.ui.front.main ? he.ui.front.mainShort : he.deviceShort[d.type]}</T>
      )}
      <T x={cx} y={y + 13} size={2.5} align="middle" weight={700}>{rating(d)}</T>
      {rcd && w >= 2 * MOD ? <T x={cx} y={y + 30} size={2.1} align="middle">{rcd}</T> : null}
      {/* שם לאורך הרכיב */}
      <T x={cx + 0.9} y={y + ROW_H - 2} size={2.3} align="left" rotate={-90}>
        {clip(b.label, rcd && w >= 2 * MOD ? 10 : 16)}
      </T>
    </g>
  );
}

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

export interface PanelFrontProps {
  panel: Panel;
  enclosure: Enclosure;
}

export function frontLayoutOf(panel: Panel, enclosure: Enclosure) {
  return arrangeFront(panel, enclosure, frontOptions(panel));
}

export function PanelFront({ panel, enclosure }: PanelFrontProps) {
  const L = frontLayoutOf(panel, enclosure);
  const { w: W, h: H } = frontSize(L);
  const boxW = L.modulesPerRow * MOD;
  // מימין לשמאל: עמודה 0 בצד ימין של הקופסה
  const right = W - PAD - LABEL_W;
  const xOf = (col: number, modules: number) => right - (col + modules) * MOD;
  const yOf = (row: number) => PAD + row * (ROW_H + ROW_GAP);
  const out: JSX.Element[] = [];

  // קופסה
  const encH = L.rows * (ROW_H + ROW_GAP) - ROW_GAP;
  out.push(<rect key="box" x={right - boxW - 6} y={PAD - 6} width={boxW + 12} height={encH + 12} rx={3} fill="none" stroke="#000" strokeWidth={0.6} />);

  for (let r = 0; r < L.totalRows; r++) {
    const y = yOf(r);
    const over = r >= L.rows;
    // פס DIN
    out.push(<rect key={`din${r}`} x={right - boxW - 2} y={y + ROW_H / 2 - 3.5} width={boxW + 4} height={7} fill="#f6f6f6" stroke="#000" strokeWidth={0.2} />);
    out.push(<T key={`rn${r}`} x={right + 8} y={y + ROW_H / 2 + 1} size={2.8} align="middle" weight={700} fill={over ? '#c0262d' : '#000'}>{r + 1}</T>);
    // מקומות פנויים
    const occ = new Array(L.modulesPerRow).fill(false);
    for (const p of L.placed) if (p.row === r) for (let i = 0; i < p.modules; i++) occ[p.col + i] = true;
    let c = 0;
    while (c < L.modulesPerRow) {
      if (occ[c]) {
        c++;
        continue;
      }
      let e = c;
      while (e < L.modulesPerRow && !occ[e]) e++;
      const x = xOf(c, e - c);
      out.push(
        <g key={`free${r}-${c}`}>
          <rect x={x + 0.3} y={y + 3} width={(e - c) * MOD - 0.6} height={ROW_H - 6} fill="none" stroke="#888" strokeWidth={0.25} strokeDasharray="1.2 1" />
          {e - c >= 2 ? <T x={x + ((e - c) * MOD) / 2} y={y + 12} size={2.3} align="middle" fill="#777">{`${he.ui.front.free} ${e - c}`}</T> : null}
        </g>,
      );
      c = e;
    }
    if (over) {
      out.push(<rect key={`ov${r}`} x={right - boxW - 4} y={y - 3} width={boxW + 8} height={ROW_H + 6} fill="none" stroke="#c0262d" strokeWidth={0.5} strokeDasharray="2 1" />);
    }
  }

  for (const p of L.placed) out.push(<Block key={p.nodeId} b={p} x={xOf(p.col, p.modules)} y={yOf(p.row)} rowNo={p.row} />);

  // סיכום בתחתית
  const summary = he.ui.front.summary(L.usedModules, L.capacity, L.rows, L.modulesPerRow);
  out.push(<T key="sum" x={right} y={H - 4} size={3} align="right">{summary}</T>);
  if (L.overflowRows > 0) out.push(<T key="over" x={right - boxW} y={H - 4} size={3} align="left" weight={700} fill="#c0262d">{he.ui.front.overflow}</T>);

  return <g>{out}</g>;
}
