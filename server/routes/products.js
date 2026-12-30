import express from 'express';
import { Product } from '../models/Product.js';

const router = express.Router();

// GET all products
router.get('/', async (req, res) => {
  try {
    const products = await Product.find().sort({ createdAt: -1 });
    res.json(products);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST create a new product (no stock maintenance)
router.post('/', async (req, res) => {
  try {
    const { code, nameEn, nameTa, category, unit, unitEn, price } = req.body;
    if (!nameEn || !String(nameEn).trim()) {
      return res.status(400).json({ error: 'Product Name (English) is required' });
    }
    if (!nameTa || !String(nameTa).trim()) {
      return res.status(400).json({ error: 'Product Name (Tamil) is required' });
    }
    if (price === undefined || price === null || Number(price) < 0 || isNaN(Number(price))) {
      return res.status(400).json({ error: 'Valid price is required' });
    }

    const totalCount = await Product.countDocuments();
    const resolvedCode = code && String(code).trim() ? String(code).trim() : String(101 + totalCount);

    const product = await Product.create({
      code: resolvedCode,
      nameEn: String(nameEn).trim(),
      nameTa: String(nameTa).trim(),
      category: category || 'savory',
      unit: unit || 'கிலோ',
      unitEn: unitEn || 'kg',
      price: Number(price)
    });

    res.status(201).json(product);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT update a product
router.put('/:id', async (req, res) => {
  try {
    const { code, nameEn, nameTa, category, unit, unitEn, price } = req.body;
    const updates = {};
    if (code !== undefined) updates.code = String(code).trim();
    if (nameEn !== undefined) updates.nameEn = String(nameEn).trim();
    if (nameTa !== undefined) updates.nameTa = String(nameTa).trim();
    if (category !== undefined) updates.category = category;
    if (unit !== undefined) updates.unit = unit;
    if (unitEn !== undefined) updates.unitEn = unitEn;
    if (price !== undefined) {
      if (Number(price) < 0 || isNaN(Number(price))) {
        return res.status(400).json({ error: 'Valid price is required' });
      }
      updates.price = Number(price);
    }

    const product = await Product.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true
    });

    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }
    res.json(product);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE a product
router.delete('/:id', async (req, res) => {
  try {
    const deleted = await Product.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Product not found' });
    }
    res.json({ success: true, id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
