// ייבוא קטלוג היצרנים מ-data/catalog-source (פלט של build.py) לפורמט CatalogItem של האפליקציה.
// הרצה: npm run import:catalog   (אחרי עדכון והרצה של build.py והעתקת הקבצים ל-data/catalog-source)
import { readFileSync, writeFileSync } from 'node:fs';

const src = (f) => JSON.parse(readFileSync(new URL(`../data/catalog-source/${f}`, import.meta.url), 'utf8'));
const out = (f, data) => writeFileSync(new URL(`../src/catalog/${f}`, import.meta.url), JSON.stringify(data));
const nn = (v) => (v === null || v === undefined || v === '' ? undefined : v);

// ---------- מא"זים (MCB) ----------
const mcb = src('mcb.json').map((r) => ({
  id: r.id,
  brand: r.brand,
  series: r.series,
  sku: r.sku ?? '',
  type: 'mcb',
  specs: { poles: r.poles, ratingA: r.rating_a, curve: r.curve, breakingKA: nn(r.icn_ka) ?? nn(r.icu_ka) },
  modules: r.modules,
  widthMm: nn(r.width_mm),
  price: nn(r.price_ils),
  supplierId: nn(r.supplier_id),
  sponsored: !!r.sponsored,
  verified: !!r.verified,
  skuVerified: !!r.sku_verified && !!r.sku,
  source: nn(r.source),
  note: nn(r.note),
}));

// ---------- מאמ"תים (MCCB): שורה לכל מסגרת × קוד ניתוק × קטבים × זרם ----------
const STD = [16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 320, 400, 500, 630];
export function parseRatings(s, frame) {
  const txt = String(s ?? '');
  if (/^\s*\d+(\s*,\s*\d+)+\s*$/.test(txt)) return txt.split(',').map((x) => Number(x.trim()));
  const nums = [...txt.matchAll(/\d+/g)].map((m) => Number(m[0]));
  let lo = 16;
  let hi = frame;
  const range = txt.match(/(\d+)\s*[–-]\s*(\d+)/);
  if (range) {
    lo = Number(range[1]);
    hi = Number(range[2]);
  } else if (/עד/.test(txt) && nums.length) hi = nums[0];
  else if (nums.length) return nums.filter((n) => n >= 6); // ערכים מפורשים: "160 / 250", "40/63"
  return STD.filter((a) => a >= lo && a <= hi);
}

const mccb = [];
for (const r of src('mccb.json')) {
  for (const poles of r.poles) {
    const dims = r.dims_mm_whd?.[`${poles}P`];
    const modules = dims ? Math.ceil(dims[0] / 17.5) : poles <= 2 ? 3 : poles === 3 ? 5 : 6;
    for (const a of parseRatings(r.ratings_a, r.frame_a)) {
      mccb.push({
        id: `${r.id}|${poles}P|${a}`,
        brand: r.brand,
        series: `${r.series} ${r.breaking_code}`,
        sku: '',
        type: 'mccb',
        specs: { poles, ratingA: a, breakingKA: nn(r.icu_ka_415v) },
        modules,
        widthMm: dims?.[0],
        price: nn(r.price_ils),
        supplierId: nn(r.supplier_id),
        sponsored: !!r.sponsored,
        verified: !!r.verified,
        skuVerified: false,
        source: nn(r.source),
        note: [nn(r.note), dims ? undefined : 'מספר מודולים משוער — אין מידות בקטלוג'].filter(Boolean).join(' · ') || undefined,
      });
    }
  }
}

// ---------- מבני לוחות ----------
const enclosures = src('enclosures.json')
  .filter((r) => r.brand !== 'פטיה' || r.sku) // רשומת placeholder בלי נתונים
  .map((r) => ({
    id: r.id,
    brand: r.brand,
    series: nn(r.series),
    sku: r.sku ?? '',
    material: nn(r.material),
    mounting: nn(r.mounting),
    ip: nn(r.ip),
    ik: nn(r.ik),
    modules: r.modules ?? null,
    rows: r.rows ?? null,
    modulesPerRow: r.modules_per_row ?? null,
    dimsMm: { h: r.height_mm ?? null, w: r.width_mm ?? null, d: r.depth_mm ?? null },
    refPriceILS: nn(r.ref_price_ils),
    price: nn(r.price_ils),
    supplierId: nn(r.supplier_id),
    sponsored: !!r.sponsored,
    verified: !!r.verified,
    skuVerified: !!r.sku && !!r.verified,
    source: nn(r.source),
    note: nn(r.note),
  }));

// ---------- פחתים (build_rcd.py) ----------
const RCD_ORDER = ['AC', 'A', 'A-SI', 'F', 'B'];
const IDN_STEPS = [30, 100, 300, 500, 1000, 3000, 10000, 30000];

/** סוג פחת: כשמופיעים כמה סוגים או "לאמת" — לוקחים את החלש (שמרני) */
export function parseRcdType(t) {
  const txt = String(t ?? '');
  const found = [...txt.matchAll(/A-SI|AC|A|F|B/g)].map((m) => m[0]);
  if (!found.length) return { type: undefined, uncertain: true };
  const weakest = found.sort((a, b) => RCD_ORDER.indexOf(a) - RCD_ORDER.indexOf(b))[0];
  return { type: weakest, uncertain: found.length > 1 || /לאמת/.test(txt) };
}

/** רגישויות פחת: מערך מספרים, או טווח "30 … 30000" שממופה לדרגות התקניות */
export function parseIdn(v) {
  if (!Array.isArray(v)) return [];
  const nums = v.filter((x) => typeof x === 'number');
  if (v.some((x) => typeof x !== 'number') && nums.length >= 2) {
    const [lo, hi] = [Math.min(...nums), Math.max(...nums)];
    return IDN_STEPS.filter((n) => n >= lo && n <= hi);
  }
  return nums;
}

/** ברירת מחדל לרגישות מתכווננת: 300mA אם קיים, אחרת הערך הנמוך */
export const defaultIdn = (list) => (list.length ? (list.includes(300) ? 300 : Math.min(...list)) : undefined);

/** מק"ט שמכיל כמה וריאנטים, למשל "HBA160H (3P), HBA161H (4P)" — בוחרים לפי קטבים */
export function skuForPoles(raw, poles) {
  const txt = String(raw ?? '').trim();
  if (!txt) return '';
  for (const part of txt.split(/[,،]/)) {
    const m = part.match(/^\s*([A-Z0-9][A-Z0-9.\-/]+)\s*\(([^)]*)\)/i);
    if (m && new RegExp(`\\b${poles}P\\b`).test(m[2])) return m[1];
  }
  return /^[A-Z0-9][A-Z0-9.\-/]+$/i.test(txt) ? txt : '';
}

const joinNote = (...xs) => xs.filter(Boolean).join(' · ') || undefined;

const rccb = src('rccb.json').map((r) => {
  const t = parseRcdType(r.rcd_type);
  return {
    id: r.id,
    brand: r.brand,
    series: r.series,
    sku: r.sku ?? '',
    type: 'rcd',
    specs: { poles: r.poles, ratingA: r.rating_a, rcdmA: nn(r.idn_ma), rcdType: t.type, rcdDelayed: !!r.time_delayed, breakingKA: undefined },
    modules: r.modules,
    widthMm: nn(r.width_mm),
    price: nn(r.price_ils),
    supplierId: nn(r.supplier_id),
    sponsored: !!r.sponsored,
    verified: !!r.verified,
    skuVerified: !!r.sku_verified && !!r.sku,
    source: nn(r.source),
    note: joinNote(nn(r.note), t.uncertain ? `סוג פחת במקור: ${r.rcd_type} — נלקח החלש` : undefined),
  };
});

const addons = [];
for (const r of src('rcd_addon.json')) {
  const t = parseRcdType(r.rcd_type);
  for (const a of parseRatings(r.rating_a, 63)) {
    addons.push({
      id: parseRatings(r.rating_a, 63).length > 1 ? `${r.id}|${a}` : r.id,
      brand: r.brand,
      series: r.series,
      sku: r.sku ?? '',
      type: 'rcd',
      specs: { poles: r.poles, ratingA: a, rcdmA: nn(r.idn_ma), rcdType: t.type, rcdDelayed: !!r.time_delayed },
      modules: typeof r.modules === 'number' ? r.modules : r.poles,
      widthMm: nn(r.width_mm),
      price: nn(r.price_ils),
      sponsored: false,
      verified: !!r.verified,
      skuVerified: !!r.sku_verified && !!r.sku,
      source: nn(r.source),
      note: joinNote(
        'בלוק פחת שמתחבר למא"ז',
        r.compatible_with ? `תואם: ${r.compatible_with}` : undefined,
        nn(r.note),
        t.uncertain ? `סוג פחת במקור: ${r.rcd_type} — נלקח החלש` : undefined,
        typeof r.modules === 'number' ? undefined : 'מספר מודולים משוער',
      ),
    });
  }
}

const mainRcd = [];
for (const r of src('main_rcd.json')) {
  const t = parseRcdType(r.rcd_type);
  const idn = parseIdn(r.idn_settings_ma);
  const frame = Math.max(...[].concat(r.frame_a ?? [630]));
  const delays = Array.isArray(r.delay_settings_ms) ? r.delay_settings_ms : [];
  for (const poles of [].concat(r.poles ?? [])) {
    const modules = r.dims_mm_whd ? Math.ceil(r.dims_mm_whd[0] / 17.5) : poles === 3 ? 6 : 8;
    const sku = skuForPoles(r.sku, poles);
    for (const a of parseRatings(r.rating_a, frame)) {
      mainRcd.push({
        id: `${r.id}|${poles}P|${a}`,
        brand: r.brand,
        series: `${r.breaker_series} + ${r.rcd_module}`,
        sku,
        type: 'mccb-rcd',
        specs: { poles, ratingA: a, rcdmA: defaultIdn(idn), rcdType: t.type, rcdDelayed: delays.some((d) => d > 0) || undefined },
        rcdSettingsmA: idn.length > 1 ? idn : undefined,
        modules,
        price: nn(r.price_ils),
        sponsored: false,
        verified: !!r.verified,
        skuVerified: false,
        source: nn(r.source),
        note: joinNote(
          nn(r.note),
          r.sku && !sku ? `מק"ט במקור: ${r.sku}` : undefined,
          idn.length ? undefined : 'רגישות לא ידועה — לאמת',
          t.uncertain ? `סוג פחת במקור: ${r.rcd_type} — נלקח החלש` : undefined,
          delays.length > 1 ? `השהיה מתכווננת: ${delays.join('/')}ms` : typeof r.delay_settings_ms === 'string' ? `השהיה: ${r.delay_settings_ms}` : undefined,
          r.dims_mm_whd ? undefined : 'מספר מודולים משוער — אין מידות',
          'כושר ניתוק לפי המאמ"ת — לאמת',
        ),
      });
    }
  }
}

const relays = src('el_relays.json').map((r) => {
  const t = parseRcdType(r.rcd_type);
  const idn = parseIdn(r.idn_settings_ma);
  return {
    id: r.id,
    brand: r.brand,
    series: r.series,
    sku: /^[A-Z0-9][A-Z0-9.\-/]+$/i.test(String(r.sku ?? '').trim()) ? r.sku.trim() : '',
    type: 'el-relay',
    specs: { poles: 0, ratingA: 0, rcdmA: defaultIdn(idn), rcdType: t.type },
    rcdSettingsmA: idn.length > 1 ? idn : undefined,
    modules: 0,
    sponsored: false,
    verified: !!r.verified,
    skuVerified: false,
    source: nn(r.source),
    note: joinNote(
      nn(r.note),
      r.sku ? `מק"ט במקור: ${r.sku}` : undefined,
      r.delay ? `השהיה: ${r.delay}` : undefined,
      idn.length ? undefined : 'רגישות לא ידועה — לאמת',
      'לא נספר במודולים — להזין לפי הדגם',
    ),
  };
});

const rcd = [...rccb, ...addons, ...mainRcd, ...relays];

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('import-catalog.mjs')) {
  out('vendor-mcb.json', mcb);
  out('vendor-mccb.json', mccb);
  out('enclosures.json', enclosures);
  out('vendor-rcd.json', rcd);
  console.log(`mcb ${mcb.length} · mccb ${mccb.length} · rccb ${rccb.length} · addon ${addons.length} · main-rcd ${mainRcd.length} · relays ${relays.length} · enclosures ${enclosures.length}`);
}
