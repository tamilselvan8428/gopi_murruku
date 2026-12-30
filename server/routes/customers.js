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

  const billFilter = { customerKey };
  if (excludeBillId) {
    billFilter._id = { $ne: excludeBillId };
  }

  const [bills, payments] = await Promise.all([
    Bill.find(billFilter).select('subtotal amountPaid'),
    CustomerPayment.find({ customerKey }).select('amount')
  ]);

  let totalBilled = 0;
  let totalPaidOnBills = 0;
  for (const b of bills) {
    totalBilled += Number(b.subtotal) || 0;
    totalPaidOnBills += Number(b.amountPaid) || 0;
  }

  let standalonePaid = 0;
  for (const p of payments) {
    standalonePaid += Number(p.amount) || 0;
  }

  return Number((totalBilled - totalPaidOnBills - standalonePaid).toFixed(2));
}

// GET all unique customers with aggregated balances
router.get('/', async (req, res) => {
  try {
    const [customerDocs, bills, payments] = await Promise.all([
      Customer.find().sort({ name: 1 }),
      Bill.find({ customerKey: { $ne: '' } }).sort({ timestamp: -1 }),
      CustomerPayment.find().sort({ createdAt: -1 })
    ]);

    const map = {};
    for (const c of customerDocs) {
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

    // Backfill any legacy bills not yet in Customer collection
    for (const b of bills) {
      const key = normalizeCustomerKey(b.customerKey || b.customerName);
      if (!key) continue;
      if (!map[key]) {
        const created = await ensureUniqueCustomer(b.customerName, b.customerPhone);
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
      map[key].totalBilled += Number(b.subtotal) || 0;
      map[key].totalPaid += Number(b.amountPaid) || 0;
      if (!map[key].lastDate) map[key].lastDate = b.date;
    }

    for (const p of payments) {
      const key = normalizeCustomerKey(p.customerKey || p.customerName);
      if (!key) continue;
      if (!map[key]) {
        const created = await ensureUniqueCustomer(p.customerName);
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
      map[key].totalPaid += Number(p.amount) || 0;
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

// POST create a new unique customer (rejects duplicates with 409)
router.post('/', async (req, res) => {
  try {
    const cleanName = normalizeCustomerName(req.body.name);
    const key = normalizeCustomerKey(cleanName);
    if (!key) {
      return res.status(400).json({ error: 'Valid customer name is required' });
    }

    const existing = await Customer.findOne({ customerKey: key });
    if (existing) {
      return res.status(409).json({
        error: `Customer "${existing.name}" already exists! Customer name must be unique.`
      });
    }

    const created = await Customer.create({
      name: cleanName,
      customerKey: key,
      phone: req.body.phone ? String(req.body.phone).trim() : ''
    });

    res.status(201).json(created);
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
    if (!existing) return res.status(404).json({ error: 'Customer not found' });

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

// GET single customer full details (old bills + standalone payments + totals)
router.get('/:id/details', async (req, res) => {
  try {
    const customer = await Customer.findById(req.params.id);
    if (!customer) return res.status(404).json({ error: 'Customer not found' });

    const [bills, payments] = await Promise.all([
      Bill.find({ customerKey: customer.customerKey }).sort({ timestamp: -1, createdAt: -1 }),
      CustomerPayment.find({ customerKey: customer.customerKey }).sort({ date: -1, createdAt: -1 })
    ]);

    let totalBilled = 0;
    let totalPaidOnBills = 0;
    for (const b of bills) {
      totalBilled += Number(b.subtotal) || 0;
      totalPaidOnBills += Number(b.amountPaid) || 0;
    }

    let totalStandalonePaid = 0;
    for (const p of payments) {
      totalStandalonePaid += Number(p.amount) || 0;
    }

    const totalGiven = Number((totalPaidOnBills + totalStandalonePaid).toFixed(2));
    const balance = Number((totalBilled - totalGiven).toFixed(2));

    res.json({
      customer: customer.toJSON(),
      bills,
      payments,
      summary: {
        billsCount: bills.length,
        totalBilled: Number(totalBilled.toFixed(2)),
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
    const [balance, customerDoc] = await Promise.all([
      getCustomerBalanceByKey(key, excludeBillId || null),
      Customer.findOne({ customerKey: key })
    ]);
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

// POST standalone payment towards customer balance
router.post('/payment', async (req, res) => {
  try {
    const { customerName, date, amount, paymentMode, note } = req.body;
    const key = normalizeCustomerKey(customerName);
    if (!key) {
      return res.status(400).json({ error: 'Valid customer name is required' });
    }
    if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
      return res.status(400).json({ error: 'Valid amount greater than 0 is required' });
    }

    const customer = await ensureUniqueCustomer(customerName);

    const payment = await CustomerPayment.create({
      customerName: customer.name,
      customerKey: customer.customerKey,
      date: date || new Date().toISOString().slice(0, 10),
      amount: Number(amount),
      paymentMode: ['Cash', 'GPay', 'PhonePe'].includes(paymentMode) ? paymentMode : 'Cash',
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
