import express from 'express';
import { Setting } from '../models/Setting.js';
import { Product } from '../models/Product.js';
import { Bill } from '../models/Bill.js';
import { Staff } from '../models/Staff.js';
import { AttendanceEntry } from '../models/AttendanceEntry.js';
import { StaffPayment } from '../models/StaffPayment.js';
import { CustomerPayment } from '../models/CustomerPayment.js';
import { Customer } from '../models/Customer.js';

const router = express.Router();

export async function getOrCreateSettings() {
  let settings = await Setting.findOne({ key: 'shop_settings' });
  if (!settings) {
    settings = await Setting.create({ key: 'shop_settings' });
  }
  return settings;
}

// GET settings
router.get('/', async (req, res) => {
  try {
    const settings = await getOrCreateSettings();
    res.json(settings);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT update settings
router.put('/', async (req, res) => {
  try {
    const allowed = [
      'shopNameTa',
      'shopNameEn',
      'taglineTa',
      'address',
      'phone',
      'gstin',
      'fssai',
      'printerType',
      'upiId',
      'billFooterNoteTa',
      'billFooterNoteEn',
      'billPrefix',
      'enableTax'
    ];
    const updates = {};
    for (const field of allowed) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    const updated = await Setting.findOneAndUpdate(
      { key: 'shop_settings' },
      { $set: updates },
      { new: true, upsert: true }
    );
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET full backup JSON
router.get('/backup', async (req, res) => {
  try {
    const [settings, products, bills, staff, attendanceEntries, staffPayments, customers, customerPayments] = await Promise.all([
      getOrCreateSettings(),
      Product.find(),
      Bill.find(),
      Staff.find(),
      AttendanceEntry.find(),
      StaffPayment.find(),
      Customer.find(),
      CustomerPayment.find()
    ]);

    res.json({
      exportedAt: new Date().toISOString(),
      app: 'gopi-muruku-billing',
      settings,
      products,
      bills,
      staff,
      attendanceEntries,
      staffPayments,
      customers,
      customerPayments
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST restore backup JSON
router.post('/backup/restore', async (req, res) => {
  try {
    const data = req.body;
    if (!data || !Array.isArray(data.products)) {
      return res.status(400).json({ error: 'Invalid backup file format' });
    }

    if (data.settings) {
      const { _id, __v, createdAt, updatedAt, id, ...restSettings } = data.settings;
      await Setting.findOneAndUpdate(
        { key: 'shop_settings' },
        { $set: { ...restSettings, key: 'shop_settings' } },
        { upsert: true }
      );
    }

    await Product.deleteMany({});
    if (data.products.length > 0) {
      const cleanProds = data.products.map(({ _id, id, __v, ...p }) => ({
        code: p.code || '',
        nameEn: p.nameEn || 'Item',
        nameTa: p.nameTa || p.nameTamil || 'பொருள்',
        category: p.category || 'savory',
        unit: p.unit || 'கிலோ',
        unitEn: p.unitEn || 'kg',
        price: Number(p.price) || 0
      }));
      await Product.insertMany(cleanProds);
    }

    if (Array.isArray(data.bills)) {
      await Bill.deleteMany({});
      if (data.bills.length > 0) {
        const cleanBills = data.bills.map(({ _id, id, __v, ...b }) => b);
        await Bill.insertMany(cleanBills);
      }
    }

    if (Array.isArray(data.staff)) {
      await Promise.all([
        Staff.deleteMany({}),
        AttendanceEntry.deleteMany({}),
        StaffPayment.deleteMany({})
      ]);

      const idMap = {};
      for (const s of data.staff) {
        const oldId = s.id || s._id;
        const created = await Staff.create({
          name: s.name,
          phone: s.phone || '',
          role: s.role || 'Staff',
          defaultDailySalary: Number(s.defaultDailySalary) || 0,
          active: s.active !== undefined ? s.active : true
        });
        if (oldId) idMap[String(oldId)] = created._id;
      }

      if (Array.isArray(data.attendanceEntries) && data.attendanceEntries.length > 0) {
        const mappedAtt = data.attendanceEntries
          .filter((a) => idMap[String(a.staffId)])
          .map((a) => ({
            staffId: idMap[String(a.staffId)],
            date: a.date,
            status: a.status || 'Present',
            salaryAmount: Number(a.salaryAmount) || 0,
            note: a.note || ''
          }));
        if (mappedAtt.length > 0) await AttendanceEntry.insertMany(mappedAtt);
      }

      if (Array.isArray(data.staffPayments) && data.staffPayments.length > 0) {
        const mappedPay = data.staffPayments
          .filter((p) => idMap[String(p.staffId)])
          .map((p) => ({
            staffId: idMap[String(p.staffId)],
            date: p.date,
            amount: Number(p.amount) || 0,
            paymentMode: ['GPay', 'PhonePe', 'Cash'].includes(p.paymentMode) ? p.paymentMode : 'Cash',
            note: p.note || ''
          }));
        if (mappedPay.length > 0) await StaffPayment.insertMany(mappedPay);
      }
    }

    if (Array.isArray(data.customers)) {
      await Customer.deleteMany({});
      if (data.customers.length > 0) {
        const cleanCust = data.customers.map(({ _id, id, __v, ...c }) => c);
        await Customer.insertMany(cleanCust);
      }
    }

    if (Array.isArray(data.customerPayments)) {
      await CustomerPayment.deleteMany({});
      if (data.customerPayments.length > 0) {
        const cleanCp = data.customerPayments.map(({ _id, id, __v, ...cp }) => cp);
        await CustomerPayment.insertMany(cleanCp);
      }
    }

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
