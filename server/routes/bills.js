import express from 'express';
import { Bill } from '../models/Bill.js';
import { Counter } from '../models/Counter.js';
import { Customer } from '../models/Customer.js';
import { ensureUniqueCustomer, getCustomerBalanceByKey, normalizeCustomerKey } from './customers.js';

const router = express.Router();

function formatBillNumber(seqNum) {
  const d = new Date();
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}${month}${year}${String(seqNum).padStart(3, '0')}`;
}

async function getNextBillSequence(increment = false) {
  if (increment) {
    const counter = await Counter.findByIdAndUpdate(
      'billSeq',
      { $inc: { seq: 1 } },
      { new: true, upsert: true }
    );
    return counter.seq;
  } else {
    const counter = await Counter.findById('billSeq');
    return (counter?.seq || 0) + 1;
  }
}

// GET all bills
router.get('/', async (req, res) => {
  try {
    const bills = await Bill.find().sort({ timestamp: -1, createdAt: -1 });
    res.json(bills);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET next bill number preview
router.get('/next-number', async (req, res) => {
  try {
    const nextSeq = await getNextBillSequence(false);
    let candidate = formatBillNumber(nextSeq);
    const exists = await Bill.exists({ billNumber: candidate });
    if (exists) {
      const count = await Bill.countDocuments();
      candidate = formatBillNumber(Math.max(nextSeq, count + 1));
    }
    res.json({ billNumber: candidate });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST create a new bill (with customer old balance + amount given tracking)
router.post('/', async (req, res) => {
  try {
    const {
      billNumber: requestedBillNo,
      date,
      customerName,
      customerPhone,
      items,
      subtotal,
      amountPaid,
      discount,
      taxRate,
      taxAmount,
      roundOff,
      paymentMode,
      cashier
    } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'At least one item is required in the bill' });
    }

    const now = new Date();
    const formattedDate =
      date ||
      `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
    const timeStr = now.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    });
    const fullDateStr = `${now.toLocaleDateString('en-GB')}, ${timeStr}`;

    let seq = await getNextBillSequence(true);
    let finalBillNumber = requestedBillNo || formatBillNumber(seq);
    while (await Bill.exists({ billNumber: finalBillNumber })) {
      seq = await getNextBillSequence(true);
      finalBillNumber = formatBillNumber(seq);
    }

    const normalizedItems = items.map((item) => ({
      productId: String(item.productId || item.id || ''),
      code: String(item.code || ''),
      nameTa: item.nameTa || item.nameTamil || '-',
      nameEn: item.nameEn || '-',
      unit: item.unit || 'கிலோ',
      unitEn: item.unitEn || 'kg',
      price: Number(item.price) || 0,
      quantity: Number(item.quantity) || 0,
      total:
        Number(item.total) ||
        Number(((Number(item.price) || 0) * (Number(item.quantity) || 0)).toFixed(2))
    }));

    const computedSubtotal =
      subtotal !== undefined
        ? Number(subtotal)
        : Number(normalizedItems.reduce((sum, i) => sum + i.total, 0).toFixed(2));

    const cleanCustomerName = customerName ? String(customerName).trim() : '';
    const customerKey = normalizeCustomerKey(cleanCustomerName);

    let canonicalCustomerName = 'Cash';
    let previousBalance = 0;
    let netTotal = computedSubtotal;
    let resolvedAmountPaid = computedSubtotal;
    let balanceAfter = 0;

    if (customerKey) {
      const existingDoc = await Customer.findOne({ customerKey });
      if (existingDoc?.isDeleted) {
        canonicalCustomerName = cleanCustomerName;
        previousBalance = 0;
        netTotal = computedSubtotal;
      } else {
        const cust = existingDoc || (await ensureUniqueCustomer(cleanCustomerName, customerPhone));
        canonicalCustomerName = cust.name;
        previousBalance = await getCustomerBalanceByKey(cust.customerKey);
        netTotal = Number((computedSubtotal + previousBalance).toFixed(2));
      }
      resolvedAmountPaid = computedSubtotal;
      balanceAfter = 0;
    }

    const bill = await Bill.create({
      billNumber: finalBillNumber,
      date: formattedDate,
      time: timeStr,
      fullDateStr,
      timestamp: now.getTime(),
      customerName: canonicalCustomerName,
      customerKey,
      customerPhone: customerPhone || '',
      items: normalizedItems,
      subtotal: computedSubtotal,
      previousBalance,
      netTotal,
      amountPaid: resolvedAmountPaid,
      balanceAfter,
      affectsOldBalance: false,
      discount: Number(discount || 0),
      taxRate: Number(taxRate || 0),
      taxAmount: Number(taxAmount || 0),
      roundOff: Number(roundOff || 0),
      grandTotal: computedSubtotal,
      paymentMode: paymentMode || 'cash',
      cashier: cashier || 'Admin'
    });

    res.status(201).json(bill);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT update an existing bill
router.put('/:id', async (req, res) => {
  try {
    const {
      customerName,
      customerPhone,
      items,
      subtotal,
      amountPaid,
      discount,
      taxRate,
      taxAmount,
      roundOff,
      paymentMode
    } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'At least one item is required in the bill' });
    }

    const existing = await Bill.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Bill not found' });
    }

    const normalizedItems = items.map((item) => ({
      productId: String(item.productId || item.id || ''),
      code: String(item.code || ''),
      nameTa: item.nameTa || item.nameTamil || '-',
      nameEn: item.nameEn || '-',
      unit: item.unit || 'கிலோ',
      unitEn: item.unitEn || 'kg',
      price: Number(item.price) || 0,
      quantity: Number(item.quantity) || 0,
      total:
        Number(item.total) ||
        Number(((Number(item.price) || 0) * (Number(item.quantity) || 0)).toFixed(2))
    }));

    const computedSubtotal =
      subtotal !== undefined
        ? Number(subtotal)
        : Number(normalizedItems.reduce((sum, i) => sum + i.total, 0).toFixed(2));

    const cleanCustomerName =
      customerName !== undefined ? String(customerName).trim() : existing.customerName;
    const customerKey = normalizeCustomerKey(cleanCustomerName);

    const affectsOldBalance = existing.affectsOldBalance !== false;

    let canonicalCustomerName = 'Cash';
    let previousBalance = 0;
    let netTotal = computedSubtotal;
    let resolvedAmountPaid = computedSubtotal;
    let balanceAfter = 0;

    if (customerKey) {
      const existingDoc = await Customer.findOne({ customerKey });
      if (existingDoc?.isDeleted) {
        canonicalCustomerName = cleanCustomerName;
        previousBalance = 0;
        netTotal = computedSubtotal;
      } else {
        const cust = existingDoc || (await ensureUniqueCustomer(cleanCustomerName, customerPhone));
        canonicalCustomerName = cust.name;
        previousBalance = await getCustomerBalanceByKey(cust.customerKey, existing._id);
        netTotal = Number((computedSubtotal + previousBalance).toFixed(2));
      }

      if (affectsOldBalance) {
        resolvedAmountPaid =
          amountPaid !== undefined && amountPaid !== '' && !isNaN(Number(amountPaid))
            ? Number(amountPaid)
            : Number(existing.amountPaid || 0);
        balanceAfter = Number((computedSubtotal - resolvedAmountPaid).toFixed(2));
      } else {
        resolvedAmountPaid = computedSubtotal;
        balanceAfter = 0;
      }
    }

    const updated = await Bill.findByIdAndUpdate(
      req.params.id,
      {
        customerName: canonicalCustomerName,
        customerKey,
        ...(customerPhone !== undefined && { customerPhone }),
        items: normalizedItems,
        subtotal: computedSubtotal,
        previousBalance,
        netTotal,
        amountPaid: resolvedAmountPaid,
        balanceAfter,
        discount: Number(discount || 0),
        taxRate: Number(taxRate || 0),
        taxAmount: Number(taxAmount || 0),
        roundOff: Number(roundOff || 0),
        grandTotal: computedSubtotal,
        ...(paymentMode !== undefined && { paymentMode })
      },
      { new: true }
    );

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE purge bills older than 3 months
router.delete('/purge/old', async (req, res) => {
  try {
    const cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() - 3);
    const result = await Bill.deleteMany({ timestamp: { $lt: cutoff.getTime() } });
    res.json({ purgedCount: result.deletedCount || 0 });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE a bill
router.delete('/:id', async (req, res) => {
  try {
    const deleted = await Bill.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Bill not found' });
    }
    res.json({ success: true, id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
