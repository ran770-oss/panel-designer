import { useMemo, useRef, useState } from 'react';
import { he } from '../i18n/he';
import { hasUnverifiedData, refLabel, runRules, type Issue } from '../rules/engine';
import { blankTemplates, templates, type Template } from '../templates';
import { panelSummary } from '../model/tree';
import { SingleLine, singleLineSize } from '../render/SingleLine';
import { iso } from '../render/common';
import { buildSheets, type SheetKind } from '../render/Sheets';
import { entitlements } from '../billing/entitlements';
import { exportSvg, printSheets, readProjectFile, saveProjectFile } from '../export/files';
import { parsePriceCsv } from '../catalog';
import { currentPanel, useStore, type View } from './store';
import { TreeEditor } from './TreeEditor';
import { Field, Properties } from './Properties';
import { FrontControls } from './FrontControls';

const u = he.ui;
const ICON = `${import.meta.env.BASE_URL}icon.svg`;

function TemplatePicker({ onPick, onClose }: { onPick: (t: Template) => void; onClose?: () => void }) {
  return (
    <div className="picker">
      <div className="picker-head">
        <img src={ICON} className="logo" alt="" />
        <div>
          <h1>{he.appName}</h1>
          <p>{u.chooseTemplate}</p>
        </div>
        {onClose ? <button className="link" onClick={onClose}>{u.cancel}</button> : null}
      </div>
      <div className="cards">
        {[...blankTemplates, ...templates].map((t) => {
          const size = singleLineSize(t.panel);
          return (
            <button key={t.id} className="card" onClick={() => onPick(t)}>
              <svg viewBox={`0 0 ${size.w} ${size.h}`} className="thumb" preserveAspectRatio="xMidYMid meet">
                <SingleLine panel={t.panel} />
              </svg>
              <strong>{t.title}</strong>
              <span>{iso(t.description)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Checks({ issues }: { issues: Issue[] }) {
  const select = useStore((s) => s.select);
  return (
    <div className="checks">
      <h3>
        {u.checks} {issues.length ? <span className="count">{issues.length}</span> : null}
      </h3>
      {hasUnverifiedData() && import.meta.env.DEV ? <p className="dev-warn">{he.unverifiedData}</p> : null}
      {issues.length === 0 ? <p className="ok">✓ {u.noIssues}</p> : null}
      <ul>
        {issues.map((i, k) => (
          <li key={k} className={i.severity} onClick={() => i.nodeId && select(i.nodeId)}>
            <span className={`sev ${i.severity}`} />
            <span>
              {iso(i.message)}
              {i.ref ? <span className="ref"> ({refLabel(i.ref)})</span> : null}
              {i.verified === false ? <span className="tag warn">{he.toVerify}</span> : null}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ProjectDialog({ onClose }: { onClose: () => void }) {
  const project = useStore((s) => s.project)!;
  const { setProject, setInstaller } = useStore.getState();
  const ins = project.installer;
  const onLogo = (f?: File) => {
    if (!f) return;
    const r = new FileReader();
    r.onload = () => setInstaller({ logo: String(r.result) });
    r.readAsDataURL(f);
  };
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>{u.project}</h2>
        <div className="grid2">
          <Field label={u.client}><input value={project.client} onChange={(e) => setProject({ client: e.target.value })} /></Field>
          <Field label={u.address}><input value={project.address} onChange={(e) => setProject({ address: e.target.value })} /></Field>
        </div>
        <h3>{u.installer}</h3>
        <div className="grid2">
          <Field label={u.installerName}><input value={ins.name} onChange={(e) => setInstaller({ name: e.target.value })} /></Field>
          <Field label={u.company}><input value={ins.company} onChange={(e) => setInstaller({ company: e.target.value })} /></Field>
          <Field label={u.licenseNo}><input dir="ltr" value={ins.licenseNo} onChange={(e) => setInstaller({ licenseNo: e.target.value })} /></Field>
          <Field label={u.licenseType}><input value={ins.licenseType} onChange={(e) => setInstaller({ licenseType: e.target.value })} /></Field>
          <Field label={u.companyId}><input dir="ltr" value={ins.companyId} onChange={(e) => setInstaller({ companyId: e.target.value })} /></Field>
          <Field label={u.phone}><input dir="ltr" type="tel" value={ins.phone} onChange={(e) => setInstaller({ phone: e.target.value })} /></Field>
          <Field label={u.logo}>
            <input type="file" accept="image/*" onChange={(e) => onLogo(e.target.files?.[0])} />
          </Field>
          <Field label={u.revision}>
            <input
              dir="ltr"
              value={project.revisions.at(-1)?.version ?? '1'}
              onChange={(e) => setProject({ revisions: [...project.revisions.slice(0, -1), { version: e.target.value, date: new Date().toISOString(), note: '' }] })}
            />
          </Field>
        </div>
        {ins.logo ? <img src={ins.logo} className="logo-preview" alt="" /> : null}
        <div className="modal-actions">
          <button className="primary" onClick={onClose}>{u.close}</button>
        </div>
      </div>
    </div>
  );
}

function Disclaimer({ onAccept, onCancel }: { onAccept: () => void; onCancel: () => void }) {
  return (
    <div className="modal-bg">
      <div className="modal narrow">
        <h2>{u.disclaimerTitle}</h2>
        <p>{u.disclaimer}</p>
        <div className="modal-actions">
          <button className="primary" onClick={onAccept}>{u.accept}</button>
          <button onClick={onCancel}>{u.cancel}</button>
        </div>
      </div>
    </div>
  );
}

const VIEW_SHEETS: Record<Exclude<View, 'editor'>, SheetKind[]> = {
  'single-line': ['single-line'],
  front: ['front'],
  circuits: ['circuits', 'bom'],
  client: ['client'],
};

export function App() {
  const project = useStore((s) => s.project);
  const panel = useStore(currentPanel);
  const view = useStore((s) => s.view);
  const selectedId = useStore((s) => s.selectedId);
  const paper = useStore((s) => s.paper);
  const withPrices = useStore((s) => s.withPrices);
  const prices = useStore((s) => s.prices);
  const acceptedTerms = useStore((s) => s.acceptedTerms);
  const st = useStore.getState();
  const [picker, setPicker] = useState(false);
  const [projDlg, setProjDlg] = useState(false);
  const [disc, setDisc] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const priceRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);

  const issues = useMemo(() => (panel ? runRules(panel) : []), [panel]);
  const issueMap = useMemo(() => {
    const m = new Map<string, 'error' | 'warning'>();
    for (const i of issues) if (i.nodeId && m.get(i.nodeId) !== 'error') m.set(i.nodeId, i.severity);
    return m;
  }, [issues]);
  const watermark = !entitlements().cleanExport;
  const allSheets = useMemo(
    () => (project && panel ? buildSheets(project, panel, { paper, withPrices, watermark, prices }) : []),
    [project, panel, paper, withPrices, watermark, prices],
  );

  if (!project || !panel || picker) {
    return (
      <TemplatePicker
        onPick={(t) => {
          st.newFromTemplate(t);
          setPicker(false);
        }}
        onClose={project ? () => setPicker(false) : undefined}
      />
    );
  }

  const sum = panelSummary(panel);
  const doExport = () => (acceptedTerms ? printSheets() : setDisc(true));
  const views: [View, string][] = [
    ['editor', u.editor],
    ['single-line', u.singleLine],
    ['front', u.panelFront],
    ['circuits', u.circuitTable],
    ['client', u.clientPlan],
  ];

  return (
    <div className="app">
      <header className="top">
        <div className="brand"><img src={ICON} alt="" />{he.appName}</div>
        <button className="proj" onClick={() => setProjDlg(true)}>
          {project.client || u.client}
          <small>{project.installer.company || u.installer}</small>
        </button>
        <nav className="tabs">
          {views.map(([v, t]) => (
            <button key={v} className={view === v ? 'active' : ''} onClick={() => st.setView(v)}>{t}</button>
          ))}
        </nav>
        <div className="actions">
          <button onClick={() => setPicker(true)}>{u.newFromTemplate}</button>
          <button onClick={() => saveProjectFile(project)}>{u.saveFile}</button>
          <button onClick={() => fileRef.current?.click()}>{u.openFile}</button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) {
                try {
                  st.loadProject(await readProjectFile(f));
                } catch {
                  alert(u.badFile);
                }
              }
              e.target.value = '';
            }}
          />
          <button className="primary" onClick={doExport}>{u.exportSet}</button>
        </div>
      </header>

      {view === 'editor' ? (
        <main className="editor">
          <aside className="side right">
            <h3>{u.tree}</h3>
            <TreeEditor issues={issueMap} />
          </aside>
          <section className="canvas" onClick={() => st.select(panel.root.id)}>
            <div className="summary">
              <span className="stat">{u.circuitsCount}: <b><bdi>{sum.circuits}</bdi></b></span>
              <span className="stat">{u.totalLoad}: <b><bdi>{(sum.powerW / 1000).toFixed(1)} kW</bdi></b></span>
              {panel.supply.phases === 3 ? (
                <bdi className="phases">
                  {(['L1', 'L2', 'L3'] as const).map((p) => (
                    <span key={p} className="ph">
                      <span className={`ph-dot ${p}`} />
                      {p} <b>{(sum.phases[p] / 1000).toFixed(1)}</b> kW
                    </span>
                  ))}
                </bdi>
              ) : null}
              <span className="stat">
                {u.totalModules}: <b><bdi>{sum.modules}{panel.enclosure ? ` / ${panel.enclosure.rows * panel.enclosure.modulesPerRow}` : ''}</bdi></b>
              </span>
            </div>
            {(() => {
              const size = singleLineSize(panel);
              return (
                <svg viewBox={`0 0 ${size.w} ${size.h}`} className="live" style={{ aspectRatio: `${size.w} / ${size.h}` }}>
                  <SingleLine panel={panel} selectedId={selectedId ?? undefined} issues={issueMap} onSelect={st.select} />
                </svg>
              );
            })()}
          </section>
          <aside className="side left">
            <Checks issues={issues} />
            <h3>{u.properties}</h3>
            <Properties />
          </aside>
        </main>
      ) : (
        <main className="outputs">
          <div className="out-bar">
            {view === 'front' ? <FrontControls /> : null}
            {view === 'single-line' || view === 'front' ? (
              <Field label={u.paper}>
                <select value={paper} onChange={(e) => st.setPaper(e.target.value as 'A4' | 'A3')}>
                  <option>A4</option>
                  <option>A3</option>
                </select>
              </Field>
            ) : null}
            {view === 'circuits' ? (
              <>
                <label className="check">
                  <input type="checkbox" checked={withPrices} onChange={(e) => st.setWithPrices(e.target.checked)} />
                  {u.withPrices}
                </label>
                <button onClick={() => priceRef.current?.click()}>{u.importPrices}</button>
                <input
                  ref={priceRef}
                  type="file"
                  accept=".csv,text/csv"
                  hidden
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) st.setPrices(parsePriceCsv(await f.text()));
                    e.target.value = '';
                  }}
                />
              </>
            ) : null}
            <button
              onClick={() =>
                previewRef.current
                  ?.querySelectorAll<SVGSVGElement>('svg.sheet')
                  .forEach((s, i) => exportSvg(s, `${panel.name}-${view}-${i + 1}`))
              }
            >
              {u.exportSvg}
            </button>
            <button className="primary" onClick={doExport}>{u.exportSet}</button>
          </div>
          <div className="sheets" ref={previewRef}>
            {allSheets
              .filter((s) => VIEW_SHEETS[view].includes(s.kind))
              .map((s) => (
                <div key={s.key} className="sheet-wrap">{s.el}</div>
              ))}
          </div>
        </main>
      )}

      {/* אזור הדפסה — כל הסט */}
      <div className="print-root">
        {allSheets.map((s) => (
          <div key={s.key} className={`print-page ${s.pageClass}`}>{s.el}</div>
        ))}
      </div>

      {projDlg ? <ProjectDialog onClose={() => setProjDlg(false)} /> : null}
      {disc ? (
        <Disclaimer
          onAccept={() => {
            st.acceptTerms();
            setDisc(false);
            printSheets();
          }}
          onCancel={() => setDisc(false)}
        />
      ) : null}
    </div>
  );
}
