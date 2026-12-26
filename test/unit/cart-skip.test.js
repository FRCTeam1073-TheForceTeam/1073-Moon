// Leaving parts out of the next cart: shared by the team, saved on the order.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startHarness } from './helpers/app-harness.js';

const mentor = { id: 1, username: 'm', display_name: 'Mentor', role: 'mentor' };
const student = { id: 2, username: 's', display_name: 'Sam', role: 'student' };
const base = { supplier: 'wcp', status: 'needed', approval: 'approved', project_id: 1, quantity: 1, created_by: 1 };

describe('leaving parts out of a cart', () => {
  let h;
  before(async () => {
    h = await startHarness({ storeOptions: {
      users: [mentor, student],
      projects: [{ id: 1, name: 'One' }, { id: 2, name: 'Two' }],
      orders: [
        { ...base, id: 1, name: 'Gear', variant_id: '11' },
        { ...base, id: 2, name: 'Belt', variant_id: '22' },
        { ...base, id: 3, name: 'Waiting', variant_id: '33', approval: 'pending' },
        { ...base, id: 4, name: 'Bought', variant_id: '44', status: 'ordered' },
        { ...base, id: 5, name: 'Elsewhere', variant_id: '55', project_id: 2 },
      ],
    } });
  });
  after(() => h.close());
  const skip = (user, ids, skipped) => h.call('POST', '/api/orders/cart-skip', { user, body: { ids, skipped } });
  const by = async (id) => (await h.call('GET', '/api/orders', { user: mentor })).json.find((o) => o.id === id).cart_skipped_by ?? null;

  it('lets a student leave out a part someone else requested, and everyone sees who did', async () => {
    const res = await skip(student, [1], true);
    assert.equal(res.status, 200);
    assert.deepEqual(res.json.updated, [1]);
    assert.equal(await by(1), 'Sam');
  });

  it('keeps a left-out part out of the cart even if the page still had it ticked', async () => {
    const res = await h.call('POST', '/api/cart', { user: mentor, body: { supplier: 'wcp', orderIds: [1, 2] } });
    assert.deepEqual(res.json.orderIds, [2]);
    assert.match(res.json.url, /\/cart\/22:1\?/);
    assert.deepEqual(res.json.leftOut, [{ id: 1, name: 'Gear', by: 'Sam' }]);
  });

  it('refuses a cart when every part in it was left out', async () => {
    const res = await h.call('POST', '/api/cart', { user: mentor, body: { supplier: 'wcp', orderIds: [1] } });
    assert.equal(res.status, 409);
    assert.match(res.json.error, /left out/);
  });

  it('puts a part back', async () => {
    await skip(mentor, [1], false);
    assert.equal(await by(1), null);
  });

  it('ignores parts awaiting approval, already ordered, or in another project', async () => {
    assert.deepEqual((await skip(student, [3, 4, 5, 999], true)).json.updated, []);
  });

  it('refuses a request without parts or without a choice', async () => {
    assert.equal((await skip(student, [], true)).status, 400);
    assert.equal((await skip(student, [1], 'yes')).status, 400);
  });

  it('cannot be set by editing the order, so nobody can sign it as someone else', async () => {
    await h.call('PATCH', '/api/orders/2', { user: mentor, body: { cart_skipped_by: 'Not me' } });
    assert.equal(await by(2), null);
  });

  it('needs a signed-in user', async () => {
    assert.equal((await skip(undefined, [1], true)).status, 401);
  });
});
