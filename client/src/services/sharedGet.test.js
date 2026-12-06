import test from 'node:test';
import assert from 'node:assert/strict';

// api.js needs browser globals only when a request is made; stub axios-free behaviour by replacing the module.
test('sharedGet reuses one request for the same url within the window', async () => {
  globalThis.localStorage = { getItem: () => null };
  const { default: api } = await import('./api.js');
  let calls = 0;
  api.get = async () => { calls += 1; return { data: { items: [] } }; };
  const { sharedGet, forgetShared } = await import('./sharedGet.js');
  forgetShared('/cart');
  await Promise.all([sharedGet('/cart'), sharedGet('/cart'), sharedGet('/cart')]);
  assert.equal(calls, 1);
  forgetShared('/cart');
  await sharedGet('/cart');
  assert.equal(calls, 2);
});
