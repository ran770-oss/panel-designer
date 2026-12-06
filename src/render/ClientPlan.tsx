import type { Panel, Project } from '../model/types';
import { clientGroups } from '../model/derive';
import { he } from '../i18n/he';
import { T } from './common';

const GROUP_COLORS = ['#1d6fd8', '#2a9d8f', '#e76f51', '#8e44ad', '#e9a100', '#c0392b'];
const RH = 7;
const GH = 9;

/** תוכנית ללקוח — צבעונית, מתאימה להדבקה על דלת הלוח. אזור תוכן A4 לאורך (מ"מ). */
export function ClientPlan({ project, panel, w, h }: { project: Project; panel: Panel; w: number; h: number }) {
  const ins = project.installer;
  const groups = clientGroups(panel);
  const headerH = 30;
  const footerH = 14;
  const avail = h - headerH - footerH - 6;
  const needed = groups.reduce((s, g) => s + GH + g.rows.length * RH + 3, 0);
  const twoCols = needed > avail;
  const colW = twoCols ? (w - 6) / 2 : w;

  // פריסת קבוצות בעמודות
  const placed: { g: (typeof groups)[number]; x: number; y: number; color: string }[] = [];
  let col = 0;
  let y = headerH + 6;
  groups.forEach((g, i) => {
    const gh = GH + g.rows.length * RH + 3;
    if (twoCols && col === 0 && y + gh > headerH + 6 + avail) {
      col = 1;
      y = headerH + 6;
    }
    const x = w - col * (colW + 6); // קצה ימני של העמודה
    placed.push({ g, x, y, color: GROUP_COLORS[i % GROUP_COLORS.length] });
    y += gh;
  });

  return (
    <g>
      {/* כותרת ממותגת */}
      <rect x={0} y={0} width={w} height={headerH} rx={3} fill="#1d3557" />
      {ins.logo ? <image href={ins.logo} x={4} y={3} width={24} height={24} preserveAspectRatio="xMidYMid meet" /> : null}
      <T x={w - 6} y={11} size={6} weight={700} fill="#fff">{ins.company || ins.name || he.appName}</T>
      <T x={w - 6} y={19} size={4} fill="#ffd166">{he.ui.whatIsWhere}</T>
      <T x={w - 6} y={26} size={3.2} fill="#fff">{`${panel.name} · ${project.address}`}</T>
      {ins.phone ? (
        <T x={ins.logo ? 32 : 6} y={17} size={5.5} weight={700} fill="#fff" align="left">{ins.phone}</T>
      ) : null}

      {placed.map(({ g, x, y, color }) => (
        <g key={g.id}>
          <rect x={x - colW} y={y} width={colW} height={GH + g.rows.length * RH} rx={2} fill="#fff" stroke={color} strokeWidth={0.6} />
          <rect x={x - colW} y={y} width={colW} height={GH} rx={2} fill={color} />
          <T x={x - 3} y={y + 6.2} size={3.8} weight={700} fill="#fff">{g.title}</T>
          {g.rows.map((r, i) => {
            const ry = y + GH + i * RH;
            return (
              <g key={r.node.id}>
                {i > 0 ? <line x1={x - colW + 2} y1={ry} x2={x - 2} y2={ry} stroke="#dee2e6" strokeWidth={0.3} /> : null}
                <circle cx={x - 6} cy={ry + RH / 2} r={2.6} fill={color} />
                <T x={x - 6} y={ry + RH / 2 + 1.1} size={2.9} weight={700} fill="#fff" align="middle">{r.no}</T>
                <T x={x - 11} y={ry + RH / 2 + 1.3} size={3.6}>{r.circuit.label}</T>
                <T x={x - colW + 3} y={ry + RH / 2 + 1.2} size={3} fill="#495057" align="left">
                  {r.protection ? `${r.protection.ratingA}A` : ''}
                </T>
              </g>
            );
          })}
        </g>
      ))}

      {/* חירום */}
      <rect x={0} y={h - footerH} width={w} height={footerH} rx={3} fill="#fdecea" stroke="#d62828" strokeWidth={0.5} />
      <T x={w / 2} y={h - footerH / 2 + 1.6} size={4.4} weight={700} fill="#d62828" align="middle">{he.ui.emergency}</T>
    </g>
  );
}
