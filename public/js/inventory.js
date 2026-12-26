// Inventory tab: what's on the shelf, minimums, and restocking.
import {
  h, api, money, plural, attempt, toast, prefs, state, supplierName, supplierPill, mechById, mechLabel, isLowStock,
  openOrdersFor, openModal, closeModal, refresh, render, groupItems, stat, STATUS_LABEL, filterBox, NEW_SHORTCUT,
} from './core.js';
import { openItemModal } from './item-modal.js';

// Counts can be part of a pack: 0.75, or typed as "3/4" or "2 1/2". Returns null when it isn't a number.
export function parseQty(text) {
  const t = String(text ?? '').trim();
  const m = t.match(/^(?:(\d+(?:\.\d+)?)\s+)?(\d+)\s*\/\s*(\d+)$/);
  let n;
  if (m) n = (m[1] ? Number(m[1]) : 0) + (Number(m[3]) ? Number(m[2]) / Number(m[3]) : NaN);
  else n = t === '' ? NaN : Number(t);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}

// Shows whole numbers as they are and partial ones without float noise: 2, 0.75, 2.5.
export const fmtQty = (n) => String(Math.round((Number(n) || 0) * 100) / 100);

export function renderInventory() {
  const ui = state.ui;
  const q = ui.invQuery.trim().toLowerCase();
  const items = state.inventory.filter((i) =>
    (!ui.invLowOnly || isLowStock(i)) &&
    (!q || [i.name, i.sku, i.location, i.notes, supplierName(i.supplier)].some((f) => (f || '').toLowerCase().includes(q))));
  const totalValue = state.inventory.reduce((n, i) => n + (i.unit_price_cents || 0) * i.quantity, 0);
  const low = state.inventory.filter(isLowStock);
  const lowNotOrdered = low.filter((i) => !openOrdersFor(i).length);

  const toolbar = h('div', { class: 'toolbar' }, h('div', { class: 'toolbar-filters' },
    h('label', { class: 'check-label' },
      h('input', { type: 'checkbox', checked: ui.invLowOnly, onchange: (e) => { ui.invLowOnly = e.target.checked; render(); } }),
      `Below minimum only (${low.length})`),
    h('select', { 'aria-label': 'Group by', onchange: (e) => {
      ui.invGroup = e.target.value;
      prefs.set('invGroup', ui.invGroup);
      render();
    } }, [['none', 'No grouping'], ['mechanism', 'By mechanism'], ['supplier', 'By supplier'], ['location', 'By location']].map(([v, l]) =>
      h('option', { value: v, selected: ui.invGroup === v }, l)))),
    h('div', { class: 'toolbar-actions' },
      filterBox({ label: 'Search inventory', value: ui.invQuery, onInput: (v) => { ui.invQuery = v; } }),
      lowNotOrdered.length ? h('button', { class: 'btn', onclick: () => openReorderModal() }, `Reorder low stock (${lowNotOrdered.length})`) : null,
      h('button', { class: 'btn primary', ...NEW_SHORTCUT, onclick: () => openItemModal('inventory') }, '+ Add to inventory')),
  );

  const stats = h('div', { class: 'stats' },
    stat('Unique items', state.inventory.length),
    stat('Total pieces', fmtQty(state.inventory.reduce((n, i) => n + i.quantity, 0))),
    stat('Below minimum', low.length, low.length ? 'attn' : ''),
    stat('Approx. value', money(totalValue)),
  );

  const body = items.length
    ? groupItems(items, ui.invGroup).map((g) => h('section', { class: 'group' },
      g.label == null ? null : h('div', { class: 'group-head' },
        h('h3', {}, h('span', { class: 'dot', style: { background: g.color } }), g.label),
        h('span', { class: 'meta' }, plural(g.items.length, 'item'))),
      h('table', { class: 'stack-table inv-table' },
        h('thead', {}, h('tr', {}, h('th', { class: 'w-thumb' }), h('th', {}, 'Item'), h('th', { class: 'hide-sm w-sup' }, 'Supplier'),
          h('th', { class: 'hide-sm w-mech' }, 'Location'), h('th', { class: 'num w-onhand' }, 'On hand'), h('th', { class: 'num w-qty hide-sm' }, 'Min'),
          h('th', { class: 'w-open' }, 'Open orders'), h('th', { class: 'w-edit' }))),
        h('tbody', {}, g.items.map(inventoryRow)))))
    : h('div', { class: 'empty' }, state.inventory.length ? 'Nothing matches.' : 'Inventory is empty. Add what\'s on the shelf, or use "Receive" on an order when it arrives.');

  return h('div', {}, stats, toolbar, body);
}

function inventoryRow(i) {
  const open = openOrdersFor(i);
  const low = isLowStock(i);
  const save = async (quantity) => {
    const saved = await attempt(() => api('PATCH', `/api/inventory/${i.id}`, { quantity }));
    if (!saved) return;
    i.quantity = saved.quantity;
    render();
  };
  const bump = (delta) => save(Math.max(0, Math.round((i.quantity + delta) * 100) / 100));
  // Click the count to type an exact amount, like 0.75 or 3/4 when part of a pack is left.
  const count = h('button', { class: 'n qty-n' + (i.quantity <= 0 ? ' zero' : low ? ' lowq' : ''), title: 'Type an exact amount, like 0.75 or 3/4',
    'aria-label': `On hand: ${fmtQty(i.quantity)}. Change`, onclick: () => {
      const input = h('input', { class: 'qty-edit', inputmode: 'decimal', value: fmtQty(i.quantity), 'aria-label': `On hand for ${i.name}` });
      let done = false;
      const finish = (keep) => {
        if (done) return;
        done = true;
        const n = parseQty(input.value);
        if (!keep || n == null || n === i.quantity) {
          if (keep && n == null) toast('Type a number, like 2, 0.75 or 3/4');
          return render();
        }
        save(n);
      };
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') finish(true);
        else if (e.key === 'Escape') finish(false);
      });
      input.addEventListener('blur', () => finish(true));
      count.replaceWith(input);
      input.focus();
      input.select();
    } }, fmtQty(i.quantity));
  return h('tr', { class: low ? 'low' : '', 'data-anim': `inventory-${i.id}` },
    h('td', { class: 'thumb' }, i.image ? h('img', { src: i.image, alt: '', loading: 'lazy' }) : h('div', { class: 'thumb-ph' })),
    h('td', { class: 'st-main' },
      h('div', { class: 'part-name' }, i.url ? h('a', { href: i.url, target: '_blank', rel: 'noopener' }, i.name) : i.name,
        low ? [' ', h('span', { class: 'pill low-pill' }, 'Low')] : null),
      h('div', { class: 'part-sub' }, [i.sku, mechLabel(mechById(i.mechanism_id)), i.notes].filter(Boolean).join(' · '))),
    h('td', { class: 'hide-sm' }, supplierPill(i.supplier)),
    h('td', { class: 'hide-sm' }, i.location || '—'),
    h('td', { class: 'num st-qty' }, h('span', { class: 'qty-ctl' },
      h('button', { class: 'btn icon small', onclick: () => bump(-1), title: 'Use one', 'aria-label': 'Use one' }, '−'),
      count,
      h('button', { class: 'btn icon small', onclick: () => bump(1), title: 'Add one', 'aria-label': 'Add one' }, '+'))),
    h('td', { class: 'num hide-sm' }, i.min_quantity || '—'),
    h('td', { class: 'st-open' }, open.length
      ? open.map((o) => h('span', { class: 'pill', title: o.name }, `${o.quantity} ${o.approval === 'pending' ? 'awaiting approval' : STATUS_LABEL[o.status].toLowerCase()}`))
      : h('button', { class: 'btn small', onclick: () => openItemModal('order', null, i) }, 'Order more')),
    h('td', { class: 'actions' }, h('button', { class: 'btn small', onclick: () => openItemModal('inventory', i) }, 'Edit')));
}

// Review everything below its minimum and create part requests in one go.
export function openReorderModal() {
  const low = state.inventory.filter((i) => isLowStock(i) && !openOrdersFor(i).length);
  if (!low.length) return;
  const rows = low.map((i) => {
    const check = h('input', { type: 'checkbox', checked: true, 'aria-label': `Reorder ${i.name}` });
    const qty = h('input', { type: 'number', min: 1, value: Math.max(1, Math.ceil(i.min_quantity - i.quantity)), class: 'qty-input' });
    return { i, check, qty, el: h('tr', {},
      h('td', { class: 'check' }, check),
      h('td', {}, h('div', { class: 'part-name' }, i.name), h('div', { class: 'part-sub' }, `${supplierName(i.supplier)}${i.sku ? ' · ' + i.sku : ''}`)),
      h('td', { class: 'num' }, `${fmtQty(i.quantity)} / ${i.min_quantity}`),
      h('td', { class: 'num' }, qty),
      h('td', { class: 'num' }, money(i.unit_price_cents))) };
  });

  openModal('Reorder low stock', h('div', {},
    h('p', { class: 'note' }, 'These items are below their minimum and nobody has requested more yet. The suggested quantity brings each back up to its minimum.'),
    h('table', { class: 'plain' },
      h('thead', {}, h('tr', {}, h('th', { class: 'check' }), h('th', {}, 'Item'), h('th', { class: 'num' }, 'Have / min'), h('th', { class: 'num' }, 'Order'), h('th', { class: 'num' }, 'Each'))),
      h('tbody', {}, rows.map((r) => r.el)))), [
    h('button', { class: 'btn', onclick: closeModal }, 'Cancel'),
    h('button', { class: 'btn primary', onclick: async () => {
      const items = rows.filter((r) => r.check.checked).map((r) => ({ id: r.i.id, quantity: Number(r.qty.value) || 0 }));
      if (!items.length) return closeModal();
      const created = await attempt(() => api('POST', '/api/inventory/reorder', { items }));
      if (!created) return;
      closeModal();
      const pending = created.filter((o) => o.approval === 'pending').length;
      toast(`Created ${plural(created.length, 'part request')}${pending ? ` (${pending} awaiting approval)` : ''}`);
      state.view = 'orders';
      refresh();
    } }, 'Create requests'),
  ]);
}

