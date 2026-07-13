/* billing.js — POS: customer → product → unit → qty → price (customer-specific)
   → discount → save invoice → auto stock reduction */

'use strict';

let cart = [];
let selectedProduct = null;

document.addEventListener('DOMContentLoaded', () => {
  populateCustomers();
  bindEvents();
  renderCart();
});

/* ---------- Setup ---------- */
function populateCustomers() {
  const select = document.getElementById('customer-select');
  select.innerHTML = '<option value="">Walk-in Customer</option>' +
    DB.customers().map((c) => `<option value="${c.id}">${esc(c.name)} (${esc(c.type)})</option>`).join('');
}

function bindEvents() {
  const search = document.getElementById('product-search');
  search.addEventListener('input', onSearch);
  search.addEventListener('focus', onSearch);
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#product-search') && !e.target.closest('#search-results')) {
      document.getElementById('search-results').classList.add('hidden');
    }
  });

  document.getElementById('unit-select').addEventListener('change', loadPrice);
  document.getElementById('customer-select').addEventListener('change', onCustomerChange);
  document.getElementById('btn-add-item').addEventListener('click', addToCart);
  document.getElementById('discount-type').addEventListener('change', renderTotals);
  document.getElementById('discount-value').addEventListener('input', renderTotals);
  document.getElementById('btn-save-invoice').addEventListener('click', saveInvoice);
  document.getElementById('btn-clear').addEventListener('click', () => {
    if (cart.length && !confirm('Clear the current sale?')) return;
    resetSale();
  });

  // Enter in qty adds the item
  document.getElementById('qty-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); addToCart(); }
  });
}

/* ---------- Product search ---------- */
function onSearch() {
  const q = document.getElementById('product-search').value.toLowerCase().trim();
  const box = document.getElementById('search-results');
  if (!q) { box.classList.add('hidden'); return; }

  const matches = DB.products().filter((p) =>
    p.name.toLowerCase().includes(q) ||
    (p.category || '').toLowerCase().includes(q) ||
    (p.barcode || '').toLowerCase() === q
  ).slice(0, 8);

  box.innerHTML = matches.length
    ? matches.map((p) => `
        <div class="px-4 py-2.5 hover:bg-blue-50 cursor-pointer border-b border-slate-100 last:border-0"
             onclick="selectProduct('${p.id}')">
          <div class="flex justify-between">
            <span class="font-medium text-sm">${esc(p.name)}</span>
            <span class="text-xs text-slate-400">${esc(p.category)}</span>
          </div>
          <div class="text-xs text-slate-400">Stock: ${p.stock} ${esc(p.baseUnit || '')}</div>
        </div>`).join('')
    : '<div class="px-4 py-3 text-sm text-slate-400">No products found</div>';
  box.classList.remove('hidden');
}

function selectProduct(id) {
  selectedProduct = DB.products().find((p) => p.id === id);
  document.getElementById('product-search').value = selectedProduct.name;
  document.getElementById('search-results').classList.add('hidden');

  const unitSelect = document.getElementById('unit-select');
  unitSelect.innerHTML = (selectedProduct.units || [])
    .map((u) => `<option value="${u.id}">${esc(u.name)}</option>`).join('');
  unitSelect.disabled = false;

  document.getElementById('qty-input').disabled = false;
  document.getElementById('qty-input').value = 1;
  document.getElementById('price-input').disabled = false;
  document.getElementById('btn-add-item').disabled = false;

  loadPrice();
}

/* ---------- Price loading (customer-specific) ---------- */
function loadPrice() {
  if (!selectedProduct) return;
  const unitId = document.getElementById('unit-select').value;
  const unit = selectedProduct.units.find((u) => u.id === unitId);
  if (!unit) return;

  const customerId = document.getElementById('customer-select').value;
  const price = getUnitPrice(customerId, selectedProduct, unit);
  document.getElementById('price-input').value = price;

  const isCustom = customerId && price !== Number(unit.price);
  document.getElementById('price-source').textContent = isCustom
    ? `Customer-specific price applied (default: ${money(unit.price)})`
    : 'Default selling price';
}

/** Re-price cart items when the customer changes. */
function onCustomerChange() {
  const customerId = document.getElementById('customer-select').value;
  const products = DB.products();

  cart.forEach((item) => {
    const p = products.find((x) => x.id === item.productId);
    const u = p && p.units.find((x) => x.id === item.unitId);
    if (p && u) {
      item.price = getUnitPrice(customerId, p, u);
      item.total = item.price * item.qty;
    }
  });

  const hint = document.getElementById('customer-hint');
  if (customerId) {
    const count = Object.keys(DB.prices()[customerId] || {}).length;
    hint.textContent = count
      ? `${count} custom price(s) on file — applied automatically.`
      : 'No custom prices on file — default prices apply.';
  } else {
    hint.textContent = 'Walk-in sale — default prices apply.';
  }

  loadPrice();
  renderCart();
}

/* ---------- Cart ---------- */
function addToCart() {
  if (!selectedProduct) return;
  const unitId = document.getElementById('unit-select').value;
  const unit = selectedProduct.units.find((u) => u.id === unitId);
  const qty = Number(document.getElementById('qty-input').value);
  const price = Number(document.getElementById('price-input').value);

  if (!unit || !qty || qty <= 0) { toast('Enter a valid quantity', 'error'); return; }

  // Stock check (in base units), including what's already in the cart
  const factor = Number(unit.factor) || 1;
  const inCart = cart
    .filter((i) => i.productId === selectedProduct.id)
    .reduce((s, i) => s + i.qty * i.factor, 0);
  if (inCart + qty * factor > Number(selectedProduct.stock)) {
    toast(`Insufficient stock. Available: ${selectedProduct.stock} ${selectedProduct.baseUnit || ''}`, 'error');
    return;
  }

  // Merge with existing line if same product+unit+price
  const existing = cart.find((i) => i.productId === selectedProduct.id && i.unitId === unitId && i.price === price);
  if (existing) {
    existing.qty += qty;
    existing.total = existing.qty * existing.price;
  } else {
    cart.push({
      productId: selectedProduct.id,
      productName: selectedProduct.name,
      unitId,
      unitName: unit.name,
      factor,
      qty,
      price,
      total: qty * price
    });
  }

  // Reset entry row
  selectedProduct = null;
  document.getElementById('product-search').value = '';
  document.getElementById('unit-select').innerHTML = '';
  document.getElementById('unit-select').disabled = true;
  document.getElementById('qty-input').value = 1;
  document.getElementById('qty-input').disabled = true;
  document.getElementById('price-input').value = '';
  document.getElementById('price-input').disabled = true;
  document.getElementById('btn-add-item').disabled = true;
  document.getElementById('price-source').textContent = '';
  document.getElementById('product-search').focus();

  renderCart();
}

function removeFromCart(index) {
  cart.splice(index, 1);
  renderCart();
}

function updateCartQty(index, value) {
  const qty = Number(value);
  if (!qty || qty <= 0) return;
  cart[index].qty = qty;
  cart[index].total = qty * cart[index].price;
  renderCart();
}

function renderCart() {
  document.getElementById('cart-rows').innerHTML = cart.length
    ? cart.map((item, i) => `
      <tr>
        <td class="font-medium">${esc(item.productName)}</td>
        <td>${esc(item.unitName)}</td>
        <td><input type="number" min="1" step="1" value="${item.qty}" class="input btn-sm w-20"
             onchange="updateCartQty(${i}, this.value)"></td>
        <td>${money(item.price)}</td>
        <td class="text-right font-medium">${money(item.total)}</td>
        <td class="text-right">
          <button class="text-red-500 hover:text-red-700 font-bold px-2" onclick="removeFromCart(${i})">✕</button>
        </td>
      </tr>`).join('')
    : '<tr><td colspan="6" class="text-center text-slate-400 py-10">Cart is empty — search a product above to add items.</td></tr>';

  renderTotals();
}

/* ---------- Totals ---------- */
function calcTotals() {
  const subtotal = cart.reduce((s, i) => s + i.total, 0);
  const type = document.getElementById('discount-type').value;
  const value = Number(document.getElementById('discount-value').value) || 0;

  let discountAmount = type === 'percent' ? subtotal * (value / 100) : value;
  discountAmount = Math.min(Math.max(discountAmount, 0), subtotal);

  return {
    subtotal,
    discountType: type,
    discountValue: value,
    discountAmount: Math.round(discountAmount * 100) / 100,
    grandTotal: Math.round((subtotal - discountAmount) * 100) / 100
  };
}

function renderTotals() {
  const t = calcTotals();
  document.getElementById('subtotal').textContent = money(t.subtotal);
  document.getElementById('discount-amount').textContent = `− ${money(t.discountAmount)}`;
  document.getElementById('grand-total').textContent = money(t.grandTotal);
}

/* ---------- Save invoice ---------- */
function saveInvoice() {
  if (!cart.length) { toast('Cart is empty', 'error'); return; }

  // Final stock validation
  const products = DB.products();
  for (const item of cart) {
    const p = products.find((x) => x.id === item.productId);
    const needed = cart
      .filter((i) => i.productId === item.productId)
      .reduce((s, i) => s + i.qty * i.factor, 0);
    if (!p || needed > Number(p.stock)) {
      toast(`Insufficient stock for ${item.productName}`, 'error');
      return;
    }
  }

  const customerId = document.getElementById('customer-select').value;
  const customer = DB.customers().find((c) => c.id === customerId);
  const t = calcTotals();

  const sales = DB.sales();
  const invoice = {
    id: uid(),
    invoiceNo: 'INV-' + String(sales.length + 1).padStart(4, '0'),
    date: new Date().toISOString(),
    customerId: customerId || null,
    customerName: customer ? customer.name : 'Walk-in Customer',
    items: cart.map((i) => ({ ...i })),
    ...t
  };

  sales.push(invoice);
  DB.saveSales(sales);

  // Reduce stock automatically (grouped per product, in base units)
  const perProduct = {};
  cart.forEach((i) => {
    perProduct[i.productId] = (perProduct[i.productId] || 0) + i.qty * i.factor;
  });
  Object.entries(perProduct).forEach(([pid, qty]) => {
    adjustStock(pid, qty, 'sale', `Invoice ${invoice.invoiceNo}`);
  });

  toast(`Invoice ${invoice.invoiceNo} saved`);
  showInvoiceSaved(invoice);
  resetSale();
}

function showInvoiceSaved(invoice) {
  openModal(`
    <div class="p-8 text-center space-y-4">
      <div class="w-14 h-14 mx-auto rounded-full bg-green-100 flex items-center justify-center">
        <svg class="w-7 h-7 text-green-600" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"
          stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4L19 7"/></svg>
      </div>
      <h2 class="text-lg font-semibold">Invoice ${esc(invoice.invoiceNo)} Saved</h2>
      <p class="text-sm text-slate-500">
        ${esc(invoice.customerName)} — ${money(invoice.grandTotal)}<br>Stock has been updated automatically.
      </p>
      <div class="flex justify-center gap-2 pt-2">
        <button class="btn btn-secondary" onclick="closeModal()">New Sale</button>
        <button class="btn btn-primary" id="btn-print-now">Print Invoice</button>
      </div>
    </div>
  `, 'max-w-sm');

  document.getElementById('btn-print-now').addEventListener('click', () => {
    closeModal();
    printInvoice(invoice);
  });
}

function resetSale() {
  cart = [];
  selectedProduct = null;
  document.getElementById('product-search').value = '';
  document.getElementById('unit-select').innerHTML = '';
  document.getElementById('unit-select').disabled = true;
  document.getElementById('qty-input').disabled = true;
  document.getElementById('price-input').value = '';
  document.getElementById('price-input').disabled = true;
  document.getElementById('btn-add-item').disabled = true;
  document.getElementById('discount-value').value = 0;
  document.getElementById('price-source').textContent = '';
  renderCart();
}
