import express from 'express';
import { Staff } from '../models/Staff.js';
import { AttendanceEntry } from '../models/AttendanceEntry.js';
import { StaffPayment } from '../models/StaffPayment.js';

const router = express.Router();

function computeSummary(attendanceEntries, payments) {
  let totalSalary = 0;
  let presentDays = 0;
  let halfDays = 0;
  let absentDays = 0;

  for (const entry of attendanceEntries) {
    totalSalary += Number(entry.salaryAmount) || 0;
    if (entry.status === 'Present') presentDays += 1;
    else if (entry.status === 'Half Day') halfDays += 1;
    else if (entry.status === 'Absent') absentDays += 1;
  }

  let totalGiven = 0;
  let gpayTotal = 0;
  let phonepeTotal = 0;
  let cashTotal = 0;

  for (const pay of payments) {
    const amt = Number(pay.amount) || 0;
    totalGiven += amt;
    if (pay.paymentMode === 'GPay') gpayTotal += amt;
    else if (pay.paymentMode === 'PhonePe') phonepeTotal += amt;
    else if (pay.paymentMode === 'Cash') cashTotal += amt;
  }

  return {
    presentDays,
    halfDays,
    absentDays,
    totalSalary: Number(totalSalary.toFixed(2)),
    totalGiven: Number(totalGiven.toFixed(2)),
    gpayTotal: Number(gpayTotal.toFixed(2)),
    phonepeTotal: Number(phonepeTotal.toFixed(2)),
    cashTotal: Number(cashTotal.toFixed(2)),
    balance: Number((totalSalary - totalGiven).toFixed(2))
  };
}

// GET all staff with aggregated attendance & payment totals
router.get('/', async (req, res) => {
  try {
    const [staffList, allAttendance, allPayments] = await Promise.all([
      Staff.find().sort({ createdAt: 1 }),
      AttendanceEntry.find(),
      StaffPayment.find()
    ]);

    const attByStaff = {};
    for (const a of allAttendance) {
      const sid = a.staffId.toString();
      if (!attByStaff[sid]) attByStaff[sid] = [];
      attByStaff[sid].push(a);
    }

    const payByStaff = {};
    for (const p of allPayments) {
      const sid = p.staffId.toString();
      if (!payByStaff[sid]) payByStaff[sid] = [];
      payByStaff[sid].push(p);
    }

    const enriched = staffList.map((s) => {
      const sid = s._id.toString();
      const summary = computeSummary(attByStaff[sid] || [], payByStaff[sid] || []);
      return {
        ...s.toJSON(),
        summary
      };
    });

    res.json(enriched);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST create new staff person
router.post('/', async (req, res) => {
  try {
    const { name, phone, role, defaultDailySalary } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Staff name is required' });
    }

    const staff = await Staff.create({
      name: String(name).trim(),
      phone: phone ? String(phone).trim() : '',
      role: role ? String(role).trim() : 'Staff',
      defaultDailySalary: Number(defaultDailySalary) || 0
    });

    res.status(201).json({
      ...staff.toJSON(),
      summary: computeSummary([], [])
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT update staff person
router.put('/:id', async (req, res) => {
  try {
    const { name, phone, role, defaultDailySalary, active } = req.body;
    const updates = {};
    if (name !== undefined) updates.name = String(name).trim();
    if (phone !== undefined) updates.phone = String(phone).trim();
    if (role !== undefined) updates.role = String(role).trim();
    if (defaultDailySalary !== undefined) updates.defaultDailySalary = Number(defaultDailySalary) || 0;
    if (active !== undefined) updates.active = Boolean(active);

    const staff = await Staff.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true
    });
    if (!staff) return res.status(404).json({ error: 'Staff not found' });

    res.json(staff);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE staff person + all their attendance & payment entries
router.delete('/:id', async (req, res) => {
  try {
    const staff = await Staff.findByIdAndDelete(req.params.id);
    if (!staff) return res.status(404).json({ error: 'Staff not found' });

    await Promise.all([
      AttendanceEntry.deleteMany({ staffId: req.params.id }),
      StaffPayment.deleteMany({ staffId: req.params.id })
    ]);

    res.json({ success: true, id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET single staff detail (attendance entries, payments, and totals; optional ?month=YYYY-MM)
router.get('/:id/details', async (req, res) => {
  try {
    const staff = await Staff.findById(req.params.id);
    if (!staff) return res.status(404).json({ error: 'Staff not found' });

    const { month } = req.query; // optional YYYY-MM
    const [allAttendance, allPayments] = await Promise.all([
      AttendanceEntry.find({ staffId: req.params.id }).sort({ date: -1, createdAt: -1 }),
      StaffPayment.find({ staffId: req.params.id }).sort({ date: -1, createdAt: -1 })
    ]);

    const filteredAttendance = month
      ? allAttendance.filter((a) => String(a.date).startsWith(month))
      : allAttendance;
    const filteredPayments = month
      ? allPayments.filter((p) => String(p.date).startsWith(month))
      : allPayments;

    res.json({
      staff: staff.toJSON(),
      attendanceEntries: filteredAttendance,
      payments: filteredPayments,
      summary: computeSummary(filteredAttendance, filteredPayments),
      allTimeSummary: computeSummary(allAttendance, allPayments)
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST add attendance & salary entry for a staff member
router.post('/:id/attendance', async (req, res) => {
  try {
    const staff = await Staff.findById(req.params.id);
    if (!staff) return res.status(404).json({ error: 'Staff not found' });

    const { date, status, salaryAmount, note } = req.body;
    if (!date) return res.status(400).json({ error: 'Date is required' });
    if (salaryAmount === undefined || isNaN(Number(salaryAmount)) || Number(salaryAmount) < 0) {
      return res.status(400).json({ error: 'Valid salary amount is required' });
    }

    const entry = await AttendanceEntry.create({
      staffId: req.params.id,
      date: String(date),
      status: status || 'Present',
      salaryAmount: Number(salaryAmount),
      note: note ? String(note).trim() : ''
    });

    res.status(201).json(entry);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT update attendance & salary entry
router.put('/:id/attendance/:entryId', async (req, res) => {
  try {
    const { date, status, salaryAmount, note } = req.body;
    const updates = {};
    if (date !== undefined) updates.date = String(date);
    if (status !== undefined) updates.status = status;
    if (salaryAmount !== undefined) updates.salaryAmount = Number(salaryAmount);
    if (note !== undefined) updates.note = String(note).trim();

    const updated = await AttendanceEntry.findOneAndUpdate(
      { _id: req.params.entryId, staffId: req.params.id },
      updates,
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(404).json({ error: 'Attendance entry not found' });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE attendance & salary entry
router.delete('/:id/attendance/:entryId', async (req, res) => {
  try {
    const deleted = await AttendanceEntry.findOneAndDelete({
      _id: req.params.entryId,
      staffId: req.params.id
    });
    if (!deleted) return res.status(404).json({ error: 'Attendance entry not found' });
    res.json({ success: true, id: req.params.entryId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST add amount given to staff (with GPay / PhonePe / Cash)
router.post('/:id/payments', async (req, res) => {
  try {
    const staff = await Staff.findById(req.params.id);
    if (!staff) return res.status(404).json({ error: 'Staff not found' });

    const { date, amount, paymentMode, note } = req.body;
    if (!date) return res.status(400).json({ error: 'Date is required' });
    if (amount === undefined || isNaN(Number(amount)) || Number(amount) <= 0) {
      return res.status(400).json({ error: 'Valid amount greater than 0 is required' });
    }
    if (!['GPay', 'PhonePe', 'Cash'].includes(paymentMode)) {
      return res.status(400).json({ error: 'Payment mode must be GPay, PhonePe, or Cash' });
    }

    const payment = await StaffPayment.create({
      staffId: req.params.id,
      date: String(date),
      amount: Number(amount),
      paymentMode,
      note: note ? String(note).trim() : ''
    });

    res.status(201).json(payment);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT update staff payment
router.put('/:id/payments/:paymentId', async (req, res) => {
  try {
    const { date, amount, paymentMode, note } = req.body;
    const updates = {};
    if (date !== undefined) updates.date = String(date);
    if (amount !== undefined) updates.amount = Number(amount);
    if (paymentMode !== undefined) updates.paymentMode = paymentMode;
    if (note !== undefined) updates.note = String(note).trim();

    const updated = await StaffPayment.findOneAndUpdate(
      { _id: req.params.paymentId, staffId: req.params.id },
      updates,
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(404).json({ error: 'Payment record not found' });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE staff payment
router.delete('/:id/payments/:paymentId', async (req, res) => {
  try {
    const deleted = await StaffPayment.findOneAndDelete({
      _id: req.params.paymentId,
      staffId: req.params.id
    });
    if (!deleted) return res.status(404).json({ error: 'Payment record not found' });
    res.json({ success: true, id: req.params.paymentId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
