import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Wallet,
  UserPlus,
  ArrowLeft,
  Receipt,
  Check,
  Edit2,
  Trash2,
  Printer,
  ChevronRight,
  Search,
  Loader2
} from 'lucide-react';
import { api } from '../services/api.js';
import { printDirectBill } from '../services/printService.js';

export default function OldBalanceTab({
  settings,
  onRefreshCustomers,
  showToast
}) {
  const getTodayIso = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  const [customers, setCustomers] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState(null);

  // Add / Edit unique customer
  const [showCustForm, setShowCustForm] = useState(false);
  const [editingCustId, setEditingCustId] = useState(null);
  const [custForm, setCustForm] = useState({ name: '', phone: '' });
  const [custError, setCustError] = useState('');
  const [isSavingCust, setIsSavingCust] = useState(false);
  const custLockRef = useRef(false);

  // Detail state
  const [detailData, setDetailData] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Amount given (payment to reduce old balance)
  const [payForm, setPayForm] = useState({
    date: getTodayIso(),
    amount: '',
    paymentMode: 'Cash',
    note: ''
  });
  const [isSavingPay, setIsSavingPay] = useState(false);
  const [deletingPayId, setDeletingPayId] = useState(null);
  const payLockRef = useRef(false);

  const loadCustomers = useCallback(async () => {
    try {
      setLoadingList(true);
      const data = await api.getCustomers();
      setCustomers(data.customers || []);
    } catch (err) {
      showToast?.('Failed to load customers: ' + err.message);
    } finally {
      setLoadingList(false);
    }
  }, [showToast]);

  const loadCustomerDetail = useCallback(
    async (custId) => {
      if (!custId) return;
      try {
        setLoadingDetail(true);
        const data = await api.getCustomerDetails(custId);
        setDetailData(data);
      } catch (err) {
        showToast?.('Failed to load customer details: ' + err.message);
      } finally {
        setLoadingDetail(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  useEffect(() => {
    if (selectedCustomerId) {
      loadCustomerDetail(selectedCustomerId);
    }
  }, [selectedCustomerId, loadCustomerDetail]);

  const normalizeKey = (val) =>
    String(val || '')
      .trim()
      .replace(/\s+/g, ' ')
      .toLowerCase();

  const duplicateCustomerMatch = custForm.name.trim()
    ? customers.find(
        (c) => c.customerKey === normalizeKey(custForm.name) && c.id !== editingCustId
      )
    : null;

  const handleSaveCustomer = async (e) => {
    e.preventDefault();
    if (custLockRef.current || isSavingCust) return;
    setCustError('');

    const cleanName = custForm.name.trim().replace(/\s+/g, ' ');
    if (!cleanName) {
      setCustError('Please enter a valid customer name.');
      return;
    }
    if (duplicateCustomerMatch) {
      setCustError(
        `Customer "${duplicateCustomerMatch.customerName}" already exists! Customer name must be unique.`
      );
      return;
    }

    try {
      custLockRef.current = true;
      setIsSavingCust(true);
      if (editingCustId) {
        await api.updateCustomer(editingCustId, { name: cleanName, phone: custForm.phone.trim() });
        showToast?.(`Customer "${cleanName}" updated!`);
      } else {
        await api.createCustomer({ name: cleanName, phone: custForm.phone.trim() });
        showToast?.(`Customer "${cleanName}" added!`);
      }
      setCustForm({ name: '', phone: '' });
      setEditingCustId(null);
      setShowCustForm(false);
      await loadCustomers();
      await onRefreshCustomers?.();
    } catch (err) {
      setCustError(err.message);
    } finally {
      custLockRef.current = false;
      setIsSavingCust(false);
    }
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    if (payLockRef.current || isSavingPay) return;
    const customerName = detailData?.customer?.name;
    if (!customerName) return;

    if (!payForm.amount || isNaN(Number(payForm.amount)) || Number(payForm.amount) <= 0) {
      alert('Please enter a valid amount greater than 0');
      return;
    }

    try {
      payLockRef.current = true;
      setIsSavingPay(true);
      await api.addCustomerPayment({
        customerName,
        date: payForm.date,
        amount: Number(payForm.amount),
        paymentMode: payForm.paymentMode,
        note: payForm.note.trim()
      });
      showToast?.(`₹${payForm.amount} received from ${customerName}!`);
      setPayForm({
        date: getTodayIso(),
        amount: '',
        paymentMode: payForm.paymentMode,
        note: ''
      });
      await Promise.all([loadCustomerDetail(selectedCustomerId), onRefreshCustomers?.()]);
    } catch (err) {
      alert('Error recording payment: ' + err.message);
    } finally {
      payLockRef.current = false;
      setIsSavingPay(false);
    }
  };

  const handleDeletePayment = async (id) => {
    if (deletingPayId) return;
    if (!window.confirm('Delete this payment record?')) return;
    try {
      setDeletingPayId(id);
      await api.deleteCustomerPayment(id);
      showToast?.('Payment record deleted!');
      await Promise.all([loadCustomerDetail(selectedCustomerId), onRefreshCustomers?.()]);
    } catch (err) {
      alert('Error deleting payment: ' + err.message);
    } finally {
      setDeletingPayId(null);
    }
  };

  // =========================================================
  // VIEW 2: INSIDE SELECTED CUSTOMER'S OLD BALANCE & BILLS PAGE
  // =========================================================
  if (selectedCustomerId) {
    const customer = detailData?.customer;
    const bills = detailData?.bills || [];
    const payments = detailData?.payments || [];
    const summary = detailData?.summary || {
      billsCount: 0,
      totalBilled: 0,
      totalGiven: 0,
      balance: 0
    };

    return (
      <div style={{ width: '100%' }}>
        <div
          className="subview-card"
          style={{
            marginBottom: '20px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '14px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-tab-item"
              style={{ padding: '8px 14px', fontSize: '13.5px' }}
              onClick={() => {
                setSelectedCustomerId(null);
                setDetailData(null);
                loadCustomers();
              }}
            >
              <ArrowLeft size={16} />
              Back to Customers
            </button>

            <div>
              <h2 style={{ fontSize: '22px', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                {customer ? customer.name : 'Loading...'}
              </h2>
              {customer?.phone && (
                <div style={{ fontSize: '13px', color: '#64748b', marginTop: '2px' }}>
                  📞 {customer.phone}
                </div>
              )}
            </div>
          </div>

          <div style={{ fontSize: '13px', color: '#64748b', fontWeight: 600 }}>
            Total Bills: <strong>{summary.billsCount}</strong>
          </div>
        </div>

        {/* 3 Per-Customer Summary Cards */}
        <div className="sales-cards-grid">
          <div className="sales-metric-card sales-card-blue">
            <div className="sales-card-label">TOTAL BILLED AMOUNT</div>
            <div className="sales-card-value">₹{Number(summary.totalBilled).toFixed(2)}</div>
            <div className="sales-card-sub">{summary.billsCount} Bill(s)</div>
            <div className="sales-card-circle"></div>
          </div>

          <div className="sales-metric-card sales-card-purple">
            <div className="sales-card-label">TOTAL AMOUNT GIVEN</div>
            <div className="sales-card-value">₹{Number(summary.totalGiven).toFixed(2)}</div>
            <div className="sales-card-sub">Paid on bills + Old balance payments</div>
            <div className="sales-card-circle"></div>
          </div>

          <div
            className="sales-metric-card"
            style={{
              background: summary.balance > 0 ? '#dc2626' : '#0ea769'
            }}
          >
            <div className="sales-card-label">OLD BALANCE AMOUNT</div>
            <div className="sales-card-value">₹{Number(summary.balance).toFixed(2)}</div>
            <div className="sales-card-sub">
              {summary.balance > 0 ? 'Balance to Receive' : 'All Clear / Settled'}
            </div>
            <div className="sales-card-circle"></div>
          </div>
        </div>

        {loadingDetail && !detailData ? (
          <div className="panel-card" style={{ textAlign: 'center', padding: '40px' }}>
            Loading customer details...
          </div>
        ) : (
          <div className="attendance-detail-grid">
            {/* LEFT PANEL: CUSTOMER'S OLD BILLS */}
            <div className="panel-card">
              <h3
                style={{
                  fontSize: '17px',
                  fontWeight: 800,
                  color: '#1e293b',
                  marginBottom: '14px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}
              >
                <Receipt size={20} style={{ color: '#2563eb' }} />
                Old Bills ({bills.length})
              </h3>

              <div className="billing-table-wrapper" style={{ marginBottom: 0 }}>
                <table className="billing-table">
                  <thead>
                    <tr>
                      <th>BILL NO &amp; DATE</th>
                      <th>ITEMS</th>
                      <th>TOTAL</th>
                      <th>GIVEN</th>
                      <th>BAL</th>
                      <th style={{ textAlign: 'center' }}>PRINT</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bills.map((bill) => {
                      const total = Number(bill.subtotal ?? bill.grandTotal ?? 0);
                      const paid = Number(bill.amountPaid || 0);
                      const bal = Number((total - paid).toFixed(2));
                      return (
                        <tr key={bill.id}>
                          <td>
                            <strong style={{ color: '#1e293b', fontSize: '13.5px' }}>
                              {bill.billNumber}
                            </strong>
                            <div style={{ fontSize: '11.5px', color: '#64748b' }}>{bill.date}</div>
                          </td>
                          <td style={{ fontSize: '12.5px', color: '#334155' }}>
                            {(bill.items || []).map((it, i) => (
                              <div key={i}>
                                {it.nameEn} ({it.quantity} {it.unitEn || ''})
                              </div>
                            ))}
                          </td>
                          <td>
                            <strong>₹{total.toFixed(2)}</strong>
                          </td>
                          <td style={{ color: '#16a34a', fontWeight: 600 }}>₹{paid.toFixed(2)}</td>
                          <td>
                            <strong style={{ color: bal > 0 ? '#dc2626' : '#15803d' }}>
                              ₹{bal.toFixed(2)}
                            </strong>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <button
                              type="button"
                              className="btn-action-reprint"
                              style={{ padding: '4px 8px' }}
                              onClick={() => printDirectBill(bill, settings)}
                              title="Reprint Bill"
                            >
                              <Printer size={12} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}

                    {bills.length === 0 && (
                      <tr>
                        <td colSpan="6" style={{ textAlign: 'center', padding: '24px', color: '#94a3b8' }}>
                          No bills for this customer yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* RIGHT PANEL: AMOUNT GIVEN TO REDUCE OLD BALANCE */}
            <div className="panel-card">
              <h3
                style={{
                  fontSize: '17px',
                  fontWeight: 800,
                  color: '#1e293b',
                  marginBottom: '14px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}
              >
                <Wallet size={20} style={{ color: '#7c3aed' }} />
                Amount Given (Receive Old Balance)
              </h3>

              <form
                onSubmit={handleRecordPayment}
                style={{
                  background: '#f8fafc',
                  padding: '16px',
                  borderRadius: '8px',
                  border: '1px solid #e2e8f0',
                  marginBottom: '18px'
                }}
              >
                <div className="form-grid-2">
                  <div className="meta-field-group">
                    <label className="meta-label">Date *</label>
                    <input
                      type="date"
                      className="clean-input"
                      value={payForm.date}
                      onChange={(e) => setPayForm({ ...payForm, date: e.target.value })}
                      required
                    />
                  </div>

                  <div className="meta-field-group">
                    <label className="meta-label" style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>Amount Given (₹) *</span>
                      {summary.balance > 0 && (
                        <button
                          type="button"
                          style={{
                            background: 'none',
                            border: 'none',
                            color: '#2563eb',
                            fontSize: '12px',
                            fontWeight: 700,
                            cursor: 'pointer'
                          }}
                          onClick={() =>
                            setPayForm((p) => ({ ...p, amount: String(summary.balance) }))
                          }
                        >
                          Fill Full (₹{summary.balance})
                        </button>
                      )}
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      className="clean-input"
                      placeholder="e.g. 500"
                      value={payForm.amount}
                      onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div className="meta-field-group" style={{ marginBottom: '14px' }}>
                  <label className="meta-label">Payment Mode</label>
                  <div className="status-pills-row">
                    {['Cash', 'GPay', 'PhonePe'].map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        className={`payment-mode-btn ${
                          payForm.paymentMode === mode
                            ? mode === 'GPay'
                              ? 'active-gpay'
                              : mode === 'PhonePe'
                                ? 'active-phonepe'
                                : 'active-cash'
                            : ''
                        }`}
                        onClick={() => setPayForm({ ...payForm, paymentMode: mode })}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="meta-field-group" style={{ marginBottom: '14px' }}>
                  <label className="meta-label">Note (Optional)</label>
                  <input
                    type="text"
                    className="clean-input"
                    placeholder="e.g. Old balance paid"
                    value={payForm.note}
                    onChange={(e) => setPayForm({ ...payForm, note: e.target.value })}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="submit"
                    className="btn-new-bill"
                    disabled={isSavingPay}
                    style={{ padding: '9px 18px', backgroundColor: '#7c3aed' }}
                  >
                    {isSavingPay ? <Loader2 size={16} className="spin" /> : <Check size={16} />}
                    {isSavingPay ? 'Saving...' : `Save Amount Given (${payForm.paymentMode})`}
                  </button>
                </div>
              </form>

              <h4 style={{ fontSize: '14px', fontWeight: 700, color: '#475569', marginBottom: '10px' }}>
                Old Balance Payments Received ({payments.length})
              </h4>
              <div className="billing-table-wrapper" style={{ marginBottom: 0 }}>
                <table className="billing-table">
                  <thead>
                    <tr>
                      <th>DATE</th>
                      <th>AMOUNT</th>
                      <th>MODE</th>
                      <th>NOTE</th>
                      <th style={{ textAlign: 'center' }}>ACTION</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td style={{ fontWeight: 600 }}>{p.date}</td>
                        <td>
                          <strong style={{ color: '#16a34a' }}>₹{Number(p.amount).toFixed(2)}</strong>
                        </td>
                        <td>
                          <span
                            className={`badge-pill ${
                              p.paymentMode === 'GPay'
                                ? 'badge-gpay'
                                : p.paymentMode === 'PhonePe'
                                  ? 'badge-phonepe'
                                  : 'badge-cash'
                            }`}
                          >
                            {p.paymentMode}
                          </span>
                        </td>
                        <td style={{ color: '#475569', fontSize: '13px' }}>{p.note || '-'}</td>
                        <td style={{ textAlign: 'center' }}>
                          <button
                            type="button"
                            className="btn-remove-row"
                            disabled={deletingPayId === p.id}
                            style={{ padding: '4px 8px' }}
                            onClick={() => handleDeletePayment(p.id)}
                          >
                            {deletingPayId === p.id ? <Loader2 size={12} className="spin" /> : <Trash2 size={12} />}
                          </button>
                        </td>
                      </tr>
                    ))}

                    {payments.length === 0 && (
                      <tr>
                        <td colSpan="5" style={{ textAlign: 'center', padding: '24px', color: '#94a3b8' }}>
                          No old balance payments recorded yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================
  // VIEW 1: SEPARATE BOX / CARD PER CUSTOMER
  // =========================================================
  const filteredCustomers = customers.filter((c) => {
    const q = searchQuery.toLowerCase().trim();
    return !q || c.customerName.toLowerCase().includes(q) || (c.phone && c.phone.includes(q));
  });

  return (
    <div className="subview-card">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '20px',
          flexWrap: 'wrap',
          gap: '12px'
        }}
      >
        <div>
          <h2 className="subview-title" style={{ marginBottom: '4px' }}>
            <Wallet size={22} style={{ color: 'var(--primary-blue)' }} />
            Old Balance (வாடிக்கையாளர் பழைய பாக்கி)
          </h2>
          <p style={{ fontSize: '13.5px', color: '#64748b' }}>
            Click on any customer box to view their old bills, total balance, and enter amount given.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ width: '240px', position: 'relative' }}>
            <Search
              size={15}
              style={{
                position: 'absolute',
                left: '12px',
                top: '50%',
                transform: 'translateY(-50%)',
                color: '#94a3b8'
              }}
            />
            <input
              type="text"
              className="clean-input"
              style={{ paddingLeft: '36px' }}
              placeholder="Search customer..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <button
            type="button"
            className="btn-new-bill"
            onClick={() => {
              setEditingCustId(null);
              setCustForm({ name: '', phone: '' });
              setCustError('');
              setShowCustForm((v) => !v);
            }}
          >
            <UserPlus size={16} />
            {showCustForm ? 'Close' : '+ Add Customer'}
          </button>
        </div>
      </div>

      {/* Add / Edit Unique Customer Form */}
      {showCustForm && (
        <form
          onSubmit={handleSaveCustomer}
          style={{
            background: '#eff6ff',
            padding: '16px',
            borderRadius: '8px',
            border: '1.5px solid #93c5fd',
            marginBottom: '20px'
          }}
        >
          <div style={{ fontSize: '14.5px', fontWeight: 700, color: '#1e293b', marginBottom: '12px' }}>
            {editingCustId ? 'Update Unique Customer' : 'Add New Unique Customer'}
          </div>
          <div className="form-grid-2">
            <div className="meta-field-group">
              <label className="meta-label">Customer Name (Unique) *</label>
              <input
                type="text"
                className="clean-input"
                placeholder="e.g. Ravi"
                value={custForm.name}
                onChange={(e) => {
                  setCustForm({ ...custForm, name: e.target.value });
                  setCustError('');
                }}
                required
              />
              {duplicateCustomerMatch && (
                <div style={{ fontSize: '12px', color: '#dc2626', fontWeight: 700, marginTop: '3px' }}>
                  ⚠️ &quot;{duplicateCustomerMatch.customerName}&quot; already exists! Duplicate not allowed.
                </div>
              )}
            </div>

            <div className="meta-field-group">
              <label className="meta-label">Phone Number (Optional)</label>
              <input
                type="text"
                className="clean-input"
                placeholder="e.g. 9876543210"
                value={custForm.phone}
                onChange={(e) => setCustForm({ ...custForm, phone: e.target.value })}
              />
            </div>
          </div>

          {custError && (
            <div
              style={{
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#b91c1c',
                padding: '8px 12px',
                borderRadius: '6px',
                fontSize: '13px',
                fontWeight: 600,
                marginBottom: '12px'
              }}
            >
              {custError}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button
              type="button"
              className="btn-clear-bill"
              style={{ padding: '8px 16px', fontSize: '13px' }}
              onClick={() => {
                setShowCustForm(false);
                setEditingCustId(null);
                setCustError('');
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-new-bill"
              disabled={isSavingCust || Boolean(duplicateCustomerMatch)}
            >
              {isSavingCust ? <Loader2 size={16} className="spin" /> : <Check size={16} />}
              {isSavingCust
                ? editingCustId
                  ? 'Updating...'
                  : 'Adding...'
                : editingCustId
                  ? 'Update Customer'
                  : 'Save Customer'}
            </button>
          </div>
        </form>
      )}

      {/* Customer Boxes Grid */}
      {filteredCustomers.length > 0 ? (
        <div className="staff-cards-grid">
          {filteredCustomers.map((c) => (
            <div
              key={c.customerKey}
              className="staff-person-card"
              onClick={() => {
                if (c.id) setSelectedCustomerId(c.id);
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && c.id) {
                  e.preventDefault();
                  setSelectedCustomerId(c.id);
                }
              }}
            >
              <div className="staff-card-top">
                <div>
                  <div className="staff-card-name">
                    <span>{c.customerName}</span>
                    <ChevronRight size={18} style={{ color: '#2563eb' }} />
                  </div>
                  {c.phone && (
                    <div style={{ fontSize: '12.5px', color: '#64748b', marginTop: '3px' }}>
                      📞 {c.phone}
                    </div>
                  )}
                </div>

                {c.id && (
                  <button
                    type="button"
                    className="btn-tab-item"
                    style={{ padding: '5px 8px' }}
                    title="Edit Customer"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingCustId(c.id);
                      setCustForm({ name: c.customerName, phone: c.phone || '' });
                      setCustError('');
                      setShowCustForm(true);
                    }}
                  >
                    <Edit2 size={13} />
                  </button>
                )}
              </div>

              <div className="staff-card-stats">
                <div className="staff-stat-item">
                  <span className="staff-stat-label">Bills</span>
                  <span className="staff-stat-val" style={{ color: '#0f172a' }}>
                    {c.billsCount}
                  </span>
                </div>

                <div className="staff-stat-item">
                  <span className="staff-stat-label">Total Billed</span>
                  <span className="staff-stat-val" style={{ color: '#2563eb' }}>
                    ₹{Number(c.totalBilled || 0).toFixed(2)}
                  </span>
                </div>

                <div className="staff-stat-item">
                  <span className="staff-stat-label">Amount Given</span>
                  <span className="staff-stat-val" style={{ color: '#7c3aed' }}>
                    ₹{Number(c.totalPaid || 0).toFixed(2)}
                  </span>
                </div>

                <div className="staff-stat-item">
                  <span className="staff-stat-label">Old Balance</span>
                  <span
                    className="staff-stat-val"
                    style={{ color: c.balance > 0 ? '#dc2626' : '#15803d' }}
                  >
                    ₹{Number(c.balance || 0).toFixed(2)}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        !loadingList && (
          <div
            style={{
              textAlign: 'center',
              padding: '44px 20px',
              color: '#94a3b8',
              background: '#f8fafc',
              borderRadius: '10px',
              border: '1px dashed #cbd5e1'
            }}
          >
            No named customers yet. Enter a Customer Name on a bill or click &quot;+ Add Customer&quot; above.
          </div>
        )
      )}
    </div>
  );
}
