import React, { useState } from 'react';
import { Edit2, Printer, Trash2, Sparkles, Database, Loader2 } from 'lucide-react';
import { printDirectBill } from '../services/printService.js';

export default function BillHistory({
  bills = [],
  settings,
  onDeleteBill,
  onEditBill,
  onPurgeOldBills
}) {
  const getTodayIso = () => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const [selectedDate, setSelectedDate] = useState(getTodayIso());
  const [deletingId, setDeletingId] = useState(null);
  const [isPurging, setIsPurging] = useState(false);

  const getFormattedSelectedDate = (isoStr) => {
    if (!isoStr) return '';
    const parts = isoStr.split('-');
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return isoStr;
  };

  const targetDateStr = getFormattedSelectedDate(selectedDate);

  const filteredBills = bills.filter((bill) => {
    if (!selectedDate) return true;
    return bill.date === targetDateStr || (bill.fullDateStr && bill.fullDateStr.includes(targetDateStr));
  });

  const totalAmount = filteredBills.reduce((sum, b) => sum + (Number(b.subtotal ?? b.grandTotal) || 0), 0);
  const billsCount = filteredBills.length;
  const averageBill = billsCount > 0 ? totalAmount / billsCount : 0;

  const formatDateTime = (bill) => {
    if (bill.fullDateStr) return bill.fullDateStr;
    const timeStr = bill.time || '12:00:00';
    return `${bill.date}, ${timeStr}`;
  };

  const handleDelete = async (bill) => {
    if (deletingId) return;
    if (window.confirm(`பில் எண்: ${bill.billNumber} ஐ நீக்க விரும்புகிறீர்களா? (Delete Bill ${bill.billNumber}?)`)) {
      if (onDeleteBill) {
        try {
          setDeletingId(bill.id);
          await onDeleteBill(bill.id);
        } finally {
          setDeletingId(null);
        }
      }
    }
  };

  const handlePurge = async () => {
    if (isPurging) return;
    if (window.confirm('3 மாதங்களுக்கு முந்தைய பழைய பில்களை நீக்க விரும்புகிறீர்களா?\n(Clear bills older than 3 months?)')) {
      if (onPurgeOldBills) {
        try {
          setIsPurging(true);
          await onPurgeOldBills();
        } finally {
          setIsPurging(false);
        }
      }
    }
  };

  return (
    <div className="history-container-card">
      <div className="history-header-row">
        <div>
          <h2 className="history-title-text" style={{ margin: 0 }}>Bill History</h2>
          <div
            style={{
              fontSize: '12px',
              color: '#16a34a',
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              marginTop: '3px',
              fontWeight: 600
            }}
          >
            <Database size={13} style={{ color: '#16a34a' }} />
            <span>MongoDB சேமிப்பகம் (Stored in MongoDB • Total Bills: {bills.length})</span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={handlePurge}
            disabled={isPurging}
            title="Clear bills older than 3 months"
            className="btn-tab-item"
          >
            {isPurging ? (
              <Loader2 size={13} className="spin" style={{ color: '#0284c7' }} />
            ) : (
              <Sparkles size={13} style={{ color: '#0284c7' }} />
            )}
            <span>{isPurging ? 'Cleaning...' : 'Clean 3+ Month Bills'}</span>
          </button>

          <input
            type="date"
            className="history-date-picker"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
          />

          {selectedDate ? (
            <button
              type="button"
              className="btn-tab-item"
              onClick={() => setSelectedDate('')}
              title="Show all dates"
            >
              Show All Dates
            </button>
          ) : (
            <button
              type="button"
              className="btn-tab-item"
              onClick={() => setSelectedDate(getTodayIso())}
            >
              Today Only
            </button>
          )}
        </div>
      </div>

      {/* Stat Cards */}
      <div className="history-stats-grid-3">
        <div className="stat-box-blue">
          <div className="stat-box-label">
            <span>◇</span> Total Sales Amount
          </div>
          <div className="stat-box-value">₹{totalAmount.toFixed(2)}</div>
          <div className="stat-box-subtitle">
            {selectedDate ? `Sales on ${targetDateStr}` : 'All time sales'}
          </div>
        </div>

        <div className="stat-box-green">
          <div className="stat-box-label">
            <span>📄</span> Bills Count
          </div>
          <div className="stat-box-value">{billsCount}</div>
          <div className="stat-box-subtitle">
            {selectedDate ? 'Transactions on date' : 'Total transactions'}
          </div>
        </div>

        <div className="stat-box-cyan">
          <div className="stat-box-label">
            <span>📈</span> Average Bill
          </div>
          <div className="stat-box-value">₹{averageBill.toFixed(2)}</div>
          <div className="stat-box-subtitle">Per transaction</div>
        </div>
      </div>

      {/* Table */}
      <div className="billing-table-wrapper" style={{ boxShadow: 'none' }}>
        <table className="billing-table">
          <thead>
            <tr>
              <th style={{ width: '15%' }}>BILL NO</th>
              <th style={{ width: '17%' }}>DATE</th>
              <th style={{ width: '15%' }}>CUSTOMER</th>
              <th style={{ width: '11%' }}>BILL AMT</th>
              <th style={{ width: '11%' }}>OLD BAL</th>
              <th style={{ width: '12%' }}>FINAL TOTAL</th>
              <th style={{ width: '19%' }}>ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {filteredBills.map((bill) => {
              const hasCust = Boolean(bill.customerKey);
              const itemsTotal = Number(bill.subtotal ?? bill.grandTotal ?? 0);
              const oldBal = Number(bill.previousBalance || 0);
              const finalTotal = Number(bill.netTotal ?? itemsTotal + oldBal);

              return (
                <tr key={bill.id}>
                  <td>
                    <strong style={{ color: '#1e293b', fontSize: '14px' }}>
                      {bill.billNumber}
                    </strong>
                    <div style={{ fontSize: '11.5px', color: '#64748b' }}>
                      {bill.items?.length || 0} item(s)
                    </div>
                  </td>
                  <td style={{ color: '#334155', fontSize: '13px' }}>{formatDateTime(bill)}</td>
                  <td>
                    {hasCust ? (
                      <strong style={{ color: '#2563eb' }}>{bill.customerName}</strong>
                    ) : (
                      <span style={{ color: '#64748b', fontSize: '13px' }}>Cash</span>
                    )}
                  </td>
                  <td>
                    <strong style={{ fontSize: '14.5px', color: '#1e293b' }}>
                      ₹{itemsTotal.toFixed(2)}
                    </strong>
                  </td>
                  <td style={{ color: oldBal > 0 ? '#d97706' : '#64748b', fontWeight: 600 }}>
                    {hasCust ? `₹${oldBal.toFixed(2)}` : '-'}
                  </td>
                  <td>
                    <strong style={{ fontSize: '15px', color: '#2563eb' }}>
                      ₹{finalTotal.toFixed(2)}
                    </strong>
                  </td>
                  <td>
                    <div className="history-actions-flex">
                      <button
                        className="btn-action-edit"
                        onClick={() => onEditBill && onEditBill(bill)}
                        title="Edit Bill"
                      >
                        <Edit2 size={13} />
                        Edit
                      </button>

                      <button
                        className="btn-action-reprint"
                        onClick={() => printDirectBill(bill, settings)}
                        title="Reprint Tamil Bill"
                      >
                        <Printer size={13} />
                        Reprint
                      </button>

                      <button
                        className="btn-action-delete"
                        disabled={deletingId === bill.id}
                        onClick={() => handleDelete(bill)}
                        title="Delete Bill"
                      >
                        {deletingId === bill.id ? <Loader2 size={13} className="spin" /> : <Trash2 size={13} />}
                        {deletingId === bill.id ? 'Deleting...' : 'Delete'}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}

            {filteredBills.length === 0 && (
              <tr>
                <td colSpan="7" style={{ textAlign: 'center', padding: '40px', color: '#94a3b8' }}>
                  தேர்ந்தெடுக்கப்பட்ட தேதியில் பில்கள் எதுவும் இல்லை (No bills found for selected date).
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
