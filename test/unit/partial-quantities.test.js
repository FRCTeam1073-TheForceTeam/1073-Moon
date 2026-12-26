// Inventory can hold part of a pack (0.75 of a 4-pack), so on-hand counts take decimals.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { inventoryQuantity } from '../../server/logic.js';
import { parseQty, fmtQty } from '../../public/js/inventory.js';
import { startHarness } from './helpers/app-harness.js';

const student = { id: 2, username: 's', display_name: 'Sam', role: 'student' };

describe('inventoryQuantity', () => {
  it('keeps part of a pack', () => assert.equal(inventoryQuantity(0.75), 0.75));
  it('rounds to two decimals', () => assert.equal(inventoryQuantity('2.3333'), 2.33));
  it('never goes below zero or turns junk into a number', () => {
    assert.equal(inventoryQuantity(-1), 0);
    assert.equal(inventoryQuantity('abc'), 0);
  });
});

describe('typing an on-hand amount', () => {
  it('reads decimals and whole numbers', () => {
    assert.equal(parseQty('0.75'), 0.75);
    assert.equal(parseQty(' 3 '), 3);
  });
  it('reads fractions and mixed numbers, as packs are counted', () => {
    assert.equal(parseQty('3/4'), 0.75);
    assert.equal(parseQty('2 1/2'), 2.5);
    assert.equal(parseQty('1/3'), 0.33);
  });
  it('refuses empty, negative, divide-by-zero and non-numbers', () => {
    for (const t of ['', '-1', '1/0', 'two']) assert.equal(parseQty(t), null, t);
  });
  it('shows counts without float noise', () => {
    assert.equal(fmtQty(0.1 + 0.2), '0.3');
    assert.equal(fmtQty(4), '4');
  });
});

describe('inventory routes with partial counts', () => {
  let h;
  before(async () => {
    h = await startHarness({ storeOptions: { users: [student], inventory: [{ id: 9, name: 'Bolt 4-pack', quantity: 2, supplier: 'wcp' }] } });
  });
  after(() => h.close());

  it('lets anyone signed in set part of a pack on hand', async () => {
    const res = await h.call('PATCH', '/api/inventory/9', { user: student, body: { quantity: 1.755 } });
    assert.equal(res.status, 200);
    assert.equal(res.json.quantity, 1.76);
  });

  it('keeps a partial count when adding a new item', async () => {
    const res = await h.call('POST', '/api/inventory', { user: student, body: { name: 'Rivets', quantity: 0.5, merge: false } });
    assert.equal(res.json.quantity, 0.5);
  });
});
