import React, { useEffect, useRef, useState } from 'react';
import { resolveGatewayUrl } from '../config/runtimeConfig';
import './PipelineControlTab.css';
import PlotGroupSelector from './PlotGroupSelector';
import { commonValue, compatibleSelection, plotTitle } from './plotSelection';

const labels = { bins: 'Bins', minimum: 'Minimum', maximum: 'Maximum', 'x-bins': 'X bins', 'y-bins': 'Y bins',
  'x-minimum': 'X minimum', 'x-maximum': 'X maximum', 'y-minimum': 'Y minimum', 'y-maximum': 'Y maximum',
  'rolling-events': 'Rolling events (0 = cumulative)', 'maximum-hits': 'Multiplicity bins (last bin includes overflow)',
  'long-window-seconds': 'Long window (seconds)', 'recent-window-seconds': 'Recent window (seconds)', 'history-bin-seconds': 'History bin (seconds)' };
export async function controlRequest(path, { body, password, signal } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (password !== undefined) { headers['X-DQM-Password'] = password; headers['X-DQM-Confirmed'] = 'true'; }
  const response = await fetch(resolveGatewayUrl(`/api/v1/control/${path}`), {
    method: body === undefined ? 'GET' : 'POST', headers, signal, cache: 'no-store',
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || `Control request failed (${response.status})`);
  return result;
}

function Confirmation({ change, onCancel, onApply }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const input = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    input.current?.focus();
    return () => { if (previous?.isConnected) previous.focus(); };
  }, []);
  return <div className="pipeline-confirm-backdrop" onKeyDown={e => {
    if (e.key === 'Escape' && !sending) onCancel();
    if (e.key === 'Tab') {
      const controls = [...e.currentTarget.querySelectorAll('input,button')].filter(el => !el.disabled);
      if (e.shiftKey && document.activeElement === controls[0]) { e.preventDefault(); controls.at(-1)?.focus(); }
      else if (!e.shiftKey && document.activeElement === controls.at(-1)) { e.preventDefault(); controls[0]?.focus(); }
    }
  }}>
    <form className="pipeline-confirm" role="dialog" aria-modal="true" aria-labelledby="confirm-title" onSubmit={async e => {
      e.preventDefault(); if (sending || !password) return; setSending(true); setError('');
      try { await onApply(password); setPassword(''); } catch (failure) { setError(failure.message); setPassword(''); input.current?.focus(); }
      finally { setSending(false); }
    }}>
      <h2 id="confirm-title">Confirm {change.title.toLowerCase()}</h2>
      <p className="pipeline-warning">This changes the shared pipeline and affects all other clients viewing its data.</p>
      <p>{change.effect}</p>
      <ul>{change.details.map(detail => <li key={detail}>{detail}</li>)}</ul>
      <label>Control password<input ref={input} type="password" required autoComplete="off" value={password} onChange={e => setPassword(e.target.value)} /></label>
      {error && <p role="alert">{error}</p>}
      <div className="pipeline-actions"><button type="button" disabled={sending} onClick={onCancel}>Cancel</button>
        <button type="submit" disabled={sending || !password}>{sending ? 'Submitting…' : 'Confirm and apply'}</button></div>
    </form>
  </div>;
}

export default function PipelineControlTab() {
  const [status, setStatus] = useState(null), [targets, setTargets] = useState([]), [connected, setConnected] = useState(false);
  const [message, setMessage] = useState(''), [error, setError] = useState(''), [change, setChange] = useState(null), [pending, setPending] = useState(null);
  const [mode, setMode] = useState('time'), [interval, setInterval] = useState(1000), [events, setEvents] = useState(1000), [automatic, setAutomatic] = useState(true);
  const [selected, setSelected] = useState([]), [draft, setDraft] = useState({});
  const settingsDirty = useRef(false), lastCatalog = useRef(Date.now());
  const initialized = useRef(false), pendingRef = useRef(null), alive = useRef(true);
  pendingRef.current = pending;
  const loadSettings = settings => {
    setMode(settings['every-ms'] ? settings['every-events'] ? 'either' : 'time' : 'events');
    setInterval(settings['every-ms'] || 1000); setEvents(settings['every-events'] || 1000); setAutomatic(settings['reset-on-run']);
  };
  useEffect(() => {
    alive.current = true; let timer, controller;
    async function poll() {
      controller = new AbortController(); const timeout = setTimeout(() => controller.abort(), 5000);
      try {
        const [state, catalog] = await Promise.all([controlRequest('status', { signal: controller.signal }), controlRequest('targets', { signal: controller.signal })]);
        if (!alive.current) return;
        setStatus(state); setTargets(catalog.targets || []); setConnected(true);
        setError(previous => previous.startsWith('Controls unavailable:') ? '' : previous);
        if ((!initialized.current || !settingsDirty.current) && state.settings) { loadSettings(state.settings); initialized.current = true; }
        if (Date.now() - lastCatalog.current > 10000 && !pendingRef.current) { lastCatalog.current = Date.now(); await controlRequest('catalog', { body: {}, signal: controller.signal }); }
        const waiting = pendingRef.current;
        if (waiting) {
          const receipt = (state['command-results'] || []).find(result => result.id === waiting.id);
          if (receipt) {
            setPending(null);
            if (receipt.error) { setError(receipt.error); setMessage(''); }
            else { setError(''); setMessage(`${waiting.title} applied.`); if (waiting.path === 'plot') setDraft({}); if (waiting.path === 'settings') { settingsDirty.current = false; loadSettings(state.settings); } }
          } else if (Date.now() - waiting.at > 30000) {
            setPending(null); setError('No acknowledgement after 30 seconds. The command may still apply; check the live state before resubmitting.');
          }
        }
      } catch (failure) { if (alive.current) { setConnected(false); setError(`Controls unavailable: ${failure.message}`); } }
      finally { clearTimeout(timeout); if (alive.current) timer = setTimeout(poll, 1000); }
    }
    poll(); return () => { alive.current = false; clearTimeout(timer); controller?.abort(); };
  }, []);
  // Catalog discovery is read-only; it never requests a password or changes monitoring data.
  useEffect(() => {
    if (!connected || !status || targets.length || pendingRef.current) return;
    let active = true;
    controlRequest('catalog', { body: {} }).then(result => {
      if (active) setPending({ id: result.id, at: Date.now(), title: 'Histogram list refresh', path: 'catalog' });
    }).catch(failure => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [connected, status, targets.length]);
  const busy = Boolean(pending) || !connected;
  const selection = targets.filter(target => selected.includes(target.id));
  const compatible = compatibleSelection(selection);
  const fieldOrder = ['bins', 'minimum', 'maximum', 'calibration-events', 'lower-sigma', 'upper-sigma'];
  const fields = compatible ? Object.keys(selection[0].configuration).sort((a, b) => (fieldOrder.includes(a) ? fieldOrder.indexOf(a) : 100) - (fieldOrder.includes(b) ? fieldOrder.indexOf(b) : 100)) : [];
  const value = key => draft[key] ?? commonValue(selection, key);
  const boundsMode = value('bounds-mode');
  const edit = (key, next) => setDraft(previous => {
    const changed = { ...previous };
    if (next === '') delete changed[key]; else changed[key] = key === 'bounds-mode' ? next : Number(next);
    return changed;
  });
  const details = () => [...selection.slice(0, 20).map(plotTitle), ...(selection.length > 20 ? [`…and ${selection.length - 20} more plots`] : [])];
  const settingLabels = { ...labels, 'calibration-events': 'Sampled events per plot', 'lower-sigma': 'Below the mean (σ)', 'upper-sigma': 'Above the mean (σ)' };
  const queueChange = (path, body, title, effect, details) => { setError(''); setChange({ path, body, title, effect, details }); };
  const refresh = async () => {
    try { const result = await controlRequest('catalog', { body: {} }); setPending({ id: result.id, at: Date.now(), title: 'Histogram list refresh', path: 'catalog' }); }
    catch (failure) { setError(failure.message); }
  };
  return <div className="pipeline-controls">
    <header><div><h1>Pipeline controls</h1><p className="pipeline-scope-note">Changes here affect all viewers; zoom and pause remain local. Geometry, calibration, sample period and algorithm changes require a restart.</p></div>
      <span className={connected ? 'pipeline-online' : 'pipeline-offline'}>{connected ? 'Connected' : 'Disconnected'}</span></header>
    <div className="pipeline-status">
      <div><small>Run</small><strong>{status?.['run-number'] ?? '—'} · {status?.['run-state'] || 'waiting'}</strong></div>
      <div><small>Processed events</small><strong>{status?.['processed-events'] ?? '—'}</strong></div>
      <div><small>Queued events</small><strong>{status?.['receiver-queue-depth'] ?? '—'}</strong></div>
      <div><small>Dropped events</small><strong>{status?.['receiver-dropped-events'] ?? '—'}</strong></div>
    </div>
    {error && <p className="pipeline-error" role="alert">{error}</p>}
    <p role="status">{pending ? `${pending.title} queued; waiting for pipeline acknowledgement…` : message}</p>
    <section className="pipeline-plots"><header><div><h2>Plots</h2><p>Select plots or whole groups, then reset or edit the selection.</p></div>
      <div className="pipeline-actions"><button disabled={busy} onClick={refresh}>Refresh plots</button>
        <button className="pipeline-danger" disabled={busy} onClick={() => queueChange('reset', {}, 'Reset all monitoring', 'All histogram counts and ATAR history will be cleared. This cannot be undone.', ['All monitoring plots'])}>Reset all monitoring</button></div></header>
      <div className="pipeline-plot-workspace">
        <PlotGroupSelector targets={targets} selected={selected} onChange={ids => { setSelected(ids); setDraft({}); }} />
        <div className="pipeline-selection-editor"><header><h3>{selection.length ? `${selection.length} plot${selection.length === 1 ? '' : 's'} selected` : 'Selection'}</h3>
          <button disabled={busy || !selection.length} onClick={() => queueChange('reset', { targets: selection.map(target => target.id) }, 'Reset selected plots', 'Only the selected plots will be cleared. Other plots keep their data.', details())}>Reset selected</button></header>
          {!selection.length && <p>Choose plots or groups on the left.</p>}
          {selection.length > 0 && !compatible && <p className="pipeline-selection-note">These plots have different settings. You can reset them together, or select a single plot type to edit shared settings.</p>}
          {compatible && <form onSubmit={event => {
            event.preventDefault();
            const configuration = Object.fromEntries(Object.entries(draft).filter(([key]) => boundsMode === 'dynamic' ? !['minimum', 'maximum'].includes(key) : !['calibration-events', 'lower-sigma', 'upper-sigma'].includes(key)));
            if (!Object.keys(configuration).length) return;
            queueChange('plot', { targets: selection.map(target => target.id), configuration }, `Settings for ${selection.length} plot${selection.length === 1 ? '' : 's'}`, 'Applying these settings clears the selected plots. Previous samples cannot be recovered; other plots keep their data.',
              [...Object.entries(configuration).map(([key, next]) => `${settingLabels[key] || key}: ${commonValue(selection, key) ?? 'Mixed'} → ${next}`), ...details()]);
          }}>
            <p>Only edited fields are applied. “Mixed” means the selected plots currently differ.</p>
            {fields.includes('bounds-mode') && <label>Bounds<select value={boundsMode ?? ''} onChange={event => edit('bounds-mode', event.target.value)}>
              <option value="" disabled>Mixed — choose a mode</option><option value="fixed">Fixed limits</option>
              {fields.includes('lower-sigma') && <option value="dynamic">Dynamic — estimate from samples</option>}</select></label>}
            {boundsMode === 'dynamic' && <p className="pipeline-dynamic-note">Estimate the mean and σ from a fresh sample, then use mean − lower σ to mean + upper σ. Bounds stay in place until you apply another calibration.</p>}
            <div className="pipeline-fields">{fields.filter(key => key !== 'bounds-mode' &&
              (boundsMode === 'dynamic' ? !['minimum', 'maximum'].includes(key) : !['calibration-events', 'lower-sigma', 'upper-sigma'].includes(key))).map(key => <label key={key}>{settingLabels[key] || key}
              <input type="number" step={key.includes('bins') || ['rolling-events', 'maximum-hits', 'calibration-events'].includes(key) ? '1' : 'any'} placeholder="Mixed" value={value(key) ?? ''}
                min={['lower-sigma', 'upper-sigma'].includes(key) ? 0 : undefined} onChange={event => edit(key, event.target.value)} /></label>)}</div>
            <button type="submit" className="pipeline-primary" disabled={busy || !Object.keys(draft).length}>Apply plot settings</button>
          </form>}
        </div>
      </div>
    </section>
    <section className="pipeline-publication"><h2>Publication</h2><p>Every sampled event is processed. Choose when updated results are sent to viewers.</p>
      <form onChange={() => { settingsDirty.current = true; }} onSubmit={event => {
        event.preventDefault(); const body = { 'every-ms': mode === 'events' ? 0 : Number(interval), 'every-events': mode === 'time' ? 0 : Number(events), 'reset-on-run': automatic };
        queueChange('settings', body, 'Publication settings', 'The publication rate changes for all viewers. Existing plot data is retained.',
          [mode === 'time' ? `Publish every ${body['every-ms']} ms` : mode === 'events' ? `Publish every ${body['every-events']} sampled events` : `Publish every ${body['every-ms']} ms or ${body['every-events']} sampled events, whichever comes first`, `Automatic completed-run reset: ${automatic ? 'on' : 'off'}`]);
      }}>
        <div className="pipeline-fields"><label>Publish by<select value={mode} onChange={event => setMode(event.target.value)}><option value="time">Time interval</option><option value="events">Sampled event count</option><option value="either">Whichever comes first</option></select></label>
        {mode !== 'events' && <label>Publication interval (ms)<input type="number" min="1" max="3600000" required value={interval} onChange={event => setInterval(event.target.value)} /></label>}
        {mode !== 'time' && <label>Sampled events per publication<input type="number" min="1" max="1000000000" required value={events} onChange={event => setEvents(event.target.value)} /></label>}</div>
        <label className="pipeline-check"><input type="checkbox" checked={automatic} onChange={event => setAutomatic(event.target.checked)} />Reset accumulators after a completed run; keep its final snapshot visible.</label>
        <button className="pipeline-primary" disabled={busy} type="submit">Apply publication settings</button>
      </form>
    </section>
    {change && <Confirmation change={change} onCancel={() => setChange(null)} onApply={async password => {
      const result = await controlRequest(change.path, { body: change.body, password });
      if (!alive.current) return;
      setPending({ id: result.id, at: Date.now(), title: change.title, path: change.path }); setMessage(''); setChange(null);
    }} />}
  </div>;
}
