import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import PipelineControlTab, { controlRequest } from './PipelineControlTab';

const configuration = { bins: 120, minimum: 0, maximum: 1, 'bounds-mode': 'dynamic', 'calibration-events': 100, 'lower-sigma': 4, 'upper-sigma': 4 };
const targets = [
  { id: 'histogram:hdsoc0', name: 'PulseIntegrals/hdsoc/module-0/channel-0/pulse_integral', label: 'HDSoC channel 0', kind: 'histogram', 'configuration-type': 'histogram-1d', configuration },
  { id: 'histogram:hdsoc1', name: 'PulseIntegrals/hdsoc/module-0/channel-1/pulse_integral', label: 'HDSoC channel 1', kind: 'histogram', 'configuration-type': 'histogram-1d', configuration: { ...configuration, bins: 256, maximum: 2 } },
  { id: 'histogram:sampic', name: 'PulseIntegrals/sampic/global/pulse_integral', label: 'SAMPIC global', kind: 'histogram', 'configuration-type': 'histogram-1d', configuration },
  { id: 'atar:noise', name: 'noise', label: 'SAMPIC ATAR noise RMS', kind: 'atar', 'configuration-type': 'atar-history', configuration: { 'long-window-seconds': 120, 'recent-window-seconds': 30, 'history-bin-seconds': .1 } },
];
let mutations;
beforeEach(() => {
  mutations = [];
  global.fetch = jest.fn(async (url, options) => {
    const path = new URL(url).pathname;
    if (options.method === 'GET') return { ok: true, json: async () => path.endsWith('/targets') ? { targets } : {
      settings: { 'every-ms': 1000, 'every-events': 0, 'reset-on-run': true }, 'run-state': 'running', 'processed-events': 25,
    } };
    mutations.push({ path, options }); return { ok: true, json: async () => ({ id: 7 }) };
  });
});
afterEach(() => { delete global.fetch; });
const search = value => fireEvent.change(screen.getByLabelText('Find plots or groups'), { target: { value } });
async function confirm() {
  const dialog = screen.getByRole('dialog');
  fireEvent.change(within(dialog).getByLabelText('Control password'), { target: { value: 'pioneer' } });
  fireEvent.click(within(dialog).getByText('Confirm and apply'));
  await waitFor(() => expect(mutations).toHaveLength(1));
}

test('one grouped selector and sampled-event wording replace the split controls', async () => {
  render(<PipelineControlTab />); await screen.findByText('Connected');
  expect(screen.getByText(/Every sampled event is processed/)).toBeTruthy();
  expect(screen.queryByLabelText('Plot to configure')).toBeNull();
  expect(screen.queryByText('Reload live settings')).toBeNull();
  search('noise');
  expect(screen.getByLabelText('Select SAMPIC ATAR Noise RMS')).toBeTruthy();
  expect(mutations).toHaveLength(0);
});

test('cancelling publication confirmation sends no mutation', async () => {
  render(<PipelineControlTab />); await screen.findByText('Connected');
  fireEvent.click(screen.getByText('Apply publication settings'));
  const dialog=screen.getByRole('dialog');
  expect(within(dialog).getByText(/affects all other clients/)).toBeTruthy();
  expect(within(dialog).getByText('Confirm and apply').disabled).toBe(true);
  fireEvent.click(within(dialog).getByText('Cancel'));
  expect(mutations).toHaveLength(0);
});

test('a detector group edits all selected plots, showing mixed values and sending only changed fields', async () => {
  render(<PipelineControlTab />); await screen.findByText('Connected');
  search('PulseIntegrals/hdsoc');
  fireEvent.click(screen.getByLabelText('Select HDSoC'));
  expect(screen.getByText('2 plots selected')).toBeTruthy();
  expect(screen.getByLabelText('Bins').value).toBe('');
  fireEvent.change(screen.getByLabelText('Bins'), { target: { value: '64' } });
  fireEvent.click(screen.getByText('Apply plot settings'));
  expect(within(screen.getByRole('dialog')).getByText(/Previous samples cannot be recovered/)).toBeTruthy();
  await confirm();
  expect(JSON.parse(mutations[0].options.body)).toEqual({ targets: ['histogram:hdsoc0', 'histogram:hdsoc1'], configuration: { bins: 64 } });
  expect(mutations[0].options.headers['X-DQM-Password']).toBe('pioneer');
  expect(mutations[0].options.headers['X-DQM-Confirmed']).toBe('true');
});

test('dynamic bounds expose asymmetric sigma widths for the same group', async () => {
  render(<PipelineControlTab />); await screen.findByText('Connected');
  search('PulseIntegrals/hdsoc');fireEvent.click(screen.getByLabelText('Select HDSoC'));
  expect(screen.queryByLabelText('Minimum')).toBeNull();
  fireEvent.change(screen.getByLabelText('Below the mean (σ)'), { target: { value: '2' } });
  fireEvent.change(screen.getByLabelText('Above the mean (σ)'), { target: { value: '1' } });
  fireEvent.click(screen.getByText('Apply plot settings'));await confirm();
  expect(JSON.parse(mutations[0].options.body).configuration).toEqual({ 'lower-sigma': 2, 'upper-sigma': 1 });
});

test('mixed plot types can reset together but cannot share settings', async () => {
  render(<PipelineControlTab />); await screen.findByText('Connected');
  fireEvent.click(screen.getByText('Select shown'));
  expect(screen.getByText(/These plots have different settings/)).toBeTruthy();
  expect(screen.queryByText('Apply plot settings')).toBeNull();
  fireEvent.click(screen.getByText('Reset selected'));await confirm();
  expect(JSON.parse(mutations[0].options.body)).toEqual({ targets: targets.map(target => target.id) });
});

test('wrong password errors are not treated as applied changes', async () => {
  global.fetch=jest.fn(async()=>({ok:false,json:async()=>({error:'Incorrect control password'})}));
  await expect(controlRequest('reset',{body:{},password:'wrong'})).rejects.toThrow('Incorrect control password');
});

test('reset all remains a separate, confirmed action', async () => {
  render(<PipelineControlTab />); await screen.findByText('Connected');
  fireEvent.click(screen.getByText('Reset all monitoring'));await confirm();
  expect(JSON.parse(mutations[0].options.body)).toEqual({});
});
