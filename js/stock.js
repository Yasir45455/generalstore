/* stock.js — increase/decrease stock, view current stock & movement history */

'use strict';

let stockSearch = '';

document.addEventListener('DOMContentLoaded', () => {
  renderStock();
  renderMovements();

  document.getElementById('search').addEventListener('input', (e) => {
    stockSearch = e.target.value.toLowerCase();
    renderStock();
  });
});

function renderStock() {
  const threshold = Number(DB.settings().lowStockThreshold) || 10;
  const products = DB.products().filter((p) =>
    !stockSearch || p.name.toLowerCase().includes(stockSearch) || (p.category || '').toLowerCase().includes(stockSearch));

  document.getElementById('stock-rows').innerHTML = products.length
    ? products.map((p) => {
        const low = Number(p.stock) <= threshold;
        const out = Number(p.stock) <= 0;
        return `
        <tr>
          <td class="font-medium">${esc(p.name)}</td>
          <td>${esc(p.category)}</td>
          <td>${esc(p.baseUnit || '—')}</td>
          <td class="font-semibold">${p.stock}</td>
          <td>
            <span class="badge ${out ? 'badge-red' : low ? 'badge-yellow' : 'badge-green'}">
              ${out ? 'Out of Stock' : low ? 'Low Stock' : 'In Stock'}
            </span>
          </td>
          <td class="text-right">
            <button class="btn btn-secondary btn-sm" onclick="openStockModal('${p.id}', 'in')">+ Increase</button>
            <button class="btn btn-danger btn-sm" onclick="openStockModal('${p.id}', 'out')">− Decrease</button>
          </td>
        </tr>`;
      }).join('')
    : '<tr><td colspan="6" class="text-center text-slate-400 py-10">No products found.</td></tr>';
}

function renderMovements() {
  const movements = DB.movements().slice(0, 25);
  const typeMap = {
    in: '<span class="badge badge-green">Stock In</span>',
    out: '<span class="badge badge-red">Stock Out</span>',
    sale: '<span class="badge badge-blue">Sale</span>'
  };

  document.getElementById('movement-rows').innerHTML = movements.length
    ? movements.map((m) => `
      <tr>
        <td>${fmtDateTime(m.date)}</td>
        <td class="font-medium">${esc(m.productName)}</td>
        <td>${typeMap[m.type] || esc(m.type)}</td>
        <td>${m.type === 'in' ? '+' : '−'}${m.qty}</td>
        <td class="text-slate-500">${esc(m.note || '—')}</td>
      </tr>`).join('')
    : '<tr><td colspan="5" class="text-center text-slate-400 py-6">No stock movements yet.</td></tr>';
}

function openStockModal(productId, type) {
  const p = DB.products().find((x) => x.id === productId);
  const isIn = type === 'in';

  openModal(`
    <div class="px-6 py-4 border-b border-slate-200 flex justify-between items-center">
      <h2 class="font-semibold">${isIn ? 'Increase' : 'Decrease'} Stock — ${esc(p.name)}</h2>
      <button class="text-slate-400 hover:text-slate-600 text-xl leading-none" onclick="closeModal()">&times;</button>
    </div>
    <form id="stock-form" class="p-6 space-y-4">
      <div class="text-sm text-slate-500">
        Current stock: <strong>${p.stock} ${esc(p.baseUnit || '')}</strong>
      </div>
      <div><label class="label">Quantity (${esc(p.baseUnit || 'base units')}) *</label>
        <input class="input" name="qty" type="number" min="0.001" step="0.001" required autofocus></div>
      <div><label class="label">Note (optional)</label>
        <input class="input" name="note" placeholder="${isIn ? 'e.g. New purchase from supplier' : 'e.g. Damaged / expired'}"></div>
      <div class="flex justify-end gap-2 pt-2">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn ${isIn ? 'btn-primary' : 'btn-danger'}">${isIn ? 'Add Stock' : 'Remove Stock'}</button>
      </div>
    </form>
  `, 'max-w-md');

  document.getElementById('stock-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const qty = Number(fd.get('qty'));

    if (!isIn && qty > Number(p.stock)) {
      toast(`Cannot remove more than current stock (${p.stock})`, 'error');
      return;
    }

    adjustStock(productId, qty, type, fd.get('note').trim());
    toast(`Stock ${isIn ? 'increased' : 'decreased'} by ${qty}`);
    closeModal();
    renderStock();
    renderMovements();
  });
}
