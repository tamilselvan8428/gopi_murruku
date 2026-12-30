import React, { useState, useEffect } from 'react';
import {
  Settings as SettingsIcon,
  Store,
  Printer,
  Database,
  Download,
  Upload,
  Check,
  Loader2
} from 'lucide-react';

export default function Settings({
  settings,
  onUpdateSettings,
  onExportBackup,
  onImportBackup,
  productsCount,
  billsCount
}) {
  const [formData, setFormData] = useState({ ...(settings || {}) });
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [importStatus, setImportStatus] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);

  useEffect(() => {
    if (settings) setFormData({ ...settings });
  }, [settings]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (isSaving) return;
    try {
      setIsSaving(true);
      await onUpdateSettings(formData);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } finally {
      setIsSaving(false);
    }
  };

  const handleFileInput = (e) => {
    const file = e.target.files[0];
    if (!file || isRestoring) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        setIsRestoring(true);
        const json = JSON.parse(event.target.result);
        const ok = await onImportBackup(json);
        if (ok) {
          setImportStatus('காப்புப் பிரதி வெற்றிகரமாக மீட்டமைக்கப்பட்டது! (Backup restored to MongoDB!)');
        } else {
          setImportStatus('பிழை: தவறான கோப்பு வடிவம் (Invalid backup format)');
        }
      } catch (err) {
        setImportStatus('Error reading file: ' + err.message);
      } finally {
        setIsRestoring(false);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="view-container">
      <div className="view-header">
        <div className="view-title-group">
          <h2>
            <SettingsIcon size={24} style={{ color: 'var(--primary-blue)' }} />
            Shop &amp; MongoDB Settings (கடை அமைப்புகள்)
          </h2>
          <p>Shop name on bills, printer size, and full MongoDB backup/restore</p>
        </div>

        {saveSuccess && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#16a34a', fontWeight: 700 }}>
            <Check size={18} />
            Settings Saved!
          </div>
        )}
      </div>

      <form onSubmit={handleSave}>
        <div style={{ display: 'grid', gridTemplateColumns: '1.1fr 1fr', gap: '20px' }}>
          <div className="table-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <h3 style={{ fontSize: '16px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Store size={18} style={{ color: 'var(--primary-blue)' }} />
              Shop Details (பில்லில் தோன்றும் கடை விவரங்கள்)
            </h3>

            <div className="form-group">
              <label className="form-label">Shop Name (Tamil) *</label>
              <input
                type="text"
                name="shopNameTa"
                className="form-input"
                value={formData.shopNameTa || ''}
                onChange={handleChange}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">Shop Name (English)</label>
              <input
                type="text"
                name="shopNameEn"
                className="form-input"
                value={formData.shopNameEn || ''}
                onChange={handleChange}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Shop Address</label>
              <input
                type="text"
                name="address"
                className="form-input"
                value={formData.address || ''}
                onChange={handleChange}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div className="form-group">
                <label className="form-label">Phone</label>
                <input
                  type="text"
                  name="phone"
                  className="form-input"
                  value={formData.phone || ''}
                  onChange={handleChange}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Bill Prefix</label>
                <input
                  type="text"
                  name="billPrefix"
                  className="form-input"
                  value={formData.billPrefix || 'GM'}
                  onChange={handleChange}
                />
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div className="table-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <h3 style={{ fontSize: '16px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Printer size={18} style={{ color: '#d97706' }} />
                Printer &amp; Receipt Settings
              </h3>

              <div className="form-group">
                <label className="form-label">Thermal Paper Size</label>
                <select
                  name="printerType"
                  className="form-select"
                  value={formData.printerType || '80mm'}
                  onChange={handleChange}
                >
                  <option value="80mm">80mm (Standard POS Thermal Printer)</option>
                  <option value="58mm">58mm (Mini Handheld Thermal Printer)</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">UPI ID</label>
                <input
                  type="text"
                  name="upiId"
                  className="form-input"
                  placeholder="e.g. gopimurukku@upi"
                  value={formData.upiId || ''}
                  onChange={handleChange}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Bill Footer Note (Tamil)</label>
                <input
                  type="text"
                  name="billFooterNoteTa"
                  className="form-input"
                  value={formData.billFooterNoteTa || ''}
                  onChange={handleChange}
                />
              </div>
            </div>

            <div className="table-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px', border: '2px solid #22c55e' }}>
              <h3 style={{ fontSize: '16px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Database size={18} style={{ color: '#16a34a' }} />
                MongoDB Backup &amp; Restore
              </h3>

              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '12.5px', background: '#f1f5f9', padding: '5px 10px', borderRadius: '4px' }}>
                  📦 Products: <strong>{productsCount}</strong>
                </span>
                <span style={{ fontSize: '12.5px', background: '#f1f5f9', padding: '5px 10px', borderRadius: '4px' }}>
                  🧾 Bills: <strong>{billsCount}</strong>
                </span>
                <span style={{ fontSize: '12.5px', background: '#f0fdf4', color: '#166534', padding: '5px 10px', borderRadius: '4px' }}>
                  🗄️ Storage: <strong>MongoDB Atlas (nandhini_snacks_billing)</strong>
                </span>
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '4px' }}>
                <button
                  type="button"
                  style={{
                    flex: 1,
                    padding: '11px',
                    background: '#16a34a',
                    border: 'none',
                    borderRadius: '8px',
                    color: '#fff',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px'
                  }}
                  onClick={onExportBackup}
                >
                  <Download size={17} />
                  Backup JSON
                </button>

                <label
                  style={{
                    flex: 1,
                    padding: '11px',
                    background: '#2563eb',
                    border: 'none',
                    borderRadius: '8px',
                    color: '#fff',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px'
                  }}
                >
                  <Upload size={17} />
                  Restore JSON
                  <input type="file" accept=".json" onChange={handleFileInput} style={{ display: 'none' }} />
                </label>
              </div>

              {importStatus && (
                <div style={{ fontSize: '13px', color: '#065f46', fontWeight: 600, background: '#ecfdf5', borderRadius: '6px', padding: '8px 12px' }}>
                  ✓ {importStatus}
                </div>
              )}
            </div>
          </div>
        </div>

        <div style={{ marginTop: '20px', display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="btn-primary" disabled={isSaving} style={{ padding: '12px 32px', fontSize: '15px' }}>
            {isSaving ? <Loader2 size={18} className="spin" /> : <Check size={18} />}
            {isSaving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>
    </div>
  );
}
