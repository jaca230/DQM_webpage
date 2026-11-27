import React, { useEffect, useState } from 'react';

export function normalizeDisplaySettings(settings = {}) {
  settings = settings && typeof settings === 'object' ? settings : {};
  const interval = Number(settings.updateIntervalMs);
  return {
    updateIntervalMs: Number.isFinite(interval) && interval >= 250 && interval <= 60000 ? interval : 1000,
    paused: settings.paused === true,
  };
}

export default function TabDisplayControls({ settings, onChange }) {
  const [intervalInput, setIntervalInput] = useState(String(settings.updateIntervalMs));
  useEffect(() => setIntervalInput(String(settings.updateIntervalMs)), [settings.updateIntervalMs]);
  const applyInterval = input => {
    if (input.reportValidity()) onChange({ updateIntervalMs: Number(input.value) });
  };
  return <div className="tab-display-controls" role="group" aria-label="Tab display controls">
    <label>Update interval (ms) <input type="number" aria-label="Display update interval"
      min="250" max="60000" step="1" required value={intervalInput}
      onChange={event => setIntervalInput(event.target.value)}
      onBlur={event => applyInterval(event.currentTarget)}
      onKeyDown={event => {
        if (event.key === 'Enter') { event.preventDefault(); applyInterval(event.currentTarget); }
      }} />
    </label>
    <button className="button button-secondary" type="button" aria-pressed={settings.paused}
      onClick={() => onChange({ paused: !settings.paused })}>{settings.paused ? 'Resume updates' : 'Pause updates'}</button>
  </div>;
}
