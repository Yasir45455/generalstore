/* customers.js — customer CRUD + CSV export */

'use strict';

let customerSearch = '';

document.addEventListener('DOMContentLoaded', () => {
  renderCustomers();

  document.getElementById('search').addEventListener('input', (e) => {
    customerSearch = e.target.value.toLowerCase();
    renderCustomers();
  });
  document.getElementById('btn-add').addEventListener('click', () => openCustomerModal());
  document.getElementById('btn-export').addEventListener('click', exportCustomers);
});

function renderCustomers() {
  const customers = DB.customers().filter((c) => {
    if (!customerSearch) return true;
    return [c.name, c.phone, c.address].join(' ').toLowerCase().includes(customerSearch);
  });

  document.getElementById('customer-rows').innerHTML = customers.length
    ? customers.map((c) => `
      <tr>
        <td class="font-medium">${esc(c.name)}</td>
        <td>${esc(c.phone || '—')}</td>
        <td>${esc(c.address || '—')}</td>
        <td><span class="badge ${c.type === 'Wholesale' ? 'badge-blue' : 'badge-gray'}">${esc(c.type)}</span></td>
        <td class="text-right">
          <a class="btn btn-secondary btn-sm" href="pricing.html?customer=${c.id}">Prices</a>
          <button class="btn btn-secondary btn-sm" onclick="openCustomerModal('${c.id}')">Edit</button>
          <button class="btn btn-danger btn-sm" onclick="deleteCustomer('${c.id}')">Delete</button>
        </td>
      </tr>`).join('')
    : '<tr><td colspan="5" class="text-center text-slate-400 py-10">No customers found. Click "+ Add Customer" to get started.</td></tr>';
}

function openCustomerModal(id) {
  const c = id ? DB.customers().find((x) => x.id === id) : null;

  openModal(`
    <div class="px-6 py-4 border-b border-slate-200 flex justify-between items-center">
      <h2 class="font-semibold">${c ? 'Edit Customer' : 'Add Customer'}</h2>
      <button class="text-slate-400 hover:text-slate-600 text-xl leading-none" onclick="closeModal()">&times;</button>
    </div>
    <form id="customer-form" class="p-6 space-y-4">
      <div><label class="label">Name *</label>
        <input class="input" name="name" required value="${esc(c?.name || '')}"></div>
      <div><label class="label">Phone</label>
        <input class="input" name="phone" value="${esc(c?.phone || '')}" placeholder="03xx-xxxxxxx"></div>
      <div><label class="label">Address</label>
        <input class="input" name="address" value="${esc(c?.address || '')}"></div>
      <div><label class="label">Customer Type *</label>
        <select class="input" name="type">
          <option ${c?.type === 'Retail' ? 'selected' : ''}>Retail</option>
          <option ${c?.type === 'Wholesale' ? 'selected' : ''}>Wholesale</option>
        </select></div>
      <div class="flex justify-end gap-2 pt-2">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">${c ? 'Save Changes' : 'Add Customer'}</button>
      </div>
    </form>
  `, 'max-w-md');

  document.getElementById('customer-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const customers = DB.customers();
    const data = {
      name: fd.get('name').trim(),
      phone: fd.get('phone').trim(),
      address: fd.get('address').trim(),
      type: fd.get('type')
    };

    if (id) {
      const idx = customers.findIndex((x) => x.id === id);
      customers[idx] = { ...customers[idx], ...data };
      toast('Customer updated');
    } else {
      customers.push({ id: uid(), ...data });
      toast('Customer added');
    }
    DB.saveCustomers(customers);
    closeModal();
    renderCustomers();
  });
}

function deleteCustomer(id) {
  const c = DB.customers().find((x) => x.id === id);
  if (!confirm(`Delete "${c.name}"? Their custom prices will also be removed.`)) return;

  DB.saveCustomers(DB.customers().filter((x) => x.id !== id));

  const prices = DB.prices();
  delete prices[id];
  DB.savePrices(prices);

  toast('Customer deleted');
  renderCustomers();
}

function exportCustomers() {
  const rows = [['Name', 'Phone', 'Address', 'Type']];
  DB.customers().forEach((c) => rows.push([c.name, c.phone, c.address, c.type]));
  downloadCSV('customers.csv', rows);
  toast('Customers exported');
}
