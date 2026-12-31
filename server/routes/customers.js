import express from 'express';
import { Customer } from '../models/Customer.js';
import { Bill } from '../models/Bill.js';
import { CustomerPayment } from '../models/CustomerPayment.js';

const router = express.Router();

export function normalizeCustomerName(name) {
  if (!name) return '';
  return String(name).trim().replace(/\s+/g, ' ');
}

export function normalizeCustomerKey(name) {
  const clean = normalizeCustomerName(name);
  if (!clean || clean === 'வாடிக்கையாளர் (Cash)' || clean.toLowerCase() === 'cash') {
    return '';
  }
  return clean.toLowerCase();
}

export async function ensureUniqueCustomer(name, phone = '') {
  const cleanName = normalizeCustomerName(name);
  const key = normalizeCustomerKey(cleanName);
  if (!key) return null;

  let existing = await Customer.findOne({ customerKey: key });
  if (existing) return existing;

  try {
    existing = await Customer.create({
      name: cleanName,
      customerKey: key,
      phone: phone ? String(phone).trim() : ''
    });
    return existing;
  } catch (err) {
    if (err.code === 11000) {
      return await Customer.findOne({ customerKey: key });
    }
    throw err;
  }
}

export async function getCustomerBalanceByKey(customerKey, excludeBillId = null) {
  if (!customerKey) return 0;

  const customerDoc = await Customer.findOne({ customerKey }).select('isDeleted');
  if (customerDoc?.isDeleted) {
    return 0;
  }

  const billFilter = { customerKey, affectsOldBalance: { $ne: false } };
  if (excludeBillId) {
    billFilter._id = { $ne: excludeBillId };
  }

  const [bills, payments] = await Promise.all([
    Bill.find(billFilter).select('subtotal amountPaid'),
    CustomerPayment.find({ customerKey }).select('amount entryType')
  ]);

  let totalBilled = 0;
  let totalPaidOnBills = 0;
  for (const b of bills) {
    totalBilled += Number(b.subtotal) || 0;
    totalPaidOnBills += Number(b.amountPaid) || 0;
  }

  let manualAdded = 0;
  let standalonePaid = 0;
  for (const p of payments) {
    if (p.entryType === 'add') {
      manualAdded += Number(p.amount) || 0;
    } else {
      standalonePaid += Number(p.amount) || 0;
    }
  }

  return Number((totalBilled + manualAdded - totalPaidOnBills - standalonePaid).toFixed(2));
}

// GET all unique active customers with aggregated balances
router.get('/', async (req, res) => {
  try {
    const [customerDocs, bills, payments] = await Promise.all([
      Customer.find().sort({ name: 1 }),
      Bill.find({ customerKey: { $ne: '' } }).sort({ timestamp: -1 }),
      CustomerPayment.find().sort({ createdAt: -1 })
    ]);

    const deletedKeys = new Set();
    const map = {};
    for (const c of customerDocs) {
      if (c.isDeleted) {
        deletedKeys.add(c.customerKey);
        continue;
      }
      map[c.customerKey] = {
        id: c._id.toString(),
        customerKey: c.customerKey,
        customerName: c.name,
        phone: c.phone || '',
        billsCount: 0,
        totalBilled: 0,
        totalPaid: 0,
        balance: 0,
        lastDate: ''
      };
    }

    // Aggregate bills (only legacy bills with affectsOldBalance !== false affect balance)
    for (const b of bills) {
      const key = normalizeCustomerKey(b.customerKey || b.customerName);
      if (!key || deletedKeys.has(key)) continue;
      if (!map[key]) {
        const created = await ensureUniqueCustomer(b.customerName, b.customerPhone);
        if (created?.isDeleted) {
          deletedKeys.add(key);
          continue;
        }
        map[key] = {
          id: created?._id?.toString() || '',
          customerKey: key,
          customerName: created?.name || normalizeCustomerName(b.customerName),
          phone: created?.phone || '',
          billsCount: 0,
          totalBilled: 0,
          totalPaid: 0,
          balance: 0,
          lastDate: b.date
        };
      }
      map[key].billsCount += 1;
      if (b.affectsOldBalance !== false) {
        map[key].totalBilled += Number(b.subtotal) || 0;
        map[key].totalPaid += Number(b.amountPaid) || 0;
      }
      if (!map[key].lastDate) map[key].lastDate = b.date;
    }

    for (const p of payments) {
      const key = normalizeCustomerKey(p.customerKey || p.customerName);
      if (!key || deletedKeys.has(key)) continue;
      if (!map[key]) {
        const created = await ensureUniqueCustomer(p.customerName);
        if (created?.isDeleted) {
          deletedKeys.add(key);
          continue;
        }
        map[key] = {
          id: created?._id?.toString() || '',
          customerKey: key,
          customerName: created?.name || normalizeCustomerName(p.customerName),
          phone: '',
          billsCount: 0,
          totalBilled: 0,
          totalPaid: 0,
          balance: 0,
          lastDate: p.date
        };
      }
      if (p.entryType === 'add') {
        map[key].totalBilled += Number(p.amount) || 0;
      } else {
        map[key].totalPaid += Number(p.amount) || 0;
      }
    }

    const customers = Object.values(map)
      .map((c) => ({
        ...c,
        totalBilled: Number(c.totalBilled.toFixed(2)),
        totalPaid: Number(c.totalPaid.toFixed(2)),
        balance: Number((c.totalBilled - c.totalPaid).toFixed(2))
      }))
      .sort((a, b) => a.customerName.localeCompare(b.customerName));

    res.json({ customers, standalonePayments: payments });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST create a new unique customer (or restore soft-deleted customer)
router.post('/', async (req, res) => {
  try {
    const cleanName = normalizeCustomerName(req.body.name);
    const key = normalizeCustomerKey(cleanName);
    if (!key) {
      return res.status(400).json({ error: 'Valid customer name is required' });
    }

    const initialBalance = Number(req.body.initialBalance || 0);
    const phone = req.body.phone ? String(req.body.phone).trim() : '';

    const existing = await Customer.findOne({ customerKey: key });
    if (existing && !existing.isDeleted) {
      return res.status(409).json({
        error: `Customer "${existing.name}" already exists! Customer name must be unique.`
      });
    }

    let customerDoc;
    if (existing && existing.isDeleted) {
      existing.name = cleanName;
      if (req.body.phone !== undefined) existing.phone = phone;
      existing.isDeleted = false;
      existing.deletedAt = null;
      await existing.save();
      customerDoc = existing;
    } else {
      customerDoc = await Customer.create({
        name: cleanName,
        customerKey: key,
        phone
      });
    }

    if (!isNaN(initialBalance) && initialBalance > 0) {
      await CustomerPayment.create({
        customerName: customerDoc.name,
        customerKey: customerDoc.customerKey,
        date: new Date().toISOString().slice(0, 10),
        amount: initialBalance,
        entryType: 'add',
        paymentMode: 'Manual',
        note: req.body.note ? String(req.body.note).trim() : 'Opening Old Balance'
      });
    }

    res.status(201).json(customerDoc);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({
        error: 'Customer name already exists! Customer name must be unique.'
      });
    }
    res.status(500).json({ error: err.message });
  }
});

// PUT rename/update a unique customer (rejects duplicate name with 409)
router.put('/:id', async (req, res) => {
  try {
    const existing = await Customer.findById(req.params.id);
    if (!existing || existing.isDeleted) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    const cleanName =
      req.body.name !== undefined ? normalizeCustomerName(req.body.name) : existing.name;
    const newKey = normalizeCustomerKey(cleanName);
    if (!newKey) {
      return res.status(400).json({ error: 'Valid customer name is required' });
    }

    const conflict = await Customer.findOne({ customerKey: newKey, _id: { $ne: existing._id } });
    if (conflict) {
      return res.status(409).json({
        error: `Customer "${conflict.name}" already exists! Customer name must be unique.`
      });
    }

    const oldKey = existing.customerKey;
    existing.name = cleanName;
    existing.customerKey = newKey;
    if (req.body.phone !== undefined) existing.phone = String(req.body.phone).trim();
    await existing.save();

    if (oldKey !== newKey || req.body.name !== undefined) {
      await Promise.all([
        Bill.updateMany(
          { customerKey: oldKey },
          { $set: { customerName: cleanName, customerKey: newKey } }
        ),
        CustomerPayment.updateMany(
          { customerKey: oldKey },
          { $set: { customerName: cleanName, customerKey: newKey } }
        )
      ]);
    }

    res.json(existing);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({
        error: 'Customer name already exists! Customer name must be unique.'
      });
    }
    res.status(500).json({ error: err.message });
  }
});

// DELETE soft-delete customer from dashboard only (keep all data in DB)
router.delete('/:id', async (req, res) => {
  try {
    const existing = await Customer.findById(req.params.id);
    if (!existing || existing.isDeleted) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    existing.isDeleted = true;
    existing.deletedAt = new Date();
    await existing.save();

    res.json({ success: true, id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET single customer full details (bills + manual balance entries + totals)
router.get('/:id/details', async (req, res) => {
  try {
    const customer = await Customer.findById(req.params.id);
    if (!customer || customer.isDeleted) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    const [bills, payments] = await Promise.all([
      Bill.find({ customerKey: customer.customerKey }).sort({ timestamp: -1, createdAt: -1 }),
      CustomerPayment.find({ customerKey: customer.customerKey }).sort({ date: -1, createdAt: -1 })
    ]);

    let legacyBilled = 0;
    let totalPaidOnBills = 0;
    for (const b of bills) {
      if (b.affectsOldBalance !== false) {
        legacyBilled += Number(b.subtotal) || 0;
        totalPaidOnBills += Number(b.amountPaid) || 0;
      }
    }

    let manualAdded = 0;
    let totalStandalonePaid = 0;
    for (const p of payments) {
      if (p.entryType === 'add') {
        manualAdded += Number(p.amount) || 0;
      } else {
        totalStandalonePaid += Number(p.amount) || 0;
      }
    }

    const totalBilled = Number((legacyBilled + manualAdded).toFixed(2));
    const totalGiven = Number((totalPaidOnBills + totalStandalonePaid).toFixed(2));
    const balance = Number((totalBilled - totalGiven).toFixed(2));

    res.json({
      customer: customer.toJSON(),
      bills,
      payments,
      summary: {
        billsCount: bills.length,
        totalBilled,
        manualAdded: Number(manualAdded.toFixed(2)),
        totalPaidOnBills: Number(totalPaidOnBills.toFixed(2)),
        totalStandalonePaid: Number(totalStandalonePaid.toFixed(2)),
        totalGiven,
        balance
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET single customer balance lookup
router.get('/balance', async (req, res) => {
  try {
    const { name, excludeBillId } = req.query;
    const key = normalizeCustomerKey(name);
    if (!key) {
      return res.json({ exists: false, customerKey: '', customerName: '', balance: 0 });
    }
    const customerDoc = await Customer.findOne({ customerKey: key });
    if (customerDoc?.isDeleted) {
      return res.json({
        exists: false,
        customerKey: key,
        customerName: normalizeCustomerName(name),
        balance: 0
      });
    }
    const balance = await getCustomerBalanceByKey(key, excludeBillId || null);
    res.json({
      exists: Boolean(customerDoc),
      customerKey: key,
      customerName: customerDoc?.name || normalizeCustomerName(name),
      balance
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST manual old balance entry ('add' to increase or 'payment' to subtract)
router.post('/payment', async (req, res) => {
  try {
    const { customerName, date, amount, entryType, paymentMode, note } = req.body;
    const key = normalizeCustomerKey(customerName);
    if (!key) {
      return res.status(400).json({ error: 'Valid customer name is required' });
    }
    if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
      return res.status(400).json({ error: 'Valid amount greater than 0 is required' });
    }

    const existing = await Customer.findOne({ customerKey: key });
    if (existing?.isDeleted) {
      return res.status(400).json({
        error: 'This customer was removed from the dashboard. Re-add them first.'
      });
    }

    const customer = existing || (await ensureUniqueCustomer(customerName));
    const resolvedEntryType = entryType === 'add' ? 'add' : 'payment';
    const allowedModes = ['Cash', 'GPay', 'PhonePe', 'Manual'];
    const resolvedMode = allowedModes.includes(paymentMode)
      ? paymentMode
      : resolvedEntryType === 'add'
        ? 'Manual'
        : 'Cash';

    const payment = await CustomerPayment.create({
      customerName: customer.name,
      customerKey: customer.customerKey,
      date: date || new Date().toISOString().slice(0, 10),
      amount: Number(amount),
      entryType: resolvedEntryType,
      paymentMode: resolvedMode,
      note: note ? String(note).trim() : ''
    });

    res.status(201).json(payment);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE standalone payment
router.delete('/payment/:id', async (req, res) => {
  try {
    const deleted = await CustomerPayment.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Payment not found' });
    res.json({ success: true, id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
