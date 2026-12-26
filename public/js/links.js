// "Paste product links": turn a list of links (Amazon or any built-in supplier) into parts, several at a time.
import {
  h, fill, api, money, toCents, fromCents, plural, toast, state, supplierName, variantUrl, openModal, closeModal,
  refresh, field, isMentor, approvalRequired, markNew,
} from './core.js';

// The links in some pasted text, with a quantity when the line gives one: "https://… x3", "3x https://…",
// "2, https://…", or a spreadsheet row with the number in its own cell. No number means 1.
export function parseLinkLines(text) {
  const out = [];
  for (const line of String(text || '').split(/\r?\n/)) {
    const links = line.match(/https?:\/\/[^\s,;"<>]+/gi);
    if (!links) continue;
    const rest = line.replace(/https?:\/\/[^\s,;"<>]+/gi, ' ');
    // x3, 3x, qty 3, or a number with nothing else beside it, so "M3 screws" and "3 inch bolts" don't mean 3.
    const m = rest.match(/(?:^|[\s,;])(?:(?:qty|quantity)[:\s]*|[x×]\s*)(\d{1,4})(?=[\s,;]|$)/i)
      || rest.match(/(?:^|[\s,;])(\d{1,4})\s*[x×](?=[\s,;]|$)/i)
      || rest.split(/[\t,;]/).map((cell) => cell.trim().match(/^(\d{1,4})$/)).find(Boolean);
    const quantity = links.length === 1 && m ? Math.max(1, Number(m[1])) : 1;
    for (const url of links) out.push({ url: url.replace(/[).]+$/, ''), quantity });
  }
  return out;
}

// The same product pasted twice becomes one row with the quantities added.
export function mergeRows(rows) {
  const out = [];
  for (const r of rows) {
    const same = r.product && out.find((x) => x.product && x.product.supplier === r.product.supplier &&
      x.product.productId === r.product.productId && String(x.variantId) === String(r.variantId));
    if (same) same.quantity += r.quantity;
    else out.push({ ...r });
  }
  return out;
}

// A row as the order to create.
export function rowToOrder(row, mechanismId) {
  const v = row.product?.variants.find((x) => String(x.id) === String(row.variantId));
  return {
    name: row.name.trim(),
    supplier: row.product?.supplier || null,
    sku: v?.sku || null,
    url: row.product ? variantUrl(row.product, v) : row.url,
    image: v?.image || row.product?.image || null,
    product_id: row.product?.productId || null,
    variant_id: v?.id || null,
    variant_title: v?.title || null,
    description: row.product?.description || null,
    unit_price_cents: toCents(row.price),
    quantity: row.quantity,
    mechanism_id: mechanismId,
  };
}

export function openLinksModal() {
  const box = h('textarea', { rows: 8, spellcheck: false, 'aria-label': 'Product links',
    placeholder: 'https://www.amazon.com/dp/B0…  x2\nhttps://a.co/d/…\nhttps://wcproducts.com/products/…  4' });
  const mechanism = h('select', {}, h('option', { value: '' }, 'Unassigned'),
    state.mechanisms.map((m) => h('option', { value: m.id, selected: state.ui.orderMechanism === String(m.id) }, m.name)));
  const area = h('div', {});
  const total = h('span', { class: 'note', style: { marginRight: 'auto' } });
  const readBtn = h('button', { class: 'btn primary', onclick: read }, 'Read links');
  const addBtn = h('button', { class: 'btn primary', hidden: true, onclick: add }, 'Add parts');
  const intro = h('div', { class: 'steps' },
    h('p', {}, 'Paste product links, one per line. Add a number for how many you need, like "x3"; without one it\'s 1.'),
    box,
    h('p', { class: 'note' }, 'Works with Amazon, Online Metals and every built-in supplier. Amazon and Online Metals don\'t share prices, so you\'ll type those in next.'));
  let rows = [];

  async function read() {
    const links = parseLinkLines(box.value);
    if (!links.length) return toast('Paste at least one link that starts with http.', true);
    if (links.length > 60) return toast('That\'s more than 60 links. Add them in smaller batches.', true);
    readBtn.disabled = true;
    let next = 0;
    let done = 0;
    const found = new Array(links.length);
    // A few at a time so supplier sites don't rate-limit us.
    const worker = async () => {
      while (next < links.length) {
        const i = next++;
        const row = { ...links[i], product: null, variantId: null, name: '', price: '', problem: '' };
        try {
          const p = await api('GET', `/api/lookup?url=${encodeURIComponent(row.url)}`);
          if (p.choices?.length) row.problem = 'Comes in several sizes. Add it with "+ Add part" to pick one.';
          else choose(Object.assign(row, { product: p }), p.selectedVariantId);
        } catch (err) {
          row.problem = err.message;
        }
        found[i] = row;
        total.textContent = `Reading links… ${++done}/${links.length}`;
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    if (!box.isConnected) return; // closed meanwhile
    rows = mergeRows(found);
    intro.hidden = true;
    readBtn.hidden = true;
    addBtn.hidden = false;
    draw();
  }

  function choose(row, variantId) {
    const v = row.product.variants.find((x) => String(x.id) === String(variantId)) || row.product.variants[0];
    row.variantId = v?.id ?? null;
    row.name = v?.name || row.product.title || '';
    row.price = fromCents(v?.priceCents);
  }

  function draw() {
    const name = (r) => h('input', { type: 'text', value: r.name, placeholder: 'Part name', 'aria-label': 'Part name', oninput: (e) => { r.name = e.target.value; } });
    const table = h('div', { class: 'import-table-wrap' }, h('table', { class: 'plain import-table links-table' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Part'), h('th', {}, 'Supplier'), h('th', {}, 'Qty'), h('th', {}, 'Each ($)'), h('th', {}, ''))),
      h('tbody', {}, rows.map((r) => h('tr', {},
        h('td', {}, h('div', { class: 'links-part' },
          r.product ? name(r) : null,
          r.product?.variants.length > 1 ? h('select', { class: 'variant-select', 'aria-label': 'Variant', onchange: (e) => { choose(r, e.target.value); draw(); } },
            r.product.variants.map((v) => h('option', { value: v.id, selected: String(v.id) === String(r.variantId) }, `${v.title}${v.sku ? ` · ${v.sku}` : ''}`))) : null,
          r.problem ? h('div', { class: 'links-problem' }, r.problem) : null,
          h('a', { class: 'part-sub', href: r.product?.url || r.url, target: '_blank', rel: 'noopener' }, r.product ? 'Open product page ↗' : r.url))),
        h('td', {}, r.product ? supplierName(r.product.supplier) : 'Won\'t be added'),
        h('td', {}, r.product ? h('input', { type: 'number', min: 1, value: r.quantity, class: 'qty-input', 'aria-label': 'Quantity', oninput: (e) => { r.quantity = Math.max(0, Number(e.target.value) || 0); sum(); } }) : null),
        h('td', {}, r.product ? h('input', { type: 'number', min: 0, step: '0.01', value: r.price, class: 'price-input', 'aria-label': 'Unit price', oninput: (e) => { r.price = e.target.value; sum(); } }) : null),
        h('td', {}, h('button', { class: 'btn icon', 'aria-label': `Remove ${r.name || r.url}`, onclick: () => { rows = rows.filter((x) => x !== r); draw(); } }, '✕')))))));
    fill(area, table, h('div', { class: 'form', style: { marginTop: '14px' } }, field('Mechanism for these parts', mechanism)));
    sum();
  }

  const usable = () => rows.filter((r) => r.product && r.quantity > 0);
  function sum() {
    const list = usable();
    addBtn.textContent = `Add ${plural(list.length, 'part')}`;
    addBtn.disabled = !list.length;
    const cents = list.reduce((n, r) => n + (toCents(r.price) || 0) * r.quantity, 0);
    const noPrice = list.filter((r) => !toCents(r.price)).length;
    total.textContent = `${money(cents)}${noPrice ? ` · ${noPrice} without a price` : ''}${noPrice && !isMentor() && approvalRequired() ? ' (needs approval)' : ''}`;
  }

  async function add() {
    const list = usable();
    if (list.some((r) => !r.name.trim())) return toast('Give every part a name first.', true);
    addBtn.disabled = true;
    try {
      const saved = await api('POST', '/api/orders/bulk', { orders: list.map((r) => rowToOrder(r, mechanism.value ? Number(mechanism.value) : null)) });
      markNew(...saved.map((o) => `order-${o.id}`));
      const waiting = saved.filter((o) => o.approval === 'pending').length;
      closeModal();
      toast(`Added ${plural(saved.length, 'part')}${waiting ? `; ${waiting} waiting for approval` : ''}`);
      refresh();
    } catch (err) {
      addBtn.disabled = false;
      toast(err.message, true);
    }
  }

  openModal('Paste product links', h('div', {}, intro, area), [total, h('button', { class: 'btn', onclick: closeModal }, 'Cancel'), readBtn, addBtn]);
  box.focus();
}
