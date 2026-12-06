import { he } from '../i18n/he';
import { enclosures, getEnclosure } from '../catalog';
import { FRONT_DEFAULTS, STANDARD_ENCLOSURES, arrangeFront, effectiveEnclosure, frontOptions, suggestEnclosure } from '../model/front';
import type { Enclosure, FrontOptions, MainHPos, MainVPos } from '../model/types';
import { currentPanel, useStore } from './store';
import { Field } from './Properties';
import './front.css';

const f = he.ui.front;

/** ערך לבחירת קופסה: auto / std:<modules> / cat:<id> / custom */
function boxValue(e?: Enclosure): string {
  if (!e) return 'auto';
  if (e.catalogId) return `cat:${e.catalogId}`;
  const s = STANDARD_ENCLOSURES.find((x) => x.rows === e.rows && x.modulesPerRow === e.modulesPerRow);
  return s ? `std:${s.id}` : 'custom';
}

export function FrontControls() {
  const panel = useStore(currentPanel);
  const setPanel = useStore((s) => s.setPanel);
  if (!panel) return null;
  const o = frontOptions(panel);
  const setOpt = (patch: FrontOptions) => setPanel({ front: { ...panel.front, ...patch } });
  const sug = suggestEnclosure(panel);
  const enc = effectiveEnclosure(panel);
  const L = arrangeFront(panel, enc, o);
  const modular = enclosures.filter((x) => x.rows && x.modulesPerRow);
  const value = boxValue(panel.enclosure);

  const onBox = (v: string) => {
    if (v === 'auto') return setPanel({ enclosure: undefined });
    if (v.startsWith('std:')) {
      const s = STANDARD_ENCLOSURES.find((x) => x.id === v.slice(4))!;
      return setPanel({ enclosure: { rows: s.rows, modulesPerRow: s.modulesPerRow } });
    }
    if (v.startsWith('cat:')) {
      const e = getEnclosure(v.slice(4));
      if (e?.rows && e.modulesPerRow) setPanel({ enclosure: { catalogId: e.id, rows: e.rows, modulesPerRow: e.modulesPerRow } });
    }
  };

  return (
    <>
      <Field label={f.box}>
        <select value={value} onChange={(e) => onBox(e.target.value)} className="front-box">
          <option value="auto">{sug ? f.suggested(sug.modules) : f.noSuggestion}</option>
          {value === 'custom' && panel.enclosure ? <option value="custom">{f.boxCustom(panel.enclosure.rows, panel.enclosure.modulesPerRow)}</option> : null}
          <optgroup label="">
            {STANDARD_ENCLOSURES.map((s) => (
              <option key={s.id} value={`std:${s.id}`} title={s.source}>{f.boxStd(s.modules, s.rows, s.modulesPerRow)}{s.verified ? '' : ` · ${he.toVerify}`}</option>
            ))}
          </optgroup>
          <optgroup label={f.boxCatalog}>
            {modular.map((x) => (
              <option key={x.id} value={`cat:${x.id}`}>{`${x.brand} ${x.series ?? ''} · ${f.boxStd(x.modules!, x.rows!, x.modulesPerRow!)}`}</option>
            ))}
          </optgroup>
        </select>
      </Field>
      {panel.enclosure && sug && (sug.rows !== panel.enclosure.rows || sug.modulesPerRow !== panel.enclosure.modulesPerRow) ? (
        <span className="front-suggest">
          {f.suggested(sug.modules)}
          <button onClick={() => onBox(`std:${sug.id}`)}>{f.applySuggestion}</button>
        </span>
      ) : null}
      <Field label={f.mainPos}>
        <span className="front-pos">
          <select value={o.mainV} onChange={(e) => setOpt({ mainV: e.target.value as MainVPos })}>
            {(['top', 'bottom'] as const).map((k) => (
              <option key={k} value={k}>{f.mainV[k]}</option>
            ))}
          </select>
          <select value={o.mainH} onChange={(e) => setOpt({ mainH: e.target.value as MainHPos })}>
            {(['right', 'center', 'left'] as const).map((k) => (
              <option key={k} value={k}>{f.mainH[k]}</option>
            ))}
          </select>
        </span>
      </Field>
      <label className="check">
        <input type="checkbox" checked={o.groupPerRow} onChange={(e) => setOpt({ groupPerRow: e.target.checked })} />
        {f.groupPerRow}
      </label>
      <label className="check">
        <input type="checkbox" checked={o.controlsOwnRow} onChange={(e) => setOpt({ controlsOwnRow: e.target.checked })} />
        {f.controlsOwnRow}
      </label>
      <Field label={f.spare} unit="%">
        <input
          type="number"
          min={0}
          max={90}
          step={5}
          value={o.sparePct}
          onChange={(e) => setOpt({ sparePct: e.target.value === '' ? FRONT_DEFAULTS.sparePct : Number(e.target.value) })}
        />
      </Field>
      <p className={`front-note${o.mainH !== 'center' ? ' warn' : ''}`}>
        {o.mainH !== 'center' ? '⚠ ' : 'ⓘ '}
        {f.centerNote}
        {!panel.enclosure ? ` · ${f.notSet}` : ''}
        {L.overflowRows > 0 ? ` · ${f.overflow}` : ''}
      </p>
    </>
  );
}
