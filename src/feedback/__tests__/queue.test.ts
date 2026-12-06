import { describe, expect, it } from 'vitest';
import { FeedbackQueue, MAX_CELL, type FeedbackItem, type KV } from '../queue';

function mem(): KV {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}

const item = (id: string, extra: Partial<FeedbackItem> = {}): FeedbackItem => ({
  id,
  createdAt: '2026-12-06T10:00:00.000Z',
  name: 'בודק',
  text: 'הערה',
  view: 'editor',
  xPct: 10,
  yPct: 20,
  target: 'תרשים',
  issues: '',
  appVersion: 'test',
  viewport: '1000×800',
  userAgent: 'vitest',
  ...extra,
});

describe('תור הערות', () => {
  it('שומר מקומית ושולח', async () => {
    const bodies: string[] = [];
    const q = new FeedbackQueue(mem(), 'https://x', async (_u, b) => void bodies.push(b));
    q.add(item('a'));
    expect(q.pendingCount()).toBe(1);
    expect(await q.flush()).toBe(1);
    expect(q.pendingCount()).toBe(0);
    expect(q.list()[0].status).toBe('sent');
    const sent = JSON.parse(bodies[0]);
    expect(sent.id).toBe('a');
    expect(sent.status).toBeUndefined();
  });

  it('בלי חיבור — נשאר ממתין ונשלח בפעם הבאה, בלי כפילויות', async () => {
    let online = false;
    const ids: string[] = [];
    const kv = mem();
    const q = new FeedbackQueue(kv, 'https://x', async (_u, b) => {
      if (!online) throw new Error('offline');
      ids.push(JSON.parse(b).id);
    });
    q.add(item('a'));
    q.add(item('b'));
    expect(await q.flush()).toBe(0);
    expect(q.pendingCount()).toBe(2);
    online = true;
    // מופע חדש (רענון דף) — התור נקרא מהאחסון
    const q2 = new FeedbackQueue(kv, 'https://x', async (_u, b) => void ids.push(JSON.parse(b).id));
    expect(await q2.flush()).toBe(2);
    expect(await q2.flush()).toBe(0);
    expect(ids).toEqual(['a', 'b']);
  });

  it('בלי כתובת — לא שולח, ההערה נשמרת', async () => {
    const q = new FeedbackQueue(mem(), '', async () => {
      throw new Error('should not send');
    });
    q.add(item('a'));
    expect(await q.flush()).toBe(0);
    expect(q.pendingCount()).toBe(1);
  });

  it('מקצר צילום לוח גדול למגבלת תא בגיליון', () => {
    const q = new FeedbackQueue(mem(), '');
    q.add(item('a', { panelJson: 'x'.repeat(MAX_CELL + 1000) }));
    expect(q.list()[0].panelJson!.length).toBeLessThan(50000);
  });
});
