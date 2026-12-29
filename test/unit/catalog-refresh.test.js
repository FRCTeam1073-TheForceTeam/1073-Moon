// Catalog indexes: an hour-old copy keeps answering searches while the new one downloads.
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { catalogIndex, getSupplier, clearCache, search } from '../../server/suppliers.js';

const HOUR = 60 * 60 * 1000;
const product = (id, title) => ({ id, title, handle: `p${id}`, product_type: '', vendor: '', tags: [], images: [], variants: [{ id: id * 10, title: 'Default Title', sku: `S${id}`, price: '1.00', available: true }] });

describe('refreshing a store catalog', () => {
  const s = getSupplier('ttb');
  let realFetch;
  let clock;
  let respond;
  const now = () => clock;
  beforeEach(() => {
    realFetch = globalThis.fetch;
    clock = 1_000_000;
    globalThis.fetch = async () => respond();
  });
  afterEach(() => { globalThis.fetch = realFetch; clearCache(); });
  const ok = (products) => () => new Response(JSON.stringify({ products }), { status: 200 });
  const titles = (items) => items.map((i) => i.title);

  it('answers from the old copy at once after an hour, then uses the new one when it arrives', async () => {
    respond = ok([product(1, 'Old bearing')]);
    assert.deepEqual(titles(await catalogIndex(s, now)), ['Old bearing']);
    clock += HOUR + 1;
    let release;
    const gate = new Promise((r) => { release = r; });
    respond = async () => { await gate; return ok([product(2, 'New bearing')])(); };
    assert.deepEqual(titles(await catalogIndex(s, now)), ['Old bearing'], 'did not wait for the reload');
    release();
    await new Promise((r) => setTimeout(r, 10));
    assert.deepEqual(titles(await catalogIndex(s, now)), ['New bearing']);
  });

  it('keeps the old copy when a reload fails, instead of losing the catalog', async () => {
    respond = ok([product(1, 'Old bearing')]);
    await catalogIndex(s, now);
    clock += HOUR + 1;
    respond = () => new Response('busy', { status: 503 });
    assert.deepEqual(titles(await catalogIndex(s, now)), ['Old bearing']);
    await new Promise((r) => setTimeout(r, 10));
    assert.deepEqual(titles(await catalogIndex(s, now)), ['Old bearing']);
  });

  it('starts only one reload however many searches come in', async () => {
    respond = ok([product(1, 'Old bearing')]);
    await catalogIndex(s, now);
    clock += HOUR + 1;
    let calls = 0;
    respond = () => { calls++; return ok([product(2, 'New bearing')])(); };
    await Promise.all([catalogIndex(s, now), catalogIndex(s, now), catalogIndex(s, now)]);
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(calls, 1);
  });

  it('starts a first load over when it has been stuck for an hour', async () => {
    let calls = 0;
    respond = () => { calls++; return new Promise(() => {}); }; // never answers
    catalogIndex(s, now);
    clock += HOUR + 1;
    respond = ok([product(4, 'Finally')]);
    assert.deepEqual(titles(await catalogIndex(s, now)), ['Finally']);
    assert.equal(calls, 1);
  });

  it('after a failed download, skips the catalog for a few minutes instead of downloading again on every search', async () => {
    let calls = 0;
    respond = () => { calls++; return new Response('blocked', { status: 403 }); };
    await assert.rejects(catalogIndex(s, now));
    await new Promise((r) => setTimeout(r, 0));
    await assert.rejects(catalogIndex(s, now));
    assert.equal(calls, 1, 'no second download right away');
    clock += 5 * 60 * 1000 + 1;
    respond = ok([product(5, 'Back')]);
    assert.deepEqual(titles(await catalogIndex(s, now)), ['Back']);
  });

  it('still waits on the very first load, since there is no old copy yet', async () => {
    respond = ok([product(3, 'First')]);
    assert.deepEqual(titles(await catalogIndex(s, now)), ['First']);
  });
});

describe('searching while a catalog is slow to load', () => {
  let realFetch;
  beforeEach(() => { realFetch = globalThis.fetch; });
  afterEach(() => { globalThis.fetch = realFetch; clearCache(); });

  it("answers from the store's own search after a short wait instead of waiting for the catalog", async () => {
    globalThis.fetch = async (url) => {
      if (String(url).includes('/products.json')) return new Promise(() => {}); // catalog download stalls
      return new Response(JSON.stringify({ resources: { results: { products: [{ id: 7, handle: 'wcp-0001', title: 'Hex Bearing', price: '3.00', available: true }] } } }), { status: 200 });
    };
    const start = performance.now();
    const { results, errors } = await search('bearing', ['wcp']);
    const secs = (performance.now() - start) / 1000;
    assert.deepEqual(results.map((r) => r.title), ['Hex Bearing']);
    assert.deepEqual(errors, []);
    assert.ok(secs < 3.5, `took ${secs.toFixed(1)}s`);
    // The download is still stuck: the next search doesn't wait for it again.
    const again = performance.now();
    assert.equal((await search('hex bearing', ['wcp'])).results.length, 1);
    assert.ok(performance.now() - again < 500, 'second search waited');
  });
});
