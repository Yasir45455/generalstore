/* products.js — product CRUD with multiple units + CSV import/export */

'use strict';

let productSearch = '';

document.addEventListener('DOMContentLoaded', () => {
  renderProducts();

  document.getElementById('search').addEventListener('input', (e) => {
    productSearch = e.target.value.toLowerCase();
    renderProducts();
  });
  document.getElementById('btn-add').addEventListener('click', () => openProductModal());
  document.getElementById('btn-export').addEventListener('click', exportProducts);
  document.getElementById('btn-template').addEventListener('click', downloadTemplate);
  document.getElementById('btn-import').addEventListener('click', () =>
    document.getElementById('file-import').click());
  document.getElementById('file-import').addEventListener('change', importProducts);
});

/* ---------- Render ---------- */
function renderProducts() {
  const threshold = Number(DB.settings().lowStockThreshold) || 10;
  const products = DB.products().filter((p) => {
    if (!productSearch) return true;
    return [p.name, p.category, p.barcode].join(' ').toLowerCase().includes(productSearch);
  });

  document.getElementById('product-rows').innerHTML = products.length
    ? products.map((p) => `
      <tr>
        <td class="font-medium">${esc(p.name)}</td>
        <td>${esc(p.category)}</td>
        <td>${money(p.purchasePrice)}</td>
        <td>${money(p.defaultPrice)}</td>
        <td>
          <div class="flex flex-wrap gap-1">
            ${(p.units || []).map((u) => `<span class="badge badge-blue">${esc(u.name)} — ${money(u.price)}</span>`).join('')}
          </div>
        </td>
        <td>
          <span class="badge ${Number(p.stock) <= threshold ? 'badge-red' : 'badge-green'}">
            ${p.stock} ${esc(p.baseUnit || '')}
          </span>
        </td>
        <td class="text-slate-400">${esc(p.barcode || '—')}</td>
        <td class="text-right">
          <button class="btn btn-secondary btn-sm" onclick="openProductModal('${p.id}')">Edit</button>
          <button class="btn btn-danger btn-sm" onclick="deleteProduct('${p.id}')">Delete</button>
        </td>
      </tr>`).join('')
    : '<tr><td colspan="8" class="text-center text-slate-400 py-10">No products found. Click "+ Add Product" to get started.</td></tr>';
}

/* ---------- Add / Edit modal ---------- */
function openProductModal(id) {
  const p = id ? DB.products().find((x) => x.id === id) : null;
  const units = p ? p.units : [{ id: uid(), name: '', price: '', factor: 1 }];

  openModal(`
    <div class="px-6 py-4 border-b border-slate-200 flex justify-between items-center">
      <h2 class="font-semibold">${p ? 'Edit Product' : 'Add Product'}</h2>
      <button class="text-slate-400 hover:text-slate-600 text-xl leading-none" onclick="closeModal()">&times;</button>
    </div>
    <form id="product-form" class="p-6 space-y-4">
      <div class="grid grid-cols-2 gap-4">
        <div><label class="label">Product Name *</label>
          <input class="input" name="name" required value="${esc(p?.name || '')}"></div>
        <div><label class="label">Category *</label>
          <input class="input" name="category" required value="${esc(p?.category || '')}" placeholder="e.g. Grocery, Oil, Spices"></div>
        <div><label class="label">Purchase Price *</label>
          <input class="input" name="purchasePrice" type="number" min="0" step="0.01" required value="${p?.purchasePrice ?? ''}"></div>
        <div><label class="label">Default Selling Price *</label>
          <input class="input" name="defaultPrice" type="number" min="0" step="0.01" required value="${p?.defaultPrice ?? ''}"></div>
        <div><label class="label">Barcode (optional)</label>
          <input class="input" name="barcode" value="${esc(p?.barcode || '')}"></div>
        <div><label class="label">Base Stock Unit *</label>
          <input class="input" name="baseUnit" required value="${esc(p?.baseUnit || '')}" placeholder="e.g. KG, Litre, Piece"></div>
        <div><label class="label">Opening / Current Stock *</label>
          <input class="input" name="stock" type="number" min="0" step="0.001" required value="${p?.stock ?? 0}"></div>
      </div>

      <div>
        <div class="flex items-center justify-between mb-2">
          <label class="label mb-0">Units &amp; Selling Prices *</label>
          <button type="button" class="btn btn-secondary btn-sm" onclick="addUnitRow()">+ Add Unit</button>
        </div>
        <div class="text-xs text-slate-400 mb-2">
          "Stock deduction" = how much base stock one unit consumes. Example: base unit KG → 250 Gram unit deducts 0.25.
        </div>
        <div id="unit-rows" class="space-y-2">
          ${units.map((u) => unitRowHTML(u)).join('')}
        </div>
      </div>

      <div class="flex justify-end gap-2 pt-2">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">${p ? 'Save Changes' : 'Add Product'}</button>
      </div>
    </form>
  `);

  document.getElementById('product-form').addEventListener('submit', (e) => {
    e.preventDefault();
    saveProduct(id);
  });
}

function unitRowHTML(u = {}) {
  return `
    <div class="grid grid-cols-[1fr_1fr_1fr_auto] gap-2 unit-row" data-uid="${u.id || uid()}">
      <input class="input" placeholder="Unit name (e.g. 1 KG)" data-field="name" value="${esc(u.name || '')}" required>
      <input class="input" placeholder="Selling price" type="number" min="0" step="0.01" data-field="price" value="${u.price ?? ''}" required>
      <input class="input" placeholder="Stock deduction (e.g. 0.25)" type="number" min="0" step="0.001" data-field="factor" value="${u.factor ?? 1}" required>
      <button type="button" class="btn btn-danger btn-sm" onclick="this.closest('.unit-row').remove()">✕</button>
    </div>`;
}

function addUnitRow() {
  document.getElementById('unit-rows').insertAdjacentHTML('beforeend', unitRowHTML({ id: uid(), factor: 1 }));
}

function saveProduct(id) {
  const form = document.getElementById('product-form');
  const fd = new FormData(form);

  const units = [...document.querySelectorAll('.unit-row')].map((row) => ({
    id: row.dataset.uid,
    name: row.querySelector('[data-field="name"]').value.trim(),
    price: Number(row.querySelector('[data-field="price"]').value),
    factor: Number(row.querySelector('[data-field="factor"]').value) || 1
  })).filter((u) => u.name);

  if (!units.length) { toast('Add at least one unit', 'error'); return; }

  const products = DB.products();
  const data = {
    name: fd.get('name').trim(),
    category: fd.get('category').trim(),
    purchasePrice: Number(fd.get('purchasePrice')),
    defaultPrice: Number(fd.get('defaultPrice')),
    barcode: fd.get('barcode').trim(),
    baseUnit: fd.get('baseUnit').trim(),
    stock: Number(fd.get('stock')),
    units
  };

  if (id) {
    const idx = products.findIndex((x) => x.id === id);
    products[idx] = { ...products[idx], ...data };
    toast('Product updated');
  } else {
    products.push({ id: uid(), ...data });
    toast('Product added');
  }
  DB.saveProducts(products);
  closeModal();
  renderProducts();
}

function deleteProduct(id) {
  const p = DB.products().find((x) => x.id === id);
  if (!confirm(`Delete "${p.name}"? This will also remove its customer prices.`)) return;

  DB.saveProducts(DB.products().filter((x) => x.id !== id));

  // Clean up customer prices for this product
  const prices = DB.prices();
  Object.keys(prices).forEach((custId) => {
    Object.keys(prices[custId]).forEach((key) => {
      if (key.startsWith(id + '|')) delete prices[custId][key];
    });
  });
  DB.savePrices(prices);

  toast('Product deleted');
  renderProducts();
}

/* ---------- CSV export / import ----------
   Units column format: "name:price:factor|name:price:factor" */
const PRODUCT_CSV_HEADER = ['Name', 'Category', 'PurchasePrice', 'DefaultPrice', 'Barcode', 'BaseUnit', 'Stock', 'Units'];

function exportProducts() {
  const rows = [PRODUCT_CSV_HEADER];
  DB.products().forEach((p) => rows.push([
    p.name, p.category, p.purchasePrice, p.defaultPrice, p.barcode || '', p.baseUnit || '', p.stock,
    (p.units || []).map((u) => `${u.name}:${u.price}:${u.factor}`).join('|')
  ]));
  downloadCSV('products.csv', rows);
  toast('Products exported');
}

function downloadTemplate() {
  downloadCSV('products_template.csv', [
    PRODUCT_CSV_HEADER,
    ['Sugar', 'Grocery', '150', '170', '', 'KG', '100', '250 Gram:45:0.25|500 Gram:88:0.5|1 KG:170:1|5 KG:840:5'],
    ['Cooking Oil', 'Oil', '480', '530', '', 'Litre', '50', '500 ml:270:0.5|1 Litre:530:1|5 Litre:2600:5']
  ]);
}

function importProducts(e) {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    const rows = parseCSV(reader.result);
    if (rows.length < 2) { toast('CSV file is empty', 'error'); return; }

    const products = DB.products();
    let added = 0, skipped = 0;

    rows.slice(1).forEach((r) => {
      const [name, category, purchasePrice, defaultPrice, barcode, baseUnit, stock, unitsStr] = r;
      if (!name || !name.trim()) { skipped++; return; }

      const units = (unitsStr || '').split('|').filter(Boolean).map((u) => {
        const [uName, uPrice, uFactor] = u.split(':');
        return { id: uid(), name: (uName || '').trim(), price: Number(uPrice) || 0, factor: Number(uFactor) || 1 };
      }).filter((u) => u.name);

      products.push({
        id: uid(),
        name: name.trim(),
        category: (category || '').trim(),
        purchasePrice: Number(purchasePrice) || 0,
        defaultPrice: Number(defaultPrice) || 0,
        barcode: (barcode || '').trim(),
        baseUnit: (baseUnit || '').trim(),
        stock: Number(stock) || 0,
        units: units.length ? units : [{ id: uid(), name: baseUnit || 'Unit', price: Number(defaultPrice) || 0, factor: 1 }]
      });
      added++;
    });

    DB.saveProducts(products);
    toast(`Imported ${added} product(s)${skipped ? `, skipped ${skipped}` : ''}`);
    renderProducts();
  };
  reader.readAsText(file);
  e.target.value = '';
}
