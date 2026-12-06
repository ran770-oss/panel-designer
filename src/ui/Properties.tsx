import type { ReactNode } from 'react';
import type { CatalogItem, Circuit, Device, DeviceType, EnclosureItem, LoadType, Node, Panel, Provenance, Supply, SupplyType } from '../model/types';
import { findNode } from '../model/tree';
import { withDevice } from '../model/cableDefaults';
import { BREAKING_KA, brands, breakingOptions, deviceFromCatalog, withBreakingKA, enclosures, getCatalogItem, getEnclosure, itemLabel, itemsOf, seriesOf } from '../catalog';
import { iso } from '../render/common';
import { operatingHeightLimits, refLabel } from '../rules/engine';
import { ALL_METHODS, GROUPING_ROWS, conductorData, izFor } from '../rules/conductors';
import { he } from '../i18n/he';
import { currentPanel, useStore } from './store';

const u = he.ui;
const MM2 = [1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240, 300];

export function Field({ label, children, unit }: { label: string; children: ReactNode; unit?: string }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <span className="field-input">
        {children}
        {unit ? <bdi className="unit">{unit}</bdi> : null}
      </span>
    </label>
  );
}

/** רכיבים שרוחבם = מספר הקטבים — בלי שדה מודולים */
const POLE_WIDTH = new Set<DeviceType>(['mcb', 'rcbo', 'rcd']);
/** מחרוזות מקומיות (he.ts נערך כרגע בסשן אחר) */
const OUT = { title: 'מעגלים ביציאה', label: 'שם המעגל', mm2: 'חתך כבל' };

const num = (v: string) => (v === '' ? 0 : Number(v));
const optNum = (v: string) => (v === '' ? undefined : Number(v));

function ProvenanceBadge({ p }: { p: Provenance }) {
  return (
    <div className="prov">
      <span className={`tag ${p.verified ? 'ok' : 'warn'}`}>{p.verified ? u.dataVerified : u.dataUnverified}</span>
      <span className={`tag ${p.skuVerified ? 'ok' : 'warn'}`}>{p.skuVerified ? u.skuVerified : u.skuUnverified}</span>
      {p.note ? <p className="prov-note">{iso(p.note)}</p> : null}
      {p.source ? (
        <a href={p.source} target="_blank" rel="noreferrer noopener" className="prov-src">{u.dataSource}</a>
      ) : null}
    </div>
  );
}

function DeviceForm({ d, types, onChange }: { d: Device; types: DeviceType[]; onChange: (d: Device) => void }) {
  const item = getCatalogItem(d.catalogId);
  const brand = item?.brand ?? 'גנרי';
  const series = item?.series ?? '';
  const options = itemsOf(d.type, brand, series);
  const set = (it: CatalogItem) => {
    const nd = deviceFromCatalog(it);
    // פריט גנרי: כושר הניתוק נבחר ידנית — נשמר במעבר בין זרמים
    const keepKA = it.brand === 'גנרי' && d.breakingKA !== undefined && BREAKING_KA[it.type]?.includes(d.breakingKA);
    onChange({ ...nd, breakingKA: keepKA ? d.breakingKA : nd.breakingKA, interlock: d.interlock ?? it.specs.interlock });
  };
  /** בחירת הפריט הקרוב ביותר לרכיב הנוכחי בתוך יצרן/סדרה חדשים */
  const pick = (type: DeviceType, b: string, s?: string) => {
    const cands = itemsOf(type, b, s);
    const best =
      cands.find((c) => c.specs.poles === d.poles && c.specs.ratingA === d.ratingA && c.specs.curve === d.curve) ??
      cands.find((c) => c.specs.poles === d.poles && c.specs.ratingA === d.ratingA) ??
      cands.find((c) => c.specs.poles === d.poles) ??
      cands[0];
    if (best) set(best);
  };
  const typeBrands = brands(d.type);
  return (
    <>
      <Field label={he.nodeKind.device}>
        <select value={d.type} onChange={(e) => pick(e.target.value as DeviceType, brands(e.target.value as DeviceType).includes(brand) ? brand : 'גנרי')}>
          {types.map((t) => (
            <option key={t} value={t}>{he.deviceType[t]}</option>
          ))}
        </select>
      </Field>
      <Field label={u.brand}>
        <select value={brand} onChange={(e) => pick(d.type, e.target.value)}>
          {typeBrands.map((b) => (
            <option key={b}>{b}</option>
          ))}
        </select>
      </Field>
      {seriesOf(d.type, brand).filter(Boolean).length ? (
        <Field label={u.catalogSeries}>
          <select dir="ltr" value={series} onChange={(e) => pick(d.type, brand, e.target.value)}>
            {seriesOf(d.type, brand).map((s) => (
              <option key={s} value={s}>{s || '—'}</option>
            ))}
          </select>
        </Field>
      ) : null}
      <Field label={u.catalogItem}>
        <select
          dir="ltr"
          value={d.catalogId}
          onChange={(e) => {
            const it = getCatalogItem(e.target.value);
            if (it) set(it);
          }}
        >
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {itemLabel(o)}
            </option>
          ))}
        </select>
      </Field>
      {item ? <ProvenanceBadge p={item} /> : null}
      {item?.rcdSettingsmA ? (
        <Field label={u.sensitivity} unit="mA">
          <select value={d.rcdmA ?? ''} onChange={(e) => onChange({ ...d, rcdmA: Number(e.target.value) })}>
            {item.rcdSettingsmA.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </Field>
      ) : ['rcd', 'mccb-rcd', 'el-relay'].includes(d.type) && item && item.specs.rcdmA === undefined ? (
        <Field label={u.sensitivity} unit="mA">
          <input type="number" placeholder="?" value={d.rcdmA ?? ''} onChange={(e) => onChange({ ...d, rcdmA: e.target.value === '' ? undefined : Number(e.target.value) })} />
        </Field>
      ) : null}
      {['mcb', 'mccb', 'mccb-rcd', 'rcbo'].includes(d.type) ? (
        <Field label={u.breaking} unit="kA">
          <select value={d.breakingKA ?? ''} onChange={(e) => e.target.value !== '' && onChange(withBreakingKA(d, Number(e.target.value)))}>
            {d.breakingKA === undefined ? <option value="">?</option> : null}
            {breakingOptions(d).map((k) => (
              <option key={k} value={k}>{k}</option>
            ))}
          </select>
        </Field>
      ) : null}
      {/* רוחב במודולים נגזר מהקטלוג (מספר הקטבים); עריכה ידנית רק לרכיב גנרי ייחודי */}
      {brand === 'גנרי' && !POLE_WIDTH.has(d.type) ? (
        <Field label={u.modules}>
          <input type="number" min={1} step={0.5} value={d.modules} onChange={(e) => onChange({ ...d, modules: num(e.target.value) })} />
        </Field>
      ) : null}
      {d.type === 'ats' || d.type === 'manual-transfer' ? (
        <label className="check">
          <input type="checkbox" checked={!!d.interlock} onChange={(e) => onChange({ ...d, interlock: e.target.checked })} />
          {u.interlock}
        </label>
      ) : null}
    </>
  );
}

function ConductorFields({ c, onChange }: { c: Circuit; onChange: (c: Circuit) => void }) {
  const k = he.conductor;
  const cab = c.cable;
  const set = (patch: Partial<Circuit['cable']>) => onChange({ ...c, cable: { ...cab, ...patch } });
  const opt = (v: string) => (v === '' ? undefined : Number(v));
  const z = izFor(cab, c.phase === 'L123');
  return (
    <>
      <Field label={k.material}>
        <select value={cab.material ?? 'cu'} onChange={(e) => set({ material: e.target.value as 'cu' | 'al' })}>
          <option value="cu">{k.materials.cu}</option>
          <option value="al">{k.materials.al}</option>
        </select>
      </Field>
      <Field label={k.insulation}>
        <select value={cab.insulationC ?? 70} onChange={(e) => set({ insulationC: Number(e.target.value) as 70 | 90 })}>
          <option value={70}>{k.insulations[70]}</option>
          <option value={90}>{k.insulations[90]}</option>
        </select>
      </Field>
      <Field label={k.method}>
        <select value={cab.method ?? ''} onChange={(e) => set({ method: e.target.value || undefined })}>
          <option value="">{k.methodNone}</option>
          {ALL_METHODS.map((m) => (
            <option key={m} value={m}>{`${m} — ${conductorData.methods[m] ?? ''}`}</option>
          ))}
        </select>
      </Field>
      <Field label={k.ambient} unit="°C">
        <input type="number" placeholder={k.ambientDefault} value={cab.ambientC ?? ''} onChange={(e) => set({ ambientC: opt(e.target.value) })} />
      </Field>
      <Field label={k.grouped}>
        <input type="number" min={1} value={cab.groupedCircuits ?? 1} onChange={(e) => set({ groupedCircuits: Math.max(1, num(e.target.value)) })} />
      </Field>
      {(cab.groupedCircuits ?? 1) > 1 && z.medium !== 'ground' ? (
        <Field label={k.grouping}>
          <select value={cab.grouping ?? GROUPING_ROWS[0]} onChange={(e) => set({ grouping: e.target.value })}>
            {GROUPING_ROWS.map((g) => (
              <option key={g} value={g}>{k.groupings[g] ?? g}</option>
            ))}
          </select>
        </Field>
      ) : null}
      <p className="iz-result">
        {z.iz !== undefined && z.izc !== undefined ? <bdi>{k.result(z.iz, z.factor, z.izc, z.tables.join(', '))}</bdi> : <span>{k.noResult}</span>}
        {z.conservative ? <span>· {k.resultConservative}</span> : null}
        {!conductorData.verified ? <span className="tag warn">{he.toVerify}</span> : null}
      </p>
    </>
  );
}

function CircuitForm({ c, three, onChange }: { c: Circuit; three: boolean; onChange: (c: Circuit) => void }) {
  return (
    <>
      <Field label={u.label}>
        <input value={c.label} onChange={(e) => onChange({ ...c, label: e.target.value })} />
      </Field>
      <Field label={u.loadType}>
        <select value={c.loadType} onChange={(e) => onChange({ ...c, loadType: e.target.value as LoadType })}>
          {(Object.keys(he.loadType) as LoadType[]).map((t) => (
            <option key={t} value={t}>{he.loadType[t]}</option>
          ))}
        </select>
      </Field>
      <Field label={u.power} unit="W">
        <input type="number" step={100} value={c.powerW} onChange={(e) => onChange({ ...c, powerW: num(e.target.value) })} />
      </Field>
      <Field label={u.cableMm2} unit="mm²">
        <select value={c.cable.mm2} onChange={(e) => onChange({ ...c, cable: { ...c.cable, mm2: Number(e.target.value) } })}>
          {MM2.map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>
      </Field>
      <Field label={u.cores}>
        <select value={c.cable.cores} onChange={(e) => onChange({ ...c, cable: { ...c.cable, cores: Number(e.target.value) } })}>
          {[2, 3, 4, 5].map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>
      </Field>
      <Field label={u.length} unit="m">
        <input type="number" value={c.cable.lengthM} onChange={(e) => onChange({ ...c, cable: { ...c.cable, lengthM: num(e.target.value) } })} />
      </Field>
      <ConductorFields c={c} onChange={onChange} />
      <Field label={u.phase}>
        <select value={c.phase} onChange={(e) => onChange({ ...c, phase: e.target.value as Circuit['phase'] })}>
          <option value="L1">L1</option>
          {three ? (
            <>
              <option value="L2">L2</option>
              <option value="L3">L3</option>
              <option value="L123">{u.allPhases}</option>
            </>
          ) : null}
        </select>
      </Field>
    </>
  );
}

export function SupplyForm({ s, onChange, withType }: { s: Supply; onChange: (s: Supply) => void; withType?: boolean }) {
  return (
    <>
      {withType ? (
        <Field label={u.supply}>
          <select value={s.type} onChange={(e) => onChange({ ...s, type: e.target.value as SupplyType })}>
            {(Object.keys(he.supplyType) as SupplyType[]).map((t) => (
              <option key={t} value={t}>{he.supplyType[t]}</option>
            ))}
          </select>
        </Field>
      ) : null}
      <Field label={u.phases}>
        <select
          value={s.phases}
          onChange={(e) => {
            const phases = Number(e.target.value) as 1 | 3;
            onChange({ ...s, phases, voltage: phases === 3 ? 400 : 230 });
          }}
        >
          <option value={1}>1</option>
          <option value={3}>3</option>
        </select>
      </Field>
      <Field label={u.connectionSize} unit="A">
        <input type="number" value={s.connectionSizeA} onChange={(e) => onChange({ ...s, connectionSizeA: num(e.target.value) })} />
      </Field>
      {withType ? (
        <Field label={u.label}>
          <input value={s.label ?? ''} onChange={(e) => onChange({ ...s, label: e.target.value || undefined })} />
        </Field>
      ) : null}
    </>
  );
}

function enclosureLabel(x: EnclosureItem): string {
  const size = x.modules ? `${x.modules} ${u.modules}` : x.dimsMm?.h && x.dimsMm?.w ? `${x.dimsMm.h}×${x.dimsMm.w}mm` : '';
  return [x.series, x.sku, size, x.ip].filter(Boolean).join(' · ');
}

function PanelForm({ p, onChange }: { p: Panel; onChange: (p: Partial<Panel>) => void }) {
  return (
    <div className="form">
      <h3>{u.panel}</h3>
      <Field label={u.panelName}>
        <input value={p.name} onChange={(e) => onChange({ name: e.target.value })} />
      </Field>
      <Field label={u.location}>
        <input value={p.location} onChange={(e) => onChange({ location: e.target.value })} />
      </Field>
      <SupplyForm s={p.supply} onChange={(supply) => onChange({ supply })} />
      <Field label={u.shortCircuit} unit="kA">
        <input
          type="number"
          placeholder="—"
          value={p.supply.shortCircuitKA ?? ''}
          onChange={(e) => onChange({ supply: { ...p.supply, shortCircuitKA: e.target.value === '' ? undefined : Number(e.target.value) } })}
        />
      </Field>
      <Field label={u.occupancy}>
        <select value={p.dwelling === false ? 'other' : 'dwelling'} onChange={(e) => onChange({ dwelling: e.target.value === 'dwelling' })}>
          <option value="dwelling">{u.occupancyDwelling}</option>
          <option value="other">{u.occupancyOther}</option>
        </select>
      </Field>
      <Field label={u.earthing}>
        <select value={p.earthing} onChange={(e) => onChange({ earthing: e.target.value as Panel['earthing'] })}>
          {['TN-C-S', 'TN-S', 'TT'].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </Field>
      <Field label={u.enclosure}>
        <select
          value={p.enclosure?.catalogId ?? ''}
          onChange={(e) => {
            const enc = getEnclosure(e.target.value);
            if (!enc) return onChange({ enclosure: { rows: p.enclosure?.rows ?? 2, modulesPerRow: p.enclosure?.modulesPerRow ?? 18 } });
            onChange({
              enclosure: {
                catalogId: enc.id,
                // קופסה לא מודולרית (ארון עם פלטה) — משאירים את הסידור הנוכחי לעריכה ידנית
                rows: enc.rows ?? p.enclosure?.rows ?? 2,
                modulesPerRow: enc.modulesPerRow ?? p.enclosure?.modulesPerRow ?? 18,
              },
            });
          }}
        >
          <option value="">{u.customEnclosure}</option>
          {[...new Set(enclosures.map((x) => x.brand))].map((b) => (
            <optgroup key={b} label={b}>
              {enclosures
                .filter((x) => x.brand === b)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {enclosureLabel(x)}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </Field>
      {p.enclosure?.catalogId && getEnclosure(p.enclosure.catalogId) ? <ProvenanceBadge p={getEnclosure(p.enclosure.catalogId)!} /> : null}
      <Field label={u.rows}>
        <input
          type="number"
          min={1}
          value={p.enclosure?.rows ?? ''}
          onChange={(e) => onChange({ enclosure: { ...p.enclosure, modulesPerRow: p.enclosure?.modulesPerRow ?? 18, rows: num(e.target.value) } })}
        />
      </Field>
      <Field label={u.modulesPerRow}>
        <input
          type="number"
          min={1}
          value={p.enclosure?.modulesPerRow ?? ''}
          onChange={(e) => onChange({ enclosure: { ...p.enclosure, rows: p.enclosure?.rows ?? 1, modulesPerRow: num(e.target.value) } })}
        />
      </Field>
      <Field label={u.mcbTop} unit={'ס"מ'}>
        <input type="number" placeholder="—" value={p.mcbCenterCm?.top ?? ''} onChange={(e) => onChange({ mcbCenterCm: { ...p.mcbCenterCm, top: optNum(e.target.value) } })} />
      </Field>
      {(p.enclosure?.rows ?? 1) > 1 ? (
        <Field label={u.mcbBottom} unit={'ס"מ'}>
          <input type="number" placeholder="—" value={p.mcbCenterCm?.bottom ?? ''} onChange={(e) => onChange({ mcbCenterCm: { ...p.mcbCenterCm, bottom: optNum(e.target.value) } })} />
        </Field>
      ) : null}
      <HeightHint p={p} />
    </div>
  );
}

function HeightHint({ p }: { p: Panel }) {
  const L = operatingHeightLimits(p);
  const refs = L.minRef.section === L.maxRef.section ? refLabel(L.maxRef) : `${refLabel(L.maxRef)}, ${L.minRef.section}`;
  return (
    <p className="iz-result">
      <span>{u.mcbHeightHint(L.min, L.max)}</span>
      <span>({refs})</span>
      {!L.verified ? <span className="tag warn">{he.toVerify}</span> : null}
    </p>
  );
}

/** שם וחתך של המעגלים שיוצאים ישירות מהמפסק — בלי לעבור לצומת המעגל */
function OutCircuits({ n, onChange }: { n: Extract<Node, { kind: 'device' }>; onChange: (id: string, c: Circuit) => void }) {
  const outs = n.children.filter((c): c is Extract<Node, { kind: 'circuit' }> => c.kind === 'circuit');
  if (!outs.length) return null;
  return (
    <>
      <h4>{OUT.title}</h4>
      {outs.map(({ id, circuit: c }) => (
        <fieldset key={id} className="out-circuit">
          <Field label={OUT.label}>
            <input value={c.label} onChange={(e) => onChange(id, { ...c, label: e.target.value })} />
          </Field>
          <Field label={OUT.mm2} unit="mm²">
            <select value={c.cable.mm2} onChange={(e) => onChange(id, { ...c, cable: { ...c.cable, mm2: Number(e.target.value) } })}>
              {MM2.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </Field>
        </fieldset>
      ))}
    </>
  );
}

const DEVICE_TYPES: DeviceType[] = ['main-switch', 'mccb-rcd', 'mcb', 'rcd', 'rcbo', 'mccb', 'el-relay', 'spd', 'contactor'];

export function Properties() {
  const panel = useStore(currentPanel);
  const selectedId = useStore((s) => s.selectedId);
  const { updateNode, setPanel } = useStore.getState();
  if (!panel) return null;
  const n = selectedId ? findNode(panel.root, selectedId) : undefined;
  const set = (fn: (n: Node) => Node) => n && updateNode(n.id, fn);
  const three = panel.supply.phases === 3;

  return (
    <div className="properties">
      {n ? (
        <div className="form">
          <h3>{he.nodeKind[n.kind]}</h3>
          {n.kind === 'device' ? (
            <>
              <DeviceForm d={n.device} types={DEVICE_TYPES} onChange={(device) => set((m) => withDevice(m, device))} />
              <OutCircuits n={n} onChange={(id, circuit) => updateNode(id, (m) => ({ ...m, circuit }) as Node)} />
            </>
          ) : null}
          {n.kind === 'circuit' ? (
            <CircuitForm c={n.circuit} three={three} onChange={(circuit) => set((m) => ({ ...m, circuit }) as Node)} />
          ) : null}
          {n.kind === 'group' ? (
            <Field label={u.topology}>
              <select value={n.topology} onChange={(e) => set((m) => ({ ...m, topology: e.target.value }) as Node)}>
                <option value="parallel">{u.parallel}</option>
                <option value="series">{u.series}</option>
              </select>
            </Field>
          ) : null}
          {n.kind === 'transfer' ? (
            <>
              <DeviceForm d={n.device} types={['ats', 'manual-transfer']} onChange={(device) => set((m) => ({ ...m, device }) as Node)} />
              <h4>{u.sources}</h4>
              {n.sources.map((s, i) => (
                <fieldset key={i}>
                  <SupplyForm
                    withType
                    s={s}
                    onChange={(ns) => set((m) => (m.kind === 'transfer' ? { ...m, sources: m.sources.map((x, j) => (j === i ? ns : x)) } : m))}
                  />
                </fieldset>
              ))}
            </>
          ) : null}
        </div>
      ) : null}
      {!n || n.id === panel.root.id ? <PanelForm p={panel} onChange={setPanel} /> : null}
    </div>
  );
}
