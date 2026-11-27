import React, { useEffect, useState } from 'react';
import { resolveGatewayUrl } from '../config/runtimeConfig';
import './ChannelBrowser.css';
import { normalizeDisplaySettings } from '../tabs/TabDisplayControls';

let nextRequestAt = 0;
async function fetchChannel(url, signal) {
  // Leave headroom beneath the gateway's default 20 requests/s client limit.
  const at = Math.max(Date.now(), nextRequestAt); nextRequestAt = at + 75;
  await new Promise((resolve, reject) => {
    const abort = () => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve(); }, at - Date.now());
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) abort();
  });
  return fetch(url, { signal });
}
export function channelPage(detector, crate, board, page) {
  return Array.from({ length: 16 }, (_, index) => {
    const channel = page * 16 + index;
    return { detector, module: detector === 'sampic' ? crate * 4 + board : board,
      submodule: detector === 'sampic' ? Math.floor(channel / 16) : 0, channel };
  });
}
export function channelUrl(selection, mode) {
  if (mode === 'integrals') {
    const { detector, module, submodule, channel } = selection;
    const name = `PulseIntegrals/${detector}/module-${module}/submodule-${submodule}/channel-${channel}/pulse_integral`;
    return resolveGatewayUrl(`/api/v1/histograms?${new URLSearchParams({ name, 'max-bins': 128 })}`);
  }
  return resolveGatewayUrl(`/api/v1/waveforms?${new URLSearchParams(selection)}`);
}
function Trace({ payload, mode }) {
  const waveform = payload?.waveforms?.[0];
  const values = mode === 'integrals' ? payload?.counts : waveform?.samples;
  if (!values?.length) return <p className="channel-empty">No data received</p>;
  const low = Math.min(...values), high = Math.max(...values);
  const points = values.map((y, i) => `${10 + i * 280 / Math.max(1, values.length - 1)},${90 - (y - low) * 75 / (high - low || 1)}`).join(' ');
  const timestamp = payload['generated-at-unix-ns'] || waveform?.['generated-at-unix-ns'];
  const age = timestamp ? Math.max(0, (Date.now() - timestamp / 1e6) / 1000) : null;
  return <>
    <svg viewBox="0 0 300 110" role="img" aria-label={mode === 'integrals' ? 'Pulse integral histogram' : 'Sampled waveform'}>
      <path d="M10 10 V90 H290" fill="none" stroke="#cbd5e1" />
      <polyline points={points} fill="none" stroke="#2563eb" strokeWidth="1.5" />
      <text x="12" y="105" fontSize="9">{mode === 'integrals' ? payload.edges?.[0]?.toPrecision(4) : '0 ns'}</text>
      <text x="288" y="105" textAnchor="end" fontSize="9">{mode === 'integrals' ? payload.edges?.at(-1)?.toPrecision(4) : `${((values.length - 1) * (waveform['sample-period-ns'] || 1)).toFixed(1)} ns`}</text>
    </svg>
    <small>{low.toPrecision(3)} – {high.toPrecision(3)} {mode === 'integrals' ? 'counts' : payload.detector === 'sampic' ? 'V' : 'ADC'}{age !== null && ` · ${age.toFixed(1)} s old`}</small>
  </>;
}
export default function ChannelBrowser({ detector, displaySettings: requestedSettings }) {
  const { updateIntervalMs, paused } = normalizeDisplaySettings(requestedSettings);
  const [crate, setCrate] = useState(0), [board, setBoard] = useState(0);
  const [page, setPage] = useState(0), [mode, setMode] = useState('waveforms');
  const [data, setData] = useState({}), [error, setError] = useState('');
  const channels = channelPage(detector, crate, board, page);
  useEffect(() => { setData({}); setError(''); }, [detector, crate, board, page, mode]);
  useEffect(() => {
    if (paused) return;
    let active = true, timer, controller;
    const poll = async () => {
      if (document.hidden) { timer = setTimeout(poll, updateIntervalMs); return; }
      controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const results = {}; let next = 0;
      const selections = channelPage(detector, crate, board, page);
      try {
        // Four workers and completion-based scheduling bound outstanding work.
        if (mode === 'waveforms') {
          const { channel, ...scope } = selections[0];
          const url = resolveGatewayUrl(`/api/v1/waveforms?${new URLSearchParams(scope)}`);
          const response = await fetchChannel(url, controller.signal);
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const payload = await response.json();
          for (const selection of selections) results[selection.channel] = { ...payload,
            waveforms: (payload.waveforms || []).filter(w => w.channel === selection.channel) };
        } else await Promise.all(Array.from({ length: 4 }, async () => {
          while (active && next < selections.length) {
            const selection = selections[next++];
            const response = await fetchChannel(channelUrl(selection, mode), controller.signal);
            if (!response.ok && response.status !== 404) throw new Error(`HTTP ${response.status}`);
            results[selection.channel] = response.ok ? await response.json() : null;
          }
        }));
        if (active) { setData(results); setError(''); }
      } catch (e) {
        controller.abort();
        if (active && !document.hidden) setError(e.name === 'AbortError' ? 'Update timed out; retrying' : e.message);
      } finally {
        clearTimeout(timeout);
        if (active) timer = setTimeout(poll, updateIntervalMs);
      }
    };
    const visibility = () => { if (document.hidden) controller?.abort(); };
    document.addEventListener('visibilitychange', visibility);
    poll();
    return () => { active = false; clearTimeout(timer); controller?.abort(); document.removeEventListener('visibilitychange', visibility); };
  }, [detector, crate, board, page, mode, updateIntervalMs, paused]);
  const selectNumber = (label, value, count, change) => <label>{label} <select aria-label={label} value={value} onChange={e => { change(Number(e.target.value)); setPage(0); }}>{Array.from({ length: count }, (_, i) => <option key={i} value={i}>{i}</option>)}</select></label>;
  return <section className="channel-browser" aria-label={`${detector.toUpperCase()} channels`}>
    <header><h2>{detector.toUpperCase()} channels</h2>
      <div className="channel-controls">
        {detector === 'sampic' && selectNumber('Crate', crate, 2, setCrate)}
        {selectNumber(detector === 'sampic' ? 'FEB' : 'Board', board, detector === 'sampic' ? 4 : 2, setBoard)}
        <label>Plot <select aria-label="Channel plot" value={mode} onChange={e => setMode(e.target.value)}><option value="waveforms">Waveforms</option><option value="integrals">Pulse integrals</option></select></label>
        <div role="tablist" aria-label="Channel pages">{Array.from({ length: detector === 'sampic' ? 4 : 2 }, (_, i) => <button role="tab" aria-selected={page === i} key={i} onClick={() => setPage(i)}>Ch {i * 16}–{i * 16 + 15}</button>)}</div>
      </div>{error && <p role="status">{error}</p>}
    </header>
    <div className="channel-grid">{channels.map(selection => <article key={selection.channel}>
      <h3>Ch {selection.channel}{detector === 'sampic' && ` · chip ${selection.submodule}`}</h3>
      <Trace payload={data[selection.channel]} mode={mode} />
    </article>)}</div>
  </section>;
}
