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
