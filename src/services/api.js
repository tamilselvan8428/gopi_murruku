const DEFAULT_BACKEND_URL = 'https://gopi-murruku.onrender.com';
const rawBase = (import.meta.env.VITE_API_URL || DEFAULT_BACKEND_URL).trim();
const API_BASE = `${rawBase.replace(/\/+$/, '').replace(/\/api$/, '')}/api`;

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    },
    ...options
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  // Health
  health: () => request('/health'),

  // Products (no stock maintenance)
  getProducts: () => request('/products'),
  addProduct: (prod) => request('/products', { method: 'POST', body: JSON.stringify(prod) }),
  updateProduct: (id, updates) => request(`/products/${id}`, { method: 'PUT', body: JSON.stringify(updates) }),
  deleteProduct: (id) => request(`/products/${id}`, { method: 'DELETE' }),

  // Bills
  getBills: () => request('/bills'),
  getNextBillNumber: () => request('/bills/next-number'),
  createBill: (bill) => request('/bills', { method: 'POST', body: JSON.stringify(bill) }),
  updateBill: (id, bill) => request(`/bills/${id}`, { method: 'PUT', body: JSON.stringify(bill) }),
  deleteBill: (id) => request(`/bills/${id}`, { method: 'DELETE' }),
  purgeOldBills: () => request('/bills/purge/old', { method: 'DELETE' }),

  // Customers & Old Balance
  getCustomers: () => request('/customers'),
  getCustomerDetails: (id) => request(`/customers/${id}/details`),
  createCustomer: (data) =>
    request('/customers', { method: 'POST', body: JSON.stringify(data) }),
  updateCustomer: (id, data) =>
    request(`/customers/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteCustomer: (id) =>
    request(`/customers/${id}`, { method: 'DELETE' }),
  getCustomerBalance: (name, excludeBillId = '') =>
    request(
      `/customers/balance?name=${encodeURIComponent(name || '')}${
        excludeBillId ? `&excludeBillId=${encodeURIComponent(excludeBillId)}` : ''
      }`
    ),
  addCustomerPayment: (data) =>
    request('/customers/payment', { method: 'POST', body: JSON.stringify(data) }),
  deleteCustomerPayment: (id) =>
    request(`/customers/payment/${id}`, { method: 'DELETE' }),

  // Staff & Attendance
  getStaffList: () => request('/staff'),
  createStaff: (data) => request('/staff', { method: 'POST', body: JSON.stringify(data) }),
  updateStaff: (id, data) => request(`/staff/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteStaff: (id) => request(`/staff/${id}`, { method: 'DELETE' }),
  getStaffDetails: (id, month = '') =>
    request(`/staff/${id}/details${month ? `?month=${encodeURIComponent(month)}` : ''}`),

  addAttendance: (staffId, data) =>
    request(`/staff/${staffId}/attendance`, { method: 'POST', body: JSON.stringify(data) }),
  updateAttendance: (staffId, entryId, data) =>
    request(`/staff/${staffId}/attendance/${entryId}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteAttendance: (staffId, entryId) =>
    request(`/staff/${staffId}/attendance/${entryId}`, { method: 'DELETE' }),

  addPayment: (staffId, data) =>
    request(`/staff/${staffId}/payments`, { method: 'POST', body: JSON.stringify(data) }),
  updatePayment: (staffId, paymentId, data) =>
    request(`/staff/${staffId}/payments/${paymentId}`, { method: 'PUT', body: JSON.stringify(data) }),
  deletePayment: (staffId, paymentId) =>
    request(`/staff/${staffId}/payments/${paymentId}`, { method: 'DELETE' }),

  // Settings & Backup
  getSettings: () => request('/settings'),
  updateSettings: (data) => request('/settings', { method: 'PUT', body: JSON.stringify(data) }),
  exportBackup: () => request('/settings/backup'),
  restoreBackup: (data) => request('/settings/backup/restore', { method: 'POST', body: JSON.stringify(data) })
};

export function exportBillsToCSV(bills) {
  if (!bills || bills.length === 0) return false;
  let csv = '\uFEFF';
  csv += 'பில் எண் (Bill No),தேதி (Date),நேரம் (Time),வாடிக்கையாளர் (Customer),மொத்தம் (Subtotal),தள்ளுபடி (Discount),வரி (Tax),நிகர தொகை (Grand Total),பணம் செலுத்திய முறை (Payment Mode)\n';
  bills.forEach((b) => {
    csv += `"${b.billNumber}","${b.date}","${b.time}","${b.customerName || ''}","${b.subtotal}","${b.discount || 0}","${b.taxAmount || 0}","${b.grandTotal}","${b.paymentMode || 'cash'}"\n`;
  });

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `gopi_murukku_sales_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  return true;
}
