/* ============================================================
   app.js — shared core for Karyana Store Management System
   Storage layer, layout (sidebar/topbar), modal, toast,
   CSV helpers, pricing & stock helpers, invoice printing.
   ============================================================ */

'use strict';

/* ---------- LocalStorage wrapper ---------- */
const Store = {
  get(key, fallback = null) {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  },
  set(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }
};

/* ---------- Data access (DB) ---------- */
const DB = {
  products: () => Store.get('products', []),
  saveProducts: (v) => Store.set('products', v),

  customers: () => Store.get('customers', []),
  saveCustomers: (v) => Store.set('customers', v),

  // customerPrices: { [customerId]: { ["productId|unitId"]: price } }
  prices: () => Store.get('customerPrices', {}),
  savePrices: (v) => Store.set('customerPrices', v),

  sales: () => Store.get('sales', []),
  saveSales: (v) => Store.set('sales', v),

  movements: () => Store.get('stockMovements', []),
  saveMovements: (v) => Store.set('stockMovements', v),

  settings: () => Object.assign({
    storeName: 'Karyana Store',
    phone: '',
    address: '',
    currency: 'Rs',
    lowStockThreshold: 10,
    invoiceNote: 'Thank you for your business!'
  }, Store.get('settings', {})),
  saveSettings: (v) => Store.set('settings', v)
};

/* ---------- Small utilities ---------- */
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const money = (n) => {
  const s = DB.settings();
  return `${s.currency} ${Number(n || 0).toLocaleString('en-PK', { maximumFractionDigits: 2 })}`;
};

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

const fmtDate = (iso) => {
  const d = new Date(iso);
  return isNaN(d) ? '' : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

const fmtDateTime = (iso) => {
  const d = new Date(iso);
  return isNaN(d) ? '' : d.toLocaleString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
  });
};

/* ---------- Pricing helper ----------
   Returns the customer-specific price for a product unit,
   or the unit's default selling price if none is set. */
function getUnitPrice(customerId, product, unit) {
  if (customerId) {
    const prices = DB.prices();
    const custom = prices[customerId] && prices[customerId][`${product.id}|${unit.id}`];
    if (custom !== undefined && custom !== null && custom !== '') return Number(custom);
  }
  return Number(unit.price);
}

/* ---------- Stock helper ----------
   Adjusts product stock and records a movement.
   type: 'in' | 'out' | 'sale'. qty is in base units (can be fractional). */
function adjustStock(productId, qty, type, note) {
  const products = DB.products();
  const p = products.find((x) => x.id === productId);
  if (!p) return false;

  const delta = type === 'in' ? Number(qty) : -Number(qty);
  p.stock = Math.round((Number(p.stock || 0) + delta) * 1000) / 1000;
  DB.saveProducts(products);

  const movements = DB.movements();
  movements.unshift({
    id: uid(),
    date: new Date().toISOString(),
    productId,
    productName: p.name,
    type,
    qty: Number(qty),
    note: note || ''
  });
  DB.saveMovements(movements.slice(0, 500)); // keep last 500 movements
  return true;
}

/* ---------- Toast notifications ---------- */
function toast(msg, type = 'success') {
  let wrap = document.getElementById('toast-wrap');
  if (!wrap) {
    wrap = document.createElement('div');
    wrap.id = 'toast-wrap';
    document.body.appendChild(wrap);
  }
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.textContent = msg;
  wrap.appendChild(el);
  setTimeout(() => el.remove(), 3000);
}

/* ---------- Modal ---------- */
function openModal(html, widthClass = 'max-w-2xl') {
  closeModal();
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.id = 'app-modal';
  backdrop.innerHTML = `<div class="modal-box ${widthClass}">${html}</div>`;
  backdrop.addEventListener('mousedown', (e) => {
    if (e.target === backdrop) closeModal();
  });
  document.body.appendChild(backdrop);
}

function closeModal() {
  const m = document.getElementById('app-modal');
  if (m) m.remove();
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeModal();
});

/* ---------- CSV helpers ---------- */

/** Convert array-of-arrays to CSV text (quotes fields as needed). */
function toCSV(rows) {
  return rows.map((row) =>
    row.map((cell) => {
      const s = String(cell ?? '');
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    }).join(',')
  ).join('\r\n');
}

/** Trigger a browser download of CSV content. */
function downloadCSV(filename, rows) {
  const blob = new Blob(['﻿' + toCSV(rows)], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** Parse CSV text into array-of-arrays. Handles quoted fields. */
function parseCSV(text) {
  const rows = [];
  let row = [], field = '', inQuotes = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += c;
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ',') {
      row.push(field); field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

/* ---------- Invoice printing ---------- */

/** Renders an invoice into #print-area and opens the browser print dialog. */
function printInvoice(inv) {
  const s = DB.settings();
  let area = document.getElementById('print-area');
  if (!area) {
    area = document.createElement('div');
    area.id = 'print-area';
    document.body.appendChild(area);
  }
  const rows = inv.items.map((it, i) => `
    <tr>
      <td>${i + 1}</td>
      <td>${esc(it.productName)}</td>
      <td>${esc(it.unitName)}</td>
      <td>${it.qty}</td>
      <td>${money(it.price)}</td>
      <td>${money(it.total)}</td>
    </tr>`).join('');

  const discountLabel = inv.discountType === 'percent'
    ? `Discount (${inv.discountValue}%)`
    : 'Discount';

  area.innerHTML = `
    <div style="text-align:center; margin-bottom:16px;">
      <h1 style="font-size:22px; font-weight:bold; margin:0;">${esc(s.storeName)}</h1>
      ${s.address ? `<div>${esc(s.address)}</div>` : ''}
      ${s.phone ? `<div>Phone: ${esc(s.phone)}</div>` : ''}
    </div>
    <table style="border:none; margin-bottom:12px;">
      <tr>
        <td style="border:none; padding:2px 0;"><strong>Invoice #:</strong> ${esc(inv.invoiceNo)}</td>
        <td style="border:none; padding:2px 0; text-align:right;"><strong>Date:</strong> ${fmtDateTime(inv.date)}</td>
      </tr>
      <tr>
        <td style="border:none; padding:2px 0;" colspan="2"><strong>Customer:</strong> ${esc(inv.customerName)}</td>
      </tr>
    </table>
    <table>
      <thead>
        <tr><th>#</th><th>Product</th><th>Unit</th><th>Qty</th><th>Price</th><th>Total</th></tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
    <table style="border:none; margin-top:12px;">
      <tr><td style="border:none; text-align:right; padding:2px 8px;">Subtotal:</td>
          <td style="border:none; text-align:right; padding:2px 0; width:120px;">${money(inv.subtotal)}</td></tr>
      <tr><td style="border:none; text-align:right; padding:2px 8px;">${discountLabel}:</td>
          <td style="border:none; text-align:right; padding:2px 0;">- ${money(inv.discountAmount)}</td></tr>
      <tr><td style="border:none; text-align:right; padding:2px 8px; font-weight:bold; font-size:15px;">Grand Total:</td>
          <td style="border:none; text-align:right; padding:2px 0; font-weight:bold; font-size:15px;">${money(inv.grandTotal)}</td></tr>
    </table>
    ${s.invoiceNote ? `<div style="text-align:center; margin-top:20px;">${esc(s.invoiceNote)}</div>` : ''}
  `;
  window.print();
}

/* ---------- Layout: sidebar + topbar ---------- */
const NAV_ITEMS = [
  { page: 'dashboard', href: 'dashboard.html', label: 'Dashboard', icon: 'M3 12l9-9 9 9M5 10v10h5v-6h4v6h5V10' },
  { page: 'billing', href: 'billing.html', label: 'Billing (POS)', icon: 'M3 3h2l2 12h11l2-8H6M9 20a1 1 0 100-2 1 1 0 000 2zm8 0a1 1 0 100-2 1 1 0 000 2z' },
  { page: 'products', href: 'products.html', label: 'Products', icon: 'M20 7l-8-4-8 4v10l8 4 8-4V7zM4 7l8 4m0 0l8-4m-8 4v10' },
  { page: 'customers', href: 'customers.html', label: 'Customers', icon: 'M17 20v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2M10 11a4 4 0 100-8 4 4 0 000 8zm11 9v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75' },
  { page: 'pricing', href: 'pricing.html', label: 'Customer Pricing', icon: 'M7 7h.01M7 3h5a2 2 0 011.4.6l7 7a2 2 0 010 2.8l-5 5a2 2 0 01-2.8 0l-7-7A2 2 0 015 10V5a2 2 0 012-2z' },
  { page: 'stock', href: 'stock.html', label: 'Stock', icon: 'M4 7v10a2 2 0 002 2h12a2 2 0 002-2V7M4 7l8-4 8 4M4 7l8 4 8-4m-8 4v10' },
  { page: 'invoices', href: 'invoices.html', label: 'Invoices', icon: 'M9 12h6m-6 4h6M9 8h6M5 4h14a1 1 0 011 1v16l-3-2-2 2-3-2-2 2-3-2-3 2V5a1 1 0 011-1z' },
  { page: 'settings', href: 'settings.html', label: 'Settings', icon: 'M12 15a3 3 0 100-6 3 3 0 000 6zm7.4-3a7.4 7.4 0 00-.1-1.2l2-1.6-2-3.4-2.4 1a7.5 7.5 0 00-2-1.2L14.5 3h-5l-.4 2.6a7.5 7.5 0 00-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 000 2.4l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 002 1.2l.4 2.6h5l.4-2.6a7.5 7.5 0 002-1.2l2.4 1 2-3.4-2-1.6c.07-.4.1-.8.1-1.2z' }
];

const PAGE_TITLES = {
  dashboard: 'Dashboard',
  billing: 'Billing (POS)',
  products: 'Product Management',
  customers: 'Customer Management',
  pricing: 'Customer Specific Pricing',
  stock: 'Stock Management',
  invoices: 'Invoice History',
  settings: 'Settings'
};

/** Renders the shared sidebar + topbar into #app-sidebar / #app-topbar. */
function renderLayout() {
  const page = document.body.dataset.page;
  const s = DB.settings();

  const sidebar = document.getElementById('app-sidebar');
  if (sidebar) {
    sidebar.innerHTML = `
      <div class="flex items-center gap-2 px-5 h-16 border-b border-slate-200">
        <div class="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white font-bold text-sm">K</div>
        <div>
          <div class="font-semibold text-slate-800 text-sm leading-tight">${esc(s.storeName)}</div>
          <div class="text-[11px] text-slate-400 leading-tight">Management System</div>
        </div>
      </div>
      <nav class="p-3 space-y-1">
        ${NAV_ITEMS.map((n) => `
          <a href="${n.href}" class="flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium
            ${n.page === page ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'}">
            <svg class="w-5 h-5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"
              stroke-linecap="round" stroke-linejoin="round"><path d="${n.icon}"/></svg>
            ${n.label}
          </a>`).join('')}
      </nav>`;
  }

  const topbar = document.getElementById('app-topbar');
  if (topbar) {
    topbar.innerHTML = `
      <div class="flex items-center justify-between h-16 px-6">
        <h1 class="text-lg font-semibold text-slate-800">${PAGE_TITLES[page] || ''}</h1>
        <div class="flex items-center gap-4">
          <span class="text-sm text-slate-500">${new Date().toLocaleDateString('en-GB', {
            weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
          })}</span>
          <a href="billing.html" class="btn btn-primary btn-sm">+ New Sale</a>
        </div>
      </div>`;
  }
}

document.addEventListener('DOMContentLoaded', renderLayout);
