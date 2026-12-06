// מחולל קטלוג בסיס לסוגים שאין להם עדיין קטלוג יצרן (פחת, מפסק ראשי, מגן ברק, החלפה, מגען).
// מא"זים ומאמ"תים של יצרנים מגיעים מ-import-catalog.mjs. כאן: מא"ז/מאמ"ת גנרי בלבד + פריטים זמניים.
// מק"טים הם מזהים פנימיים (placeholder) — יש להחליף במק"טי יצרן אמיתיים.
import { writeFileSync } from 'node:fs';

const brands = [['generic', 'גנרי'], ['schneider', 'Schneider'], ['abb', 'ABB'], ['hager', 'Hager'], ['eaton', 'Eaton'], ['chint', 'Chint']];
const NOTE = 'פריט זמני — מק"ט פנימי וערכים טיפוסיים. להחליף בפריט מקטלוג היצרן.';
const items = [];
const add = (b, type, key, specs, modules) =>
  items.push({
    id: `${b[0]}-${key}`,
    brand: b[1],
    series: b[0] === 'generic' ? undefined : 'פריט זמני',
    sku: `${b[0].toUpperCase().slice(0, 3)}-${key.toUpperCase()}`,
    type,
    specs,
    modules,
    verified: false,
    skuVerified: false,
    note: NOTE,
  });

for (const b of brands) {
  if (b[0] === 'generic') {
    for (const poles of [1, 3]) for (const curve of ['B', 'C']) for (const a of [6, 10, 16, 20, 25, 32, 40, 50, 63])
      add(b, 'mcb', `mcb-${poles}p-${curve}${a}`, { poles, ratingA: a, curve, breakingKA: 6 }, poles);
    for (const a of [100, 160, 250]) add(b, 'mccb', `mccb-3p-${a}`, { poles: 3, ratingA: a, breakingKA: 25 }, 6);
  }
  // פחתים: ל-ABB/Schneider/Hager/Chint יש קטלוג יצרן (vendor-rcd.json)
  if (['generic', 'eaton'].includes(b[0])) for (const poles of [2, 4]) for (const a of [25, 40, 63]) for (const mA of [30, 300]) for (const t of ['A', 'AC'])
    add(b, 'rcd', `rcd-${poles}p-${a}-${mA}${t}`, { poles, ratingA: a, rcdmA: mA, rcdType: t }, poles === 2 ? 2 : 4);
  for (const a of [10, 16, 20, 32]) add(b, 'rcbo', `rcbo-1pn-C${a}-30A`, { poles: 2, ratingA: a, curve: 'C', rcdmA: 30, rcdType: 'A', breakingKA: 6 }, 2);
  for (const poles of [1, 3]) for (const a of [25, 40, 63, 80, 100, 125]) add(b, 'main-switch', `ms-${poles}p-${a}`, { poles, ratingA: a }, poles === 1 ? 2 : 4);
  for (const poles of [2, 4]) for (const a of [40, 63, 100]) add(b, 'manual-transfer', `mts-${poles}p-${a}`, { poles, ratingA: a, interlock: true }, poles === 2 ? 4 : 6);
  for (const poles of [2, 4]) for (const a of [40, 63, 100]) add(b, 'ats', `ats-${poles}p-${a}`, { poles, ratingA: a, interlock: true }, poles === 2 ? 6 : 8);
  for (const poles of [2, 4]) add(b, 'spd', `spd-${poles}p`, { poles, ratingA: 0 }, poles);
  add(b, 'contactor', 'ct-2p-25', { poles: 2, ratingA: 25 }, 1);
  add(b, 'contactor', 'ct-4p-40', { poles: 4, ratingA: 40 }, 3);
}
writeFileSync(new URL('../src/catalog/base.json', import.meta.url), JSON.stringify(items, null, 1));
console.log(items.length, 'items');
