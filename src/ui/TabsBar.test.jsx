import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import TabsBar from './TabsBar';
test('plus offers registered types and creates the selected specialized tab', () => {
  const add = jest.fn();
  render(<TabsBar tabs={[{ id: 'a', name: 'Main' }]} activeTabId="a" onAddTab={add}
    tabTypes={[{ id: 'figures', label: 'Figures' }, { id: 'custom', label: 'Custom analysis' }]} />);
  fireEvent.click(screen.getByLabelText('Add new tab'));
  fireEvent.click(screen.getByText('Custom analysis'));
  expect(add).toHaveBeenCalledWith('custom');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByLabelText('Delete tab Main').className).toContain('icon-button');
});
test('plus adds a plain tab directly when no specialized types are registered', () => {
  const add = jest.fn();
  render(<TabsBar tabs={[]} onAddTab={add} />);
  fireEvent.click(screen.getByLabelText('Add new tab'));
  expect(add).toHaveBeenCalledWith();
});
test('a single registered specialized type is added directly without a picker', () => {
  const add = jest.fn();
  render(<TabsBar tabs={[]} onAddTab={add} tabTypes={[{id:'only-custom',label:'Only custom'}]} />);
  fireEvent.click(screen.getByLabelText('Add new tab'));
  expect(add).toHaveBeenCalledWith('only-custom');
  expect(screen.queryByRole('dialog')).toBeNull();
});
