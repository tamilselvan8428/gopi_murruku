import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Users,
  UserPlus,
  ArrowLeft,
  CalendarCheck,
  Wallet,
  Edit2,
  Trash2,
  ChevronRight,
  Check,
  Loader2
} from 'lucide-react';
import { api } from '../services/api.js';

export default function AttendanceSystem({ showToast }) {
  const getTodayIso = () => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  // Staff list state
  const [staffList, setStaffList] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [selectedStaffId, setSelectedStaffId] = useState(null);

  // Add / Edit staff form
  const [staffForm, setStaffForm] = useState({
    name: '',
    phone: '',
    defaultDailySalary: ''
  });
  const [editingStaffId, setEditingStaffId] = useState(null);
  const [showAddStaffForm, setShowAddStaffForm] = useState(false);

  // Staff detail state
  const [detailData, setDetailData] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [monthFilter, setMonthFilter] = useState(''); // '' = all time, 'YYYY-MM' = specific month

  // Attendance & Salary entry form
  const [attForm, setAttForm] = useState({
    date: getTodayIso(),
    status: 'Present',
    salaryAmount: '',
    note: ''
  });
  const [editingAttId, setEditingAttId] = useState(null);

  // Payment Given to Staff form
  const [payForm, setPayForm] = useState({
    date: getTodayIso(),
    amount: '',
    paymentMode: 'GPay',
    note: ''
  });
  const [editingPayId, setEditingPayId] = useState(null);

  // Loading states to prevent duplicate submissions / double clicks
  const [isSavingStaff, setIsSavingStaff] = useState(false);
  const [deletingStaffId, setDeletingStaffId] = useState(null);
  const [isSavingAtt, setIsSavingAtt] = useState(false);
  const [deletingAttId, setDeletingAttId] = useState(null);
  const [isSavingPay, setIsSavingPay] = useState(false);
  const [deletingPayId, setDeletingPayId] = useState(null);
  const staffLockRef = useRef(false);
  const attLockRef = useRef(false);
  const payLockRef = useRef(false);

  const loadStaffList = useCallback(async () => {
    try {
      setLoadingList(true);
      const data = await api.getStaffList();
      setStaffList(data);
    } catch (err) {
      showToast?.('Failed to load staff list: ' + err.message);
    } finally {
      setLoadingList(false);
    }
  }, [showToast]);

  const loadStaffDetails = useCallback(
    async (staffId, month = monthFilter) => {
      if (!staffId) return;
      try {
        setLoadingDetail(true);
        const data = await api.getStaffDetails(staffId, month);
        setDetailData(data);
        // Pre-fill salaryAmount when opening a fresh person
        if (!editingAttId && data?.staff) {
          setAttForm((prev) => ({
            ...prev,
            salaryAmount:
              prev.salaryAmount === '' ? String(data.staff.defaultDailySalary || 0) : prev.salaryAmount
          }));
        }
      } catch (err) {
        showToast?.('Failed to load staff details: ' + err.message);
      } finally {
        setLoadingDetail(false);
      }
    },
    [monthFilter, editingAttId, showToast]
  );

  useEffect(() => {
    loadStaffList();
  }, [loadStaffList]);

  useEffect(() => {
    if (selectedStaffId) {
      loadStaffDetails(selectedStaffId, monthFilter);
    }
  }, [selectedStaffId, monthFilter, loadStaffDetails]);

  const handleOpenPerson = (staff) => {
    setSelectedStaffId(staff.id);
    setEditingAttId(null);
    setEditingPayId(null);
    setAttForm({
      date: getTodayIso(),
      status: 'Present',
      salaryAmount: String(staff.defaultDailySalary || 0),
      note: ''
    });
    setPayForm({
      date: getTodayIso(),
      amount: '',
      paymentMode: 'GPay',
      note: ''
    });
  };

  const handleBackToList = () => {
    setSelectedStaffId(null);
    setDetailData(null);
    setMonthFilter('');
    loadStaffList();
  };

  // Staff CRUD
  const handleStaffSubmit = async (e) => {
    e.preventDefault();
    if (staffLockRef.current || isSavingStaff) return;
    if (!staffForm.name.trim()) {
      alert('Please enter staff person name');
      return;
    }

    try {
      staffLockRef.current = true;
      setIsSavingStaff(true);
      const payload = {
        name: staffForm.name.trim(),
        phone: staffForm.phone.trim(),
        defaultDailySalary: Number(staffForm.defaultDailySalary) || 0
      };

      if (editingStaffId) {
        await api.updateStaff(editingStaffId, payload);
        showToast?.(`"${payload.name}" updated!`);
      } else {
        await api.createStaff(payload);
        showToast?.(`"${payload.name}" added to staff list!`);
      }

      setStaffForm({ name: '', phone: '', defaultDailySalary: '' });
      setEditingStaffId(null);
      setShowAddStaffForm(false);
      await loadStaffList();
    } catch (err) {
      alert('Error saving staff: ' + err.message);
    } finally {
      staffLockRef.current = false;
      setIsSavingStaff(false);
    }
  };

  const handleEditStaff = (e, staff) => {
    e.stopPropagation();
    setEditingStaffId(staff.id);
    setStaffForm({
      name: staff.name,
      phone: staff.phone || '',
      defaultDailySalary: staff.defaultDailySalary || 0
    });
    setShowAddStaffForm(true);
  };

  const handleDeleteStaff = async (e, staff) => {
    e.stopPropagation();
    if (deletingStaffId) return;
    if (
      window.confirm(
        `Delete staff "${staff.name}" and all their attendance & payment records?`
      )
    ) {
      try {
        setDeletingStaffId(staff.id);
        await api.deleteStaff(staff.id);
        showToast?.(`"${staff.name}" deleted.`);
        await loadStaffList();
      } catch (err) {
        alert('Error deleting staff: ' + err.message);
      } finally {
        setDeletingStaffId(null);
      }
    }
  };

  // Attendance & Salary Entry CRUD
  const handleStatusSelect = (status) => {
    const base = Number(detailData?.staff?.defaultDailySalary || 0);
    let suggested = attForm.salaryAmount;
    if (!editingAttId) {
      if (status === 'Present') suggested = String(base);
      else if (status === 'Half Day') suggested = String(Math.round((base / 2) * 100) / 100);
      else if (status === 'Absent') suggested = '0';
    }
    setAttForm((prev) => ({ ...prev, status, salaryAmount: suggested }));
  };

  const handleAttendanceSubmit = async (e) => {
    e.preventDefault();
    if (attLockRef.current || isSavingAtt) return;
    if (!attForm.date) {
      alert('Please select a date');
      return;
    }
    if (attForm.salaryAmount === '' || isNaN(Number(attForm.salaryAmount)) || Number(attForm.salaryAmount) < 0) {
      alert('Please enter a valid salary amount');
      return;
    }

    try {
      attLockRef.current = true;
      setIsSavingAtt(true);
      const payload = {
        date: attForm.date,
        status: attForm.status,
        salaryAmount: Number(attForm.salaryAmount),
        note: attForm.note.trim()
      };

      if (editingAttId) {
        await api.updateAttendance(selectedStaffId, editingAttId, payload);
        showToast?.('Attendance & salary entry updated!');
        setEditingAttId(null);
      } else {
        await api.addAttendance(selectedStaffId, payload);
        showToast?.('Attendance & salary entry saved!');
      }

      const defaultSal = detailData?.staff?.defaultDailySalary || 0;
      setAttForm({
        date: getTodayIso(),
        status: 'Present',
        salaryAmount: String(defaultSal),
        note: ''
      });
      await loadStaffDetails(selectedStaffId, monthFilter);
    } catch (err) {
      alert('Error saving attendance: ' + err.message);
    } finally {
      attLockRef.current = false;
      setIsSavingAtt(false);
    }
  };

  const handleEditAttendance = (entry) => {
    setEditingAttId(entry.id);
    setAttForm({
      date: entry.date,
      status: entry.status,
      salaryAmount: String(entry.salaryAmount),
      note: entry.note || ''
    });
  };

  const handleDeleteAttendance = async (entryId) => {
    if (deletingAttId) return;
    if (!window.confirm('Delete this attendance & salary entry?')) return;
    try {
      setDeletingAttId(entryId);
      await api.deleteAttendance(selectedStaffId, entryId);
      showToast?.('Attendance entry deleted!');
      await loadStaffDetails(selectedStaffId, monthFilter);
    } catch (err) {
      alert('Error deleting entry: ' + err.message);
    } finally {
      setDeletingAttId(null);
    }
  };

  // Staff Payment (Amount Given with GPay / PhonePe / Cash) CRUD
  const handlePaymentSubmit = async (e) => {
    e.preventDefault();
    if (payLockRef.current || isSavingPay) return;
    if (!payForm.date) {
      alert('Please select a date');
      return;
    }
    if (!payForm.amount || isNaN(Number(payForm.amount)) || Number(payForm.amount) <= 0) {
      alert('Please enter a valid amount greater than 0');
      return;
    }

    try {
      payLockRef.current = true;
      setIsSavingPay(true);
      const payload = {
        date: payForm.date,
        amount: Number(payForm.amount),
        paymentMode: payForm.paymentMode, // 'GPay' | 'PhonePe' | 'Cash'
        note: payForm.note.trim()
      };

      if (editingPayId) {
        await api.updatePayment(selectedStaffId, editingPayId, payload);
        showToast?.(`Payment (${payload.paymentMode}) updated!`);
        setEditingPayId(null);
      } else {
        await api.addPayment(selectedStaffId, payload);
        showToast?.(`₹${payload.amount} given via ${payload.paymentMode} recorded!`);
      }

      setPayForm({
        date: getTodayIso(),
        amount: '',
        paymentMode: payForm.paymentMode,
        note: ''
      });
      await loadStaffDetails(selectedStaffId, monthFilter);
    } catch (err) {
      alert('Error saving payment: ' + err.message);
    } finally {
      payLockRef.current = false;
      setIsSavingPay(false);
    }
  };

  const handleEditPayment = (pay) => {
    setEditingPayId(pay.id);
    setPayForm({
      date: pay.date,
      amount: String(pay.amount),
      paymentMode: pay.paymentMode || 'GPay',
      note: pay.note || ''
    });
  };

  const handleDeletePayment = async (paymentId) => {
    if (deletingPayId) return;
    if (!window.confirm('Delete this payment record?')) return;
    try {
      setDeletingPayId(paymentId);
      await api.deletePayment(selectedStaffId, paymentId);
      showToast?.('Payment record deleted!');
      await loadStaffDetails(selectedStaffId, monthFilter);
    } catch (err) {
      alert('Error deleting payment: ' + err.message);
    } finally {
      setDeletingPayId(null);
    }
  };

  // =========================================================
  // VIEW 2: INSIDE SELECTED PERSON'S ATTENDANCE & SALARY PAGE
  // =========================================================
  if (selectedStaffId) {
    const staff = detailData?.staff;
    const summary = detailData?.summary || {
      presentDays: 0,
      halfDays: 0,
      absentDays: 0,
      totalSalary: 0,
      totalGiven: 0,
      gpayTotal: 0,
      phonepeTotal: 0,
      cashTotal: 0,
      balance: 0
    };
    const allTimeSummary = detailData?.allTimeSummary || summary;
    const attendanceEntries = detailData?.attendanceEntries || [];
    const payments = detailData?.payments || [];

    return (
      <div style={{ width: '100%' }}>
        {/* Header Bar */}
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
              onClick={handleBackToList}
            >
              <ArrowLeft size={16} />
              Back to Staff List
            </button>

            <div>
              <h2 style={{ fontSize: '22px', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                {staff ? staff.name : 'Loading...'}
              </h2>
              {staff && (staff.phone || staff.defaultDailySalary > 0) && (
                <div style={{ fontSize: '13px', color: '#64748b', marginTop: '2px' }}>
                  {staff.phone ? `📞 ${staff.phone}` : ''}
                  {staff.phone && staff.defaultDailySalary > 0 ? ' • ' : ''}
                  {staff.defaultDailySalary > 0
                    ? `Default Daily Salary: ₹${Number(staff.defaultDailySalary).toFixed(2)}`
                    : ''}
                </div>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <label style={{ fontSize: '13px', fontWeight: 700, color: '#475569' }}>
              Filter Month:
            </label>
            <input
              type="month"
              className="history-date-picker"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
            />
            {monthFilter && (
              <button
                type="button"
                className="btn-tab-item"
                onClick={() => setMonthFilter('')}
              >
                All Time
              </button>
            )}
          </div>
        </div>

        {/* Summary Metric Cards */}
        <div className="sales-cards-grid">
          <div className="sales-metric-card sales-card-blue">
            <div className="sales-card-label">
              TOTAL SALARY AMOUNT ({monthFilter || 'ALL TIME'})
            </div>
            <div className="sales-card-value">₹{summary.totalSalary.toFixed(2)}</div>
            <div className="sales-card-sub">
              Present: {summary.presentDays} • Half Day: {summary.halfDays} • Absent: {summary.absentDays}
            </div>
            <div className="sales-card-circle"></div>
          </div>

          <div className="sales-metric-card sales-card-purple">
            <div className="sales-card-label">
              AMOUNT GIVEN TO STAFF ({monthFilter || 'ALL TIME'})
            </div>
            <div className="sales-card-value">₹{summary.totalGiven.toFixed(2)}</div>
            <div className="sales-card-sub">
              GPay: ₹{summary.gpayTotal.toFixed(0)} | PhonePe: ₹{summary.phonepeTotal.toFixed(0)} | Cash: ₹{summary.cashTotal.toFixed(0)}
            </div>
            <div className="sales-card-circle"></div>
          </div>

          <div
            className="sales-metric-card"
            style={{
              background: summary.balance >= 0 ? '#0ea769' : '#dc2626'
            }}
          >
            <div className="sales-card-label">
              BALANCE AMOUNT ({monthFilter ? 'THIS MONTH' : 'NET BALANCE'})
            </div>
            <div className="sales-card-value">₹{summary.balance.toFixed(2)}</div>
            <div className="sales-card-sub">
              {monthFilter
                ? `Overall All-Time Balance: ₹${allTimeSummary.balance.toFixed(2)}`
                : summary.balance >= 0
                  ? 'Remaining Salary to Pay'
                  : 'Extra Advance Given'}
            </div>
            <div className="sales-card-circle"></div>
          </div>
        </div>

        {loadingDetail && !detailData ? (
          <div className="panel-card" style={{ textAlign: 'center', padding: '40px' }}>
            Loading staff details...
          </div>
        ) : (
          <div className="attendance-detail-grid">
            {/* LEFT PANEL: ATTENDANCE & SALARY AMOUNT ENTRY */}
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
                <CalendarCheck size={20} style={{ color: '#2563eb' }} />
                {editingAttId
                  ? 'Edit Attendance & Salary Entry'
                  : 'Attendance & Salary Amount Entry'}
              </h3>

              <form
                onSubmit={handleAttendanceSubmit}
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
                      value={attForm.date}
                      onChange={(e) => setAttForm({ ...attForm, date: e.target.value })}
                      required
                    />
                  </div>

                  <div className="meta-field-group">
                    <label className="meta-label">Salary Amount (₹) *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className="clean-input"
                      placeholder="e.g. 500"
                      value={attForm.salaryAmount}
                      onChange={(e) => setAttForm({ ...attForm, salaryAmount: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div className="meta-field-group" style={{ marginBottom: '14px' }}>
                  <label className="meta-label">Attendance Status</label>
                  <div className="status-pills-row">
                    {['Present', 'Half Day', 'Absent'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        className={`status-pill-btn ${
                          attForm.status === st
                            ? st === 'Present'
                              ? 'active-present'
                              : st === 'Half Day'
                                ? 'active-half'
                                : 'active-absent'
                            : ''
                        }`}
                        onClick={() => handleStatusSelect(st)}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="meta-field-group" style={{ marginBottom: '14px' }}>
                  <label className="meta-label">Note (Optional)</label>
                  <input
                    type="text"
                    className="clean-input"
                    placeholder="e.g. Overtime, Full day work..."
                    value={attForm.note}
                    onChange={(e) => setAttForm({ ...attForm, note: e.target.value })}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                  {editingAttId && (
                    <button
                      type="button"
                      className="btn-clear-bill"
                      style={{ padding: '8px 14px', fontSize: '13px' }}
                      onClick={() => {
                        setEditingAttId(null);
                        setAttForm({
                          date: getTodayIso(),
                          status: 'Present',
                          salaryAmount: String(staff?.defaultDailySalary || 0),
                          note: ''
                        });
                      }}
                    >
                      Cancel
                    </button>
                  )}
                  <button type="submit" className="btn-new-bill" disabled={isSavingAtt} style={{ padding: '9px 18px' }}>
                    {isSavingAtt ? <Loader2 size={16} className="spin" /> : <Check size={16} />}
                    {isSavingAtt
                      ? editingAttId
                        ? 'Updating...'
                        : 'Saving...'
                      : editingAttId
                        ? 'Update Entry'
                        : 'Save Attendance & Salary'}
                  </button>
                </div>
              </form>

              {/* Attendance History Table */}
              <h4 style={{ fontSize: '14px', fontWeight: 700, color: '#475569', marginBottom: '10px' }}>
                Attendance &amp; Salary Entries ({attendanceEntries.length})
              </h4>
              <div className="billing-table-wrapper" style={{ marginBottom: 0 }}>
                <table className="billing-table">
                  <thead>
                    <tr>
                      <th>DATE</th>
                      <th>STATUS</th>
                      <th>SALARY</th>
                      <th>NOTE</th>
                      <th style={{ textAlign: 'center' }}>ACTION</th>
                    </tr>
                  </thead>
                  <tbody>
                    {attendanceEntries.map((entry) => (
                      <tr key={entry.id}>
                        <td style={{ fontWeight: 600 }}>{entry.date}</td>
                        <td>
                          <span
                            className={`badge-pill ${
                              entry.status === 'Present'
                                ? 'badge-present'
                                : entry.status === 'Half Day'
                                  ? 'badge-half'
                                  : 'badge-absent'
                            }`}
                          >
                            {entry.status}
                          </span>
                        </td>
                        <td>
                          <strong style={{ color: '#2563eb' }}>
                            ₹{Number(entry.salaryAmount).toFixed(2)}
                          </strong>
                        </td>
                        <td style={{ color: '#475569', fontSize: '13px' }}>{entry.note || '-'}</td>
                        <td style={{ textAlign: 'center' }}>
                          <div style={{ display: 'flex', justifyContent: 'center', gap: '6px' }}>
                            <button
                              type="button"
                              className="btn-tab-item"
                              style={{ padding: '4px 8px' }}
                              onClick={() => handleEditAttendance(entry)}
                              title="Edit"
                            >
                              <Edit2 size={12} />
                            </button>
                            <button
                              type="button"
                              className="btn-remove-row"
                              disabled={deletingAttId === entry.id}
                              style={{ padding: '4px 8px' }}
                              onClick={() => handleDeleteAttendance(entry.id)}
                              title="Delete"
                            >
                              {deletingAttId === entry.id ? <Loader2 size={12} className="spin" /> : <Trash2 size={12} />}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}

                    {attendanceEntries.length === 0 && (
                      <tr>
                        <td colSpan="5" style={{ textAlign: 'center', padding: '24px', color: '#94a3b8' }}>
                          No attendance entries yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* RIGHT PANEL: AMOUNT GIVEN TO STAFF (GPAY / PHONEPE / CASH) */}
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
                {editingPayId
                  ? 'Edit Amount Given to Staff'
                  : 'Amount Given to Staff (GPay / PhonePe / Cash)'}
              </h3>

              <form
                onSubmit={handlePaymentSubmit}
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
                    <label className="meta-label">Amount Given (₹) *</label>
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
                  <label className="meta-label">Payment Mode (GPay / PhonePe / Cash) *</label>
                  <div className="status-pills-row">
                    {['GPay', 'PhonePe', 'Cash'].map((mode) => (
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
                  <label className="meta-label">Note / Remarks (Optional)</label>
                  <input
                    type="text"
                    className="clean-input"
                    placeholder="e.g. Weekly salary, Advance..."
                    value={payForm.note}
                    onChange={(e) => setPayForm({ ...payForm, note: e.target.value })}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                  {editingPayId && (
                    <button
                      type="button"
                      className="btn-clear-bill"
                      style={{ padding: '8px 14px', fontSize: '13px' }}
                      onClick={() => {
                        setEditingPayId(null);
                        setPayForm({
                          date: getTodayIso(),
                          amount: '',
                          paymentMode: 'GPay',
                          note: ''
                        });
                      }}
                    >
                      Cancel
                    </button>
                  )}
                  <button
                    type="submit"
                    className="btn-new-bill"
                    disabled={isSavingPay}
                    style={{ padding: '9px 18px', backgroundColor: '#7c3aed' }}
                  >
                    {isSavingPay ? <Loader2 size={16} className="spin" /> : <Check size={16} />}
                    {isSavingPay
                      ? editingPayId
                        ? 'Updating...'
                        : 'Saving...'
                      : editingPayId
                        ? 'Update Payment'
                        : `Save Payment (${payForm.paymentMode})`}
                  </button>
                </div>
              </form>

              {/* Payments History Table */}
              <h4 style={{ fontSize: '14px', fontWeight: 700, color: '#475569', marginBottom: '10px' }}>
                Payments Given History ({payments.length})
              </h4>
              <div className="billing-table-wrapper" style={{ marginBottom: 0 }}>
                <table className="billing-table">
                  <thead>
                    <tr>
                      <th>DATE</th>
                      <th>AMOUNT GIVEN</th>
                      <th>MODE</th>
                      <th>NOTE</th>
                      <th style={{ textAlign: 'center' }}>ACTION</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((pay) => (
                      <tr key={pay.id}>
                        <td style={{ fontWeight: 600 }}>{pay.date}</td>
                        <td>
                          <strong style={{ color: '#0f172a' }}>
                            ₹{Number(pay.amount).toFixed(2)}
                          </strong>
                        </td>
                        <td>
                          <span
                            className={`badge-pill ${
                              pay.paymentMode === 'GPay'
                                ? 'badge-gpay'
                                : pay.paymentMode === 'PhonePe'
                                  ? 'badge-phonepe'
                                  : 'badge-cash'
                            }`}
                          >
                            {pay.paymentMode}
                          </span>
                        </td>
                        <td style={{ color: '#475569', fontSize: '13px' }}>{pay.note || '-'}</td>
                        <td style={{ textAlign: 'center' }}>
                          <div style={{ display: 'flex', justifyContent: 'center', gap: '6px' }}>
                            <button
                              type="button"
                              className="btn-tab-item"
                              style={{ padding: '4px 8px' }}
                              onClick={() => handleEditPayment(pay)}
                              title="Edit"
                            >
                              <Edit2 size={12} />
                            </button>
                            <button
                              type="button"
                              className="btn-remove-row"
                              disabled={deletingPayId === pay.id}
                              style={{ padding: '4px 8px' }}
                              onClick={() => handleDeletePayment(pay.id)}
                              title="Delete"
                            >
                              {deletingPayId === pay.id ? <Loader2 size={12} className="spin" /> : <Trash2 size={12} />}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}

                    {payments.length === 0 && (
                      <tr>
                        <td colSpan="5" style={{ textAlign: 'center', padding: '24px', color: '#94a3b8' }}>
                          No payments recorded yet.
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
  // VIEW 1: STAFF DIRECTORY (CLICK ANY PERSON NAME TO OPEN)
  // =========================================================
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
            <Users size={22} style={{ color: 'var(--primary-blue)' }} />
            Staff Attendance &amp; Salary System
          </h2>
          <p style={{ fontSize: '13.5px', color: '#64748b' }}>
            Click on any staff box to open their page and enter Attendance, Salary Amount, and Amount Given (GPay / PhonePe / Cash).
          </p>
        </div>

        <button
          type="button"
          className="btn-new-bill"
          onClick={() => {
            setEditingStaffId(null);
            setStaffForm({ name: '', phone: '', defaultDailySalary: '' });
            setShowAddStaffForm((v) => !v);
          }}
        >
          <UserPlus size={16} />
          {showAddStaffForm ? 'Close Form' : '+ Add Staff'}
        </button>
      </div>

      {/* Add / Edit Staff Form */}
      {showAddStaffForm && (
        <form
          onSubmit={handleStaffSubmit}
          style={{
            marginBottom: '24px',
            background: '#f8fafc',
            padding: '18px',
            borderRadius: '8px',
            border: '1px solid #cbd5e1'
          }}
        >
          <h3 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '12px', color: '#1e293b' }}>
            {editingStaffId ? 'Update Staff Person' : 'Add New Staff Person'}
          </h3>
          <div className="form-grid-3">
            <div className="meta-field-group">
              <label className="meta-label">Person Name *</label>
              <input
                type="text"
                className="clean-input"
                placeholder="e.g. Karthik"
                value={staffForm.name}
                onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })}
                required
              />
            </div>

            <div className="meta-field-group">
              <label className="meta-label">Phone Number</label>
              <input
                type="text"
                className="clean-input"
                placeholder="e.g. 9876543210"
                value={staffForm.phone}
                onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })}
              />
            </div>

            <div className="meta-field-group">
              <label className="meta-label">Default Daily Salary (₹)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                className="clean-input"
                placeholder="e.g. 500"
                value={staffForm.defaultDailySalary}
                onChange={(e) => setStaffForm({ ...staffForm, defaultDailySalary: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <button
              type="button"
              className="btn-clear-bill"
              style={{ padding: '8px 16px', fontSize: '13.5px' }}
              onClick={() => {
                setShowAddStaffForm(false);
                setEditingStaffId(null);
              }}
            >
              Cancel
            </button>
            <button type="submit" className="btn-new-bill" disabled={isSavingStaff} style={{ padding: '9px 20px' }}>
              {isSavingStaff ? <Loader2 size={16} className="spin" /> : <Check size={16} />}
              {isSavingStaff
                ? editingStaffId
                  ? 'Updating...'
                  : 'Saving...'
                : editingStaffId
                  ? 'Update Staff'
                  : 'Save Staff'}
            </button>
          </div>
        </form>
      )}

      {/* Staff Boxes / Cards Grid (Click anywhere on box to open person's page) */}
      {staffList.length > 0 ? (
        <div className="staff-cards-grid">
          {staffList.map((staff) => {
            const sum = staff.summary || {};
            return (
              <div
                key={staff.id}
                className="staff-person-card"
                onClick={() => handleOpenPerson(staff)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleOpenPerson(staff);
                  }
                }}
              >
                <div className="staff-card-top">
                  <div>
                    <div className="staff-card-name">
                      <span>{staff.name}</span>
                      <ChevronRight size={18} style={{ color: '#2563eb' }} />
                    </div>
                    {staff.phone && (
                      <div style={{ fontSize: '12.5px', color: '#64748b', marginTop: '3px' }}>
                        📞 {staff.phone}
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      className="btn-tab-item"
                      style={{ padding: '5px 8px' }}
                      onClick={(e) => handleEditStaff(e, staff)}
                      title="Edit Staff"
                    >
                      <Edit2 size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn-remove-row"
                      disabled={deletingStaffId === staff.id}
                      style={{ padding: '5px 8px' }}
                      onClick={(e) => handleDeleteStaff(e, staff)}
                      title="Delete Staff"
                    >
                      {deletingStaffId === staff.id ? (
                        <Loader2 size={13} className="spin" />
                      ) : (
                        <Trash2 size={13} />
                      )}
                    </button>
                  </div>
                </div>

                <div className="staff-card-stats">
                  <div className="staff-stat-item">
                    <span className="staff-stat-label">Days Present</span>
                    <span className="staff-stat-val" style={{ color: '#0f172a' }}>
                      {sum.presentDays || 0}
                      {sum.halfDays > 0 ? ` (+${sum.halfDays} half)` : ''}
                    </span>
                  </div>

                  <div className="staff-stat-item">
                    <span className="staff-stat-label">Total Salary</span>
                    <span className="staff-stat-val" style={{ color: '#2563eb' }}>
                      ₹{Number(sum.totalSalary || 0).toFixed(2)}
                    </span>
                  </div>

                  <div className="staff-stat-item">
                    <span className="staff-stat-label">Amount Given</span>
                    <span className="staff-stat-val" style={{ color: '#7c3aed' }}>
                      ₹{Number(sum.totalGiven || 0).toFixed(2)}
                    </span>
                  </div>

                  <div className="staff-stat-item">
                    <span className="staff-stat-label">Balance</span>
                    <span
                      className="staff-stat-val"
                      style={{ color: Number(sum.balance || 0) >= 0 ? '#15803d' : '#dc2626' }}
                    >
                      ₹{Number(sum.balance || 0).toFixed(2)}
                    </span>
                  </div>
                </div>

                {(sum.gpayTotal > 0 || sum.phonepeTotal > 0 || sum.cashTotal > 0) && (
                  <div style={{ fontSize: '12px', color: '#475569', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {sum.gpayTotal > 0 && <span className="badge-pill badge-gpay">GPay: ₹{sum.gpayTotal}</span>}
                    {sum.phonepeTotal > 0 && <span className="badge-pill badge-phonepe">PhonePe: ₹{sum.phonepeTotal}</span>}
                    {sum.cashTotal > 0 && <span className="badge-pill badge-cash">Cash: ₹{sum.cashTotal}</span>}
                  </div>
                )}
              </div>
            );
          })}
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
            No staff members added yet. Click &quot;+ Add Staff&quot; above to add your first staff person.
          </div>
        )
      )}
    </div>
  );
}
