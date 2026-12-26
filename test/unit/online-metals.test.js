// Online Metals: every page is behind a bot check, so parts come from the link alone and the cart opens each page.
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { onlineMetalsPart, onlineMetalsName, lookupUrl, buildCart, supplierForUrl, publicSuppliers, search, clearCache } from '../../server/suppliers.js';
import { cartable } from '../../public/js/carts.js';

const BAR = 'https://www.onlinemetals.com/en/buy/aluminum/0-25-x-1-5-aluminum-rectangle-bar-6061-t6511-extruded/pid/6847';

describe('reading an Online Metals link', () => {
  it('finds the Part # at the end of a product link', () => {
    assert.deepEqual(onlineMetalsPart(BAR), { slug: '0-25-x-1-5-aluminum-rectangle-bar-6061-t6511-extruded', pid: '6847' });
    assert.equal(onlineMetalsPart('https://onlinemetals.com/en/buy/aluminum/5-inch-x-6-inch-aluminum-rectangle-bar-6061-t6/pid/mp-00063104?x=1').pid, 'mp-00063104');
  });

  it('finds nothing in a link that is not one Online Metals product', () => {
    for (const url of ['https://www.onlinemetals.com/en/buy/aluminum', 'https://example.com/en/buy/a/b/pid/1', 'nope', null]) {
      assert.equal(onlineMetalsPart(url), null, String(url));
    }
  });

  it('turns the link name into a readable part name with decimals and tempers', () => {
    assert.equal(onlineMetalsName('0-25-x-1-5-aluminum-rectangle-bar-6061-t6511-extruded'), '0.25 x 1.5 Aluminum Rectangle Bar 6061 T6511 Extruded');
    assert.equal(onlineMetalsName('1-x-4-aluminum-rectangle-bar-6061-t6511-extruded'), '1 x 4 Aluminum Rectangle Bar 6061 T6511 Extruded');
  });

  it('is a built-in supplier that is not searched from the app', () => {
    assert.equal(supplierForUrl(BAR)?.key, 'onlinemetals');
    const pub = publicSuppliers().find((s) => s.key === 'onlinemetals');
    assert.equal(pub.searchable, false);
    assert.equal(pub.cartMode, 'links');
  });
});

describe('looking up an Online Metals link', () => {
  let realFetch;
  let fetched;
  beforeEach(() => { realFetch = globalThis.fetch; fetched = 0; globalThis.fetch = async () => { fetched++; throw new Error('no network'); }; });
  afterEach(() => { globalThis.fetch = realFetch; clearCache(); });

  it('fills in the Part #, name and link without opening their site', async () => {
    const p = await lookupUrl(`${BAR}?utm_source=x`);
    assert.equal(p.url, BAR);
    assert.equal(p.variants[0].sku, '6847');
    assert.equal(p.variants[0].name, '0.25 x 1.5 Aluminum Rectangle Bar 6061 T6511 Extruded');
    assert.equal(p.variants[0].priceCents, null);
    assert.equal(p.needsName, true);
    assert.equal(fetched, 0);
  });

  it('refuses a link that is not a product page, with a 400', async () => {
    await assert.rejects(lookupUrl('https://www.onlinemetals.com/en/buy/aluminum'), { status: 400, message: /isn't a product page/ });
  });

  it('is left out of supplier search', async () => {
    assert.deepEqual(await search('aluminum', ['onlinemetals']), { results: [], errors: [] });
    assert.equal(fetched, 0);
  });
});

describe('Online Metals cart', () => {
  it('lists each product page to open, with no cart button, and skips parts without a product link', () => {
    const cart = buildCart('onlinemetals', [
      { orderIds: [1], name: 'Bar', quantity: 2, url: BAR },
      { orderIds: [2], name: 'Typed in', quantity: 1, url: '' },
    ]);
    assert.equal(cart.mode, 'links');
    assert.deepEqual(cart.steps, [{ orderIds: [1], name: 'Bar', quantity: 2, url: BAR }]);
    assert.equal(cart.cartUrl, null);
    assert.deepEqual(cart.skipped, [{ orderIds: [2], name: 'Typed in' }]);
  });

  it('counts a part as cartable in the browser only when it has a product link', () => {
    const om = { platform: 'onlinemetals' };
    assert.equal(cartable(om, { url: BAR }), true);
    assert.equal(cartable(om, { url: 'https://www.onlinemetals.com/en/buy/aluminum' }), false);
    assert.equal(cartable(om, { sku: '6847' }), false);
  });
});
