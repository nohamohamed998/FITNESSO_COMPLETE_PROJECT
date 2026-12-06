import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCategoryInput, slugify } from '../services/categories.js';
import { errorHandler } from '../middleware/errors.js';
import { asyncRoute } from '../middleware/asyncRoute.js';

const fakeRes = () => ({ headersSent: false, code: null, body: null, status(c) { if (!Number.isInteger(c) || c < 100 || c > 599) throw new RangeError('Invalid status code'); this.code = c; return this; }, json(b) { this.body = b; return this; } });

test('valid category names are trimmed and slugged (Arabic too)', () => {
  assert.deepEqual(parseCategoryInput({ name: '  Healthy   Bowls ', description: ' tasty ' }), { name: 'Healthy Bowls', slug: 'healthy-bowls', description: 'tasty' });
  assert.equal(parseCategoryInput({ name: 'سلطات' }).slug, 'سلطات');
});

test('empty, one-letter, symbol-only, missing and wrong-type input fail with a normal 400', () => {
  for (const body of [{}, { name: '' }, { name: ' a ' }, { name: '!!!' }, { name: 'x'.repeat(61) }, null, undefined, 'text', { name: { $gt: '' } }, { name: ['a', 'b'] }]) {
    assert.throws(() => parseCategoryInput(body), error => error.status === 400, JSON.stringify(body));
  }
});

test('slugify never throws', () => {
  for (const v of ['', null, undefined, 5, {}, '###']) assert.doesNotThrow(() => slugify(v));
});

test('error handler returns a normal response even for strange error objects', () => {
  const originalLog = console.error; console.error = () => {};
  try {
    for (const err of [new Error('x'), { status: 'bad' }, { status: 99999 }, { statusCode: -5 }, { code: 11000 }, { name: 'ZodError' }, null, undefined, 'a string']) {
      const res = fakeRes();
      assert.doesNotThrow(() => errorHandler(err, { method: 'POST', originalUrl: '/api/admin/categories' }, res, () => {}), JSON.stringify(err));
      assert.ok(res.code >= 400 && res.code <= 599);
      assert.ok(res.body.message);
    }
  } finally { console.error = originalLog; }
});

test('a failure inside the error handler is logged and never becomes an unhandled rejection', async () => {
  const originalLog = console.error; console.error = () => {};
  const seen = [];
  const onRejection = reason => seen.push(reason);
  process.on('unhandledRejection', onRejection);
  try {
    const res = fakeRes();
    const route = asyncRoute(async () => { throw new Error('boom'); });
    route({}, res, () => { throw new Error('error handler exploded'); });
    await new Promise(resolve => setTimeout(resolve, 50));
    assert.equal(seen.length, 0);
    assert.equal(res.code, 500);
  } finally { process.off('unhandledRejection', onRejection); console.error = originalLog; }
});

test('error handler skips responding twice when headers were already sent', () => {
  const originalLog = console.error; console.error = () => {};
  try {
    const res = fakeRes(); res.headersSent = true;
    let forwarded = null;
    assert.doesNotThrow(() => errorHandler(new Error('late'), { method: 'GET', originalUrl: '/' }, res, e => { forwarded = e; }));
    assert.ok(forwarded);
  } finally { console.error = originalLog; }
});
