import type { Project } from '../model/types';

export function download(name: string, data: string | Blob, type = 'application/octet-stream') {
  const blob = typeof data === 'string' ? new Blob([data], { type }) : data;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const safe = (s: string) => s.replace(/[\\/:*?"<>|]+/g, '').trim() || 'project';

/** שמירת פרויקט כקובץ .panel.json */
export function saveProjectFile(p: Project) {
  download(`${safe(p.client || p.panels[0]?.name || 'לוח')}.panel.json`, JSON.stringify({ format: 'panel-designer', version: 1, project: p }, null, 2), 'application/json');
}

export async function readProjectFile(file: File): Promise<Project> {
  const data = JSON.parse(await file.text());
  const p = data.project ?? data;
  if (!p || !Array.isArray(p.panels) || !p.panels[0]?.root) throw new Error('bad file');
  return p as Project;
}

/** ייצוא גיליון SVG בודד */
export function exportSvg(svg: SVGSVGElement, name: string) {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n${new XMLSerializer().serializeToString(clone)}`;
  download(`${safe(name)}.svg`, xml, 'image/svg+xml');
}

/** הפקת PDF: הדפסה של גיליונות A4/A3 מוכנים (שמירה כ-PDF מתוך חלון ההדפסה) */
export function printSheets() {
  document.body.classList.add('printing');
  const done = () => {
    document.body.classList.remove('printing');
    window.removeEventListener('afterprint', done);
  };
  window.addEventListener('afterprint', done);
  requestAnimationFrame(() => requestAnimationFrame(() => window.print()));
}
