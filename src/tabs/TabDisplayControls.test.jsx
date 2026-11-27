import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { TabContent, TabTypeRegistry } from './tabTypes';
import Controls, { normalizeDisplaySettings } from './TabDisplayControls';
import TabManager from '../managers/TabManager';

test('specialized tabs share display controls, persist settings, and restore them on remount', () => {
  const registry = new TabTypeRegistry().register({id:'custom',label:'Custom',displayControls:true,
    Component: ({displaySettings}) => <p>{JSON.stringify(displaySettings)}</p>});
  const manager = new TabManager([{id:'a',type:'custom',name:'Custom'}]);
  const onChange = (id, settings) => manager.updateTab(id, {displaySettings:settings});
  const view = render(<TabContent registry={registry} tab={manager.getActiveTab()} onTabDisplaySettingsChange={onChange} />);
  fireEvent.change(screen.getByLabelText('Display update interval'), {target:{value:'1750'}});
  fireEvent.blur(screen.getByLabelText('Display update interval'));
  view.rerender(<TabContent registry={registry} tab={manager.getActiveTab()} onTabDisplaySettingsChange={onChange} />);
  fireEvent.click(screen.getByText('Pause updates'));
  view.unmount();
  const restored = new TabManager();
  restored.loadFromJSON(manager.toJSON());
  render(<TabContent registry={registry} tab={restored.getActiveTab()} onTabDisplaySettingsChange={onChange} />);
  expect(screen.getByLabelText('Display update interval').value).toBe('1750');
  expect(screen.getByText('Resume updates')).toBeTruthy();
  expect(screen.getByText(/"paused":true/)).toBeTruthy();
});

test('invalid imported display settings use bounded defaults', () => {
  expect(normalizeDisplaySettings(null)).toEqual({updateIntervalMs:1000,paused:false});
  expect(normalizeDisplaySettings({updateIntervalMs:-1,maxSamples:Infinity,paused:'false'}))
    .toEqual({updateIntervalMs:1000,paused:false});
});

test('interval edits apply on Enter and reject empty or out-of-range values', () => {
  const onChange = jest.fn();
  render(<Controls settings={{updateIntervalMs:1000,paused:false}} onChange={onChange} />);
  const input = screen.getByLabelText('Display update interval');
  fireEvent.change(input,{target:{value:'1375'}});
  expect(onChange).not.toHaveBeenCalled();
  fireEvent.keyDown(input,{key:'Enter'});
  expect(onChange).toHaveBeenCalledWith({updateIntervalMs:1375});
  onChange.mockClear();
  for (const value of ['', '0', '60001']) {
    fireEvent.change(input,{target:{value}});
    fireEvent.blur(input);
  }
  expect(onChange).not.toHaveBeenCalled();
});
