import DataFetchManager from './DataFetchManager';
test('sync and async users share at most one outstanding HTTP request', async () => {
  const previous = global.fetch;
  let finish;
  global.fetch = jest.fn(() => new Promise(resolve => { finish = resolve; }));
  const manager = new DataFetchManager();
  const one = manager._performFetch('/slow');
  const two = manager._performFetch('/slow');
  expect(global.fetch).toHaveBeenCalledTimes(1);
  finish({ ok: true, json: async () => ({ value: 1 }) });
  expect(await one).toEqual(await two);
  manager.destroy(); global.fetch = previous;
});
test('destroy aborts pending requests', () => {
  const previous = global.fetch;
  global.fetch = jest.fn(() => new Promise(() => {}));
  const manager = new DataFetchManager();
  manager._performFetch('/slow');
  const signal = global.fetch.mock.calls[0][1].signal;
  manager.destroy(); expect(signal.aborted).toBe(true);
  global.fetch = previous;
});

test('synchronous fetch failures release the pending-request slot', async () => {
  const previous = global.fetch;
  global.fetch = jest.fn(() => { throw new Error('Bad URL'); });
  const manager = new DataFetchManager();
  expect((await manager._performFetch('/bad')).error).toBe('Bad URL');
  expect(manager.networkRequests.size).toBe(0);
  manager.destroy(); global.fetch = previous;
});
