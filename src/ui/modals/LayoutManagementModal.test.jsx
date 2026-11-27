import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import LayoutManagementModal from './LayoutManagementModal';

test('tab group dropdown selects existing groups and creates new groups', () => {
  const manage = jest.fn();
  render(<LayoutManagementModal visible tabs={[{id:'a',name:'Main',group:'Overview'},{id:'b',name:'Channels',group:'Detector'}]} activeTabId="a" onManage={manage} />);
  const input = screen.getByLabelText('Group for Main');
  fireEvent.keyDown(input,{key:'ArrowDown'});
  fireEvent.click(screen.getByRole('option', {name:'Detector'}));
  expect(manage).toHaveBeenLastCalledWith('setTabGroup',{tabId:'a',group:'Detector'});
  fireEvent.change(input,{target:{value:'My detector'}});
  fireEvent.keyDown(input,{key:'ArrowDown'});
  fireEvent.click(screen.getByText('Create group "My detector"'));
  expect(manage).toHaveBeenLastCalledWith('setTabGroup',{tabId:'a',group:'My detector'});
});
