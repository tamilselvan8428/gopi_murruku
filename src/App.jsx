import React, { useState, useEffect, useCallback } from 'react';
import { Receipt, Package, Users, Wallet, Settings as SettingsIcon } from 'lucide-react';
import { api } from './services/api.js';
import BillingScreen from './components/BillingScreen.jsx';
import AddProducts from './components/AddProducts.jsx';
import AttendanceSystem from './components/AttendanceSystem.jsx';
import OldBalanceTab from './components/OldBalanceTab.jsx';
import Settings from './components/Settings.jsx';

export default function App() {
  const [isLoaded, setIsLoaded] = useState(false);
  const [dbError, setDbError] = useState('');
  const [activeNavTab, setActiveNavTab] = useState('billing');

  const [settings, setSettings] = useState(null);
  const [products, setProducts] = useState([]);
  const [bills, setBills] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [nextBillNumber, setNextBillNumber] = useState('');
  const [toastMessage, setToastMessage] = useState(null);

  const showToast = useCallback((msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  }, []);

  const refreshCustomers = useCallback(async () => {
    try {
      const custData = await api.getCustomers();
      setCustomers(custData.customers || []);
    } catch (_) {}
  }, []);

  const loadAllData = useCallback(async () => {
    try {
      const [settingsData, productsData, billsData, nextNoData, custData] = await Promise.all([
        api.getSettings(),
        api.getProducts(),
        api.getBills(),
        api.getNextBillNumber(),
        api.getCustomers()
      ]);
      setSettings(settingsData);
      setProducts(productsData);
      setBills(billsData);
      setNextBillNumber(nextNoData.billNumber);
      setCustomers(custData.customers || []);
      setDbError('');
      setIsLoaded(true);
    } catch (err) {
      console.error('Failed to load from MongoDB API:', err);
      setDbError(err.message || 'Cannot connect to backend / MongoDB');
      setIsLoaded(true);
    }
  }, []);

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  // Products handlers (NO stock maintenance)
  const handleAddProduct = async (prodData) => {
    const newProd = await api.addProduct(prodData);
    setProducts((prev) => [newProd, ...prev]);
    showToast(`"${newProd.nameEn}" (${newProd.nameTa}) added to MongoDB!`);
    return newProd;
  };

  const handleUpdateProduct = async (id, updates) => {
    const updated = await api.updateProduct(id, updates);
    setProducts((prev) => prev.map((p) => (p.id === id ? updated : p)));
    showToast(`"${updated.nameEn}" updated!`);
    return updated;
  };

  const handleDeleteProduct = async (id) => {
    await api.deleteProduct(id);
    setProducts((prev) => prev.filter((p) => p.id !== id));
    showToast('Product deleted!');
  };

  // Bills handlers (NO stock deduction)
  const handleBillCreated = async (billData) => {
    const newBill = await api.createBill(billData);
    setBills((prev) => [newBill, ...prev]);
    const [nextNoData] = await Promise.all([api.getNextBillNumber(), refreshCustomers()]);
    setNextBillNumber(nextNoData.billNumber);
    showToast(`Bill saved! No: ${newBill.billNumber}`);
    return newBill;
  };

  const handleUpdateBill = async (billId, billData) => {
    const updated = await api.updateBill(billId, billData);
    setBills((prev) => prev.map((b) => (b.id === billId ? updated : b)));
    await refreshCustomers();
    showToast(`Bill ${updated.billNumber} updated!`);
    return updated;
  };

  const handleDeleteBill = async (billId) => {
    await api.deleteBill(billId);
    setBills((prev) => prev.filter((b) => b.id !== billId));
    await refreshCustomers();
    showToast('Bill deleted!');
  };

  const handlePurgeOldBills = async () => {
    const res = await api.purgeOldBills();
    const [freshBills] = await Promise.all([api.getBills(), refreshCustomers()]);
    setBills(freshBills);
    if (res.purgedCount > 0) {
      showToast(`${res.purgedCount} old bills (3+ months) removed!`);
    } else {
      showToast('No bills older than 3 months found.');
    }
    return res;
  };

  const handleUpdateSettings = async (newSettings) => {
    const updated = await api.updateSettings(newSettings);
    setSettings(updated);
    showToast('Settings saved!');
    return updated;
  };

  const handleExportBackup = async () => {
    const data = await api.exportBackup();
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(data, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute(
      'download',
      `gopi_murukku_backup_${new Date().toISOString().slice(0, 10)}.json`
    );
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    showToast('MongoDB backup downloaded!');
  };

  const handleImportBackup = async (data) => {
    const res = await api.restoreBackup(data);
    if (res?.success) {
      await loadAllData();
      showToast('Backup restored to MongoDB!');
      return true;
    }
    return false;
  };

  if (!isLoaded) {
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100vh',
          gap: '12px'
        }}
      >
        <h2 style={{ color: '#2563eb', fontWeight: 800, fontSize: '24px' }}>
          NANDHINI SNACKS BILLING
        </h2>
        <p style={{ color: '#64748b', fontSize: '14px' }}>
          Connecting to MongoDB database...
        </p>
      </div>
    );
  }

  return (
    <div className="app-wrapper">
      {/* Top Navigation */}
      <nav className="main-nav-bar no-print">
        <div className="brand-pill">
          <span>{settings?.shopNameTa || 'நந்தினி ஸ்நாக்ஸ்'}</span>
        </div>

        <button
          className={`nav-tab ${activeNavTab === 'billing' ? 'active' : ''}`}
          onClick={() => setActiveNavTab('billing')}
        >
          <Receipt size={17} />
          Billing
        </button>

        <button
          className={`nav-tab ${activeNavTab === 'add-products' ? 'active' : ''}`}
          onClick={() => setActiveNavTab('add-products')}
        >
          <Package size={17} />
          Add / Update Products
        </button>

        <button
          className={`nav-tab ${activeNavTab === 'attendance' ? 'active' : ''}`}
          onClick={() => setActiveNavTab('attendance')}
        >
          <Users size={17} />
          Attendance &amp; Salary
        </button>

        <button
          className={`nav-tab ${activeNavTab === 'old-balance' ? 'active' : ''}`}
          onClick={() => setActiveNavTab('old-balance')}
        >
          <Wallet size={17} />
          Old Balance
        </button>

        <button
          className={`nav-tab ${activeNavTab === 'settings' ? 'active' : ''}`}
          onClick={() => setActiveNavTab('settings')}
          style={{ marginLeft: 'auto' }}
        >
          <SettingsIcon size={17} />
          Settings
        </button>

        <div className={`db-status-pill ${dbError ? 'error' : ''}`}>
          <span className="offline-dot"></span>
          <span>{dbError ? 'DB Disconnected' : 'MongoDB Connected'}</span>
        </div>
      </nav>

      {dbError && (
        <div
          style={{
            background: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#991b1b',
            padding: '12px 16px',
            borderRadius: '8px',
            marginBottom: '16px',
            fontWeight: 600
          }}
        >
          ⚠️ Backend / MongoDB connection error: {dbError}. Make sure MongoDB is running and click Retry:{' '}
          <button
            type="button"
            className="btn-tab-item"
            style={{ marginLeft: '8px' }}
            onClick={loadAllData}
          >
            Retry
          </button>
        </div>
      )}

      {/* Main Content */}
      <main>
        <div style={{ display: activeNavTab === 'billing' ? 'block' : 'none' }}>
          <BillingScreen
            isActive={activeNavTab === 'billing'}
            products={products}
            bills={bills}
            customers={customers}
            nextBillNumber={nextBillNumber}
            settings={settings}
            onBillCreated={handleBillCreated}
            onUpdateBill={handleUpdateBill}
            onDeleteBill={handleDeleteBill}
            onPurgeOldBills={handlePurgeOldBills}
          />
        </div>

        <div style={{ display: activeNavTab === 'add-products' ? 'block' : 'none' }}>
          <AddProducts
            products={products}
            onAddProduct={handleAddProduct}
            onUpdateProduct={handleUpdateProduct}
            onDeleteProduct={handleDeleteProduct}
          />
        </div>

        {activeNavTab === 'attendance' && <AttendanceSystem showToast={showToast} />}

        {activeNavTab === 'old-balance' && (
          <OldBalanceTab
            settings={settings}
            onRefreshCustomers={refreshCustomers}
            showToast={showToast}
          />
        )}

        {activeNavTab === 'settings' && (
          <Settings
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            productsCount={products.length}
            billsCount={bills.length}
          />
        )}
      </main>

      {toastMessage && (
        <div
          className="no-print"
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            backgroundColor: '#1e293b',
            color: '#ffffff',
            padding: '10px 18px',
            borderRadius: '6px',
            boxShadow: '0 8px 16px rgba(0, 0, 0, 0.2)',
            fontSize: '13.5px',
            fontWeight: 600,
            zIndex: 99999
          }}
        >
          ✓ {toastMessage}
        </div>
      )}
    </div>
  );
}
