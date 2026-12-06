// גזירות פלט מהעץ — טבלת מעגלים, כתב כמויות, קבוצות ללקוח
import type { Device, Node, Panel } from './types';
import { isRcd, listCircuits, listDevices, rcdText, type CircuitRow } from './tree';
import { getCatalogItem, getEnclosure } from '../catalog';
import { he } from '../i18n/he';

export interface BomLine {
  key: string;
  brand: string;
  sku: string;
  description: string;
  qty: number;
  unit: string;
  unitPrice?: number;
  total?: number;
  /** false = מק"ט לא מאומת או חסר (מסומן * בפלט); undefined = לא רלוונטי */
  skuVerified?: boolean;
}

/** כתב כמויות: רכיבים לפי פריט קטלוג + כבלים לפי חתך */
export function bom(panel: Panel, prices: Record<string, number> = {}): BomLine[] {
  const map = new Map<string, BomLine>();
  for (const { device } of listDevices(panel.root)) {
    const item = getCatalogItem(device.catalogId);
    const key = device.catalogId;
    const line = map.get(key);
    if (line) {
      line.qty += 1;
      continue;
    }
    const sku = item?.sku ?? '';
    map.set(key, {
      key,
      brand: item?.brand ?? '',
      sku,
      description: [deviceDescription(device), item?.series && item.series !== 'פריט זמני' ? item.series : ''].filter(Boolean).join(' · '),
      qty: 1,
      unit: 'יח׳',
      unitPrice: (sku ? prices[sku] : undefined) ?? item?.price,
      skuVerified: !!item?.skuVerified,
    });
  }
  const cables = new Map<string, BomLine>();
  for (const r of listCircuits(panel.root)) {
    const { cores, mm2, lengthM } = r.circuit.cable;
    const key = `cable-${cores}x${mm2}`;
    const sku = `${cores}×${mm2}`;
    const line = cables.get(key);
    if (line) line.qty += lengthM;
    else cables.set(key, { key, brand: '', sku, description: `כבל ${cores}×${mm2} ממ"ר`, qty: lengthM, unit: "מ'", unitPrice: prices[sku] });
  }
  const encLines: BomLine[] = [];
  const enc = panel.enclosure?.catalogId ? getEnclosure(panel.enclosure.catalogId) : undefined;
  if (enc) {
    encLines.push({
      key: enc.id,
      brand: enc.brand,
      sku: enc.sku,
      description: ['קופסת לוח', enc.series, enc.modules ? `${enc.modules} מודולים` : '', enc.ip].filter(Boolean).join(' · '),
      qty: 1,
      unit: 'יח׳',
      unitPrice: (enc.sku ? prices[enc.sku] : undefined) ?? enc.price,
      skuVerified: enc.skuVerified,
    });
  }
  const lines = [...encLines, ...map.values(), ...[...cables.values()].sort((a, b) => a.key.localeCompare(b.key))];
  for (const l of lines) if (l.unitPrice !== undefined) l.total = l.unitPrice * l.qty;
  return lines;
}

export function bomTotal(lines: BomLine[]): number | undefined {
  if (!lines.some((l) => l.total !== undefined)) return undefined;
  return lines.reduce((s, l) => s + (l.total ?? 0), 0);
}

function deviceDescription(d: Device): string {
  const name = he.deviceType[d.type];
  switch (d.type) {
    case 'mcb':
      return `${name} ${d.poles}P ${d.curve ?? ''}${d.ratingA}A ${d.breakingKA ?? ''}kA`.trim();
    case 'rcd':
      return `${name} ${d.poles}P ${d.ratingA}A ${rcdText(d)}`;
    case 'mccb-rcd':
      return `${name} ${d.poles}P ${d.ratingA}A ${rcdText(d)}`;
    case 'el-relay':
      return `${name} ${rcdText(d)}`;
    case 'rcbo':
      return `${name} ${d.curve ?? ''}${d.ratingA}A ${d.rcdmA}mA`;
    default:
      return `${name} ${d.poles}P ${d.ratingA ? d.ratingA + 'A' : ''}`.trim();
  }
}

export interface ClientGroup {
  id: string;
  title: string;
  rows: CircuitRow[];
}

/** קבוצות לתוכנית הלקוח: לפי ממסר הפחת שמגן על המעגלים */
export function clientGroups(panel: Panel): ClientGroup[] {
  const rows = listCircuits(panel.root);
  const groups = new Map<string, ClientGroup>();
  let rcdNo = 0;
  const rcdIndex = new Map<string, number>();
  const rcdNodeOf = (path: Node[]) =>
    [...path].reverse().find((n) => n.kind === 'device' && isRcd(n.device));
  for (const r of rows) {
    const n = rcdNodeOf(r.path);
    const id = n?.id ?? 'none';
    if (!groups.has(id)) {
      let title = 'ללא פחת';
      if (n && n.kind === 'device') {
        if (!rcdIndex.has(id)) rcdIndex.set(id, ++rcdNo);
        title = `פחת ${rcdIndex.get(id)} · ${n.device.rcdmA ?? '?'}mA`;
      }
      groups.set(id, { id, title, rows: [] });
    }
    groups.get(id)!.rows.push(r);
  }
  return [...groups.values()];
}

export function chunk<T>(arr: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out.length ? out : [[]];
}
