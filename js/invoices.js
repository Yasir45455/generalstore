/* invoices.js — invoice history: search, view, print, CSV export */

'use strict';

let invoiceSearch = '';

document.addEventListener('DOMContentLoaded', () => {
  renderInvoices();

  document.getElementById('search').addEventListener('input', (e) => {
    invoiceSearch = e.target.value.toLowerCase();
    renderInvoices();
  });
  document.getElementById('btn-export').addEventListener('click', exportInvoices);
});

function renderInvoices() {
  const sales = DB.sales()
    .filter((s) => !invoiceSearch ||
      s.invoiceNo.toLowerCase().includes(invoiceSearch) ||
      s.customerName.toLowerCase().includes(invoiceSearch))
    .slice()
    .reverse();

  document.getElementById('invoice-rows').innerHTML = sales.length
    ? sales.map((s) => `
      <tr>
        <td class="font-medium text-blue-600">${esc(s.invoiceNo)}</td>
        <td>${fmtDateTime(s.date)}</td>
        <td>${esc(s.customerName)}</td>
        <td>${s.items.length}</td>
        <td>${money(s.subtotal)}</td>
        <td class="text-red-600">− ${money(s.discountAmount)}</td>
        <td class="font-semibold">${money(s.grandTotal)}</td>
        <td class="text-right">
          <button class="btn btn-secondary btn-sm" onclick="viewInvoice('${s.id}')">View</button>
          <button class="btn btn-secondary btn-sm" onclick="printById('${s.id}')">Print</button>
        </td>
      </tr>`).join('')
    : '<tr><td colspan="8" class="text-center text-slate-400 py-10">No invoices found.</td></tr>';
}

function viewInvoice(id) {
  const inv = DB.sales().find((s) => s.id === id);
  if (!inv) return;

  const discountLabel = inv.discountType === 'percent'
    ? `Discount (${inv.discountValue}%)`
    : 'Discount';

  openModal(`
    <div class="px-6 py-4 border-b border-slate-200 flex justify-between items-center">
      <h2 class="font-semibold">Invoice ${esc(inv.invoiceNo)}</h2>
      <button class="text-slate-400 hover:text-slate-600 text-xl leading-none" onclick="closeModal()">&times;</button>
    </div>
    <div class="p-6 space-y-4">
      <div class="grid grid-cols-2 gap-2 text-sm">
        <div><span class="text-slate-500">Customer:</span> <strong>${esc(inv.customerName)}</strong></div>
        <div class="text-right"><span class="text-slate-500">Date:</span> ${fmtDateTime(inv.date)}</div>
      </div>
      <table class="w-full data-table">
        <thead>
          <tr><th>Product</th><th>Unit</th><th>Qty</th><th>Price</th><th class="text-right">Total</th></tr>
        </thead>
        <tbody>
          ${inv.items.map((it) => `
            <tr>
              <td class="font-medium">${esc(it.productName)}</td>
              <td>${esc(it.unitName)}</td>
              <td>${it.qty}</td>
              <td>${money(it.price)}</td>
              <td class="text-right">${money(it.total)}</td>
            </tr>`).join('')}
        </tbody>
      </table>
      <div class="space-y-1 text-sm text-right">
        <div><span class="text-slate-500">Subtotal:</span> <span class="inline-block w-32">${money(inv.subtotal)}</span></div>
        <div><span class="text-slate-500">${discountLabel}:</span> <span class="inline-block w-32 text-red-600">− ${money(inv.discountAmount)}</span></div>
        <div class="text-base font-bold"><span>Grand Total:</span> <span class="inline-block w-32 text-blue-600">${money(inv.grandTotal)}</span></div>
      </div>
      <div class="flex justify-end gap-2 pt-2">
        <button class="btn btn-secondary" onclick="closeModal()">Close</button>
        <button class="btn btn-primary" onclick="closeModal(); printById('${inv.id}')">Print</button>
      </div>
    </div>
  `, 'max-w-3xl');
}

function printById(id) {
  const inv = DB.sales().find((s) => s.id === id);
  if (inv) printInvoice(inv);
}

function exportInvoices() {
  const rows = [['InvoiceNo', 'Date', 'Customer', 'Product', 'Unit', 'Qty', 'Price', 'LineTotal', 'Subtotal', 'DiscountAmount', 'GrandTotal']];
  DB.sales().forEach((s) => {
    s.items.forEach((it) => rows.push([
      s.invoiceNo, s.date, s.customerName,
      it.productName, it.unitName, it.qty, it.price, it.total,
      s.subtotal, s.discountAmount, s.grandTotal
    ]));
  });
  downloadCSV('invoices.csv', rows);
  toast('Invoices exported');
}
