import { rcdText, type CircuitRow } from '../model/tree';
import type { BomLine } from '../model/derive';
import { he } from '../i18n/he';
import { T, deviceShort } from './common';

const RH = 6.2; // גובה שורה
const HEAD = 7.5;

interface Col<R> {
  title: string;
  w: number; // יחסי
  get: (r: R) => string;
  align?: 'right' | 'left' | 'middle';
}

function Table<R>({ cols, rows, w, title, y0 = 0, footer }: { cols: Col<R>[]; rows: R[]; w: number; title?: string; y0?: number; footer?: string }) {
  const total = cols.reduce((s, c) => s + c.w, 0);
  const widths = cols.map((c) => (c.w / total) * w);
  const rights: number[] = [];
  let acc = w;
  for (const cw of widths) {
    rights.push(acc);
    acc -= cw;
  }
  const top = y0 + (title ? 8 : 0);
  const h = HEAD + rows.length * RH;
  return (
    <g>
      {title ? (
        <T x={w} y={y0 + 5} size={4} weight={700}>{title}</T>
      ) : null}
      <rect x={0} y={top} width={w} height={HEAD} fill="#e9ecef" />
      {rows.map((_, i) => (i % 2 ? <rect key={i} x={0} y={top + HEAD + i * RH} width={w} height={RH} fill="#f8f9fa" /> : null))}
      <rect x={0} y={top} width={w} height={h} fill="none" stroke="#000" strokeWidth={0.35} />
      {rights.slice(1).map((x, i) => (
        <line key={i} x1={x} y1={top} x2={x} y2={top + h} stroke="#000" strokeWidth={0.15} />
      ))}
      <line x1={0} y1={top + HEAD} x2={w} y2={top + HEAD} stroke="#000" strokeWidth={0.3} />
      {cols.map((c, j) => (
        <T key={j} x={colX(c.align, rights[j], widths[j])} y={top + 5} size={2.8} weight={700} align={c.align ?? 'right'}>
          {c.title}
        </T>
      ))}
      {rows.map((r, i) =>
        cols.map((c, j) => (
          <T key={`${i}-${j}`} x={colX(c.align, rights[j], widths[j])} y={top + HEAD + i * RH + 4.3} size={2.7} align={c.align ?? 'right'}>
            {c.get(r)}
          </T>
        )),
      )}
      {footer ? (
        <T x={w} y={top + h + 6} size={3.2} weight={700}>{footer}</T>
      ) : null}
    </g>
  );
}

function colX(align: Col<unknown>['align'], right: number, w: number) {
  if (align === 'middle') return right - w / 2;
  if (align === 'left') return right - w + 1.8;
  return right - 1.8;
}

const u = he.ui;

export function circuitRowsPerPage(h: number) {
  return Math.floor((h - 8 - HEAD - 4) / RH);
}

export function CircuitTable({ rows, w }: { rows: CircuitRow[]; w: number }) {
  const cols: Col<CircuitRow>[] = [
    { title: u.no, w: 0.5, get: (r) => String(r.no), align: 'middle' },
    { title: u.label, w: 3.2, get: (r) => r.circuit.label },
    { title: u.loadType, w: 1.4, get: (r) => he.loadType[r.circuit.loadType] },
    { title: u.protection, w: 1.5, get: (r) => (r.protection ? deviceShort(r.protection) : '—'), align: 'middle' },
    { title: u.rcdCol, w: 1.5, get: (r) => (r.rcd ? rcdText(r.rcd) : '—'), align: 'middle' },
    { title: u.cable, w: 1.3, get: (r) => `${r.circuit.cable.cores}×${r.circuit.cable.mm2}mm²`, align: 'middle' },
    { title: u.length, w: 0.8, get: (r) => `${r.circuit.cable.lengthM}m`, align: 'middle' },
    { title: u.power, w: 0.9, get: (r) => `${(r.circuit.powerW / 1000).toFixed(1)}kW`, align: 'middle' },
    { title: u.phase, w: 0.9, get: (r) => (r.circuit.phase === 'L123' ? 'L1L2L3' : r.circuit.phase), align: 'middle' },
  ];
  return <Table cols={cols} rows={rows} w={w} title={u.circuitTable} />;
}

export function BomTable({ lines, w, withPrices, total }: { lines: BomLine[]; w: number; withPrices: boolean; total?: number }) {
  const money = (n?: number) => (n === undefined ? '—' : `₪${n.toLocaleString('he-IL', { maximumFractionDigits: 2 })}`);
  const cols: Col<BomLine>[] = [
    { title: u.item, w: 3.4, get: (l) => l.description },
    { title: u.brand, w: 1.2, get: (l) => l.brand || '—' },
    { title: u.skuCol, w: 1.8, get: (l) => (l.skuVerified === false ? `${l.sku || '—'}*` : l.sku || '—'), align: 'middle' },
    { title: u.qty, w: 0.9, get: (l) => `${l.qty} ${l.unit}` , align: 'middle' },
  ];
  if (withPrices) {
    cols.push({ title: u.priceCol, w: 1, get: (l) => money(l.unitPrice), align: 'middle' });
    cols.push({ title: u.total, w: 1.1, get: (l) => money(l.total), align: 'middle' });
  }
  return (
    <Table
      cols={cols}
      rows={lines}
      w={w}
      title={u.bom}
      footer={[withPrices && total !== undefined ? `${u.total}: ${money(total)} ${u.beforeVat}` : '', lines.some((l) => l.skuVerified === false) ? u.skuFootnote : ''].filter(Boolean).join('   ·   ') || undefined}
    />
  );
}
