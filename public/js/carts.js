// Carts tab + "Generate cart": fill a supplier's cart with every approved, needed part.
import {
  h, api, money, lineTotal, plural, toast, state, supplierByKey, groupItems,
  openModal, closeModal, isMentor, approvalRequired, render,
} from './core.js';
import { openPlacedOrderModal } from './orders.js';
import { openLinksModal } from './links.js';

// An Amazon part needs its product id (ASIN): saved with the part, or in its product link.
const ASIN = /^[A-Z0-9]{10}$/i;
// An Online Metals part needs its product page link, which "Open" shows in the cart window.
const OM_LINK = /^https?:\/\/(?:www\.)?onlinemetals\.com\/(?:.*\/)?pid\/[a-z0-9-]+\/?(?:[?#]|$)/i;
const ASIN_LINK = /^https?:\/\/(?:www\.|smile\.|m\.)?amazon\.com\/(?:.*\/)?(?:dp|gp\/product|gp\/aw\/d|gp\/offer-listing|exec\/obidos\/asin|o\/asin)\/[a-z0-9]{10}(?:[/?#]|$)/i;
const hasAsin = (o) => ASIN.test(o.variant_id || '') || ASIN.test(o.sku || '') || ASIN_LINK.test(o.url || '');

// Can this order be put in the supplier's cart automatically?
export function cartable(s, o) {
  return { shopify: !!o.variant_id, bigcommerce: !!o.product_id, swyft: !!o.url, onlinemetals: OM_LINK.test(o.url || ''), mcmaster: !!o.sku, amazon: hasAsin(o) }[s.platform] ?? false;
}

// Not every part from a supplier is ordered at once. Unticked parts are left for later; the rest are "chosen" and are
// the only ones the cart, the total and "Mark ordered" use. The ticks are saved on the order (cart_skipped_by, the
// name of whoever unticked it), so the whole team sees the same cart.
export function cartPick(approved, s) {
  const chosen = approved.filter((o) => !o.cart_skipped_by);
  const auto = s?.cartMode ? chosen.filter((o) => cartable(s, o)) : [];
  return { chosen, total: chosen.reduce((n, o) => n + lineTotal(o), 0), auto, manual: chosen.length - auto.length };
}

// Has anything the Carts tab shows changed between two copies of the orders?
export function ordersDiffer(a, b) {
  const key = (list) => JSON.stringify(list.map((o) => [o.id, o.name, o.supplier, o.quantity, o.unit_price_cents, o.status, o.approval, o.cart_skipped_by || null]));
  return key(a) !== key(b);
}

// Bumped on every tick, so an answer that was already on its way can't undo it on screen.
let tickCount = 0;

// Pick up ticks and orders other people changed. Runs when the tab opens and every few seconds while it's showing.
export async function syncCarts() {
  const project = state.project;
  const ticks = tickCount;
  let orders;
  try {
    orders = await api('GET', '/api/orders');
  } catch {
    return; // offline for a moment: keep what's on screen and try again next time
  }
  if (project !== state.project || ticks !== tickCount || !ordersDiffer(state.orders, orders)) return;
  state.orders = orders;
  if (state.view === 'carts') redraw();
}

// Redraw without losing your place: each card's list keeps its scroll position, and the tick box keeps focus.
function redraw() {
  const lists = () => [...document.querySelectorAll('#view .cart-lines')];
  const scrolls = new Map(lists().map((ul) => [ul.dataset.supplier, ul.scrollTop]));
  const focused = document.activeElement?.dataset?.order;
  render();
  for (const ul of lists()) ul.scrollTop = scrolls.get(ul.dataset.supplier) || 0;
  if (focused) document.querySelector(`#view input[data-order="${focused}"]`)?.focus({ preventScroll: true });
}

async function setSkipped(orders, skipped) {
  const before = orders.map((o) => o.cart_skipped_by);
  tickCount++;
  for (const o of orders) o.cart_skipped_by = skipped ? state.user.display_name : null;
  redraw();
  try {
    await api('POST', '/api/orders/cart-skip', { ids: orders.map((o) => o.id), skipped });
    tickCount++;
  } catch (err) {
    tickCount++;
    orders.forEach((o, i) => { o.cart_skipped_by = before[i]; });
    redraw();
    toast(`Couldn't save that: ${err.message}`, true);
  }
}

// "Mark ordered" uses the ticks as they are now, in case someone changed one since the page was drawn.
async function markOrdered(ids, label) {
  await syncCarts();
  const now = ids.filter((id) => state.orders.some((o) => o.id === id && o.status === 'needed' && !o.cart_skipped_by));
  if (!now.length) return toast('Someone just changed these parts. Check the list again.', true);
  if (now.length < ids.length) toast('Someone just left a part out, so it isn\'t included.');
  openPlacedOrderModal(now, label);
}

export function renderCarts() {
  const needed = state.orders.filter((o) => o.status === 'needed' && o.approval !== 'rejected');
  const pasteLinks = h('button', { class: 'btn', onclick: openLinksModal }, 'Paste product links…');
  if (!needed.length) {
    return h('div', { class: 'empty' }, h('p', {}, 'Nothing is marked "Needed" right now, so there are no carts to build.'), pasteLinks);
  }
  const mentor = isMentor();

  return h('div', {},
    h('div', { class: 'cart-top' }, h('p', { class: 'note' }, mentor
      ? 'Every "Needed" part, grouped by supplier. "Generate cart" fills that supplier\'s cart on their website so you can check out there. Untick the parts you\'re not ordering this time; they stay here for later, and everyone sees the same ticks.'
      : 'Every "Needed" part, grouped by supplier. A mentor places the orders. Untick parts that shouldn\'t be ordered yet; everyone sees the same ticks.'), pasteLinks),
    h('div', { class: 'cards' }, groupItems(needed, 'supplier').map((g) => {
      const s = supplierByKey(g.key);
      const approved = g.items.filter((o) => o.approval === 'approved');
      const pending = g.items.filter((o) => o.approval === 'pending');
      const { chosen, total, auto, manual } = cartPick(approved, s);
      const ids = chosen.map((o) => o.id);
      const partial = chosen.length < approved.length;
      // Anyone can tick the approved parts going into this order; parts awaiting approval can't be ordered yet.
      const line = (o) => {
        const text = `${o.quantity} × ${o.name}${o.approval === 'pending' ? ' (awaiting approval)' : ''}`;
        if (o.approval !== 'approved') return h('li', { class: 'muted' }, text);
        const on = !o.cart_skipped_by;
        return h('li', { class: on ? '' : 'left-out' }, h('label', {},
          h('input', { type: 'checkbox', checked: on, 'data-order': o.id, onchange: (e) => setSkipped([o], !e.target.checked) }),
          h('span', {}, h('span', { class: 'cart-line-name' }, text), on ? null : h('span', { class: 'cart-by' }, ` left out by ${o.cart_skipped_by}`))));
      };
      // Only the ones that change, so "Deselect all" doesn't put your name on parts someone else left out.
      const setAll = (on) => setSkipped(approved.filter((o) => !!o.cart_skipped_by === on), !on);
      return h('div', { class: 'card' },
        h('h3', {}, h('span', { class: 'dot', style: { background: g.color } }), g.label),
        h('div', { class: 'row' }, h('span', { class: 'total' }, money(total)),
          h('span', { class: 'note' }, partial ? `${chosen.length} of ${plural(approved.length, 'line')}` : plural(approved.length, 'line')),
          approved.length > 1 ? h('span', { class: 'cart-bulk' },
            h('button', { type: 'button', class: 'chip chip-all', disabled: !partial, onclick: () => setAll(true) }, 'Select all'),
            h('button', { type: 'button', class: 'chip chip-all', disabled: !chosen.length, onclick: () => setAll(false) }, 'Deselect all')) : null),
        h('ul', { class: 'cart-lines', 'data-supplier': g.key }, g.items.map(line)),
        pending.length && approvalRequired() ? h('div', { class: 'note' }, `${pending.length} awaiting approval won't be added until a mentor approves them.`) : null,
        s?.cartMode && manual ? h('div', { class: 'warn-box' }, `${manual} part(s) were entered by hand and can't be added automatically.`) : null,
        mentor ? h('div', { class: 'row' },
          s?.cartMode ? h('button', { class: 'btn primary', disabled: !auto.length, onclick: () => generateCart(s.key, ids) }, 'Generate cart')
            : h('span', { class: 'note' }, 'No automatic cart for this supplier.'),
          approved.length ? h('button', { class: 'btn', disabled: !chosen.length, onclick: () => markOrdered(ids, g.label) },
            !chosen.length ? 'Mark ordered…' : partial ? `Mark ${chosen.length} ordered…` : 'Mark all ordered…') : null) : null);
    })));
}

export async function generateCart(supplierKey, orderIds) {
  let cart;
  try {
    cart = await api('POST', '/api/cart', { supplier: supplierKey, orderIds });
  } catch (err) {
    syncCarts();
    return toast(err.message, true);
  }
  if (cart.leftOut.length) syncCarts();
  const s = supplierByKey(supplierKey);
  const added = cart.orderIds.filter((id) => !cart.skipped.some((x) => x.orderIds.includes(id)));
  const skippedBox = [
    cart.skipped.length
      ? h('div', { class: 'warn-box' }, 'Not added (no supplier product link): ', cart.skipped.map((x) => x.name).join(', '), '. Add these on the website yourself.')
      : null,
    cart.leftOut.length ? h('div', { class: 'warn-box' }, 'Left out: ', cart.leftOut.map((x) => `${x.name} (by ${x.by})`).join(', '), '.') : null,
  ];

  let body;
  if (cart.mode === 'permalink') {
    body = h('div', { class: 'steps' },
      h('p', {}, `Opens ${s.name} with ${plural(added.length, 'part')} in the cart.`),
      h('p', { class: 'note' }, `Heads up: this link replaces whatever is already in your ${s.name} cart on this browser.`),
      skippedBox,
      h('div', {}, h('a', { class: 'btn primary', href: cart.url, target: '_blank', rel: 'noopener' }, `Open ${s.name} cart ↗`)));
  } else if (cart.mode === 'addlink') {
    body = h('div', { class: 'steps' },
      h('p', {}, `Opens ${s.name} with ${plural(added.length, 'part')} to add to your cart. ${s.name} asks you to confirm, then they join whatever is already in it.`),
      h('p', { class: 'note' }, `Sign in to the ${s.name} account you order with first. Check the seller, price and quantity of each part before you buy.`),
      skippedBox,
      h('div', { class: 'row' },
        h('a', { class: 'btn primary', href: cart.url, target: '_blank', rel: 'noopener' }, `Add to ${s.name} cart ↗`),
        h('a', { class: 'btn', href: cart.cartUrl, target: '_blank', rel: 'noopener' }, `View ${s.name} cart ↗`)),
      h('details', {}, h('summary', {}, 'Something missing from the cart? Open each part instead'),
        h('div', { class: 'steps' }, cart.steps.map((st) => h('div', { class: 'step' }, h('span', { class: 'grow' }, `${st.quantity} × ${st.name}`),
          h('a', { class: 'btn small', href: st.url, target: '_blank', rel: 'noopener' }, 'Open ↗'))))));
  } else if (cart.mode === 'paste') {
    const text = h('textarea', { rows: Math.min(12, cart.text.split('\n').length + 1), readonly: true, class: 'mono', spellcheck: false }, cart.text);
    body = h('div', { class: 'steps' },
      h('p', {}, `${s.name} can't be filled by a link. Copy this list, open ${s.name}'s order page, click "Paste part numbers and quantities", and paste it there.`),
      text,
      skippedBox,
      h('div', { class: 'row' },
        h('button', { class: 'btn primary', onclick: async () => {
          try {
            await navigator.clipboard.writeText(cart.text);
            toast('Copied');
          } catch {
            text.select();
            toast('Press Ctrl+C to copy');
          }
        } }, 'Copy list'),
        h('a', { class: 'btn', href: cart.cartUrl, target: '_blank', rel: 'noopener' }, `Open ${s.name} order page ↗`)));
  } else {
    const sequential = cart.mode === 'sequential';
    const steps = cart.steps.map((st) => {
      const row = h('div', { class: 'step' },
        h('span', { class: 'grow' }, `${st.quantity} × ${st.name}`),
        h('button', { class: 'btn small primary', onclick: () => {
          // Re-use one named tab so every add lands in the same session/cart.
          window.open(st.url, `${s.key}-cart`);
          row.classList.add('done');
        } }, sequential ? 'Add' : 'Open'));
      return row;
    });
    body = h('div', { class: 'steps' },
      h('p', {}, sequential
        ? `${s.name} only lets sites add one product at a time. Click "Add" on each line, in order; they all open in the same ${s.name} tab.`
        : `This app can't fill a ${s.name} cart for you. "Open" shows each product page in the same tab; pick the quantity${s.key === 'onlinemetals' ? ' and length' : ''} and add it there.`),
      steps,
      skippedBox,
      cart.cartUrl ? h('div', {}, h('a', { class: 'btn', href: cart.cartUrl, target: `${s.key}-cart` }, `View ${s.name} cart ↗`)) : null);
  }

  openModal(`Generate ${s.name} cart`, body, [
    h('button', { class: 'btn', onclick: closeModal }, 'Close'),
    added.length ? h('button', { class: 'btn primary', onclick: () => { closeModal(); openPlacedOrderModal(added, s.name); } }, 'I placed the order…') : null,
  ], 'narrow');
}
