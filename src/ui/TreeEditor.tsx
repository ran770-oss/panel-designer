import type { Node } from '../model/types';
import { canHaveChildren, circ, dev, findNode, listCircuits, parallelSlot } from '../model/tree';
import { findDevice, fitBreakingKA } from '../catalog';
import { shortCircuitNeedKA } from '../rules/engine';
import { he } from '../i18n/he';
import { deviceShort, iso } from '../render/common';
import { currentPanel, useStore } from './store';

/** מפסקים שאפשר להזין מהם חלוקה */
const FEEDERS = new Set(['mcb', 'mccb', 'mccb-rcd', 'rcbo', 'main-switch']);

export function nodeSummary(n: Node): { title: string; meta: string } {
  switch (n.kind) {
    case 'device':
      return { title: he.deviceType[n.device.type], meta: deviceShort(n.device) };
    case 'transfer':
      return { title: he.deviceType[n.device.type], meta: n.sources.map((s) => he.supplyType[s.type]).join(' / ') };
    case 'group':
      return { title: he.nodeKind.group, meta: n.topology === 'series' ? he.ui.series : he.ui.parallel };
    case 'circuit':
      return { title: n.circuit.label, meta: `${(n.circuit.powerW / 1000).toFixed(1)}kW · ${n.circuit.phase === 'L123' ? 'L1L2L3' : n.circuit.phase}` };
  }
}

function Item({ n, depth, issues, no }: { n: Node; depth: number; issues: Map<string, 'error' | 'warning'>; no: Map<string, number> }) {
  const selectedId = useStore((s) => s.selectedId);
  const select = useStore((s) => s.select);
  const s = nodeSummary(n);
  const sev = issues.get(n.id);
  const kids = n.kind === 'device' || n.kind === 'group' ? n.children : n.kind === 'transfer' ? [n.child] : [];
  const circuitNo = no.get(n.id) ?? null;
  return (
    <li>
      <button
        className={`tree-item kind-${n.kind}${selectedId === n.id ? ' selected' : ''}`}
        style={{ paddingInlineStart: 8 + depth * 14 }}
        onClick={() => select(n.id)}
        data-node-id={n.id}
      >
        {circuitNo !== null ? <span className="badge">{circuitNo}</span> : <span className={`kind-dot ${n.kind}`} />}
        <span className="ti-title">{iso(s.title)}</span>
        <bdi className="ti-meta">{s.meta}</bdi>
        {sev ? <span className={`sev ${sev}`} title={he.severity[sev]} /> : null}
      </button>
      {kids.length ? (
        <ul>
          {kids.map((c) => (
            <Item key={c.id} n={c} depth={depth + 1} issues={issues} no={no} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export function TreeEditor({ issues }: { issues: Map<string, 'error' | 'warning'> }) {
  const panel = useStore(currentPanel);
  const selectedId = useStore((s) => s.selectedId);
  const { addChild, removeNode, duplicate, move } = useStore.getState();
  if (!panel) return null;
  const sel = selectedId ? findNode(panel.root, selectedId) : undefined;
  const isRoot = sel?.id === panel.root.id;
  const three = panel.supply.phases === 3;
  // הוספה תמיד במקביל: ליד המפסק שנבחר, או כבן נוסף של פחת/ראשי (בלי בחירה — מתחת לראשי)
  const slot = parallelSlot(panel.root, sel?.id ?? panel.root.id);
  const put = (node: Node) => slot && addChild(slot.parentId, node, slot.index);
  const newMcb = () =>
    dev(fitBreakingKA(findDevice('mcb', { poles: 1, ratingA: 16, curve: 'C' }), shortCircuitNeedKA(panel)), [
      circ({ label: 'מעגל חדש', loadType: 'sockets', powerW: 1000, cable: { mm2: 2.5, cores: 3, lengthM: 15 }, phase: 'L1' }),
    ]);
  const newCircuit = () => circ({ label: 'מעגל חדש', loadType: 'other', powerW: 500, cable: { mm2: 2.5, cores: 3, lengthM: 10 }, phase: 'L1' });
  // מעגל נוסף על אותו מפסק: ליד המעגל שנבחר, או בתוך המפסק שנבחר
  const circuitSlot = sel?.kind === 'circuit' ? parallelSlot(panel.root, sel.id) : sel && canHaveChildren(sel) ? { parentId: sel.id } : undefined;
  // חלוקה: מפסקים שמוזנים מהמא"ז / המאמ"ת שנבחר (בטור מתחתיו)
  const feeder = sel?.kind === 'device' && FEEDERS.has(sel.device.type) ? sel : undefined;

  return (
    <div className="tree-editor">
      <div className="toolbar">
        <button disabled={!slot} onClick={() => put(newMcb())}>{he.ui.addMcbCircuit}</button>
        <button disabled={!slot} onClick={() => put(dev(findDevice('rcd', { poles: three ? 4 : 2, ratingA: 40, rcdmA: 30, rcdType: 'A' })))}>{he.ui.addRcd}</button>
        <button disabled={!circuitSlot} onClick={() => circuitSlot && addChild(circuitSlot.parentId, newCircuit(), circuitSlot.index)}>{he.ui.addCircuit}</button>
        <button disabled={!feeder} title={he.ui.addSubDistHint} onClick={() => feeder && addChild(feeder.id, newMcb())}>{he.ui.addSubDist}</button>
      </div>
      <div className="toolbar secondary">
        <button disabled={!sel || isRoot} onClick={() => sel && move(sel.id, -1)} title={he.ui.up}>▲</button>
        <button disabled={!sel || isRoot} onClick={() => sel && move(sel.id, 1)} title={he.ui.down}>▼</button>
        <button disabled={!sel || isRoot} onClick={() => sel && duplicate(sel.id)}>{he.ui.duplicate}</button>
        <button className="danger" disabled={!sel || isRoot} onClick={() => sel && removeNode(sel.id)}>{he.ui.remove}</button>
      </div>
      <ul className="tree">
        <Item n={panel.root} depth={0} issues={issues} no={new Map(listCircuits(panel.root).map((r) => [r.node.id, r.no]))} />
      </ul>
    </div>
  );
}
