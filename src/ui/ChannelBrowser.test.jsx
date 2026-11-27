import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ChannelBrowser, { channelPage, channelUrl } from './ChannelBrowser';
test('all 512 SAMPIC and 64 HDSoC channels have distinct wire identities', () => {
  const sampic = [], hdsoc = [];
  for (let crate = 0; crate < 2; crate++) for (let feb = 0; feb < 4; feb++) for (let page = 0; page < 4; page++) sampic.push(...channelPage('sampic', crate, feb, page));
  for (let board = 0; board < 2; board++) for (let page = 0; page < 2; page++) hdsoc.push(...channelPage('hdsoc', 0, board, page));
  expect(new Set(sampic.map(x => JSON.stringify(x))).size).toBe(512);
  expect(new Set(hdsoc.map(x => JSON.stringify(x))).size).toBe(64);
  expect(sampic.at(-1)).toMatchObject({ module: 7, submodule: 3, channel: 63 });
  expect(new URL(channelUrl(sampic.at(-1), 'integrals')).searchParams.get('name')).toBe('PulseIntegrals/sampic/module-7/submodule-3/channel-63/pulse_integral');
});
test('only the selected board is fetched and 16 channels render', async () => {
  const previous = global.fetch;
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ waveforms: [] }) });
  const view = render(<ChannelBrowser detector="hdsoc" />);
  await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(1));
  expect(screen.getAllByText('No data received')).toHaveLength(16);
  fireEvent.click(screen.getByRole('tab', { name: 'Ch 16–31' }));
  await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(2));
  expect(new URL(global.fetch.mock.calls[1][0]).searchParams.get('module')).toBe('0');
  expect(screen.getByText('Ch 31')).toBeTruthy();
  view.unmount(); global.fetch = previous;
});
test('slow requests are bounded and cancelled when leaving a page', async () => {
  const previous = global.fetch;
  global.fetch = jest.fn(() => new Promise(() => {}));
  const view = render(<ChannelBrowser detector="sampic" />);
  await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(1));
  const signals = global.fetch.mock.calls.map(([, options]) => options.signal);
  view.unmount(); expect(signals.every(signal => signal.aborted)).toBe(true);
  global.fetch = previous;
});
test('tab controls pause requests, resume, and use the update interval', async () => {
  const previous = global.fetch;
  global.fetch = jest.fn().mockResolvedValue({ok:true,json:async () => ({waveforms:[{channel:0,samples:Array.from({length:1952}, (_, i) => i)}]})});
  const view = render(<ChannelBrowser detector="hdsoc" displaySettings={{paused:true}} />);
  expect(global.fetch).not.toHaveBeenCalled();
  view.rerender(<ChannelBrowser detector="hdsoc" displaySettings={{paused:false,updateIntervalMs:250}} />);
  await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(2), {timeout:2000});
  expect(new URL(global.fetch.mock.calls[0][0]).searchParams.has('max-samples')).toBe(false);
  expect(screen.getByRole('img', {name:'Sampled waveform'}).querySelector('polyline').getAttribute('points').split(' ')).toHaveLength(1952);
  view.rerender(<ChannelBrowser detector="hdsoc" displaySettings={{paused:true}} />);
  const calls = global.fetch.mock.calls.length;
  await new Promise(resolve => setTimeout(resolve,350));
  expect(global.fetch).toHaveBeenCalledTimes(calls);
  view.unmount(); global.fetch = previous;
});
