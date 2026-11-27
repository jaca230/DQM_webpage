import React from 'react';
import { render, screen } from '@testing-library/react';
import PluginLoader from './PluginLoader';
import RegistryManager from '../managers/RegistryManager';
import Registry from '../registries/Registry';
import { createTabTypes, TabContent } from '../tabs/tabTypes';

function setup() {
  const manager = new RegistryManager();
  manager.add('figures', new Registry());
  manager.add('tabs', createTabTypes());
  return { manager, loader: new PluginLoader({ registryManager: manager, baseClasses: {} }) };
}
afterEach(() => { delete window.PluginRegister; jest.restoreAllMocks(); });

test('URL-loaded plugin registers a tab resource and the same registry renders its component', async () => {
  const { manager, loader } = setup();
  const previousFetch = global.fetch;
  global.fetch = jest.fn().mockResolvedValue({ok:true,text:async () => `
    window.PluginRegister = function({registries, React}) {
      registries.tabs.register({id:'plugin-analysis', label:'Plugin analysis', defaults:{group:'Plugin'},
        Component: function({tab}) { return React.createElement('p', null, tab.name); }});
    };
  `});
  try {
    const result = await loader.loadPlugin({id:'test',name:'Test',url:'/plugin.js',loadMethod:'eval'});
    expect(result.success).toBe(true);
    expect(result.newResources).toEqual({figures:[],tabs:['plugin-analysis']});
    expect(result.newNames).toEqual([]);
    const definition = manager.get('tabs').getAll().find(type => type.id === 'plugin-analysis');
    expect(definition.defaults.group).toBe('Plugin');
    render(<TabContent registry={manager.get('tabs')} tab={{id:'x',type:definition.id,name:'Live plugin tab'}} />);
    expect(screen.getByText('Live plugin tab')).toBeTruthy();
    expect(window.PluginRegister).toBeUndefined();
  } finally { global.fetch = previousFetch; }
});

test('legacy figure plugins and mixed resources retain their existing alias and results', async () => {
  const {manager,loader} = setup();
  const result = await loader._registerResources(({registry,registries,baseClasses,React:hostReact}) => {
    expect(registry).toBe(registries.figures);
    expect(hostReact).toBe(React);
    registry.register('OldFigure', function OldFigure() {});
    registries.tabs.register({id:'extra',label:'Extra',Component:()=>null});
  });
  expect(result).toEqual({newNames:['OldFigure'],newResources:{figures:['OldFigure'],tabs:['extra']}});
  expect(manager.get('figures').has('OldFigure')).toBe(true);
});

test('registries belong to each application instance', () => {
  const first = setup(), second = setup();
  first.manager.get('tabs').register({id:'extra',label:'Extra',Component:()=>null});
  expect(second.manager.get('tabs').getNames()).not.toContain('extra');
});
