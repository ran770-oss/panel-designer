import { create } from 'zustand';
import { get as idbGet, set as idbSet } from 'idb-keyval';
import type { Node, Panel, Project } from '../model/types';
import { addChild, cloneWithNewIds, findNode, mapDevices, moveSibling, removeNode, uid, updateNode } from '../model/tree';
import { migrateDevice } from '../catalog';
import { instantiate, type Template } from '../templates';
import type { Paper } from '../render/common';

export type View = 'editor' | 'single-line' | 'front' | 'circuits' | 'client';

export interface AppState {
  project: Project | null;
  panelIndex: number;
  selectedId: string | null;
  view: View;
  paper: Paper;
  withPrices: boolean;
  prices: Record<string, number>;
  acceptedTerms: boolean;
  loaded: boolean;

  newFromTemplate(t: Template): void;
  loadProject(p: Project): void;
  setProject(patch: Partial<Project>): void;
  setInstaller(patch: Partial<Project['installer']>): void;
  setPanel(patch: Partial<Panel>): void;
  select(id: string | null): void;
  setView(v: View): void;
  setPaper(p: Paper): void;
  setWithPrices(v: boolean): void;
  setPrices(p: Record<string, number>): void;
  acceptTerms(): void;

  updateNode(id: string, fn: (n: Node) => Node): void;
  addChild(parentId: string, child: Node, index?: number): void;
  removeNode(id: string): void;
  duplicate(id: string): void;
  move(id: string, delta: -1 | 1): void;
}

const emptyInstaller = { name: '', company: '', licenseNo: '', licenseType: '', companyId: '', phone: '' };

export const useStore = create<AppState>((set, get) => {
  const patchPanel = (fn: (p: Panel) => Panel) =>
    set((s) => {
      if (!s.project) return s;
      const panels = s.project.panels.map((p, i) => (i === s.panelIndex ? fn(p) : p));
      return { project: { ...s.project, panels } };
    });
  const patchRoot = (fn: (root: Node) => Node) => patchPanel((p) => ({ ...p, root: fn(p.root) }));

  return {
    project: null,
    panelIndex: 0,
    selectedId: null,
    view: 'editor',
    paper: 'A4',
    withPrices: false,
    prices: {},
    acceptedTerms: false,
    loaded: false,

    newFromTemplate(t) {
      const prev = get().project;
      const panel = instantiate(t);
      set({
        project: {
          id: uid('proj'),
          client: '',
          address: '',
          installer: prev?.installer ?? emptyInstaller, // פרטי החשמלאי נשמרים בין פרויקטים
          panels: [panel],
          revisions: [{ version: '1', date: new Date().toISOString(), note: '' }],
        },
        panelIndex: 0,
        selectedId: panel.root.id,
        view: 'editor',
      });
    },
    loadProject(raw) {
      const p = migrateProject(raw);
      set({ project: p, panelIndex: 0, selectedId: p.panels[0]?.root.id ?? null });
    },
    setProject(patch) {
      set((s) => (s.project ? { project: { ...s.project, ...patch } } : s));
    },
    setInstaller(patch) {
      set((s) => (s.project ? { project: { ...s.project, installer: { ...s.project.installer, ...patch } } } : s));
    },
    setPanel(patch) {
      patchPanel((p) => ({ ...p, ...patch }));
    },
    select: (id) => set({ selectedId: id }),
    setView: (view) => set({ view }),
    setPaper: (paper) => set({ paper }),
    setWithPrices: (withPrices) => set({ withPrices }),
    setPrices: (prices) => set({ prices }),
    acceptTerms: () => set({ acceptedTerms: true }),

    updateNode: (id, fn) => patchRoot((r) => updateNode(r, id, fn)),
    addChild(parentId, child) {
      patchRoot((r) => addChild(r, parentId, child));
      set({ selectedId: child.id });
    },
    removeNode(id) {
      patchRoot((r) => removeNode(r, id));
      set({ selectedId: null });
    },
    duplicate(id) {
      const panel = currentPanel(get());
      if (!panel) return;
      let parentId: string | null = null;
      const find = (n: Node) => {
        if ((n.kind === 'device' || n.kind === 'group') && n.children.some((c) => c.id === id)) parentId = n.id;
        if (n.kind === 'device' || n.kind === 'group') n.children.forEach(find);
        if (n.kind === 'transfer') find(n.child);
      };
      find(panel.root);
      const node = findNode(panel.root, id);
      if (!parentId || !node) return;
      const copy = cloneWithNewIds(node);
      const pid: string = parentId;
      patchRoot((r) =>
        updateNode(r, pid, (p) => {
          if (p.kind !== 'device' && p.kind !== 'group') return p;
          const i = p.children.findIndex((c) => c.id === id);
          const children = [...p.children];
          children.splice(i + 1, 0, copy);
          return { ...p, children };
        }),
      );
      set({ selectedId: copy.id });
    },
    move: (id, delta) => patchRoot((r) => moveSibling(r, id, delta)),
  };
});

/** פרויקט שנשמר עם קטלוג ישן — מיפוי רכיבים לפריטים קיימים */
export function migrateProject(p: Project): Project {
  return { ...p, panels: p.panels.map((pl) => ({ ...pl, root: mapDevices(pl.root, migrateDevice) })) };
}

export function currentPanel(s: AppState): Panel | undefined {
  return s.project?.panels[s.panelIndex];
}

// ---- שמירה מקומית (IndexedDB) — עובד גם בלי קליטה ----
const KEY = 'panel-designer:v1';
type Persisted = Pick<AppState, 'project' | 'panelIndex' | 'paper' | 'withPrices' | 'prices' | 'acceptedTerms'>;

export async function hydrate() {
  try {
    const data = (await idbGet(KEY)) as Persisted | undefined;
    if (data) {
      const project = data.project ? migrateProject(data.project) : null;
      useStore.setState({ ...data, project, selectedId: project?.panels[0]?.root.id ?? null });
    }
  } catch {
    /* אין IndexedDB — ממשיכים בלי שמירה */
  }
  useStore.setState({ loaded: true });
  let t: ReturnType<typeof setTimeout> | undefined;
  useStore.subscribe((s) => {
    clearTimeout(t);
    t = setTimeout(() => {
      const { project, panelIndex, paper, withPrices, prices, acceptedTerms } = s;
      idbSet(KEY, { project, panelIndex, paper, withPrices, prices, acceptedTerms }).catch(() => {});
    }, 400);
  });
}
