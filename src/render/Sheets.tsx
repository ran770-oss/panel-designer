import type { Panel, Project } from '../model/types';
import { listCircuits } from '../model/tree';
import { bom, bomTotal, chunk } from '../model/derive';
import { he } from '../i18n/he';
import { Sheet, contentArea, type Paper } from './common';
import { SingleLine, singleLineSize } from './SingleLine';
import { BomTable, CircuitTable, circuitRowsPerPage } from './CircuitTable';
import { ClientPlan } from './ClientPlan';
import { PanelFront, frontLayoutOf, frontSize } from './PanelFront';
import { effectiveEnclosure } from '../model/front';

export type SheetKind = 'single-line' | 'front' | 'circuits' | 'bom' | 'client';

export interface SheetOptions {
  paper: Paper;
  withPrices: boolean;
  watermark: boolean;
  prices: Record<string, number>;
  only?: SheetKind[];
}

export interface SheetDef {
  key: string;
  kind: SheetKind;
  pageClass: string;
  el: JSX.Element;
}

/** "סט הגשה": כל הגיליונות מאותו מודל ובאותו עיצוב */
export function buildSheets(project: Project, panel: Panel, o: SheetOptions): SheetDef[] {
  const want = (k: SheetKind) => !o.only || o.only.includes(k);
  const defs: { kind: SheetKind; orientation: 'landscape' | 'portrait'; paper: Paper; title: string; render: (page: number, pages: number) => JSX.Element }[] = [];
  const u = he.ui;

  if (want('single-line')) {
    const size = singleLineSize(panel);
    defs.push({
      kind: 'single-line',
      orientation: 'landscape',
      paper: o.paper,
      title: `${u.singleLine} – ${panel.name}`,
      render: (page, pages) => (
        <Sheet paper={o.paper} orientation="landscape" project={project} panel={panel} title={`${u.singleLine}`} page={page} pages={pages} watermark={o.watermark} content={size}>
          <SingleLine panel={panel} />
        </Sheet>
      ),
    });
  }

  if (want('front')) {
    const enc = effectiveEnclosure(panel);
    const size = frontSize(frontLayoutOf(panel, enc));
    const orientation = size.h > size.w * 0.8 ? 'portrait' : 'landscape';
    defs.push({
      kind: 'front',
      orientation,
      paper: o.paper,
      title: u.panelFront,
      render: (page, pages) => (
        <Sheet paper={o.paper} orientation={orientation} project={project} panel={panel} title={u.panelFront} page={page} pages={pages} watermark={o.watermark} content={size}>
          <PanelFront panel={panel} enclosure={enc} />
        </Sheet>
      ),
    });
  }

  if (want('circuits')) {
    const area = contentArea('A4', 'landscape');
    for (const rows of chunk(listCircuits(panel.root), circuitRowsPerPage(area.h))) {
      defs.push({
        kind: 'circuits',
        orientation: 'landscape',
        paper: 'A4',
        title: u.circuitTable,
        render: (page, pages) => (
          <Sheet paper="A4" orientation="landscape" project={project} panel={panel} title={u.circuitTable} page={page} pages={pages} watermark={o.watermark}>
            <CircuitTable rows={rows} w={area.w} />
          </Sheet>
        ),
      });
    }
  }

  if (want('bom')) {
    const area = contentArea('A4', 'landscape');
    const lines = bom(panel, o.prices);
    const total = bomTotal(lines);
    const pages = chunk(lines, circuitRowsPerPage(area.h) - 2);
    pages.forEach((ls, i) =>
      defs.push({
        kind: 'bom',
        orientation: 'landscape',
        paper: 'A4',
        title: u.bom,
        render: (page, n) => (
          <Sheet paper="A4" orientation="landscape" project={project} panel={panel} title={u.bom} page={page} pages={n} watermark={o.watermark}>
            <BomTable lines={ls} w={area.w} withPrices={o.withPrices} total={i === pages.length - 1 ? total : undefined} />
          </Sheet>
        ),
      }),
    );
  }

  if (want('client')) {
    const area = contentArea('A4', 'portrait');
    defs.push({
      kind: 'client',
      orientation: 'portrait',
      paper: 'A4',
      title: u.clientPlan,
      render: (page, pages) => (
        <Sheet paper="A4" orientation="portrait" project={project} panel={panel} title={u.clientPlan} page={page} pages={pages} watermark={o.watermark}>
          <ClientPlan project={project} panel={panel} w={area.w} h={area.h} />
        </Sheet>
      ),
    });
  }

  return defs.map((d, i) => ({
    key: `${d.kind}-${i}`,
    kind: d.kind,
    pageClass: `page-${d.paper.toLowerCase()}${d.orientation === 'landscape' ? 'l' : 'p'}`,
    el: d.render(i + 1, defs.length),
  }));
}
