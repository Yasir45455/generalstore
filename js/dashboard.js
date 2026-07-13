/* dashboard.js — summary statistics, recent sales, low stock */

'use strict';

document.addEventListener('DOMContentLoaded', () => {
  const products = DB.products();
  const customers = DB.customers();
  const sales = DB.sales();
  const threshold = Number(DB.settings().lowStockThreshold) || 10;

  const today = new Date().toISOString().slice(0, 10);
  const todaySales = sales.filter((s) => s.date.slice(0, 10) === today);
  const totalStock = products.reduce((sum, p) => sum + Number(p.stock || 0), 0);
  const lowStock = products.filter((p) => Number(p.stock || 0) <= threshold);

  /* Summary cards */
  const cards = [
    { label: 'Total Products', value: products.length, color: 'blue' },
    { label: 'Total Customers', value: customers.length, color: 'blue' },
    { label: 'Total Stock (units)', value: totalStock.toLocaleString(), color: 'blue' },
    { label: "Today's Sales", value: money(todaySales.reduce((s, x) => s + x.grandTotal, 0)), sub: `${todaySales.length} invoice(s)`, color: 'green' },
    { label: 'Total Sales', value: money(sales.reduce((s, x) => s + x.grandTotal, 0)), sub: `${sales.length} invoice(s)`, color: 'green' },
    { label: 'Low Stock Products', value: lowStock.length, color: lowStock.length ? 'red' : 'green' }
  ];

  const colorMap = {
    blue: 'text-blue-600',
    green: 'text-green-600',
    red: 'text-red-600'
  };

  document.getElementById('summary-cards').innerHTML = cards.map((c) => `
    <div class="card p-5">
      <div class="text-sm text-slate-500">${c.label}</div>
      <div class="text-2xl font-bold mt-1 ${colorMap[c.color]}">${c.value}</div>
      ${c.sub ? `<div class="text-xs text-slate-400 mt-1">${c.sub}</div>` : ''}
    </div>`).join('');

  /* Recent sales (last 5) */
  const recent = sales.slice(-5).reverse();
  document.getElementById('recent-sales').innerHTML = recent.length
    ? recent.map((s) => `
        <tr>
          <td class="font-medium text-blue-600">${esc(s.invoiceNo)}</td>
          <td>${esc(s.customerName)}</td>
          <td>${fmtDate(s.date)}</td>
          <td class="text-right font-medium">${money(s.grandTotal)}</td>
        </tr>`).join('')
    : '<tr><td colspan="4" class="text-center text-slate-400 py-6">No sales yet</td></tr>';

  /* Low stock list */
  document.getElementById('low-stock-list').innerHTML = lowStock.length
    ? lowStock.map((p) => `
        <tr>
          <td class="font-medium">${esc(p.name)}</td>
          <td>${esc(p.category)}</td>
          <td class="text-right"><span class="badge badge-red">${p.stock} ${esc(p.baseUnit || '')}</span></td>
        </tr>`).join('')
    : '<tr><td colspan="3" class="text-center text-slate-400 py-6">All products are well stocked</td></tr>';
});
