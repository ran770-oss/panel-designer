import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { he } from '../i18n/he';
import { runRules } from '../rules/engine';
import { findNode } from '../model/tree';
import { currentPanel, useStore } from '../ui/store';
import { nodeSummary } from '../ui/TreeEditor';
import { APP_VERSION, FEEDBACK_URL } from './config';
import { FeedbackQueue, type QueuedItem } from './queue';

const f = he.feedback;
const NAME_KEY = 'feedback.name';
const SHOW_KEY = 'feedback.showPins';

export const queue = new FeedbackQueue(window.localStorage, FEEDBACK_URL);

type Draft = { x: number; y: number; target: string; nodeId?: string };

/** תיאור קריא של האלמנט שעליו הצביעו — כדי שנבין את ההערה גם בלי צילום מסך */
function describe(el: Element | null): { target: string; nodeId?: string } {
  if (!el) return { target: '' };
  const nodeEl = el.closest('[data-node-id]');
  const nodeId = nodeEl?.getAttribute('data-node-id') ?? undefined;
  const parts: string[] = [];
  const area = el.closest('.side.right') ? 'עץ' : el.closest('.side.left') ? 'בדיקות/מאפיינים' : el.closest('.canvas') ? 'תרשים' : el.closest('header') ? 'סרגל עליון' : el.closest('.sheets') ? 'גיליון' : '';
  if (area) parts.push(area);
  const labelled = el.closest('label, button, h1, h2, h3, li, th, td, .card');
  const text = (labelled ?? el).textContent?.replace(/\s+/g, ' ').trim() ?? '';
  if (text) parts.push(`"${text.slice(0, 80)}"`);
  const tag = el.tagName.toLowerCase();
  const cls = typeof el.className === 'string' && el.className ? `.${el.className.split(' ')[0]}` : '';
  parts.push(`<${tag}${cls}>`);
  return { target: parts.join(' · '), nodeId };
}

function usePending() {
  return useSyncExternalStore(
    (cb) => queue.subscribe(cb),
    () => queue.pendingCount(),
  );
}

function useItems(): QueuedItem[] {
  const json = useSyncExternalStore(
    (cb) => queue.subscribe(cb),
    () => window.localStorage.getItem('feedback.queue.v1') ?? '[]',
  );
  return useMemo(() => JSON.parse(json) as QueuedItem[], [json]);
}

export function FeedbackLayer() {
  const view = useStore((s) => s.view);
  const [picking, setPicking] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [text, setText] = useState('');
  const [name, setName] = useState(() => localStorage.getItem(NAME_KEY) ?? '');
  const [toast, setToast] = useState('');
  const [showPins, setShowPins] = useState(() => localStorage.getItem(SHOW_KEY) !== '0');
  const [openPin, setOpenPin] = useState<string | null>(null);
  const pending = usePending();
  const items = useItems();

  // סנכרון אוטומטי: בעלייה, כשהחיבור חוזר, וכל דקה
  useEffect(() => {
    const go = () => void queue.flush();
    go();
    window.addEventListener('online', go);
    const t = window.setInterval(go, 60_000);
    return () => {
      window.removeEventListener('online', go);
      window.clearInterval(t);
    };
  }, []);

  useEffect(() => {
    if (!picking && !draft) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPicking(false);
        setDraft(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [picking, draft]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  const pick = (e: React.MouseEvent<HTMLDivElement>) => {
    const overlay = e.currentTarget;
    overlay.style.pointerEvents = 'none';
    const under = document.elementFromPoint(e.clientX, e.clientY);
    overlay.style.pointerEvents = '';
    setDraft({ x: e.clientX, y: e.clientY, ...describe(under) });
    setPicking(false);
    setText('');
  };

  const submit = async () => {
    if (!draft || !text.trim()) return;
    const s = useStore.getState();
    const panel = currentPanel(s);
    const node = panel && draft.nodeId ? findNode(panel.root, draft.nodeId) : undefined;
    const ns = node ? nodeSummary(node) : undefined;
    const issues = panel ? runRules(panel).map((i) => `${i.severity === 'error' ? '✖' : '⚠'} ${i.message}`).join('\n') : '';
    localStorage.setItem(NAME_KEY, name.trim());
    queue.add({
      id: `fb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
      name: name.trim(),
      text: text.trim(),
      view,
      xPct: Math.round((draft.x / window.innerWidth) * 1000) / 10,
      yPct: Math.round((draft.y / window.innerHeight) * 1000) / 10,
      target: draft.target,
      nodeId: draft.nodeId,
      nodeLabel: ns ? `${ns.title} ${ns.meta}`.trim() : undefined,
      panelName: panel?.name,
      issues,
      panelJson: panel ? JSON.stringify(panel) : undefined,
      appVersion: APP_VERSION,
      viewport: `${window.innerWidth}×${window.innerHeight}`,
      userAgent: navigator.userAgent,
    });
    setDraft(null);
    setText('');
    if (!FEEDBACK_URL) return setToast(f.notConnected);
    const sent = await queue.flush();
    setToast(sent > 0 && queue.pendingCount() === 0 ? f.sent : f.queued);
  };

  const togglePins = () => {
    localStorage.setItem(SHOW_KEY, showPins ? '0' : '1');
    setShowPins(!showPins);
  };

  // מיקום חלון הכתיבה ליד הסיכה, בתוך המסך
  const popStyle = draft
    ? {
        top: Math.min(draft.y + 14, window.innerHeight - 260),
        left: Math.max(8, Math.min(draft.x - 150, window.innerWidth - 316)),
      }
    : undefined;

  const myPins = showPins ? items.filter((i) => i.view === view) : [];

  return (
    <>
      {myPins.map((p, k) => (
        <div key={p.id} className={`fb-pin ${p.status}`} style={{ left: `${p.xPct}%`, top: `${p.yPct}%` }}>
          <button
            className="fb-dot"
            title={`${p.text}\n— ${p.status === 'sent' ? f.statusSent : f.statusPending}`}
            onClick={() => setOpenPin(openPin === p.id ? null : p.id)}
          >
            {k + 1}
          </button>
          {openPin === p.id ? (
            <div className="fb-bubble">
              <p>{p.text}</p>
              <small>
                {p.status === 'sent' ? `✓ ${f.statusSent}` : `⏳ ${f.statusPending}`} ·{' '}
                <button className="link" onClick={() => queue.remove(p.id)}>{f.remove}</button>
              </small>
            </div>
          ) : null}
        </div>
      ))}

      {picking ? (
        <div className="fb-overlay" onClick={pick}>
          <div className="fb-hint">{f.pickHint}</div>
        </div>
      ) : null}

      {draft ? (
        <>
          <div className="fb-pin draft" style={{ left: draft.x, top: draft.y }}>
            <span className="fb-dot">+</span>
          </div>
          <div className="fb-pop" style={popStyle} onKeyDown={(e) => e.key === 'Enter' && (e.ctrlKey || e.metaKey) && submit()}>
            <textarea autoFocus rows={4} value={text} placeholder={f.placeholder} onChange={(e) => setText(e.target.value)} />
            <input value={name} placeholder={f.name} onChange={(e) => setName(e.target.value)} />
            <div className="fb-actions">
              <button className="primary" disabled={!text.trim()} onClick={submit}>{f.send}</button>
              <button onClick={() => setDraft(null)}>{f.cancel}</button>
            </div>
          </div>
        </>
      ) : null}

      <div className="fb-dock">
        <span className="fb-beta" title={f.betaTitle}>{f.beta}</span>
        <button className="fb-main" title={f.buttonTitle} onClick={() => { setDraft(null); setPicking(!picking); }}>
          💬 {f.button}
          {pending ? <span className="fb-badge" title={f.pending(pending)}>{pending}</span> : null}
        </button>
        {items.length ? (
          <button className="fb-eye" title={showPins ? f.hidePins : f.showPins} onClick={togglePins}>
            {showPins ? '◉' : '○'}
          </button>
        ) : null}
      </div>

      {toast ? <div className="fb-toast">{toast}</div> : null}
    </>
  );
}
