// "Paste product links": reading pasted text and turning rows into orders (public/js/links.js).
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseLinkLines, mergeRows, rowToOrder } from '../../public/js/links.js';

const A = 'https://www.amazon.com/dp/B0ABCD1234';

describe('parseLinkLines', () => {
  it('reads the quantity in each way people write it', () => {
    for (const [line, n] of [[A, 1], [`${A} x3`, 3], [`3x ${A}`, 3], [`${A} 4`, 4], [`2, ${A}`, 2], [`Caliper\t5\t${A}`, 5], [`${A} qty: 6`, 6]]) {
      assert.deepEqual(parseLinkLines(line), [{ url: A, quantity: n }], line);
    }
  });
  it('does not mistake a size for a quantity', () => {
    assert.equal(parseLinkLines(`M3 screws ${A}`)[0].quantity, 1);
    assert.equal(parseLinkLines(`3 inch bolts ${A}`)[0].quantity, 1);
  });
  it('ignores lines without a link and keeps every link on a line', () => {
    assert.deepEqual(parseLinkLines(`for the intake:\n\n${A} https://a.co/d/x1`).map((l) => l.url), [A, 'https://a.co/d/x1']);
  });
});

const product = { supplier: 'amazon', productId: 'B0ABCD1234', url: A, variants: [{ id: 'B0ABCD1234', title: null, name: 'Caliper', sku: 'B0ABCD1234' }] };
const row = { url: A, product, variantId: 'B0ABCD1234', name: 'Caliper', price: '12.50', quantity: 2 };

describe('mergeRows', () => {
  it('adds up the same product pasted twice', () => {
    const out = mergeRows([row, { ...row, quantity: 3 }]);
    assert.equal(out.length, 1);
    assert.equal(out[0].quantity, 5);
  });
  it('keeps different variants, and links that could not be read, apart', () => {
    assert.equal(mergeRows([row, { ...row, variantId: 'other' }, { url: 'x', product: null }, { url: 'x', product: null }]).length, 4);
  });
});

describe('rowToOrder', () => {
  it('carries what the cart needs, with the typed name and price', () => {
    const o = rowToOrder({ ...row, name: ' Digital caliper ' }, 7);
    assert.deepEqual([o.name, o.supplier, o.variant_id, o.url, o.unit_price_cents, o.quantity, o.mechanism_id],
      ['Digital caliper', 'amazon', 'B0ABCD1234', A, 1250, 2, 7]);
  });
  it('leaves an unknown price empty instead of zero', () => {
    assert.equal(rowToOrder({ ...row, price: '' }, null).unit_price_cents, null);
  });
});
