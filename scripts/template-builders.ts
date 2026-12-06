// בוני תבניות — מריצים `npm run gen:templates` כדי לייצר את src/templates/*.json
import { findDevice } from '../src/catalog';
import { circ, dev, group } from '../src/model/tree';
import type { LoadType, Node, Panel, Phase, Supply } from '../src/model/types';

/** יצרן + כושר ניתוק מינימלי למא"זים (לפי זרם הקצר המשוער בלוח) */
type B = { name: string; ka?: number };

const mcb = (brand: B, a: number, label: string, loadType: LoadType, powerW: number, mm2: number, phase: Phase, curve: 'B' | 'C' = 'C', lengthM = 15): Node =>
  dev(findDevice('mcb', { poles: 1, ratingA: a, curve, minBreakingKA: brand.ka }, brand.name), [circ({ label, loadType, powerW, cable: { mm2, cores: 3, lengthM }, phase })]);

const mcb3 = (brand: B, a: number, label: string, loadType: LoadType, powerW: number, mm2: number, lengthM = 20): Node =>
  dev(findDevice('mcb', { poles: 3, ratingA: a, curve: 'C', minBreakingKA: brand.ka }, brand.name), [circ({ label, loadType, powerW, cable: { mm2, cores: 5, lengthM }, phase: 'L123' })]);

const rcd = (brand: B, poles: 2 | 4, a: number, children: Node[], rcdType: 'A' | 'AC' = 'A', mA = 30): Node =>
  dev(findDevice('rcd', { poles, ratingA: a, rcdmA: mA, rcdType }, brand.name), children);

/** מא"ז ראשי בגודל החיבור (עקומה C) */
const main = (brand: B, poles: 1 | 3, a: number, children: Node[]): Node =>
  dev(findDevice('mcb', { poles, ratingA: a, curve: 'C', minBreakingKA: brand.ka }, brand.name), children);
const spd = (brand: B, poles: 2 | 4): Node => dev(findDevice('spd', { poles }, brand.name));

const grid = (phases: 1 | 3, a: number): Supply => ({ type: 'grid', phases, connectionSizeA: a, voltage: phases === 3 ? 400 : 230 });

const panel = (id: string, name: string, supply: Supply, root: Node, rows: number, modulesPerRow = 18): Panel => ({
  id,
  name,
  location: 'כניסה לדירה',
  supply,
  earthing: 'TN-C-S',
  dwelling: true,
  enclosure: { rows, modulesPerRow },
  root,
});

export function buildTemplates(): { id: string; title: string; description: string; panel: Panel }[] {
  const g: B = { name: 'גנרי' };
  const s: B = { name: 'Schneider', ka: 10 };
  const h: B = { name: 'Hager', ka: 10 };
  const a: B = { name: 'ABB', ka: 10 };

  const apartment = panel(
    'apartment-1p',
    'לוח דירתי',
    grid(1, 40),
    main(g, 1, 40, [
      spd(g, 2),
      rcd(g, 2, 40, [
        mcb(g, 10, 'תאורה – סלון ומטבח', 'lighting', 400, 1.5, 'L1', 'B'),
        mcb(g, 10, 'תאורה – חדרים', 'lighting', 400, 1.5, 'L1', 'B'),
        mcb(g, 16, 'שקעים – סלון', 'sockets', 1500, 2.5, 'L1'),
        mcb(g, 16, 'שקעים – מטבח', 'sockets', 1500, 2.5, 'L1'),
        mcb(g, 16, 'שקעים – חדרים', 'sockets', 1500, 2.5, 'L1'),
        mcb(g, 16, 'מכונת כביסה', 'washer', 2000, 2.5, 'L1'),
      ]),
      rcd(g, 2, 40, [
        mcb(g, 16, 'דוד מים', 'water-heater', 2500, 2.5, 'L1'),
        mcb(g, 16, 'מזגן סלון', 'ac', 1200, 2.5, 'L1'),
        mcb(g, 16, 'מזגן חדר שינה', 'ac', 1200, 2.5, 'L1'),
        mcb(g, 16, 'תנור אפייה', 'oven', 2000, 2.5, 'L1'),
      ]),
    ]),
    2,
  );

  const house = panel(
    'house-3p',
    'לוח ראשי – בית פרטי',
    grid(3, 40),
    main(s, 3, 40, [
      spd(s, 4),
      rcd(s, 4, 40, [
        mcb(s, 10, 'תאורה – קומת קרקע', 'lighting', 500, 1.5, 'L1', 'B'),
        mcb(s, 10, 'תאורה – קומה א׳', 'lighting', 500, 1.5, 'L2', 'B'),
        mcb(s, 10, 'תאורת חוץ', 'lighting', 400, 1.5, 'L3', 'B'),
        mcb(s, 16, 'שקעים – סלון', 'sockets', 1500, 2.5, 'L1'),
        mcb(s, 16, 'שקעים – מטבח', 'sockets', 2000, 2.5, 'L2'),
        mcb(s, 16, 'שקעים – חדרים', 'sockets', 1500, 2.5, 'L3'),
        mcb(s, 16, 'מכונת כביסה', 'washer', 2000, 2.5, 'L1'),
        mcb(s, 16, 'דוד מים', 'water-heater', 2500, 2.5, 'L3'),
      ]),
      rcd(s, 4, 40, [
        mcb(s, 16, 'מזגן סלון', 'ac', 2000, 2.5, 'L2'),
        mcb(s, 16, 'מזגן הורים', 'ac', 1200, 2.5, 'L3'),
        mcb(s, 16, 'מזגן ילדים', 'ac', 1200, 2.5, 'L1'),
        mcb(s, 16, 'תנור אפייה', 'oven', 2500, 2.5, 'L2'),
        mcb3(s, 16, 'כיריים אינדוקציה', 'cooktop', 7000, 2.5, 10),
      ]),
    ]),
    3,
  );

  const commercial = panel(
    'commercial-small',
    'לוח עסק קטן',
    grid(3, 63),
    main(h, 3, 63, [
      spd(h, 4),
      rcd(h, 4, 40, [
        mcb(h, 10, 'תאורה – אולם', 'lighting', 800, 1.5, 'L1', 'B'),
        mcb(h, 10, 'תאורה – מחסן ושירותים', 'lighting', 500, 1.5, 'L2', 'B'),
        mcb(h, 10, 'שלט ותאורת חוץ', 'lighting', 400, 1.5, 'L3', 'B'),
        mcb(h, 16, 'שקעים – קופה ומחשבים', 'sockets', 1500, 2.5, 'L1'),
        mcb(h, 16, 'שקעים – אולם', 'sockets', 1500, 2.5, 'L2'),
        mcb(h, 16, 'שקעים – מטבחון', 'sockets', 2000, 2.5, 'L3'),
        mcb(h, 16, 'מקרר תצוגה', 'other', 1200, 2.5, 'L1'),
      ]),
      rcd(h, 4, 40, [mcb3(h, 25, 'מיזוג מרכזי', 'ac', 9000, 6, 25)]),
    ]),
    3,
  );
  commercial.location = 'חדר חשמל';

  const generator = panel(
    'generator-ats',
    'לוח עם גנרטור ומערכת החלפה',
    grid(3, 40),
    {
      id: 'tr',
      kind: 'transfer',
      sources: [grid(3, 40), { type: 'generator', phases: 3, connectionSizeA: 40, voltage: 400, label: 'גנרטור 25kVA' }],
      device: findDevice('ats', { poles: 4, ratingA: 63 }, a.name),
      child: main(a, 3, 40, [
        spd(a, 4),
        rcd(a, 4, 40, [
          mcb(a, 10, 'תאורה', 'lighting', 600, 1.5, 'L1', 'B'),
          mcb(a, 16, 'שקעים – סלון', 'sockets', 1500, 2.5, 'L2'),
          mcb(a, 16, 'שקעים – מטבח', 'sockets', 2000, 2.5, 'L3'),
          mcb(a, 16, 'מקרר ומקפיא', 'sockets', 800, 2.5, 'L1'),
          mcb(a, 16, 'משאבת מים', 'pump', 1500, 2.5, 'L2'),
          mcb(a, 16, 'מזגן', 'ac', 1500, 2.5, 'L1'),
          mcb(a, 16, 'שקעים – חדרים', 'sockets', 1500, 2.5, 'L1'),
          mcb(a, 16, 'דוד מים', 'water-heater', 2500, 2.5, 'L2'),
          mcb(a, 16, 'תנור אפייה', 'oven', 2000, 2.5, 'L3'),
        ]),
      ]),
    },
    3,
  );

  const pv = panel(
    'pv-battery',
    'לוח עם סולארי וסוללה',
    grid(3, 40),
    main(s, 3, 40, [
      spd(s, 4),
      rcd(s, 4, 40, [
        mcb(s, 10, 'תאורה', 'lighting', 600, 1.5, 'L1', 'B'),
        mcb(s, 16, 'שקעים – סלון', 'sockets', 1500, 2.5, 'L2'),
        mcb(s, 16, 'שקעים – מטבח', 'sockets', 2000, 2.5, 'L3'),
        mcb(s, 16, 'שקעים – חדרים', 'sockets', 1500, 2.5, 'L3'),
        mcb(s, 16, 'מזגן סלון', 'ac', 1500, 2.5, 'L2'),
        mcb(s, 16, 'דוד מים', 'water-heater', 2500, 2.5, 'L1'),
      ]),
      group(
        [
          mcb3(s, 25, 'ממיר סולארי 15kW', 'pv-inverter', 15000, 6, 30),
          mcb3(s, 20, 'ממיר סוללות 10kWh', 'battery-inverter', 5000, 4, 5),
        ],
        'parallel',
      ),
    ]),
    3,
  );

  const ev = panel(
    'ev-charger',
    'לוח עם עמדת טעינה',
    grid(3, 40),
    main(h, 3, 40, [
      spd(h, 4),
      rcd(h, 4, 40, [
        mcb(h, 10, 'תאורה', 'lighting', 600, 1.5, 'L1', 'B'),
        mcb(h, 16, 'שקעים – סלון', 'sockets', 1500, 2.5, 'L2'),
        mcb(h, 16, 'שקעים – מטבח', 'sockets', 2000, 2.5, 'L3'),
        mcb(h, 16, 'שקעים – חדרים', 'sockets', 1500, 2.5, 'L1'),
        mcb(h, 16, 'מזגן', 'ac', 1500, 2.5, 'L2'),
        mcb(h, 16, 'דוד מים', 'water-heater', 2500, 2.5, 'L3'),
      ]),
      rcd(h, 4, 40, [mcb3(h, 20, 'עמדת טעינה 11kW', 'ev-charger', 11000, 4, 25)], 'A'),
    ]),
    3,
  );
  ev.location = 'חניה';

  return [
    { id: 'apartment-1p', title: 'דירה חד-פאזית', description: '1×40A, שני פחתים, 10 מעגלים', panel: apartment },
    { id: 'house-3p', title: 'בית פרטי תלת-פאזי', description: '3×40A, כיריים תלת-פאזיות, 13 מעגלים', panel: house },
    { id: 'commercial-small', title: 'לוח מסחרי קטן', description: '3×63A, מיזוג מרכזי', panel: { ...commercial, dwelling: false } },
    { id: 'generator-ats', title: 'גנרטור ומערכת החלפה', description: 'ATS בין חברת החשמל לגנרטור', panel: generator },
    { id: 'pv-battery', title: 'סולארי וסוללה', description: 'ממיר 15kW וסוללה 10kWh', panel: pv },
    { id: 'ev-charger', title: 'עמדת טעינה לרכב', description: '11kW על פחת נפרד מסוג A', panel: ev },
  ];
}
