import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import ApplicationSettingsModal from './ApplicationSettingsModal';

describe('ApplicationSettingsModal', () => {
  test('applies independent fetching', () => {
    const onApply = jest.fn();
    render(
      <ApplicationSettingsModal
        visible
        syncMode
        onApply={onApply}
        onClose={() => {}}
      />
    );

    fireEvent.click(screen.getByLabelText(/Independent/));
    fireEvent.click(screen.getByText('Apply'));

    expect(onApply).toHaveBeenCalledWith({ syncMode: false, showTabSearch: true });
  });
});

test('tab search defaults on and can be hidden', () => {
  const onApply = jest.fn();
  render(<ApplicationSettingsModal visible syncMode onApply={onApply} />);
  const toggle = screen.getByLabelText('Show tab search in Controls');
  expect(toggle.checked).toBe(true);
  fireEvent.click(toggle);
  fireEvent.click(screen.getByText('Apply'));
  expect(onApply).toHaveBeenCalledWith({syncMode:true,showTabSearch:false});
});
