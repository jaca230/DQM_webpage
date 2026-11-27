import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import Sidebar from './Sidebar';
test('searches existing tabs and can hide navigation while leaving Settings accessible', () => {
  const select = jest.fn();
  const props = { figureTypes: [], tabs: [{id:'a',name:'Overview'}, {id:'b',name:'Special analysis',group:'Analysis'}], activeTabId:'a', onSelectTab:select };
  const {rerender} = render(<Sidebar {...props} />);
  fireEvent.change(screen.getByLabelText('Select a tab'), {target:{value:'Special'}});
  fireEvent.keyDown(screen.getByLabelText('Select a tab'), {key:'ArrowDown'});
  fireEvent.click(screen.getByText('Special analysis'));
  expect(select).toHaveBeenCalledWith('b');
  rerender(<Sidebar {...props} showTabSearch={false} />);
  expect(screen.queryByLabelText('Select a tab')).toBeNull();
  expect(screen.getByText('Settings')).toBeTruthy();
});
test('registered figure groups are shown and selection still adds the correct figure', () => {
  class CustomFigure { static displayName = 'Custom monitor'; static group = 'My detector'; }
  const add = jest.fn();
  render(<Sidebar tabs={[]} figureTypes={[["CustomFigure",CustomFigure]]} onAddFigure={add} />);
  const input = screen.getByRole('combobox', {name:''});
  fireEvent.keyDown(input,{key:'ArrowDown'});
  expect(screen.getByText('My detector')).toBeTruthy();
  fireEvent.click(screen.getByText('Custom monitor'));
  fireEvent.click(screen.getByText('Add figure'));
  expect(add).toHaveBeenCalledWith('CustomFigure');
});
