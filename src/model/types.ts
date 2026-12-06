// מודל הנתונים — ליבה. כל הפלטים נגזרים מעץ ה-Panel; אין נתונים כפולים.

export type Phase = 'L1' | 'L2' | 'L3';
export type Curve = 'B' | 'C' | 'D' | 'K' | 'Z';
/** מהחלש לחזק */
export const RCD_TYPES = ['AC', 'A', 'A-SI', 'F', 'B'] as const;
export type RcdType = (typeof RCD_TYPES)[number];
export type SupplyType = 'grid' | 'generator' | 'pv' | 'battery';

export interface Installer {
  name: string;
  company: string;
  licenseNo: string;
  licenseType: string;
  companyId: string; // ח.פ.
  logo?: string; // data URL
  phone: string;
}

export interface Revision {
  version: string;
  date: string; // ISO
  note: string;
}

export interface Project {
  id: string;
  client: string;
  address: string;
  installer: Installer;
  panels: Panel[];
  revisions: Revision[];
  /** שלב 2+: מערכות בקרה (Shelly / KNX) — ישות נפרדת מהעץ החשמלי */
  controllers?: Controller[];
}

export interface Supply {
  type: SupplyType;
  phases: 1 | 3;
  connectionSizeA: number;
  voltage: number;
  /** זרם קצר משוער בנקודת החיבור (kA) — לבדיקת כושר ניתוק */
  shortCircuitKA?: number;
  label?: string;
}

export interface Enclosure {
  catalogId?: string;
  rows: number;
  modulesPerRow: number;
}

export interface Panel {
  id: string;
  name: string;
  location: string;
  supply: Supply;
  enclosure?: Enclosure;
  earthing: 'TN-C-S' | 'TN-S' | 'TT';
  /** לוח של דירת מגורים — קובע אם חל כלל הקיצור 1.5/2.5 ממ"ר. לא הוגדר = דירה (מחמיר) */
  dwelling?: boolean;
  /** גובה מרכז שורות המא"זים מהרצפה, בס"מ — השורה העליונה והתחתונה */
  mcbCenterCm?: { top?: number; bottom?: number };
  /** הגדרות סידור חזית הלוח. לא הוגדר = ברירות המחדל ב-model/front.ts */
  front?: FrontOptions;
  root: Node;
}

export type MainVPos = 'top' | 'bottom';
export type MainHPos = 'right' | 'center' | 'left';

export interface FrontOptions {
  /** שורת המפסק הראשי */
  mainV?: MainVPos;
  /** מיקום המפסק הראשי בשורה */
  mainH?: MainHPos;
  /** כל פחת (עם המא"זים שלו) פותח שורה חדשה */
  groupPerRow?: boolean;
  /** מגענים וממסרים בשורה נפרדת אחרי ההגנות */
  controlsOwnRow?: boolean;
  /** אחוז מקום פנוי מינימלי בהצעת גודל קופסה */
  sparePct?: number;
}

export type DeviceType =
  | 'main-switch' // מנתק — מפסק ללא הגנת זרם יתר
  | 'mcb' // מא"ז — מפסק אוטומטי זעיר
  | 'rcd' // ממסר פחת
  | 'rcbo' // מא"ז משולב פחת
  | 'mccb' // מאמ"ת — מפסק אוטומטי (בריקר)
  | 'mccb-rcd' // מאמ"ת משולב פחת (מאמ"ת + מודול פחת)
  | 'el-relay' // ממסר פחת חיצוני + טבעת
  | 'ats' // מערכת החלפה אוטומטית
  | 'manual-transfer' // מחליף ידני 1-0-2
  | 'contactor'
  | 'spd' // מגן ברק
  | 'meter';

export interface Device {
  catalogId: string;
  type: DeviceType;
  poles: number;
  ratingA: number;
  curve?: Curve;
  rcdmA?: number;
  rcdType?: RcdType;
  /** פחת סלקטיבי / מושהה (S) */
  rcdDelayed?: boolean;
  breakingKA?: number;
  modules: number;
  /** למערכת החלפה: האם קיימת נעילה (מכנית/חשמלית) נגד חיבור בו-זמני */
  interlock?: boolean;
}

export type LoadType =
  | 'lighting'
  | 'sockets'
  | 'ac'
  | 'water-heater'
  | 'oven'
  | 'cooktop'
  | 'washer'
  | 'ev-charger'
  | 'pv-inverter'
  | 'battery-inverter'
  | 'pump'
  | 'motor'
  | 'other';

export interface Cable {
  mm2: number;
  cores: number;
  lengthM: number;
  /** ברירת מחדל: נחושת */
  material?: 'cu' | 'al';
  /** טמפ' בידוד מרבית — 70 (PVC) או 90 (XLPE / נטול הלוגן). ברירת מחדל 70 */
  insulationC?: 70 | 90;
  /** שיטת התקנה (א'–ל"א) לפי תקנות העמסה 2014. ריק = חישוב לפי הטבלה המחמירה */
  method?: string;
  /** טמפ' סביבה (אוויר או קרקע לפי השיטה). ריק = תנאי הייחוס */
  ambientC?: number;
  /** מספר מעגלים מקובצים יחד (כולל זה). ריק = 1 */
  groupedCircuits?: number;
  /** סידור הקיבוץ באוויר — שורה בטבלת מקדמים 4. ריק = צרור (המחמיר) */
  grouping?: string;
}

export interface Circuit {
  id: string;
  label: string; // "מטבח – שקעים"
  loadType: LoadType;
  powerW: number;
  cable: Cable;
  phase: Phase | 'L123';
}

export type Node =
  | { id: string; kind: 'device'; device: Device; children: Node[] }
  | { id: string; kind: 'group'; topology: 'series' | 'parallel'; children: Node[] }
  | { id: string; kind: 'transfer'; sources: Supply[]; device: Device; child: Node }
  | { id: string; kind: 'circuit'; circuit: Circuit }; // עלה — צרכן סופי; ההגנה שלו = ה-device הקרוב מעליו

export type NodeKind = Node['kind'];

/** מקור הנתונים של פריט קטלוג — מוצג בממשק ובכתב הכמויות */
export interface Provenance {
  /** true רק אם הערך נקרא ישירות מדף נתונים */
  verified: boolean;
  /** מק"ט שאומת מול דוגמאות אמיתיות; false = מק"ט משוער או פנימי */
  skuVerified: boolean;
  source?: string;
  note?: string;
}

export interface CatalogItem extends Provenance {
  id: string;
  brand: string;
  series?: string;
  /** ריק כשאין מק"ט ידוע */
  sku: string;
  type: DeviceType;
  specs: Partial<Omit<Device, 'catalogId' | 'type' | 'modules'>>;
  modules: number;
  widthMm?: number;
  /** פחת מתכוונן: הרגישויות האפשריות (mA) */
  rcdSettingsmA?: number[];
  price?: number;
  supplierId?: string;
  sponsored?: boolean;
}

export interface EnclosureItem extends Provenance {
  id: string;
  brand: string;
  series?: string;
  sku: string;
  material?: string;
  mounting?: string;
  ip?: string;
  ik?: string;
  /** null כשהקופסה אינה מודולרית (ארון עם פלטה) */
  modules: number | null;
  rows: number | null;
  modulesPerRow: number | null;
  dimsMm?: { h: number | null; w: number | null; d: number | null };
  refPriceILS?: number;
  price?: number;
  supplierId?: string;
  sponsored?: boolean;
}

export interface Controller {
  id: string;
  catalogId: string;
  brand: string; // Shelly, KNX...
  channels: number;
  controls: string[]; // circuitId[]
}
