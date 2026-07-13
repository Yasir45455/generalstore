/* pricing.js — assign customer-specific prices product-wise per unit */

'use strict';

let selectedCustomerId = '';
let pricingFilter = '';

document.addEventListener('DOMContentLoaded', () => {
  const select = document.getElementById('customer-select');
  const customers = DB.customers();

  select.innerHTML = '<option value="">— Select a customer —</option>' +
    customers.map((c) => `<option value="${c.id}">${esc(c.name)} (${esc(c.type)})</option>`).join('');

  // Preselect customer if linked from customers page (?customer=id)
  const param = new URLSearchParams(location.search).get('customer');
  if (param && customers.some((c) => c.id === param)) {
    select.value = param;
    selectedCustomerId = param;
  }

  select.addEventListener('change', () => {
    selectedCustomerId = select.value;
    renderPricing();
  });
  document.getElementById('filter').addEventListener('input', (e) => {
    pricingFilter = e.target.value.toLowerCase();
    renderPricing();
  });
  document.getElementById('btn-save').addEventListener('click', savePrices);

  renderPricing();
});

function renderPricing() {
  const card = document.getElementById('pricing-card');
  const info = document.getElementById('pricing-info');
  const saveBtn = document.getElementById('btn-save');

  if (!selectedCustomerId) {
    card.classList.add('hidden');
    saveBtn.classList.add('hidden');
    info.textContent = 'Select a customer to view and assign their prices. If no custom price is set, the default selling price is used automatically.';
    return;
  }

  const products = DB.products().filter((p) =>
    !pricingFilter || p.name.toLowerCase().includes(pricingFilter) || (p.category || '').toLowerCase().includes(pricingFilter));
  const custPrices = DB.prices()[selectedCustomerId] || {};

  const rows = [];
  products.forEach((p) => {
    (p.units || []).forEach((u, i) => {
      const key = `${p.id}|${u.id}`;
      const custom = custPrices[key];
      rows.push(`
        <tr>
          <td class="font-medium">${i === 0 ? esc(p.name) : ''}</td>
          <td>${esc(u.name)}</td>
          <td class="text-slate-500">${money(u.price)}</td>
          <td>
            <input type="number" min="0" step="0.01" class="input price-input" data-key="${key}"
              value="${custom ?? ''}" placeholder="Default (${u.price})">
          </td>
          <td>
            ${custom !== undefined ? '<span class="badge badge-blue">Custom</span>' : '<span class="badge badge-gray">Default</span>'}
          </td>
        </tr>`);
    });
  });

  document.getElementById('pricing-rows').innerHTML = rows.length
    ? rows.join('')
    : '<tr><td colspan="5" class="text-center text-slate-400 py-10">No products available. Add products first.</td></tr>';

  card.classList.remove('hidden');
  saveBtn.classList.remove('hidden');
  const count = Object.keys(custPrices).length;
  info.textContent = count
    ? `This customer has ${count} custom price(s). Leave a field empty to use the default price.`
    : 'No custom prices yet — leave a field empty to use the default price.';
}

/** Collects all inputs; empty inputs remove the custom price (default applies). */
function savePrices() {
  const prices = DB.prices();
  const custPrices = prices[selectedCustomerId] || {};

  document.querySelectorAll('.price-input').forEach((input) => {
    const key = input.dataset.key;
    const val = input.value.trim();
    if (val === '') {
      delete custPrices[key];
    } else {
      custPrices[key] = Number(val);
    }
  });

  prices[selectedCustomerId] = custPrices;
  DB.savePrices(prices);
  toast('Customer prices saved');
  renderPricing();
}
