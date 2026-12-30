import React, { useState, useRef } from 'react';
import { Plus, Trash2, Edit2, Package, Search, Loader2 } from 'lucide-react';

export default function AddProducts({
  products = [],
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct
}) {
  const getNextCode = () => String(101 + products.length);

  const [formData, setFormData] = useState({
    code: getNextCode(),
    nameEn: '',
    nameTa: '',
    category: 'savory',
    unit: 'கிலோ',
    unitEn: 'kg',
    price: ''
  });

  const [editingId, setEditingId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const submitLockRef = useRef(false);
  const formTopRef = useRef(null);

  const resetForm = (nextLengthOffset = 1) => {
    setEditingId(null);
    setFormData({
      code: String(101 + products.length + nextLengthOffset),
      nameEn: '',
      nameTa: '',
      category: 'savory',
      unit: 'கிலோ',
      unitEn: 'kg',
      price: ''
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitLockRef.current || isSubmitting) return;

    if (!formData.nameEn.trim()) {
      alert('தயவுசெய்து பொருளின் ஆங்கில பெயரை உள்ளிடவும்! (Enter English Name)');
      return;
    }
    if (!formData.nameTa.trim()) {
      alert('தயவுசெய்து பொருளின் தமிழ் பெயரை உள்ளிடவும்! (Enter Tamil Name)');
      return;
    }
    if (formData.price === '' || Number(formData.price) < 0 || isNaN(Number(formData.price))) {
      alert('சரியான விலையை உள்ளிடவும்! (Enter Valid Price)');
      return;
    }

    try {
      submitLockRef.current = true;
      setIsSubmitting(true);
      const payload = {
        code: formData.code.trim(),
        nameEn: formData.nameEn.trim(),
        nameTa: formData.nameTa.trim(),
        category: formData.category,
        unit: formData.unit,
        unitEn: formData.unitEn,
        price: Number(formData.price)
      };

      if (editingId) {
        await onUpdateProduct(editingId, payload);
        resetForm(0);
      } else {
        await onAddProduct(payload);
        resetForm(1);
      }
    } catch (err) {
      alert('Error saving product: ' + err.message);
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleStartEdit = (prod) => {
    setEditingId(prod.id);
    setFormData({
      code: prod.code || '',
      nameEn: prod.nameEn || '',
      nameTa: prod.nameTa || '',
      category: prod.category || 'savory',
      unit: prod.unit || 'கிலோ',
      unitEn: prod.unitEn || 'kg',
      price: prod.price
    });
    if (formTopRef.current) {
      formTopRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const filtered = products.filter((p) => {
    const q = searchQuery.toLowerCase().trim();
    return (
      !q ||
      (p.nameEn && p.nameEn.toLowerCase().includes(q)) ||
      (p.nameTa && p.nameTa.toLowerCase().includes(q)) ||
      (p.code && p.code.toLowerCase().includes(q))
    );
  });

  return (
    <div className="subview-card" ref={formTopRef}>
      <h2 className="subview-title">
        <Package size={22} style={{ color: 'var(--primary-blue)' }} />
        {editingId
          ? 'Update Product Details (பொருள் விவரம் புதுப்பிக்க)'
          : 'Add / Update Product (புதிய பொருள் சேர்க்க - No Stock Maintenance)'}
      </h2>

      {/* Add / Update Product Form (NO Stock fields) */}
      <form
        onSubmit={handleSubmit}
        style={{
          marginBottom: '28px',
          background: editingId ? '#eff6ff' : '#f8fafc',
          padding: '20px',
          borderRadius: '8px',
          border: editingId ? '1.5px solid #93c5fd' : '1px solid #e2e8f0'
        }}
      >
        <div className="form-grid-3">
          <div className="meta-field-group">
            <label className="meta-label">Product Name (English) *</label>
            <input
              type="text"
              className="clean-input"
              placeholder="e.g. Kai Murukku"
              value={formData.nameEn}
              onChange={(e) => setFormData({ ...formData, nameEn: e.target.value })}
              required
            />
          </div>

          <div className="meta-field-group">
            <label className="meta-label">Product Name (Tamil) *</label>
            <input
              type="text"
              className="clean-input"
              placeholder="எ.கா: கை முறுக்கு"
              value={formData.nameTa}
              onChange={(e) => setFormData({ ...formData, nameTa: e.target.value })}
              required
            />
          </div>

          <div className="meta-field-group">
            <label className="meta-label">Product Code / SKU</label>
            <input
              type="text"
              className="clean-input"
              placeholder="101"
              value={formData.code}
              onChange={(e) => setFormData({ ...formData, code: e.target.value })}
            />
          </div>
        </div>

        <div className="form-grid-3">
          <div className="meta-field-group">
            <label className="meta-label">Price (விற்பனை விலை ₹) *</label>
            <input
              type="number"
              step="0.01"
              min="0"
              className="clean-input"
              placeholder="0.00"
              value={formData.price}
              onChange={(e) => setFormData({ ...formData, price: e.target.value })}
              required
            />
          </div>

          <div className="meta-field-group">
            <label className="meta-label">Unit (அளவீடு)</label>
            <select
              className="clean-select"
              value={formData.unit}
              onChange={(e) => {
                const u = e.target.value;
                const uEn =
                  u === 'கிலோ'
                    ? 'kg'
                    : u === 'பாக்கெட்'
                      ? 'pkt'
                      : u === 'தட்டு'
                        ? 'plate'
                        : u === 'கப்'
                          ? 'cup'
                          : 'pcs';
                setFormData({ ...formData, unit: u, unitEn: uEn });
              }}
            >
              <option value="கிலோ">கிலோ (kg)</option>
              <option value="பாக்கெட்">பாக்கெட் (pkt)</option>
              <option value="பீஸ்">பீஸ் (piece)</option>
              <option value="தட்டு">தட்டு (plate)</option>
              <option value="கப்">கப் (cup)</option>
            </select>
          </div>

          <div className="meta-field-group">
            <label className="meta-label">Category (வகை)</label>
            <select
              className="clean-select"
              value={formData.category}
              onChange={(e) => setFormData({ ...formData, category: e.target.value })}
            >
              <option value="savory">கார வகைகள் (Savories &amp; Murukku)</option>
              <option value="sweets">இனிப்புகள் (Sweets)</option>
              <option value="mixture">மிக்சர் &amp; சேவு (Mixture &amp; Sev)</option>
              <option value="chips">சிப்ஸ் &amp; தட்டை (Chips &amp; Crisps)</option>
              <option value="bakery">பேக்கரி &amp; ரஸ்க் (Bakery)</option>
              <option value="beverages">பானங்கள் (Beverages)</option>
            </select>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '12px' }}>
          {editingId && (
            <button
              type="button"
              className="btn-clear-bill"
              style={{ padding: '8px 18px', fontSize: '13.5px' }}
              onClick={() => resetForm(0)}
            >
              Cancel Edit
            </button>
          )}

          <button
            type="submit"
            className="btn-new-bill"
            disabled={isSubmitting}
            style={{ padding: '10px 24px', fontSize: '14px' }}
          >
            {isSubmitting ? <Loader2 size={16} className="spin" /> : <Plus size={16} />}
            {isSubmitting
              ? editingId
                ? 'Updating...'
                : 'Adding...'
              : editingId
                ? 'Update Product'
                : 'Add Product'}
          </button>
        </div>
      </form>

      {/* All Items in MongoDB List Below in the Same Tab */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '14px',
          flexWrap: 'wrap',
          gap: '12px'
        }}
      >
        <h3 style={{ fontSize: '16px', fontWeight: 700, color: '#334155' }}>
          All Products in Database ({products.length} Items in MongoDB)
        </h3>

        <div style={{ width: '320px', position: 'relative' }}>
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
            placeholder="Search by English, Tamil or Code..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      <div className="billing-table-wrapper">
        <table className="billing-table">
          <thead>
            <tr>
              <th style={{ width: '10%' }}>CODE</th>
              <th style={{ width: '30%' }}>PRODUCT (ENGLISH)</th>
              <th style={{ width: '28%' }}>PRODUCT (TAMIL)</th>
              <th style={{ width: '10%' }}>UNIT</th>
              <th style={{ width: '10%' }}>PRICE</th>
              <th style={{ width: '12%', textAlign: 'center' }}>ACTION</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((p) => (
              <tr key={p.id}>
                <td>
                  <strong>#{p.code || '-'}</strong>
                </td>
                <td>
                  <strong style={{ color: '#1e293b' }}>{p.nameEn}</strong>
                </td>
                <td>
                  <span className="tamil-name-text">{p.nameTa}</span>
                </td>
                <td style={{ color: '#475569', fontWeight: 600 }}>{p.unit}</td>
                <td>
                  <strong style={{ color: 'var(--primary-blue)' }}>
                    ₹{Number(p.price).toFixed(2)}
                  </strong>
                </td>
                <td style={{ textAlign: 'center' }}>
                  <div style={{ display: 'flex', justifyContent: 'center', gap: '8px' }}>
                    <button
                      type="button"
                      className="btn-tab-item"
                      style={{ padding: '5px 10px', fontSize: '12px' }}
                      title="Edit Product"
                      onClick={() => handleStartEdit(p)}
                    >
                      <Edit2 size={13} />
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn-remove-row"
                      disabled={deletingId === p.id}
                      style={{ padding: '5px 10px', fontSize: '12px' }}
                      title="Delete Product"
                      onClick={async () => {
                        if (deletingId) return;
                        if (window.confirm(`Delete "${p.nameEn}" (${p.nameTa})?`)) {
                          try {
                            setDeletingId(p.id);
                            await onDeleteProduct(p.id);
                          } finally {
                            setDeletingId(null);
                          }
                        }
                      }}
                    >
                      {deletingId === p.id ? <Loader2 size={13} className="spin" /> : <Trash2 size={13} />}
                    </button>
                  </div>
                </td>
              </tr>
            ))}

            {filtered.length === 0 && (
              <tr>
                <td colSpan="6" style={{ textAlign: 'center', padding: '36px', color: '#94a3b8' }}>
                  {products.length === 0
                    ? 'தரவுத்தளத்தில் பொருட்கள் எதுவும் இல்லை — மேலே உள்ள படிவத்தில் முதல் பொருளைச் சேர்க்கவும்! (No products in DB yet. Add your first product above.)'
                    : 'தேடலுக்குப் பொருந்தும் பொருள் இல்லை (No matching products found).'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
