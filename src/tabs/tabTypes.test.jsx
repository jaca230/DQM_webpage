import React from 'react';
import { render, screen } from '@testing-library/react';
import { TabTypeRegistry, TabContent, tabTypes } from './tabTypes';
test('registered components receive tab data and dashboard services', () => {
  const registry = new TabTypeRegistry().register({ id: 'extra', label: 'Extra', Component: ({tab, service}) => <p>{tab.name}: {service}</p> });
  render(<TabContent registry={registry} tab={{id:'x',type:'extra',name:'Analysis'}} service="ready" />);
  expect(screen.getByText('Analysis: ready')).toBeTruthy();
  expect(() => registry.register({id:'extra',label:'Duplicate',Component:()=>null})).toThrow();
});
test('legacy channel tabs resolve and unknown types remain explicit', () => {
  expect(tabTypes.resolve({kind:'channels',detector:'sampic'}).id).toBe('channels-sampic');
  render(<TabContent tab={{id:'x',type:'missing'}} />);
  expect(screen.getByRole('alert').textContent).toContain('missing');
});
