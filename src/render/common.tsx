import type { ReactNode } from 'react';
import type { Device, Panel, Project } from '../model/types';
import { rcdText } from '../model/tree';
import { he } from '../i18n/he';

export const FONT = 'Heebo, Assistant, Arial, sans-serif';
const HEB = /[֐-׿]/;
const LTR_RUN = /[0-9A-Za-z][0-9A-Za-z×.\/²\-+%:']*(?:[ ·][0-9A-Za-z][0-9A-Za-z×.\/²\-+%:']*)*/g;

/**
 * עוטף רצפי LTR (מספרים, יחידות, מק"טים) בתווי בידוד Unicode (LRI…PDI),
 * כך ש-"1×40A" לא יתהפך ל-"40A×1" בתוך משפט עברי. עובד גם ב-HTML וגם ב-SVG.
 */
export function iso(s: string): string {
  if (!HEB.test(s)) return s;
  return s.replace(LTR_RUN, (m) => `⁦${m}⁩`);
}

export type Paper = 'A4' | 'A3';
export type Orientation = 'landscape' | 'portrait';

export function paperSize(paper: Paper, o: Orientation): { w: number; h: number } {
  const [a, b] = paper === 'A4' ? [297, 210] : [420, 297];
  return o === 'landscape' ? { w: a, h: b } : { w: b, h: a };
}

/**
 * טקסט SVG עם כיווניות נכונה. align הוא מוחלט (ימין/שמאל/מרכז) בלי קשר לכיוון השפה,
 * כך שמספרים ויחידות (LTR) לא נשברים בתוך עמוד RTL.
 */
export function T({
  x,
  y,
  size = 3,
  align = 'right',
  weight = 400,
  fill = 'currentColor',
  rotate,
  children,
}: {
  x: number;
  y: number;
  size?: number;
  align?: 'right' | 'left' | 'middle';
  weight?: number;
  fill?: string;
  rotate?: number;
  children: string | number;
}) {
  const s = String(children);
  const rtl = HEB.test(s);
  const anchor = align === 'middle' ? 'middle' : (align === 'right') === rtl ? 'start' : 'end';
  return (
    <text
      x={x}
      y={y}
      fontSize={size}
      fontFamily={FONT}
      fontWeight={weight}
      textAnchor={anchor}
      direction={rtl ? 'rtl' : 'ltr'}
      fill={fill}
      transform={rotate ? `rotate(${rotate} ${x} ${y})` : undefined}
      style={{ unicodeBidi: 'plaintext' }}
    >
      {iso(s)}
    </text>
  );
}

/** תיאור קצר של רכיב לשרטוט — LTR */
export function deviceShort(d: Device): string {
  switch (d.type) {
    case 'mcb':
      return `${d.poles}P ${d.curve ?? ''}${d.ratingA}A`;
    case 'rcbo':
      return `${d.curve ?? ''}${d.ratingA}A ${d.rcdmA}mA`;
    case 'rcd':
      return `${d.poles}P ${d.ratingA}A ${rcdText(d)}`;
    case 'mccb-rcd':
      return `${d.poles}P ${d.ratingA}A ${rcdText(d)}`;
    case 'el-relay':
      return rcdText(d);
    case 'main-switch':
    case 'mccb':
      return `${d.poles}P ${d.ratingA}A`;
    case 'ats':
    case 'manual-transfer':
      return `${d.poles}P ${d.ratingA}A`;
    case 'spd':
      return `${d.poles}P`;
    default:
      return `${d.ratingA}A`;
  }
}

export function deviceFull(d: Device): string {
  return `${he.deviceType[d.type]} ${deviceShort(d)}`;
}

export const today = () => new Date().toLocaleDateString('he-IL');

/** חותמת (title block) — משותפת לכל הגיליונות */
export function TitleBlock({
  project,
  panel,
  sheetTitle,
  x,
  y,
  w,
  h,
  page,
  pages,
}: {
  project: Project;
  panel: Panel;
  sheetTitle: string;
  x: number;
  y: number;
  w: number;
  h: number;
  page: number;
  pages: number;
}) {
  const ins = project.installer;
  const rev = project.revisions.at(-1);
  const u = he.ui;
  // עמודות מימין לשמאל
  const cols = [0.3, 0.26, 0.22, 0.22].map((f) => f * w);
  const xs: number[] = [];
  let acc = x + w;
  for (const c of cols) {
    xs.push(acc);
    acc -= c;
  }
  const pad = 2.5;
  const line = (i: number) => y + 5.5 + i * 4.6;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill="none" stroke="#000" strokeWidth={0.4} />
      {xs.slice(1).map((cx, i) => (
        <line key={i} x1={cx} y1={y} x2={cx} y2={y + h} stroke="#000" strokeWidth={0.25} />
      ))}
      {/* 1: חשמלאי */}
      <g>
        {ins.logo ? (
          <image href={ins.logo} x={xs[0] - cols[0] + pad} y={y + pad} width={h - 2 * pad} height={h - 2 * pad} preserveAspectRatio="xMidYMid meet" />
        ) : null}
        <T x={xs[0] - pad} y={line(0)} size={3.6} weight={700}>{ins.company || ins.name || '—'}</T>
        <T x={xs[0] - pad} y={line(1)} size={2.8}>{`${ins.name}${ins.licenseType ? ' · ' + ins.licenseType : ''}`}</T>
        <T x={xs[0] - pad} y={line(2)} size={2.6}>{`${u.licenseNo}: ${ins.licenseNo || '—'}`}</T>
        <T x={xs[0] - pad} y={line(3)} size={2.6}>{`${u.companyId}: ${ins.companyId || '—'} · ${u.phone}: ${ins.phone || '—'}`}</T>
      </g>
      {/* 2: פרויקט */}
      <g>
        <T x={xs[1] - pad} y={line(0)} size={3.2} weight={700}>{project.client || '—'}</T>
        <T x={xs[1] - pad} y={line(1)} size={2.8}>{project.address || '—'}</T>
        <T x={xs[1] - pad} y={line(2)} size={2.8}>{`${panel.name} · ${panel.location}`}</T>
        <T x={xs[1] - pad} y={line(3)} size={2.6}>{`${u.connection}: ${panel.supply.phases}×${panel.supply.connectionSizeA}A · ${panel.earthing}`}</T>
      </g>
      {/* 3: גיליון */}
      <g>
        <T x={xs[2] - pad} y={line(0)} size={3.6} weight={700}>{sheetTitle}</T>
        <T x={xs[2] - pad} y={line(1)} size={2.8}>{`${u.date}: ${today()}`}</T>
        <T x={xs[2] - pad} y={line(2)} size={2.8}>{`${u.revision}: ${rev?.version ?? '1'}`}</T>
        <T x={xs[2] - pad} y={line(3)} size={2.8}>{`${page} / ${pages}`}</T>
      </g>
      {/* 4: חתימה */}
      <g>
        <T x={xs[3] - pad} y={line(0)} size={2.8}>{`${u.signature}:`}</T>
        <line x1={xs[3] - cols[3] + pad} y1={y + h - 6} x2={xs[3] - pad} y2={y + h - 6} stroke="#000" strokeWidth={0.2} />
      </g>
    </g>
  );
}

/** גיליון: מסגרת, אזור תוכן וחותמת. התוכן מוצג בתוך viewBox משלו ומותאם לגודל. */
export function Sheet({
  paper,
  orientation,
  project,
  panel,
  title,
  page,
  pages,
  watermark,
  content,
  children,
  id,
}: {
  paper: Paper;
  orientation: Orientation;
  project: Project;
  panel: Panel;
  title: string;
  page: number;
  pages: number;
  watermark?: boolean;
  /** viewBox של התוכן — אם לא ניתן, התוכן בקואורדינטות מ"מ של אזור התוכן */
  content?: { w: number; h: number };
  children: ReactNode;
  id?: string;
}) {
  const { w, h } = paperSize(paper, orientation);
  const m = 8;
  const tbH = 26;
  const area = { x: m + 3, y: m + 3, w: w - 2 * m - 6, h: h - 2 * m - tbH - 9 };
  return (
    <svg
      id={id}
      xmlns="http://www.w3.org/2000/svg"
      width={`${w}mm`}
      height={`${h}mm`}
      viewBox={`0 0 ${w} ${h}`}
      className="sheet"
      style={{ background: '#fff', color: '#000' }}
    >
      <rect x={0} y={0} width={w} height={h} fill="#fff" />
      <rect x={m} y={m} width={w - 2 * m} height={h - 2 * m} fill="none" stroke="#000" strokeWidth={0.5} />
      {content ? (
        <svg x={area.x} y={area.y} width={area.w} height={area.h} viewBox={`0 0 ${content.w} ${content.h}`} preserveAspectRatio="xMidYMin meet">
          {children}
        </svg>
      ) : (
        <g transform={`translate(${area.x} ${area.y})`}>{children}</g>
      )}
      <TitleBlock project={project} panel={panel} sheetTitle={title} x={m} y={h - m - tbH} w={w - 2 * m} h={tbH} page={page} pages={pages} />
      {watermark ? (
        <T x={w / 2} y={h / 2} size={22} align="middle" weight={700} fill="rgba(0,0,0,0.08)" rotate={-25}>
          {he.appName}
        </T>
      ) : null}
    </svg>
  );
}

/** אזור התוכן של גיליון במ"מ (כשאין viewBox) */
export function contentArea(paper: Paper, o: Orientation) {
  const { w, h } = paperSize(paper, o);
  return { w: w - 16 - 6, h: h - 16 - 26 - 9 };
}
