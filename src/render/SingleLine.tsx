import type { Device, Node, Panel, Supply } from '../model/types';
import { he } from '../i18n/he';
import { T, deviceShort } from './common';

// יחידות שרטוט (מותאמות לגיליון דרך viewBox)
const COL = 11;
const LEVEL = 27;
const Y0 = 30;
const SYM = 16;
const MX = 34; // שוליים לתוויות

interface L {
  node: Node;
  depth: number;
  x: number;
  span: number; // מספר עמודות
  children: L[];
}

/** קבוצה בטור מוצגת כשרשרת: כל רכיב בלי ילדים מקבל את הבא כילד */
function normalize(n: Node): Node {
  if (n.kind === 'group' && n.topology === 'series' && n.children.length > 1) {
    const ch = n.children.map(normalize);
    const chainable = ch.slice(0, -1).every((c) => c.kind === 'device' && c.children.length === 0);
    if (chainable) {
      return ch.reduceRight((acc, c) => ({ ...(c as Extract<Node, { kind: 'device' }>), children: [acc] }));
    }
    return { ...n, children: ch };
  }
  if (n.kind === 'device' || n.kind === 'group') return { ...n, children: n.children.map(normalize) } as Node;
  if (n.kind === 'transfer') return { ...n, child: normalize(n.child) };
  return n;
}

function layout(root: Node) {
  let leaf = 0;
  let maxDepth = 0;
  const lay = (n: Node, depth: number): L => {
    maxDepth = Math.max(maxDepth, depth);
    if (n.kind === 'circuit') {
      const x = leaf * COL + COL / 2;
      leaf += 1;
      return { node: n, depth, x, span: 1, children: [] };
    }
    const kids = n.kind === 'transfer' ? [n.child] : n.children;
    const ch = kids.map((c) => lay(c, depth + 1));
    if (ch.length === 0) {
      const x = leaf * COL + COL / 2;
      leaf += 1;
      return { node: n, depth, x, span: 1, children: [] };
    }
    const span = ch.reduce((s, c) => s + c.span, 0);
    return { node: n, depth, x: (ch[0].x + ch[ch.length - 1].x) / 2, span, children: ch };
  };
  const tree = lay(normalize(root), 0);
  return { tree, cols: leaf, maxDepth };
}

// ---------- סמלים (מרכז עליון cx,y; גובה SYM) ----------

const S = { stroke: 'currentColor', strokeWidth: 0.35, fill: 'none' } as const;

function PoleTicks({ cx, y, poles }: { cx: number; y: number; poles: number }) {
  if (poles <= 1) return null;
  const n = Math.min(poles, 4);
  return (
    <g>
      {Array.from({ length: n }, (_, i) => (
        <line key={i} x1={cx - 1.2} y1={y + 1 + i * 1 + 0.8} x2={cx + 1.2} y2={y + i * 1 - 0.2 + 0.8} {...S} />
      ))}
    </g>
  );
}

function Blade({ cx, y }: { cx: number; y: number }) {
  return <line x1={cx} y1={y + 12} x2={cx - 4.2} y2={y + 5.6} {...S} />;
}

function Symbol({ d, cx, y }: { d: Device; cx: number; y: number }) {
  const top = <line x1={cx} y1={y} x2={cx} y2={y + 5} {...S} />;
  const bottom = <line x1={cx} y1={y + 12} x2={cx} y2={y + SYM} {...S} />;
  switch (d.type) {
    case 'mcb':
    case 'mccb':
    case 'mccb-rcd':
    case 'rcbo':
      return (
        <g>
          {top}
          <line x1={cx - 1} y1={y + 4} x2={cx + 1} y2={y + 6} {...S} />
          <line x1={cx + 1} y1={y + 4} x2={cx - 1} y2={y + 6} {...S} />
          <Blade cx={cx} y={y} />
          {bottom}
          {d.type === 'rcbo' || d.type === 'mccb-rcd' ? <ellipse cx={cx} cy={y + 14} rx={2.6} ry={1.2} {...S} /> : null}
          <PoleTicks cx={cx} y={y + 13} poles={d.poles} />
        </g>
      );
    case 'rcd':
      return (
        <g>
          {top}
          <Blade cx={cx} y={y} />
          {bottom}
          <ellipse cx={cx} cy={y + 14} rx={3} ry={1.3} {...S} />
          <line x1={cx - 3} y1={y + 14} x2={cx - 3.6} y2={y + 9} {...S} strokeDasharray="0.8 0.6" />
        </g>
      );
    case 'main-switch':
      return (
        <g>
          {top}
          <line x1={cx - 1.6} y1={y + 5} x2={cx + 1.6} y2={y + 5} {...S} />
          <Blade cx={cx} y={y} />
          {bottom}
          <PoleTicks cx={cx} y={y + 13} poles={d.poles} />
        </g>
      );
    case 'el-relay':
      // טבעת על הקו + ממסר חיצוני שמנתק את המפסק שמתחתיו
      return (
        <g>
          <line x1={cx} y1={y} x2={cx} y2={y + SYM} {...S} />
          <ellipse cx={cx} cy={y + 8} rx={3} ry={1.3} {...S} />
          <line x1={cx - 3} y1={y + 8} x2={cx - 6} y2={y + 8} {...S} strokeDasharray="0.8 0.6" />
          <rect x={cx - 11} y={y + 5.5} width={5} height={5} {...S} />
          <T x={cx - 8.5} y={y + 9} size={2} align="middle" weight={700}>EL</T>
        </g>
      );
    case 'spd':
      return (
        <g>
          <line x1={cx} y1={y} x2={cx} y2={y + 4} {...S} />
          <rect x={cx - 2.2} y={y + 4} width={4.4} height={7} {...S} />
          <path d={`M${cx + 0.8} ${y + 5} L${cx - 0.6} ${y + 7.6} L${cx + 0.6} ${y + 7.4} L${cx - 0.8} ${y + 10}`} {...S} />
          <line x1={cx} y1={y + 11} x2={cx} y2={y + 13} {...S} />
          <Earth cx={cx} y={y + 13} />
        </g>
      );
    case 'contactor':
      return (
        <g>
          {top}
          <path d={`M${cx} ${y + 5} a1.4 1.4 0 0 1 0 2.8`} {...S} />
          <Blade cx={cx} y={y} />
          {bottom}
        </g>
      );
    default:
      return (
        <g>
          <line x1={cx} y1={y} x2={cx} y2={y + 3} {...S} />
          <rect x={cx - 5} y={y + 3} width={10} height={10} {...S} />
          <T x={cx} y={y + 9.2} size={2.6} align="middle" weight={700}>
            {d.type === 'ats' ? 'ATS' : d.type === 'manual-transfer' ? '1-0-2' : d.type}
          </T>
          <line x1={cx} y1={y + 13} x2={cx} y2={y + SYM} {...S} />
        </g>
      );
  }
}

function Earth({ cx, y }: { cx: number; y: number }) {
  return (
    <g>
      <line x1={cx - 2} y1={y} x2={cx + 2} y2={y} {...S} />
      <line x1={cx - 1.3} y1={y + 0.8} x2={cx + 1.3} y2={y + 0.8} {...S} />
      <line x1={cx - 0.6} y1={y + 1.6} x2={cx + 0.6} y2={y + 1.6} {...S} />
    </g>
  );
}

function SupplyBox({ s, cx, y }: { s: Supply; cx: number; y: number }) {
  const w = 30;
  return (
    <g>
      <rect x={cx - w / 2} y={y} width={w} height={12} {...S} strokeWidth={0.45} />
      <T x={cx} y={y + 5} size={2.8} align="middle" weight={700}>{s.label ?? he.supplyType[s.type]}</T>
      <T x={cx} y={y + 9.6} size={2.5} align="middle">{`${s.phases}×${s.connectionSizeA}A ${s.voltage}V`}</T>
    </g>
  );
}

export interface SingleLineProps {
  panel: Panel;
  selectedId?: string;
  issues?: Map<string, 'error' | 'warning'>;
  onSelect?: (id: string) => void;
}

export function singleLineSize(panel: Panel) {
  const { cols, maxDepth } = layout(panel.root);
  return { w: Math.max(cols * COL + 2 * MX, 120), h: Y0 + maxDepth * LEVEL + 64 };
}

export function SingleLine({ panel, selectedId, issues, onSelect }: SingleLineProps) {
  const { tree, cols, maxDepth } = layout(panel.root);
  const { w: W } = singleLineSize(panel);
  const off = (W - cols * COL) / 2;
  const X = (x: number) => W - (x + off); // מימין לשמאל: מעגל 1 בצד ימין
  const yOf = (d: number) => Y0 + d * LEVEL;
  const B = yOf(maxDepth) + 2; // קו בסיס משותף למעגלים
  let circuitNo = 0;

  const out: JSX.Element[] = [];

  // הזנה
  if (tree.node.kind !== 'transfer') {
    const cx = X(tree.x);
    out.push(<SupplyBox key="supply" s={panel.supply} cx={cx} y={4} />);
    out.push(<line key="supply-l" x1={cx} y1={16} x2={cx} y2={Y0} {...S} />);
    out.push(
      <g key="earth">
        <line x1={cx} y1={22} x2={cx + 18} y2={22} {...S} strokeDasharray="1.2 0.8" />
        <Earth cx={cx + 18} y={22} />
        <T x={cx + 21} y={23} size={2.4} align="left">{`PE · ${panel.earthing}`}</T>
      </g>,
    );
  }

  const draw = (l: L) => {
    const cx = X(l.x);
    const y = yOf(l.depth);
    const n = l.node;
    const sel = n.id === selectedId;
    const color = sel ? '#1d6fd8' : 'currentColor';
    const sev = issues?.get(n.id);
    const click = onSelect
      ? {
          onClick: (e: React.MouseEvent) => {
            e.stopPropagation();
            onSelect(n.id);
          },
          style: { cursor: 'pointer' },
        }
      : {};

    if (n.kind === 'circuit') {
      circuitNo += 1;
      const c = n.circuit;
      out.push(
        <g key={n.id} data-node-id={n.id} color={color} {...click}>
          <rect x={cx - COL / 2} y={y - 4} width={COL} height={B + 62 - y} fill="transparent" />
          <line x1={cx} y1={y - 4} x2={cx} y2={B + 1} {...S} />
          <circle cx={cx} cy={B + 3} r={2} {...S} />
          <T x={cx} y={B + 3.9} size={2.3} align="middle" weight={700}>{circuitNo}</T>
          <T x={cx + 0.9} y={B + 7} size={2.6} align="right" weight={700} rotate={-90}>{c.label}</T>
          <T x={cx + 4.1} y={B + 7} size={2.2} align="right" rotate={-90}>
            {`${c.cable.cores}×${c.cable.mm2}mm² · ${(c.powerW / 1000).toFixed(1)}kW · ${c.phase === 'L123' ? 'L1L2L3' : c.phase}`}
          </T>
          {sev ? <circle cx={cx + 3.5} cy={B - 2} r={1.3} fill={sev === 'error' ? '#d62828' : '#f4a100'} /> : null}
        </g>,
      );
      return;
    }

    const parts: JSX.Element[] = [];
    if (n.kind === 'device' || n.kind === 'transfer') {
      parts.push(<Symbol key="s" d={n.device} cx={cx} y={y} />);
      if (l.span > 1 || n.kind === 'transfer') {
        parts.push(
          <g key="t">
            <T x={cx - 6} y={y + 8} size={2.6} align="right" weight={700}>{he.deviceType[n.device.type]}</T>
            <T x={cx - 6} y={y + 11.4} size={2.4} align="right">{deviceShort(n.device)}</T>
          </g>,
        );
      } else {
        parts.push(
          <T key="t" x={cx + 4.4} y={y + 2} size={2.3} align="right" rotate={-90}>
            {n.device.type === 'mcb' ? `${n.device.curve ?? ''}${n.device.ratingA}` : deviceShort(n.device)}
          </T>,
        );
      }
    } else {
      parts.push(<line key="s" x1={cx} y1={y} x2={cx} y2={y + SYM} {...S} />);
    }

    if (n.kind === 'transfer') {
      n.sources.forEach((s, i) => {
        const sx = cx - (i - (n.sources.length - 1) / 2) * 34; // מקור ראשי מימין
        parts.push(<SupplyBox key={`src${i}`} s={s} cx={sx} y={y - 26} />);
        parts.push(<path key={`sl${i}`} d={`M${sx} ${y - 14} V${y - 6} H${cx} V${y}`} {...S} />);
      });
    }

    // פס צבירה לילדים
    if (l.children.length > 0) {
      const busY = y + LEVEL - 4;
      parts.push(<line key="down" x1={cx} y1={y + SYM} x2={cx} y2={busY} {...S} />);
      if (l.children.length > 1) {
        const xs = l.children.map((c) => X(c.x));
        parts.push(<line key="bus" x1={Math.min(...xs)} y1={busY} x2={Math.max(...xs)} y2={busY} {...S} strokeWidth={0.6} />);
      }
      l.children.forEach((c, i) => parts.push(<line key={`b${i}`} x1={X(c.x)} y1={busY} x2={X(c.x)} y2={yOf(c.depth)} {...S} />));
    }
    if (sev) parts.push(<circle key="sev" cx={cx + 3.5} cy={y + 2} r={1.3} fill={sev === 'error' ? '#d62828' : '#f4a100'} stroke="none" />);

    out.push(
      <g key={n.id} data-node-id={n.id} color={color} {...click}>
        {l.span === 1 ? <rect x={cx - COL / 2} y={y} width={COL} height={SYM} fill="transparent" /> : null}
        {parts}
      </g>,
    );
    l.children.forEach(draw);
  };

  draw(tree);
  return <g>{out}</g>;
}
