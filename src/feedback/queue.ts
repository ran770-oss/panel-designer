// תור הערות של קבוצת המיקוד.
// כל הערה נשמרת קודם מקומית (localStorage) ורק אז נשלחת — כך שום הערה לא הולכת לאיבוד
// כשאין אינטרנט. הערה שלא נשלחה תישלח שוב בפתיחה הבאה / כשהחיבור חוזר.

export interface FeedbackItem {
  id: string;
  createdAt: string; // ISO
  name: string;
  text: string;
  view: string; // לשונית: editor / single-line / circuits / client
  xPct: number; // מיקום הסיכה באחוזים מהמסך
  yPct: number;
  target: string; // תיאור קריא של מה שעליו הצביעו
  nodeId?: string; // רכיב בלוח (מא"ז/מעגל) אם הצביעו על כזה
  nodeLabel?: string;
  panelName?: string;
  issues: string; // תוצאות הבדיקות באותו רגע
  panelJson?: string; // צילום מצב של הלוח לשחזור
  appVersion: string;
  viewport: string;
  userAgent: string;
}

export interface QueuedItem extends FeedbackItem {
  status: 'pending' | 'sent';
}

export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

export type Sender = (url: string, body: string) => Promise<void>;

const KEY = 'feedback.queue.v1';
// מגבלת תא ב-Google Sheets היא 50,000 תווים
export const MAX_CELL = 45000;

export const defaultSender: Sender = async (url, body) => {
  // no-cors + text/plain: בלי preflight; Apps Script מקבל את הגוף ב-e.postData.contents.
  // התשובה "אטומה" — אם fetch לא זרק, הבקשה הגיעה לשרת.
  await fetch(url, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body });
};

export function clip(s: string | undefined, max = MAX_CELL): string | undefined {
  if (s === undefined) return undefined;
  return s.length > max ? `${s.slice(0, max)}…[קוצר]` : s;
}

export class FeedbackQueue {
  private sending = false;
  private listeners = new Set<() => void>();

  constructor(
    private kv: KV,
    private url: string,
    private send: Sender = defaultSender,
  ) {}

  list(): QueuedItem[] {
    try {
      return JSON.parse(this.kv.getItem(KEY) ?? '[]') as QueuedItem[];
    } catch {
      return [];
    }
  }

  pendingCount(): number {
    return this.list().filter((i) => i.status === 'pending').length;
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private save(items: QueuedItem[]) {
    this.kv.setItem(KEY, JSON.stringify(items));
    this.listeners.forEach((f) => f());
  }

  add(item: FeedbackItem): QueuedItem {
    const q: QueuedItem = { ...item, panelJson: clip(item.panelJson), status: 'pending' };
    this.save([...this.list(), q]);
    return q;
  }

  remove(id: string) {
    this.save(this.list().filter((i) => i.id !== id));
  }

  /** שולח את כל מה שממתין. מחזיר כמה נשלחו. */
  async flush(): Promise<number> {
    if (!this.url || this.sending) return 0;
    this.sending = true;
    let sent = 0;
    try {
      for (const item of this.list().filter((i) => i.status === 'pending')) {
        const { status: _s, ...payload } = item;
        try {
          await this.send(this.url, JSON.stringify(payload));
        } catch {
          break; // אין חיבור — ננסה בפעם הבאה
        }
        this.save(this.list().map((i) => (i.id === item.id ? { ...i, status: 'sent' } : i)));
        sent += 1;
      }
    } finally {
      this.sending = false;
    }
    return sent;
  }
}
