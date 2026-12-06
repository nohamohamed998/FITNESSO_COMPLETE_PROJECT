import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import zlib from 'node:zlib';
import express from 'express';
import { compressJson } from '../middleware/compress.js';

function get(server, headers) {
  return new Promise((resolve, reject) => {
    http.get({ port: server.address().port, path: '/', headers }, res => {
      const chunks = []; res.on('data', c => chunks.push(c)); res.on('end', () => resolve({ res, body: Buffer.concat(chunks) }));
    }).on('error', reject);
  });
}
async function withServer(payload, fn) {
  const app = express(); app.use(compressJson(100)); app.get('/', (req, res) => res.json(payload));
  const server = app.listen(0); try { await fn(server); } finally { server.close(); }
}

test('large JSON is gzipped and decodes to the same data', async () => {
  const payload = { items: Array.from({ length: 50 }, (_, i) => ({ name: `Meal ${i}`, calories: i })) };
  await withServer(payload, async server => {
    const { res, body } = await get(server, { 'Accept-Encoding': 'gzip' });
    assert.equal(res.headers['content-encoding'], 'gzip');
    assert.deepEqual(JSON.parse(zlib.gunzipSync(body).toString()), payload);
    assert.ok(body.length < JSON.stringify(payload).length);
  });
});

test('clients without gzip and tiny bodies get plain JSON', async () => {
  await withServer({ items: Array.from({ length: 50 }, (_, i) => ({ name: `Meal ${i}` })) }, async server => {
    const { res, body } = await get(server, { 'Accept-Encoding': 'identity' });
    assert.equal(res.headers['content-encoding'], undefined);
    assert.equal(JSON.parse(body.toString()).items.length, 50);
  });
  await withServer({ a: 1 }, async server => {
    const { res, body } = await get(server, { 'Accept-Encoding': 'gzip' });
    assert.equal(res.headers['content-encoding'], undefined);
    assert.deepEqual(JSON.parse(body.toString()), { a: 1 });
  });
});
