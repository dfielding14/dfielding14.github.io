import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import worker from './worker.mjs';

const auth = 'Basic ' + btoa('dbf:test-only');
const sample = { city: 'New York', regionCode: 'NY', country: 'US', asOrganization: 'Example College' };

async function visit(path, { method = 'GET', headers, cf = sample, store, hash } = {}) {
  const writes = [];
  const pending = [];
  const request = new Request('https://example.org' + path, { headers, method });
  request.cf = cf;
  const env = {
    ACTIVITY_AUTH_SHA256: hash ?? createHash('sha256').update(auth).digest('hex'),
    ACTIVITY: store ?? { put: async (...args) => writes.push(args) }
  };
  const response = await worker.fetch(request, env, { waitUntil: task => pending.push(task) });
  await Promise.all(pending);
  return { response, writes };
}

test('only the two CV documents redirect and only approved fields persist', async () => {
  for (const name of ['DBF_CV.pdf', 'DBF_CV_nopubs.pdf']) {
    const path = '/files/' + name;
    const { response, writes } = await visit(path + '?not=logged', {
      headers: { 'CF-Connecting-IP': '192.0.2.55', Cookie: 'user=test', Referer: 'https://example.com' }
    });
    assert.equal(response.status, 302);
    assert.equal(response.headers.get('location'), 'https://dfielding14.github.io' + path);
    assert.match(response.headers.get('cache-control'), /no-store/);
    assert.equal(writes.length, 1);
    const [[key, value, { expirationTtl, metadata }]] = writes;
    assert.equal(expirationTtl, 90 * 86400);
    assert.equal(value, '');
    assert.deepEqual(Object.keys(metadata).sort(), ['city', 'country', 'document', 'minute', 'network', 'region']);
    assert.equal(metadata.network, sample.asOrganization);
    assert.equal(metadata.region, 'NY');
    assert.equal(metadata.document, name);
    assert.notEqual(key, (await visit(path)).writes[0][0]);
  }
  for (const path of ['/', '/files/DBF_CV-Publist.pdf', '/files/other.pdf', '/activity.json']) {
    const { response, writes } = await visit(path);
    assert.equal(response.status, 404);
    assert.equal(writes.length, 0);
  }
});

test('skip opt-outs, non-GETs, prefetches, and obvious automated requests', async () => {
  for (const options of [{ method: 'HEAD' }, { method: 'POST' }, { headers: { DNT: '1' } },
    { headers: { 'Sec-GPC': '1' } }, { headers: { 'Sec-Purpose': 'prefetch' } },
    { headers: { 'User-Agent': 'ExampleBot/1' } }, { headers: { Range: 'bytes=1024-' } }]) {
    const { response, writes } = await visit('/files/DBF_CV.pdf', options);
    assert.equal(response.status, options.method === 'POST' ? 405 : 302);
    assert.equal(writes.length, 0);
  }
});

test('absent location or storage outage does not prevent PDF access', async () => {
  const { writes } = await visit('/files/DBF_CV.pdf', { cf: null });
  assert.equal(writes.length, 1);
  const store = { async put() { throw Error('offline'); } };
  assert.equal((await visit('/files/DBF_CV.pdf', { store })).response.status, 302);
});

test('reading the log requires authentication, escapes values and keeps pagination private', async () => {
  for (const options of [{}, { headers: { Authorization: 'Basic wrong' } },
    { headers: { Authorization: auth }, hash: '' }]) {
    assert.equal((await visit('/activity', options)).response.status, 401);
  }
  const headers = { Authorization: auth };
  const row = { document: 'DBF_CV.pdf', minute: 29000000, network: '<b>Org</b>' };
  const store = { async list({ cursor }) {
    return cursor ? { keys: [], list_complete: true } :
      { keys: [{ metadata: row }], list_complete: false, cursor: 'next+' };
  } };
  const { response } = await visit('/activity', { headers, store });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('cache-control'), /no-store/);
  const html = await response.text();
  assert.match(html, /&lt;b&gt;Org&lt;\/b&gt;/);
  assert.match(html, /cursor=next%2B/);
  assert.doesNotMatch(html, /<b>Org|test-only/);
  const last = await visit('/activity?cursor=next%2B', { headers, store });
  assert.doesNotMatch(await last.response.text(), /cursor=/);
});
