import type { Device, Enclosure, Panel } from '../model/types';
import { arrangeFront, frontOptions, type FrontLayout, type PlacedBlock } from '../model/front';
import { he } from '../i18n/he';
import { T } from './common';
import { rcdText } from '../model/tree';

// יחידות שרטוט: מודול = 9 (18 מ"מ בקנה מידה 1:2)
const MOD = 9;
const DEV_H = 50; // גוף הרכיב (כולל אזורי ההדקים)
const STRIP_Y = DEV_H + 2; // פס השילוט מתחת לרכיב
const STRIP_H = 12;
const ROW_H = STRIP_Y + STRIP_H;
const ROW_GAP = 12;
const PAD = 12; // שולי הקופסה
const LABEL_W = 10; // עמודת מספרי שורות
const RAIL_Y = DEV_H / 2; // מרכז פס ה-DIN ביחס לראש השורה

const INK = '#1a1a1a';
const EDGE = '#8a8d90'; // קו מתאר רך לגופים
const LEVER = '#2b2d31';

// צבעים לפי סוג רכיב
const C = {
  body: 'url(#pf-body)', // גוף לבן עם הצללה צדדית
  bodyGrey: 'url(#pf-body-grey)',
  bodyDark: 'url(#pf-body-dark)',
  face: '#f4f4f1',
  rcdLever: '#1f5fa8', // פחת — ידית כחולה
  mainLever: '#c62828', // מפסק ראשי — ידית אדומה
  spdBody: '#e9ecef',
  spdOk: '#2fa84f',
  contactor: '#d9dde1',
  meterLcd: '#bfe3c8',
  test: '#f5c400',
};

/** תג צבע לפי הזרם — לפי קוד הצבעים המוכר של נתיכים (DIAZED/NEOZED) */
function ratingColor(a?: number): { bg: string; fg: string } {
  if (!a) return { bg: '#9aa0a6', fg: '#fff' };
  if (a <= 2) return { bg: '#f48fb1', fg: '#000' };
  if (a <= 4) return { bg: '#8d6e63', fg: '#fff' };
  if (a <= 6) return { bg: '#2e9e4f', fg: '#fff' };
  if (a <= 10) return { bg: '#d32f2f', fg: '#fff' };
  if (a <= 13) return { bg: '#ef6c00', fg: '#fff' };
  if (a <= 16) return { bg: '#78909c', fg: '#fff' };
  if (a <= 20) return { bg: '#1e63c4', fg: '#fff' };
  if (a <= 25) return { bg: '#f2c200', fg: '#000' };
  if (a <= 32) return { bg: '#7b3fb0', fg: '#fff' };
  if (a <= 40) return { bg: '#212121', fg: '#fff' };
  if (a <= 50) return { bg: '#fafafa', fg: '#000' };
  if (a <= 63) return { bg: '#b87333', fg: '#fff' };
  if (a <= 80) return { bg: '#c0c4c8', fg: '#000' };
  return { bg: '#d32f2f', fg: '#fff' };
}

/** הגדרות מעברי צבע וצל — פעם אחת לשרטוט */
function Defs() {
  return (
    <defs>
      <linearGradient id="pf-body" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#e2e2de" />
        <stop offset="0.12" stopColor="#fdfdfb" />
        <stop offset="0.85" stopColor="#f6f6f3" />
        <stop offset="1" stopColor="#d6d6d1" />
      </linearGradient>
      <linearGradient id="pf-body-grey" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#c9ccd0" />
        <stop offset="0.12" stopColor="#e9ecef" />
        <stop offset="0.85" stopColor="#e1e4e7" />
        <stop offset="1" stopColor="#bfc3c7" />
      </linearGradient>
      <linearGradient id="pf-body-dark" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#1d1f22" />
        <stop offset="0.12" stopColor="#3a3d42" />
        <stop offset="0.85" stopColor="#33363a" />
        <stop offset="1" stopColor="#17181a" />
      </linearGradient>
      <linearGradient id="pf-gloss" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#fff" stopOpacity="0.55" />
        <stop offset="0.45" stopColor="#fff" stopOpacity="0.05" />
        <stop offset="1" stopColor="#000" stopOpacity="0.25" />
      </linearGradient>
      <linearGradient id="pf-metal" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#f1f3f5" />
        <stop offset="0.5" stopColor="#aeb4ba" />
        <stop offset="1" stopColor="#dde1e5" />
      </linearGradient>
      <linearGradient id="pf-slot" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#5b5e63" />
        <stop offset="1" stopColor="#9a9da2" />
      </linearGradient>
      <radialGradient id="pf-screw" cx="0.35" cy="0.35" r="0.75">
        <stop offset="0" stopColor="#ffffff" />
        <stop offset="0.6" stopColor="#c3c8cd" />
        <stop offset="1" stopColor="#7d838a" />
      </radialGradient>
      <linearGradient id="pf-enc" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#f3f4f6" />
        <stop offset="1" stopColor="#e3e5e8" />
      </linearGradient>
      <filter id="pf-shadow" x="-10%" y="-10%" width="130%" height="130%">
        <feDropShadow dx="0.5" dy="0.9" stdDeviation="0.7" floodColor="#000" floodOpacity="0.35" />
      </filter>
    </defs>
  );
}

export function frontSize(L: FrontLayout) {
  return {
    w: L.modulesPerRow * MOD + 2 * PAD + LABEL_W,
    h: L.totalRows * (ROW_H + ROW_GAP) - ROW_GAP + 2 * PAD + 14,
  };
}

/** תווית זרם קצרה — מודפסת על הרכיב */
function rating(d: Device): string {
  switch (d.type) {
    case 'mcb':
    case 'rcbo':
      return `${d.curve ?? ''}${d.ratingA}`;
    case 'el-relay':
      return d.rcdmA ? `${d.rcdmA}mA` : 'EL';
    case 'spd':
      return 'SPD';
    default:
      return d.ratingA ? `${d.ratingA}A` : '';
  }
}

const polesText = (d: Device) => (d.poles > 1 ? `${d.poles}P` : '1P');

/** ברגי הדקים בשורה — אחד לכל קוטב, בתוך פתח ההדק */
function Screws({ x, w, y, n, dark }: { x: number; w: number; y: number; n: number; dark?: boolean }) {
  const k = Math.max(1, n);
  const pitch = w / k;
  const r = Math.min(2, pitch / 2 - 0.8);
  return (
    <g>
      {Array.from({ length: k }, (_, i) => {
        const cx = x + pitch * (i + 0.5);
        return (
          <g key={i}>
            <rect x={cx - r - 0.7} y={y - r - 0.7} width={2 * r + 1.4} height={2 * r + 1.4} rx={0.6} fill={dark ? '#111' : '#3b3d40'} />
            <circle cx={cx} cy={y} r={r} fill="url(#pf-screw)" stroke="#555" strokeWidth={0.15} />
            <line x1={cx - r * 0.75} y1={y} x2={cx + r * 0.75} y2={y} stroke="#4a4f55" strokeWidth={0.4} />
            <line x1={cx} y1={y - r * 0.75} x2={cx} y2={y + r * 0.75} stroke="#4a4f55" strokeWidth={0.4} />
          </g>
        );
      })}
    </g>
  );
}

/** ידית מפסק במצב "פועל" — חריץ וידית למעלה. כמה ידיות = מפסק רב-קוטבי עם מוט מצמד */
function Lever({ cx, y, w, color = LEVER, n = 1, pitch = MOD }: { cx: number; y: number; w: number; color?: string; n?: number; pitch?: number }) {
  const xs = Array.from({ length: n }, (_, i) => cx + (i - (n - 1) / 2) * pitch);
  return (
    <g>
      {xs.map((lx, i) => (
        <g key={i}>
          {/* חריץ */}
          <rect x={lx - w / 2 - 0.9} y={y} width={w + 1.8} height={15} rx={1} fill="url(#pf-slot)" />
          {/* ידית בצבע + ברק */}
          <g filter="url(#pf-shadow)">
            <rect x={lx - w / 2} y={y + 0.7} width={w} height={8} rx={0.9} fill={color} />
          </g>
          <rect x={lx - w / 2} y={y + 0.7} width={w} height={8} rx={0.9} fill="url(#pf-gloss)" />
          <rect x={lx - w / 2 + 0.6} y={y + 1.6} width={w - 1.2} height={0.6} rx={0.3} fill="#fff" fillOpacity={0.45} />
          {/* חלון מצב אדום = פועל */}
          <rect x={lx - w / 2 + 0.4} y={y + 10.4} width={w - 0.8} height={3.3} rx={0.4} fill="#e53935" />
          <T x={lx} y={y + 12.9} size={1.7} align="middle" weight={700} fill="#fff">I</T>
        </g>
      ))}
      {n > 1 ? <rect x={xs[0]} y={y + 3.8} width={xs[n - 1] - xs[0]} height={1.8} rx={0.4} fill={color} /> : null}
    </g>
  );
}

function TestButton({ cx, cy }: { cx: number; cy: number }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={2.1} fill={C.test} stroke="#8a6d00" strokeWidth={0.25} />
      <circle cx={cx} cy={cy} r={2.1} fill="url(#pf-gloss)" />
      <T x={cx} y={cy + 0.75} size={1.9} align="middle" weight={700} fill="#222">
        T
      </T>
    </g>
  );
}

/** תג זרם צבעוני */
function Badge({ cx, y, w, d, text }: { cx: number; y: number; w: number; d: Device; text: string }) {
  const { bg, fg } = ratingColor(d.ratingA);
  return (
    <g>
      <rect x={cx - w / 2} y={y} width={w} height={4.4} rx={0.6} fill={bg} stroke="#0003" strokeWidth={0.2} />
      <T x={cx} y={y + 3.3} size={2.7} align="middle" weight={800} fill={fg}>{text}</T>
    </g>
  );
}

/** גוף הרכיב לפי סוג */
function DeviceBody({ b, x, y }: { b: PlacedBlock; x: number; y: number }) {
  const d = b.device;
  const w = b.modules * MOD;
  const cx = x + w / 2;
  const faceY = y + 7;
  const faceH = DEV_H - 14;
  const shell = (fill = C.body, face = C.face) => (
    <>
      <g filter="url(#pf-shadow)">
        <rect x={x + 0.3} y={y} width={w - 0.6} height={DEV_H} rx={1.4} fill={fill} stroke={EDGE} strokeWidth={0.3} />
      </g>
      {/* קווי חלוקה בין מודולים */}
      {Array.from({ length: b.modules - 1 }, (_, i) => (
        <line key={i} x1={x + (i + 1) * MOD} y1={y + 0.6} x2={x + (i + 1) * MOD} y2={y + 6.2} stroke={EDGE} strokeWidth={0.2} />
      ))}
      <rect x={x + 1} y={faceY} width={w - 2} height={faceH} rx={0.9} fill={face} stroke={EDGE} strokeWidth={0.15} />
    </>
  );
  const dark = d.type === 'mccb' || d.type === 'mccb-rcd';
  const screws = (
    <>
      <Screws x={x} w={w} y={y + 3.6} n={d.type === 'spd' ? b.modules : d.poles} dark={dark} />
      <Screws x={x} w={w} y={y + DEV_H - 3.6} n={d.type === 'spd' ? 1 : d.poles} dark={dark} />
    </>
  );
  const rate = rating(d);

  switch (d.type) {
    case 'spd':
      return (
        <g>
          {shell(C.bodyGrey, C.spdBody)}
          {Array.from({ length: b.modules }, (_, i) => (
            <g key={i}>
              <rect x={x + i * MOD + 1.4} y={faceY + 2} width={MOD - 2.8} height={faceH - 4} rx={0.8} fill="url(#pf-body)" stroke={EDGE} strokeWidth={0.2} />
              <rect x={x + i * MOD + 2.6} y={faceY + 4} width={MOD - 5.2} height={4} rx={0.5} fill={C.spdOk} stroke="#1b6b31" strokeWidth={0.2} />
              <rect x={x + i * MOD + 2.6} y={faceY + 4} width={MOD - 5.2} height={4} rx={0.5} fill="url(#pf-gloss)" />
            </g>
          ))}
          <rect x={cx - Math.min(w / 2 - 1.6, 7)} y={faceY + faceH - 8} width={Math.min(w - 3.2, 14)} height={4.4} rx={0.6} fill="#f57c00" />
          <T x={cx} y={faceY + faceH - 4.7} size={2.4} align="middle" weight={800} fill="#fff">{rate}</T>
          {screws}
        </g>
      );
    case 'contactor':
      return (
        <g>
          {shell(C.bodyGrey, C.contactor)}
          {w >= 2 * MOD ? <T x={x + 2.5} y={y + 9.5} size={1.5} align="left" fill="#444">A1</T> : null}
          {w >= 2 * MOD ? <T x={x + w - 2.5} y={y + 9.5} size={1.5} align="right" fill="#444">A2</T> : null}
          <rect x={cx - Math.min(w / 2 - 2.5, 5)} y={faceY + 6} width={Math.min(w - 5, 10)} height={7} rx={0.6} fill="#2f3337" />
          <rect x={cx - Math.min(w / 2 - 3.5, 4)} y={faceY + 7} width={Math.min(w - 7, 8)} height={5} rx={0.5} fill="#43a047" />
          <rect x={cx - Math.min(w / 2 - 3.5, 4)} y={faceY + 7} width={Math.min(w - 7, 8)} height={5} rx={0.5} fill="url(#pf-gloss)" />
          <T x={cx} y={faceY + 21} size={2.6} align="middle" weight={800} fill="#1a1a1a">{rate}</T>
          <T x={cx} y={faceY + 26} size={1.7} align="middle" fill="#444">{polesText(d)}</T>
          {screws}
        </g>
      );
    case 'ats':
    case 'manual-transfer': {
      const r = Math.min(w / 2 - 2.5, 9);
      return (
        <g>
          {shell(C.bodyGrey)}
          <circle cx={cx} cy={y + RAIL_Y} r={r} fill="#f5c400" stroke="#8a6d00" strokeWidth={0.4} />
          <g filter="url(#pf-shadow)">
            <rect x={cx - 1.6} y={y + RAIL_Y - r + 1.2} width={3.2} height={2 * r - 2.4} rx={1.2} fill="#c62828" />
          </g>
          <T x={cx - r - 0.5} y={y + RAIL_Y - r + 2} size={1.8} align="right">1</T>
          <T x={cx} y={y + RAIL_Y - r - 0.6} size={1.8} align="middle">0</T>
          <T x={cx + r + 0.5} y={y + RAIL_Y - r + 2} size={1.8} align="left">2</T>
          <T x={cx} y={faceY + faceH - 1.5} size={2.2} align="middle" weight={700}>{rate}</T>
          {screws}
        </g>
      );
    }
    case 'meter':
      return (
        <g>
          {shell(C.bodyGrey)}
          <rect x={x + 2} y={faceY + 3.5} width={w - 4} height={9} rx={0.6} fill="#2f3337" />
          <rect x={x + 2.8} y={faceY + 4.3} width={w - 5.6} height={7.4} rx={0.4} fill={C.meterLcd} />
          <T x={cx} y={faceY + 9.6} size={2.4} align="middle" weight={700} fill="#1b3a24">{'00000'}</T>
          <T x={cx} y={faceY + 18} size={2} align="middle" fill="#333">kWh</T>
          <circle cx={cx} cy={faceY + 23} r={0.9} fill="#e53935" />
          {screws}
        </g>
      );
    case 'mccb':
    case 'mccb-rcd': {
      const lw = Math.max(6, w * 0.32);
      return (
        <g>
          {shell(C.bodyDark, '#2a2c30')}
          <rect x={x + 2.5} y={faceY + 2} width={w - 5} height={faceH - 4} rx={1} fill="#3a3d42" stroke="#111" strokeWidth={0.25} />
          <Badge cx={cx} y={faceY + 3} w={Math.min(w - 6, 14)} d={d} text={rate} />
          <Lever cx={cx} y={faceY + 9} w={lw} color="#111316" />
          {d.type === 'mccb-rcd' ? <T x={cx} y={faceY + faceH - 2.5} size={1.8} align="middle" fill="#eee">{rcdText(d)}</T> : null}
          {d.type === 'mccb-rcd' ? <TestButton cx={x + w - 5} cy={faceY + 5} /> : null}
          {screws}
        </g>
      );
    }
    case 'el-relay':
      return (
        <g>
          {shell()}
          <circle cx={cx} cy={faceY + 12} r={Math.min(w / 2 - 2.5, 5)} fill="#fff" stroke="#444" strokeWidth={0.3} />
          <line x1={cx} y1={faceY + 12} x2={cx + 2.5} y2={faceY + 9} stroke="#c62828" strokeWidth={0.5} />
          <T x={cx} y={faceY + 23} size={2.2} align="middle" weight={700} fill="#1f5fa8">{rate}</T>
          <TestButton cx={cx} cy={faceY + 29} />
          {screws}
        </g>
      );
    default: {
      // מא"ז, פחת, מא"ז משולב פחת, מנתק
      const isRcd = d.type === 'rcd' || d.type === 'rcbo';
      // מא"ז / מנתק: ידית לכל מודול עם מוט מצמד; פחת: ידית אחת רחבה
      const per = !isRcd && b.modules > 1;
      const lw = per ? 4.5 : isRcd ? Math.min(w - 5, 7) : Math.min(w - 4, 4.5);
      const color = d.type === 'main-switch' ? C.mainLever : isRcd ? C.rcdLever : LEVER;
      const rcd = isRcd ? rcdText(d) : '';
      const wide = w >= 2 * MOD;
      const breaker = d.type === 'mcb' || d.type === 'rcbo';
      const badgeW = isRcd && wide ? w - 8 : w - 2.4;
      const badgeX = isRcd && wide ? cx - 2 : cx;
      return (
        <g>
          {shell()}
          {breaker ? (
            <Badge cx={badgeX} y={faceY + 1} w={Math.min(badgeW, 12)} d={d} text={rate} />
          ) : (
            <T x={badgeX} y={faceY + 4.6} size={2.6} align="middle" weight={800} fill={d.type === 'main-switch' ? C.mainLever : isRcd ? C.rcdLever : INK}>{rate}</T>
          )}
          {isRcd && wide ? <TestButton cx={x + w - 3.5} cy={faceY + 3.4} /> : null}
          <Lever cx={cx} y={faceY + 7} w={lw} color={color} n={per ? b.modules : 1} />
          {rcd ? (
            <T x={cx} y={faceY + faceH - 3.4} size={wide ? 1.8 : 1.4} align="middle" fill={C.rcdLever} weight={700}>{wide ? rcd : `${d.rcdmA ?? ''}mA`}</T>
          ) : (
            <T x={cx} y={faceY + faceH - 3.4} size={1.7} align="middle" fill="#555">{d.type === 'main-switch' ? '0 – I' : polesText(d)}</T>
          )}
          {isRcd && !wide ? <TestButton cx={cx} cy={faceY + faceH + 0.2 - 8} /> : null}
          {screws}
        </g>
      );
    }
  }
}

/** שבירת שם לשתי שורות לפי רוחב הפס */
function wrap(s: string, n: number): string[] {
  if (s.length <= n) return [s];
  const words = s.split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const wd of words) {
    const t = cur ? `${cur} ${wd}` : wd;
    if (t.length <= n) cur = t;
    else {
      if (cur) lines.push(cur);
      cur = wd;
    }
  }
  if (cur) lines.push(cur);
  const out = lines.slice(0, 2).map((l) => (l.length > n ? l.slice(0, n - 1) + '…' : l));
  if (lines.length > 2) out[1] = out[1].slice(0, Math.max(1, n - 1)) + '…';
  return out;
}

function Strip({ b, x, y }: { b: PlacedBlock; x: number; y: number }) {
  const w = b.modules * MOD;
  const cx = x + w / 2;
  const sy = y + STRIP_Y;
  const nos = b.circuitNos.length > 1 ? `${b.circuitNos[0]}–${b.circuitNos.at(-1)}` : b.circuitNos[0];
  // עם מעגל: מספר + שם. בלי מעגל (ראשי, פחת, מגן ברק): השם בלבד
  const head = nos !== undefined ? String(nos) : b.role === 'main' && b.label === he.ui.front.main ? he.ui.front.mainShort : b.label;
  const name = nos !== undefined ? b.label : '';
  const lines = name ? wrap(name, Math.max(3, Math.floor((w - 1) / 1.2))) : [];
  return (
    <g>
      <rect x={x + 0.3} y={sy} width={w - 0.6} height={STRIP_H} rx={0.5} fill="#fffdf0" stroke="#b9b39a" strokeWidth={0.25} />
      <T x={cx} y={sy + 3.3} size={2.6} align="middle" weight={700} fill="#1a1a1a">{head}</T>
      {lines.map((l, i) => (
        <T key={i} x={cx} y={sy + 6.6 + i * 2.6} size={2} align="middle" fill="#333">{l}</T>
      ))}
    </g>
  );
}

function Block({ b, x, y }: { b: PlacedBlock; x: number; y: number }) {
  return (
    <g data-node-id={b.nodeId}>
      <DeviceBody b={b} x={x} y={y} />
      <Strip b={b} x={x} y={y} />
    </g>
  );
}

/** כיסוי עיוור למקומות פנויים */
function Blank({ x, y, n }: { x: number; y: number; n: number }) {
  const w = n * MOD;
  return (
    <g>
      <rect x={x + 0.3} y={y + 7} width={w - 0.6} height={DEV_H - 14} rx={0.8} fill="url(#pf-body)" stroke="#b0b3b6" strokeWidth={0.25} />
      {Array.from({ length: n - 1 }, (_, i) => (
        <line key={i} x1={x + (i + 1) * MOD} y1={y + 8} x2={x + (i + 1) * MOD} y2={y + DEV_H - 8} stroke="#c8cacc" strokeWidth={0.25} />
      ))}
      {n >= 2 ? <T x={x + w / 2} y={y + RAIL_Y + 1} size={2.3} align="middle" fill="#8a8d90">{`${he.ui.front.free} ${n}`}</T> : null}
    </g>
  );
}

export interface PanelFrontProps {
  panel: Panel;
  enclosure: Enclosure;
}

export function frontLayoutOf(panel: Panel, enclosure: Enclosure) {
  return arrangeFront(panel, enclosure, frontOptions(panel));
}

export function PanelFront({ panel, enclosure }: PanelFrontProps) {
  const L = frontLayoutOf(panel, enclosure);
  const { w: W, h: H } = frontSize(L);
  const boxW = L.modulesPerRow * MOD;
  // מימין לשמאל: עמודה 0 בצד ימין של הקופסה
  const right = W - PAD - LABEL_W;
  const xOf = (col: number, modules: number) => right - (col + modules) * MOD;
  const yOf = (row: number) => PAD + row * (ROW_H + ROW_GAP);
  const out: JSX.Element[] = [<Defs key="defs" />];

  // קופסה
  const encH = L.rows * (ROW_H + ROW_GAP) - ROW_GAP;
  out.push(
    <g key="box">
      <rect x={right - boxW - 6} y={PAD - 6} width={boxW + 12} height={encH + 12} rx={3} fill="url(#pf-enc)" stroke="#6b6f74" strokeWidth={0.6} filter="url(#pf-shadow)" />
      <rect x={right - boxW - 4.5} y={PAD - 4.5} width={boxW + 9} height={encH + 9} rx={2} fill="none" stroke="#c4c8cc" strokeWidth={0.4} />
    </g>,
  );

  for (let r = 0; r < L.totalRows; r++) {
    const y = yOf(r);
    const over = r >= L.rows;
    // פס DIN מתכתי עם חריצים
    const ry = y + RAIL_Y - 3.5;
    out.push(
      <g key={`din${r}`}>
        <rect x={right - boxW - 3} y={ry} width={boxW + 6} height={7} rx={0.4} fill="url(#pf-metal)" stroke="#8a9096" strokeWidth={0.2} />
        {Array.from({ length: Math.floor((boxW + 2) / 6) }, (_, i) => (
          <rect key={i} x={right - boxW - 1 + i * 6} y={ry + 2.6} width={3.6} height={1.8} rx={0.9} fill="#6d737a" />
        ))}
      </g>,
    );
    out.push(<T key={`rn${r}`} x={right + 8} y={y + RAIL_Y + 1} size={2.8} align="middle" weight={700} fill={over ? '#c0262d' : '#000'}>{r + 1}</T>);
    // כיסויים עיוורים למקומות פנויים
    const occ = new Array(L.modulesPerRow).fill(false);
    for (const p of L.placed) if (p.row === r) for (let i = 0; i < p.modules; i++) occ[p.col + i] = true;
    let c = 0;
    while (c < L.modulesPerRow) {
      if (occ[c]) {
        c++;
        continue;
      }
      let e = c;
      while (e < L.modulesPerRow && !occ[e]) e++;
      out.push(<Blank key={`free${r}-${c}`} x={xOf(c, e - c)} y={y} n={e - c} />);
      c = e;
    }
    if (over) {
      out.push(<rect key={`ov${r}`} x={right - boxW - 4} y={y - 3} width={boxW + 8} height={ROW_H + 6} fill="none" stroke="#c0262d" strokeWidth={0.5} strokeDasharray="2 1" />);
    }
  }

  for (const p of L.placed) out.push(<Block key={p.nodeId} b={p} x={xOf(p.col, p.modules)} y={yOf(p.row)} />);

  // סיכום בתחתית
  const summary = he.ui.front.summary(L.usedModules, L.capacity, L.rows, L.modulesPerRow);
  out.push(<T key="sum" x={right} y={H - 4} size={3} align="right">{summary}</T>);
  if (L.overflowRows > 0) out.push(<T key="over" x={right - boxW} y={H - 4} size={3} align="left" weight={700} fill="#c0262d">{he.ui.front.overflow}</T>);

  return <g>{out}</g>;
}
