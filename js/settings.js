/* settings.js — store settings, backup/restore, sample data, reset */

'use strict';

const DATA_KEYS = ['products', 'customers', 'customerPrices', 'sales', 'stockMovements', 'settings'];

document.addEventListener('DOMContentLoaded', () => {
  // Fill form with current settings
  const s = DB.settings();
  const form = document.getElementById('settings-form');
  ['storeName', 'phone', 'address', 'currency', 'lowStockThreshold', 'invoiceNote'].forEach((k) => {
    form.elements[k].value = s[k];
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    DB.saveSettings({
      storeName: fd.get('storeName').trim() || 'Karyana Store',
      phone: fd.get('phone').trim(),
      address: fd.get('address').trim(),
      currency: fd.get('currency').trim() || 'Rs',
      lowStockThreshold: Number(fd.get('lowStockThreshold')) || 10,
      invoiceNote: fd.get('invoiceNote').trim()
    });
    toast('Settings saved');
    renderLayout(); // refresh store name in sidebar
  });

  document.getElementById('btn-backup').addEventListener('click', downloadBackup);
  document.getElementById('btn-restore').addEventListener('click', () =>
    document.getElementById('file-restore').click());
  document.getElementById('file-restore').addEventListener('change', restoreBackup);
  document.getElementById('btn-sample').addEventListener('click', loadSampleData);
  document.getElementById('btn-reset').addEventListener('click', clearAllData);
});

/* ---------- Backup / restore ---------- */
function downloadBackup() {
  const data = {};
  DATA_KEYS.forEach((k) => { data[k] = Store.get(k); });
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `karyana-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
  toast('Backup downloaded');
}

function restoreBackup(e) {
  const file = e.target.files[0];
  if (!file) return;
  if (!confirm('Restoring will overwrite ALL current data. Continue?')) { e.target.value = ''; return; }

  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      DATA_KEYS.forEach((k) => {
        if (data[k] !== undefined && data[k] !== null) Store.set(k, data[k]);
      });
      toast('Backup restored');
      setTimeout(() => location.reload(), 800);
    } catch (err) {
      toast('Invalid backup file', 'error');
    }
  };
  reader.readAsText(file);
  e.target.value = '';
}

/* ---------- Sample data ---------- */
function loadSampleData() {
  if (DB.products().length && !confirm('This adds demo data on top of existing data. Continue?')) return;

  const mk = (name, category, purchase, def, baseUnit, stock, units) => ({
    id: uid(), name, category, purchasePrice: purchase, defaultPrice: def,
    barcode: '', baseUnit, stock,
    units: units.map(([n, p, f]) => ({ id: uid(), name: n, price: p, factor: f }))
  });

  const products = DB.products().concat([
    mk('Sugar', 'Grocery', 150, 170, 'KG', 100,
      [['250 Gram', 45, 0.25], ['500 Gram', 88, 0.5], ['1 KG', 170, 1], ['5 KG', 840, 5]]),
    mk('Cooking Oil', 'Oil', 480, 530, 'Litre', 60,
      [['500 ml', 270, 0.5], ['1 Litre', 530, 1], ['5 Litre', 2600, 5]]),
    mk('Basmati Rice', 'Grocery', 280, 320, 'KG', 80,
      [['1 KG', 320, 1], ['5 KG', 1575, 5], ['25 KG', 7700, 25]]),
    mk('Wheat Flour (Atta)', 'Grocery', 95, 110, 'KG', 200,
      [['1 KG', 110, 1], ['10 KG', 1080, 10], ['20 KG', 2120, 20]]),
    mk('Red Chilli Powder', 'Spices', 900, 1050, 'KG', 15,
      [['50 Gram', 55, 0.05], ['100 Gram', 108, 0.1], ['250 Gram', 265, 0.25]]),
    mk('Black Tea', 'Beverages', 1500, 1700, 'KG', 8,
      [['95 Gram', 170, 0.095], ['190 Gram', 330, 0.19], ['475 Gram', 800, 0.475]])
  ]);
  DB.saveProducts(products);

  const customers = DB.customers().concat([
    { id: uid(), name: 'Ahmed General Store', phone: '0300-1234567', address: 'Main Bazaar, Lahore', type: 'Wholesale' },
    { id: uid(), name: 'Bilal Karyana', phone: '0321-7654321', address: 'Model Town, Lahore', type: 'Wholesale' },
    { id: uid(), name: 'Mrs. Fatima', phone: '0333-1112223', address: 'Street 5, Gulberg', type: 'Retail' },
    { id: uid(), name: 'Usman Sahib', phone: '0345-9998887', address: 'DHA Phase 2', type: 'Retail' }
  ]);
  DB.saveCustomers(customers);

  // Sample customer-specific prices for the first wholesale customer
  const sugar = products.find((p) => p.name === 'Sugar');
  const oil = products.find((p) => p.name === 'Cooking Oil');
  const wholesale = customers.find((c) => c.type === 'Wholesale');
  if (sugar && oil && wholesale) {
    const prices = DB.prices();
    prices[wholesale.id] = Object.assign(prices[wholesale.id] || {}, {
      [`${sugar.id}|${sugar.units[2].id}`]: 165,   // Sugar 1 KG
      [`${oil.id}|${oil.units[1].id}`]: 520        // Oil 1 Litre
    });
    DB.savePrices(prices);
  }

  toast('Sample data loaded');
  setTimeout(() => location.reload(), 800);
}

/* ---------- Reset ---------- */
function clearAllData() {
  if (!confirm('This will permanently DELETE ALL DATA. Are you sure?')) return;
  if (!confirm('Last chance — this cannot be undone. Delete everything?')) return;
  DATA_KEYS.forEach((k) => localStorage.removeItem(k));
  toast('All data cleared');
  setTimeout(() => location.reload(), 800);
}
