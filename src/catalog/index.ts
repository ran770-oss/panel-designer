import type { CatalogItem, Device, DeviceType, EnclosureItem } from '../model/types';
import base from './base.json';
import vendorMcb from './vendor-mcb.json';
import vendorMccb from './vendor-mccb.json';
import vendorRcd from './vendor-rcd.json';
import enclosureData from './enclosures.json';

/** קטלוג מאוחד: קטלוג היצרנים (מא"ז / מאמ"ת) + פריטים גנריים וזמניים לשאר הסוגים */
export const catalog: CatalogItem[] = [
  ...(vendorMcb as CatalogItem[]),
  ...(vendorMccb as CatalogItem[]),
  ...(vendorRcd as CatalogItem[]),
  ...(base as CatalogItem[]),
];
export const enclosures: EnclosureItem[] = enclosureData as EnclosureItem[];

const byId = new Map(catalog.map((c) => [c.id, c]));
const enclosureById = new Map(enclosures.map((e) => [e.id, e]));

export const getCatalogItem = (id: string) => byId.get(id);
export const getEnclosure = (id: string) => enclosureById.get(id);

export function brands(type?: DeviceType): string[] {
  return [...new Set(catalog.filter((c) => !type || c.type === type).map((c) => c.brand))];
}

export function seriesOf(type: DeviceType, brand: string): string[] {
  return [...new Set(catalog.filter((c) => c.type === type && c.brand === brand).map((c) => c.series ?? ''))];
}

export function itemsOf(type: DeviceType, brand: string, series?: string): CatalogItem[] {
  return catalog.filter((c) => c.type === type && c.brand === brand && (series === undefined || (c.series ?? '') === series));
}

/** תיאור פריט לתצוגה; כשאין מק"ט — סדרה ומפרט */
export function itemLabel(c: CatalogItem): string {
  const s = c.specs;
  const rcd = c.rcdSettingsmA ? ` ${c.rcdSettingsmA[0]}–${c.rcdSettingsmA.at(-1)}mA ${s.rcdType ?? ''}` : s.rcdmA ? ` ${s.rcdmA}mA ${s.rcdType ?? ''}` : s.rcdType ? ` ?mA ${s.rcdType}` : '';
  const spec = `${s.poles ? s.poles + 'P ' : ''}${s.curve ?? ''}${s.ratingA ? s.ratingA + 'A' : ''}${rcd}${s.rcdDelayed ? ' S' : ''}${s.breakingKA ? ` ${s.breakingKA}kA` : ''}`.trim();
  return c.sku ? `${c.sku} · ${spec}` : spec;
}

/** יצירת Device מפריט קטלוג */
export function deviceFromCatalog(item: CatalogItem): Device {
  return {
    catalogId: item.id,
    type: item.type,
    poles: item.specs.poles ?? 1,
    ratingA: item.specs.ratingA ?? 0,
    curve: item.specs.curve,
    rcdmA: item.specs.rcdmA,
    rcdType: item.specs.rcdType,
    rcdDelayed: item.specs.rcdDelayed || undefined,
    breakingKA: item.specs.breakingKA,
    interlock: item.specs.interlock,
    modules: item.modules,
  };
}

/** דירוג מועמדים: מאומת קודם, מק"ט מאומת קודם, ואז כושר הניתוק הנמוך שמספיק */
function rank(a: CatalogItem, b: CatalogItem): number {
  return (
    Number(b.verified) - Number(a.verified) ||
    Number(b.skuVerified) - Number(a.skuVerified) ||
    (a.specs.breakingKA ?? 999) - (b.specs.breakingKA ?? 999)
  );
}

export interface DeviceQuery extends Partial<Pick<Device, 'poles' | 'ratingA' | 'curve' | 'rcdmA' | 'rcdType'>> {
  series?: string;
  minBreakingKA?: number;
}

export function findItem(type: DeviceType, q: DeviceQuery, brand = 'גנרי'): CatalogItem | undefined {
  return catalog
    .filter(
      (c) =>
        c.type === type &&
        c.brand === brand &&
        (q.series === undefined || c.series === q.series) &&
        (q.poles === undefined || c.specs.poles === q.poles) &&
        (q.ratingA === undefined || c.specs.ratingA === q.ratingA) &&
        (q.curve === undefined || c.specs.curve === q.curve) &&
        (q.rcdmA === undefined || c.specs.rcdmA === q.rcdmA || !!c.rcdSettingsmA?.includes(q.rcdmA)) &&
        (q.rcdType === undefined || c.specs.rcdType === q.rcdType) &&
        (q.minBreakingKA === undefined || (c.specs.breakingKA ?? 0) >= q.minBreakingKA),
    )
    .sort(rank)[0];
}

/** חיפוש הפריט המתאים ביותר — לשימוש בתבניות ובעורך */
export function findDevice(type: DeviceType, q: DeviceQuery, brand = 'גנרי'): Device {
  const match = findItem(type, q, brand);
  if (!match) throw new Error(`catalog: no ${type} ${JSON.stringify(q)} for ${brand}`);
  const d = deviceFromCatalog(match);
  // פחת מתכוונן: מכוונים לרגישות שנדרשה
  return q.rcdmA !== undefined && match.rcdSettingsmA?.includes(q.rcdmA) ? { ...d, rcdmA: q.rcdmA } : d;
}

// ---- כושר ניתוק ----
const MCB_KA = [6, 10];
const MCCB_KA = [16, 25, 36, 50, 70, 100, 150];
/** ערכים סטנדרטיים: מא"ז 6 או 10kA; במאמ"ת יש מגוון */
export const BREAKING_KA: Partial<Record<DeviceType, number[]>> = { mcb: MCB_KA, rcbo: MCB_KA, mccb: MCCB_KA, 'mccb-rcd': MCCB_KA };

/**
 * הערכים שאפשר לבחור לרכיב. גנרי — הרשימה הסטנדרטית (הערך נקבע ידנית);
 * יצרן — מה שקיים בקטלוג שלו לאותו מספר קטבים, זרם ועקומה (בחירה מחליפה את הפריט).
 */
export function breakingOptions(d: Device): number[] {
  const item = byId.get(d.catalogId);
  const brand = item?.brand ?? 'גנרי';
  const std = BREAKING_KA[d.type] ?? [];
  const vendor =
    brand === 'גנרי'
      ? std
      : catalog
          .filter((c) => c.type === d.type && c.brand === brand && c.specs.poles === d.poles && c.specs.ratingA === d.ratingA && c.specs.curve === d.curve)
          .map((c) => c.specs.breakingKA)
          .filter((k): k is number => k !== undefined);
  const all = new Set([...vendor, ...(d.breakingKA !== undefined ? [d.breakingKA] : [])]);
  return [...all].sort((a, b) => a - b);
}

/** שינוי כושר הניתוק: אצל יצרן — מעבר לפריט המתאים (אותה סדרה אם יש); בגנרי — עדכון הערך */
export function withBreakingKA(d: Device, ka: number): Device {
  const item = byId.get(d.catalogId);
  if (!item || item.brand === 'גנרי') return { ...d, breakingKA: ka };
  const cands = catalog.filter(
    (c) => c.type === d.type && c.brand === item.brand && c.specs.poles === d.poles && c.specs.ratingA === d.ratingA && c.specs.curve === d.curve && c.specs.breakingKA === ka,
  );
  const it = cands.find((c) => c.series === item.series) ?? cands.sort(rank)[0];
  return it ? { ...deviceFromCatalog(it), interlock: d.interlock } : d;
}

/** מעלה כושר ניתוק לערך הסטנדרטי הקטן שמספיק לזרם הקצר (רכיב חדש בלוח תלת-פאזי וכו') */
export function fitBreakingKA(d: Device, needKA: number): Device {
  if ((d.breakingKA ?? 0) >= needKA) return d;
  const ka = breakingOptions(d).find((k) => k >= needKA);
  return ka === undefined ? d : withBreakingKA(d, ka);
}

/** מחירון אישי — ייבוא CSV פשוט: sku,price */
export function parsePriceCsv(csv: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const line of csv.split(/\r?\n/)) {
    const [sku, price] = line.split(',').map((s) => s.trim());
    const n = Number(price);
    if (sku && Number.isFinite(n)) out[sku] = n;
  }
  return out;
}

// ---- הסבת פרויקטים ישנים: catalogId שכבר לא קיים בקטלוג ----
const LEGACY_BRANDS: Record<string, string> = { generic: 'גנרי', schneider: 'Schneider', abb: 'ABB', hager: 'Hager', eaton: 'Eaton', chint: 'Chint' };

/** מחזיר Device עם catalogId תקף — אותו יצרן וזרם אם אפשר, אחרת גנרי */
export function migrateDevice(d: Device): Device {
  if (byId.has(d.catalogId)) return d;
  const brand = LEGACY_BRANDS[d.catalogId.split('-')[0]] ?? 'גנרי';
  const q: DeviceQuery = { poles: d.poles, ratingA: d.ratingA, curve: d.curve, rcdmA: d.rcdmA, rcdType: d.rcdType, minBreakingKA: d.breakingKA };
  const it = findItem(d.type, q, brand) ?? findItem(d.type, { ...q, minBreakingKA: undefined }, brand) ?? findItem(d.type, { poles: d.poles, ratingA: d.ratingA }, 'גנרי');
  return it ? { ...deviceFromCatalog(it), interlock: d.interlock ?? it.specs.interlock } : d;
}
