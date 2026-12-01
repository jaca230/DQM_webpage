import React, { useState } from 'react';
import TabDisplayControls, { normalizeDisplaySettings } from './TabDisplayControls';
import FigureGrid from '../ui/FigureGrid';
import ChannelBrowser from '../ui/ChannelBrowser';
import PipelineControlTab from './PipelineControlTab';

// Register additional views here without adding detector/type branches to Dashboard.
// Components receive { tab, ...dashboardContext }; defaults must be JSON serializable.
export class TabTypeRegistry {
  constructor() { this.types = new Map(); }
  register({ id, label, Component, defaults = {}, displayControls = false }) {
    if (!id || !label || !Component || this.types.has(id)) {
      throw new Error(`Invalid or duplicate tab type: ${id}`);
    }
    this.types.set(id, { id, label, Component, defaults, displayControls });
    return this;
  }
  getNames() { return [...this.types.keys()]; }
  getAll() { return [...this.types.values()]; }
  resolve(tab) {
    // Compatibility with channel tabs saved before the registry existed.
    const type = tab?.type || (tab?.kind === 'channels' ? `channels-${tab.detector}` : 'figures');
    return this.types.get(type);
  }
}

export function createTabTypes() { return new TabTypeRegistry()
  .register({ id: 'figures', label: 'Figures', Component: ({ tab, ...context }) =>
    <FigureGrid {...context} figures={tab?.figures || []} layout={tab?.layout || []} /> })
  .register({ id: 'pipeline-control', label: 'Pipeline controls', Component: PipelineControlTab, defaults: { group: 'Operations' } })
  .register({ id: 'channels-sampic', label: 'SAMPIC channels', displayControls: true, defaults: { group: 'Channels' },
    Component: (props) => <ChannelBrowser {...props} detector="sampic" /> })
  .register({ id: 'channels-hdsoc', label: 'HDSoC channels', displayControls: true, defaults: { group: 'Channels' },
    Component: (props) => <ChannelBrowser {...props} detector="hdsoc" /> });
}

export const tabTypes = createTabTypes();

function SpecializedTab({ definition, tab, onTabDisplaySettingsChange, ...context }) {
  const [localSettings, setLocalSettings] = useState(tab.displaySettings || {});
  const displaySettings = normalizeDisplaySettings(onTabDisplaySettingsChange ? tab.displaySettings : localSettings);
  const updateDisplaySettings = updates => {
    const next = normalizeDisplaySettings({ ...displaySettings, ...updates });
    if (onTabDisplaySettingsChange) onTabDisplaySettingsChange(tab.id, next);
    else setLocalSettings(next);
  };
  const Component = definition.Component;
  return <section style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, minHeight: 0 }}>
    <TabDisplayControls settings={displaySettings} onChange={updateDisplaySettings} />
    <Component tab={tab} {...context} displaySettings={displaySettings} onDisplaySettingsChange={updateDisplaySettings} />
  </section>;
}

export function TabContent({ registry = tabTypes, tab, ...context }) {
  if (!tab) return null;
  const definition = registry.resolve(tab);
  if (!definition) return <div role="alert">Unavailable tab type: {tab.type || tab.kind}</div>;
  if (definition.displayControls) return <SpecializedTab key={tab.id} definition={definition} tab={tab} {...context} />;
  const Component = definition.Component;
  return <Component key={tab.id} tab={tab} {...context} />;
}
