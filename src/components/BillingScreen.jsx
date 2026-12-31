import React, { useState, useEffect, useRef } from 'react';
import { Printer, Check, Loader2 } from 'lucide-react';
import { api } from '../services/api.js';
import { printDirectBill } from '../services/printService.js';
import BillHistory from './BillHistory.jsx';

export default function BillingScreen({
  products = [],
  bills = [],
  customers = [],
  nextBillNumber,
  settings,
  onBillCreated,
  onUpdateBill,
  onDeleteBill,
  onPurgeOldBills,
  isActive = true
}) {
  const getTodayDateStr = () => {
    const d = new Date();
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  };

  const generateFallbackBillNumber = () => {
    if (nextBillNumber) return nextBillNumber;
    const d = new Date();
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    const count = bills && bills.length > 0 ? bills.length + 1 : 1;
    return `${day}${month}${year}${String(count).padStart(3, '0')}`;
  };

  const createEmptyRow = (offset = 0) => ({
    id: Date.now() + offset + Math.random(),
    productId: null,
    productEn: '',
    productTa: '-',
    unit: 'கிலோ',
    unitEn: 'kg',
    quantity: '',
    price: 0,
    total: 0
  });

  const searchInputRefs = useRef({});
  const qtyInputRefs = useRef({});
  const dropdownListRef = useRef(null);
  const dropdownItemRefs = useRef({});
  const customerDropdownRef = useRef(null);
  const focusTimersRef = useRef([]);

  const [openBills, setOpenBills] = useState(() => {
    try {
      const saved = localStorage.getItem('gopi_muruku_open_bills');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch (_) {}
    return [
      {
        id: 1,
        name: 'Bill 1',
        billNumber: generateFallbackBillNumber(),
        date: getTodayDateStr(),
        customerName: '',
        amountPaid: '',
        rows: [createEmptyRow()]
      }
    ];
  });

  const [activeBillId, setActiveBillId] = useState(() => {
    try {
      const savedId = localStorage.getItem('gopi_muruku_active_bill_id');
      if (savedId) return JSON.parse(savedId);
    } catch (_) {}
    return 1;
  });

  const [activeSubTab, setActiveSubTab] = useState('bill'); // 'bill' | 'history'
  const [activeSearchRowId, setActiveSearchRowId] = useState(null);
  const [highlightedDropdownIdx, setHighlightedDropdownIdx] = useState(0);
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false);
  const [oldBalance, setOldBalance] = useState(0);
  const [loadingOldBalance, setLoadingOldBalance] = useState(false);

  const [savingMode, setSavingMode] = useState(null); // null | 'save' | 'print'
  const savingLockRef = useRef(false);
  const isSaving = savingMode !== null;

  const activeBill = openBills.find((b) => b.id === activeBillId) || openBills[0];

  const cleanCustName = (activeBill.customerName || '').trim().replace(/\s+/g, ' ');
  const hasCustomer =
    Boolean(cleanCustName) &&
    cleanCustName.toLowerCase() !== 'cash' &&
    cleanCustName !== 'வாடிக்கையாளர் (Cash)';
  const matchedExistingCustomer = hasCustomer
    ? customers.find((c) => c.customerKey === cleanCustName.toLowerCase())
    : null;

  // Live lookup of customer's old balance from MongoDB when typing/selecting customer name
  useEffect(() => {
    if (!hasCustomer) {
      setOldBalance(0);
      setLoadingOldBalance(false);
      return;
    }

    if (!activeBill.isEdit) {
      const cached = customers.find((c) => c.customerKey === cleanCustName.toLowerCase());
      setOldBalance(cached ? Number(cached.balance) || 0 : 0);
    }

    let cancelled = false;
    setLoadingOldBalance(true);
    const timer = setTimeout(async () => {
      try {
        const res = await api.getCustomerBalance(
          cleanCustName,
          activeBill.isEdit ? activeBill.originalBillId : ''
        );
        if (!cancelled) {
          setOldBalance(Number(res.balance) || 0);
        }
      } catch (_) {
      } finally {
        if (!cancelled) setLoadingOldBalance(false);
      }
    }, 150);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [cleanCustName, hasCustomer, activeBill.id, activeBill.isEdit, activeBill.originalBillId, customers, bills.length]);

  useEffect(() => {
    if (!nextBillNumber) return;
    setOpenBills((prev) =>
      prev.map((b) => {
        if (!b.isEdit && b.id === activeBillId) {
          const hasAnyProduct = b.rows.some((r) => r.productId);
          if (!hasAnyProduct && b.billNumber !== nextBillNumber) {
            return { ...b, billNumber: nextBillNumber };
          }
        }
        return b;
      })
    );
  }, [nextBillNumber, activeBillId]);

  useEffect(() => {
    try {
      localStorage.setItem('gopi_muruku_open_bills', JSON.stringify(openBills));
    } catch (_) {}
  }, [openBills]);

  useEffect(() => {
    try {
      localStorage.setItem('gopi_muruku_active_bill_id', JSON.stringify(activeBillId));
    } catch (_) {}
  }, [activeBillId]);

  // Live sync product prices & names when products are updated
  useEffect(() => {
    if (!products || products.length === 0) return;

    setOpenBills((prevBills) => {
      let hasChanges = false;
      const updatedBills = prevBills.map((bill) => {
        let billChanged = false;
        const updatedRows = bill.rows.map((row) => {
          if (!row.productId) return row;
          const latestProduct = products.find((p) => p.id === row.productId);
          if (!latestProduct) return row;

          const latestPrice = Number(latestProduct.price) || 0;
          const qty = Number(row.quantity) || 0;
          const latestTotal = qty > 0 ? Number((qty * latestPrice).toFixed(2)) : 0;

          if (
            row.price !== latestPrice ||
            row.total !== latestTotal ||
            row.productEn !== latestProduct.nameEn ||
            row.productTa !== latestProduct.nameTa ||
            row.unit !== latestProduct.unit
          ) {
            billChanged = true;
            return {
              ...row,
              productEn: latestProduct.nameEn,
              productTa: latestProduct.nameTa,
              unit: latestProduct.unit,
              unitEn: latestProduct.unitEn,
              price: latestPrice,
              total: latestTotal
            };
          }
          return row;
        });

        if (billChanged) {
          hasChanges = true;
          return { ...bill, rows: updatedRows };
        }
        return bill;
      });

      return hasChanges ? updatedBills : prevBills;
    });
  }, [products]);

  const cancelPendingFocus = () => {
    focusTimersRef.current.forEach((id) => clearTimeout(id));
    focusTimersRef.current = [];
  };

  const focusFirstField = (specificRowId) => {
    if (!isActive) return;
    cancelPendingFocus();

    const attempt = () => {
      if (!isActive) return true;
      const currentActive = document.activeElement;
      if (
        currentActive &&
        (currentActive.classList?.contains('qty-table-input') ||
          currentActive.classList?.contains('product-search-input') ||
          currentActive.classList?.contains('customer-name-input') ||
          currentActive.classList?.contains('ledger-paid-input'))
      ) {
        if (specificRowId) {
          const target = searchInputRefs.current[specificRowId];
          if (currentActive === target) return true;
        } else {
          return true;
        }
      }

      if (specificRowId && searchInputRefs.current[specificRowId]) {
        searchInputRefs.current[specificRowId].focus();
        return true;
      }
      const firstRowId = activeBill?.rows?.[0]?.id;
      if (firstRowId && searchInputRefs.current[firstRowId]) {
        searchInputRefs.current[firstRowId].focus();
        return true;
      }
      const domInput = document.querySelector('.billing-table tbody tr:first-child .product-search-input');
      if (domInput) {
        domInput.focus();
        return true;
      }
      return false;
    };

    if (attempt()) return;
    focusTimersRef.current = [
      setTimeout(() => attempt(), 40),
      setTimeout(() => attempt(), 120),
      setTimeout(() => attempt(), 300)
    ];
  };

  useEffect(() => {
    if (isActive && activeSubTab === 'bill') {
      const emptyRow = activeBill?.rows?.find((r) => !r.productId);
      focusFirstField(emptyRow?.id);
    } else if (!isActive) {
      cancelPendingFocus();
      setActiveSearchRowId(null);
      setShowCustomerDropdown(false);
    }
  }, [isActive, activeBillId, activeSubTab]);

  useEffect(() => {
    if (activeSearchRowId && dropdownListRef.current) {
      const container = dropdownListRef.current;
      const targetItem =
        dropdownItemRefs.current[highlightedDropdownIdx] ||
        container.querySelectorAll('.product-dropdown-item')[highlightedDropdownIdx] ||
        container.querySelector('.product-dropdown-item.highlighted');

      if (targetItem && container) {
        const itemTop = targetItem.offsetTop;
        const itemBottom = itemTop + targetItem.offsetHeight;
        const containerTop = container.scrollTop;
        const containerBottom = containerTop + container.clientHeight;

        if (itemTop < containerTop) {
          container.scrollTop = itemTop;
        } else if (itemBottom > containerBottom) {
          container.scrollTop = itemBottom - container.clientHeight;
        }
      }
    }
  }, [highlightedDropdownIdx, activeSearchRowId]);

  useEffect(() => {
    if (activeSearchRowId) {
      const rowEl = document.querySelector(`tr[data-row-id="${activeSearchRowId}"]`);
      if (rowEl) {
        const rect = rowEl.getBoundingClientRect();
        const windowHeight = window.innerHeight || document.documentElement.clientHeight;
        if (rect.bottom + 260 > windowHeight || rect.top < 80) {
          rowEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
    }
  }, [activeSearchRowId]);

  const updateActiveBill = (patch) => {
    setOpenBills((prev) =>
      prev.map((bill) => (bill.id === activeBill.id ? { ...bill, ...patch } : bill))
    );
  };

  const handleAddNewBill = () => {
    const nextId = openBills.length > 0 ? Math.max(...openBills.map((b) => b.id)) + 1 : 1;
    const firstRow = createEmptyRow();
    const newBill = {
      id: nextId,
      name: `Bill ${nextId}`,
      billNumber: generateFallbackBillNumber(),
      date: getTodayDateStr(),
      customerName: '',
      amountPaid: '',
      rows: [firstRow]
    };
    setOpenBills((prev) => [...prev, newBill]);
    setActiveBillId(nextId);
    setActiveSubTab('bill');
    setActiveSearchRowId(null);
    setShowCustomerDropdown(false);
    setHighlightedDropdownIdx(0);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    focusFirstField(firstRow.id);
  };

  const handleEditBill = (billToEdit) => {
    const editTabId = Date.now();
    const editRows = (billToEdit.items || []).map((item, idx) => ({
      id: Date.now() + idx + Math.random(),
      productId: item.productId || item.id,
      code: item.code || '',
      productEn: item.nameEn,
      productTa: item.nameTa,
      unit: item.unit,
      unitEn: item.unitEn,
      quantity: item.quantity,
      price: item.price,
      total: item.total
    }));
    editRows.push(createEmptyRow(999));

    const isNamed = Boolean(billToEdit.customerKey);
    const newBillTab = {
      id: editTabId,
      isEdit: true,
      originalBillId: billToEdit.id,
      name: `Bill (${billToEdit.billNumber})`,
      billNumber: billToEdit.billNumber,
      date: billToEdit.date,
      customerName: isNamed ? billToEdit.customerName : '',
      amountPaid: isNamed ? String(billToEdit.amountPaid ?? 0) : '',
      rows: editRows
    };

    setOpenBills((prev) => [...prev, newBillTab]);
    setActiveBillId(editTabId);
    setActiveSubTab('bill');
  };

  const handleCloseBillTab = (e, billId) => {
    e.stopPropagation();
    if (openBills.length === 1) {
      handleClearBill();
      return;
    }
    const remaining = openBills.filter((b) => b.id !== billId);
    setOpenBills(remaining);
    if (activeBillId === billId) {
      setActiveBillId(remaining[0].id);
    }
  };

  const updateActiveBillRows = (newRows) => {
    updateActiveBill({ rows: newRows });
  };

  const handleSearchChange = (rowId, text) => {
    const updated = activeBill.rows.map((row) =>
      row.id === rowId ? { ...row, productEn: text } : row
    );
    updateActiveBillRows(updated);
    setActiveSearchRowId(rowId);
    setHighlightedDropdownIdx(0);
    if (dropdownListRef.current) {
      dropdownListRef.current.scrollTop = 0;
    }
  };

  const handleSelectProduct = (rowId, product) => {
    const updated = activeBill.rows.map((row) => {
      if (row.id === rowId) {
        const qty = row.quantity && Number(row.quantity) > 0 ? Number(row.quantity) : 1;
        const total = Number((qty * product.price).toFixed(2));
        return {
          ...row,
          productId: product.id,
          code: product.code,
          productEn: product.nameEn,
          productTa: product.nameTa,
          unit: product.unit,
          unitEn: product.unitEn,
          quantity: qty,
          price: product.price,
          total
        };
      }
      return row;
    });

    updateActiveBillRows(updated);
    setActiveSearchRowId(null);

    setTimeout(() => {
      if (qtyInputRefs.current[rowId]) {
        qtyInputRefs.current[rowId].focus();
        qtyInputRefs.current[rowId].select();
      }
    }, 60);
  };

  const handleSearchKeyDown = (e, rowId, matchingProducts) => {
    if (!matchingProducts || matchingProducts.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveSearchRowId(rowId);
      setHighlightedDropdownIdx((prev) => Math.min(prev + 1, matchingProducts.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveSearchRowId(rowId);
      setHighlightedDropdownIdx((prev) => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const selected = matchingProducts[highlightedDropdownIdx] || matchingProducts[0];
      if (selected) handleSelectProduct(rowId, selected);
    } else if (e.key === 'Escape') {
      setActiveSearchRowId(null);
    }
  };

  const handleQuantityChange = (rowId, qtyStr) => {
    const updated = activeBill.rows.map((row) => {
      if (row.id === rowId) {
        const qty = qtyStr === '' ? '' : Number(qtyStr);
        const rowPrice =
          row.price !== undefined && row.price !== '' && !isNaN(Number(row.price))
            ? Number(row.price)
            : products.find((p) => p.id === row.productId)?.price || 0;
        const total = qty > 0 && rowPrice > 0 ? Number((qty * rowPrice).toFixed(2)) : 0;
        return {
          ...row,
          quantity: qtyStr,
          price: row.price !== undefined ? row.price : rowPrice,
          total
        };
      }
      return row;
    });
    updateActiveBillRows(updated);
  };

  const handleQtyKeyDown = (e, rowId, currentIndex) => {
    if (e.key === 'Enter') {
      e.preventDefault();

      const currentRow = activeBill.rows.find((r) => r.id === rowId);
      if (currentRow && (!currentRow.quantity || Number(currentRow.quantity) <= 0)) {
        handleQuantityChange(rowId, 1);
      }

      if (currentIndex + 1 < activeBill.rows.length) {
        const nextRow = activeBill.rows[currentIndex + 1];
        if (searchInputRefs.current[nextRow.id]) {
          searchInputRefs.current[nextRow.id].focus();
          searchInputRefs.current[nextRow.id].select();
          const nextRowEl = document.querySelector(`tr[data-row-id="${nextRow.id}"]`);
          if (nextRowEl) nextRowEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      } else {
        const newRow = createEmptyRow();
        updateActiveBillRows([...activeBill.rows, newRow]);
        setTimeout(() => {
          if (searchInputRefs.current[newRow.id]) {
            searchInputRefs.current[newRow.id].focus();
            const newRowEl = document.querySelector(`tr[data-row-id="${newRow.id}"]`);
            if (newRowEl) newRowEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 60);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const currentRow = activeBill.rows.find((r) => r.id === rowId);
      const currentQty = Number(currentRow?.quantity || 0);
      handleQuantityChange(rowId, Math.round((currentQty + 1) * 100) / 100);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const currentRow = activeBill.rows.find((r) => r.id === rowId);
      const currentQty = Number(currentRow?.quantity || 1);
      handleQuantityChange(rowId, Math.max(0.1, Math.round((currentQty - 1) * 100) / 100));
    }
  };

  const handleRemoveRow = (rowId) => {
    let updated = activeBill.rows.filter((r) => r.id !== rowId);
    if (updated.length === 0) {
      const freshRow = createEmptyRow();
      updateActiveBillRows([freshRow]);
      focusFirstField(freshRow.id);
      return;
    }
    updateActiveBillRows(updated);
  };

  const handleClearBill = () => {
    const freshRow = createEmptyRow();
    updateActiveBill({
      customerName: '',
      amountPaid: '',
      rows: [freshRow]
    });
    setOldBalance(0);
    setActiveSearchRowId(null);
    setShowCustomerDropdown(false);
    setHighlightedDropdownIdx(0);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    focusFirstField(freshRow.id);
  };

  const handleCancelEdit = () => {
    if (activeBill.isEdit) {
      const remaining = openBills.filter((b) => b.id !== activeBill.id);
      if (remaining.length > 0) {
        setOpenBills(remaining);
        setActiveBillId(remaining[0].id);
      } else {
        const freshId = Date.now();
        setOpenBills([
          {
            id: freshId,
            name: 'Bill 1',
            billNumber: generateFallbackBillNumber(),
            date: getTodayDateStr(),
            customerName: '',
            amountPaid: '',
            rows: [createEmptyRow(1)]
          }
        ]);
        setActiveBillId(freshId);
      }
      setActiveSubTab('history');
    }
  };

  // Current bill total + Old Balance = Final Total
  const itemsTotal = activeBill.rows.reduce((sum, r) => {
    const p = r.productId ? products.find((prod) => prod.id === r.productId) : null;
    const price =
      r.price !== undefined && r.price !== '' && !isNaN(Number(r.price))
        ? Number(r.price)
        : p
          ? Number(p.price)
          : 0;
    const qty = Number(r.quantity) || 0;
    const rowTot = qty > 0 ? Number((qty * price).toFixed(2)) : Number(r.total) || 0;
    return sum + rowTot;
  }, 0);

  const effectiveOldBalance = hasCustomer ? Number(oldBalance || 0) : 0;
  const finalTotalAmount = Number((itemsTotal + effectiveOldBalance).toFixed(2));

  const handleSaveBill = async (shouldPrint = true) => {
    if (savingLockRef.current || isSaving) return;
    const validItems = activeBill.rows.filter((r) => r.productId && Number(r.quantity) > 0);

    if (validItems.length === 0) {
      alert('தயவுசெய்து ஒரு பொருளையாவது பில்லில் சேர்க்கவும்! (Please select a product first)');
      return;
    }

    savingLockRef.current = true;
    setSavingMode(shouldPrint ? 'print' : 'save');

    const billData = {
      billNumber: activeBill.billNumber,
      date: activeBill.date,
      customerName: hasCustomer ? cleanCustName : 'Cash',
      customerPhone: activeBill.customerPhone || '',
      items: validItems.map((item) => {
        const prod = products.find((p) => p.id === item.productId);
        const price =
          item.price !== undefined && item.price !== '' && !isNaN(Number(item.price))
            ? Number(item.price)
            : prod
              ? Number(prod.price)
              : 0;
        const qty = Number(item.quantity);
        return {
          productId: item.productId,
          code: prod ? prod.code : item.code || '',
          nameTa: item.productTa || (prod ? prod.nameTa : '-'),
          nameEn: item.productEn || (prod ? prod.nameEn : '-'),
          unit: prod ? prod.unit : item.unit || 'கிலோ',
          unitEn: prod ? prod.unitEn : item.unitEn || 'kg',
          price,
          quantity: qty,
          total: Number((qty * price).toFixed(2))
        };
      }),
      subtotal: Number(itemsTotal.toFixed(2)),
      amountPaid: hasCustomer
        ? activeBill.isEdit
          ? Number(activeBill.amountPaid || 0)
          : Number(itemsTotal.toFixed(2))
        : Number(itemsTotal.toFixed(2)),
      discount: 0,
      taxAmount: 0,
      roundOff: 0,
      grandTotal: Number(itemsTotal.toFixed(2)),
      paymentMode: activeBill.paymentMode || 'cash',
      cashier: 'Admin'
    };

    try {
      let saved;
      if (activeBill.isEdit && onUpdateBill) {
        saved = await onUpdateBill(activeBill.originalBillId || activeBill.id, billData);
      } else {
        saved = await onBillCreated(billData);
      }

      if (shouldPrint) {
        await new Promise((resolve) => {
          printDirectBill(saved, settings, () => {
            focusFirstField();
            resolve();
          });
        });
      }

      if (activeBill.isEdit) {
        const remaining = openBills.filter((b) => b.id !== activeBill.id);
        if (remaining.length > 0) {
          setOpenBills(remaining);
          setActiveBillId(remaining[0].id);
        } else {
          const freshId = Date.now();
          setOpenBills([
            {
              id: freshId,
              name: 'Bill 1',
              billNumber: generateFallbackBillNumber(),
              date: getTodayDateStr(),
              customerName: '',
              amountPaid: '',
              rows: [createEmptyRow(1)]
            }
          ]);
          setActiveBillId(freshId);
        }
        setActiveSubTab('history');
      } else {
        const freshRow = createEmptyRow();
        setOpenBills((prev) =>
          prev.map((b) =>
            b.id === activeBill.id
              ? {
                  ...b,
                  billNumber: generateFallbackBillNumber(),
                  date: getTodayDateStr(),
                  customerName: '',
                  amountPaid: '',
                  rows: [freshRow]
                }
              : b
          )
        );
        setOldBalance(0);
        setActiveSearchRowId(null);
        setShowCustomerDropdown(false);
        setHighlightedDropdownIdx(0);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        focusFirstField(freshRow.id);
      }
    } catch (err) {
      alert('பில் சேமிப்பதில் பிழை: ' + err.message);
    } finally {
      savingLockRef.current = false;
      setSavingMode(null);
    }
  };

  useEffect(() => {
    if (!isActive) return;
    const handleKeyDown = (e) => {
      if (e.key === 'F2') {
        e.preventDefault();
        handleSaveBill(true);
      } else if (e.key === 'Escape') {
        setActiveSearchRowId(null);
        setShowCustomerDropdown(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  useEffect(() => {
    if (!isActive) return;
    const handleMouseDown = (e) => {
      cancelPendingFocus();
      if (activeSearchRowId) {
        const activeRow = document.querySelector(`tr[data-row-id="${activeSearchRowId}"]`);
        const activeCell = activeRow ? activeRow.querySelector('.product-search-cell') : null;
        if (!activeCell || !activeCell.contains(e.target)) {
          setActiveSearchRowId(null);
        }
      }
      if (showCustomerDropdown && customerDropdownRef.current && !customerDropdownRef.current.contains(e.target)) {
        setShowCustomerDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleMouseDown, true);
    return () => document.removeEventListener('mousedown', handleMouseDown, true);
  }, [isActive, activeSearchRowId, showCustomerDropdown]);

  const matchingCustomers = customers.filter((c) => {
    const q = (activeBill.customerName || '').toLowerCase().trim();
    return !q || c.customerName.toLowerCase().includes(q);
  });

  return (
    <div style={{ width: '100%' }}>
      {/* Subnav: Bill Tabs & Bill History */}
      <div className="bill-subnav-row">
        {openBills.map((bill) => (
          <div
            key={bill.id}
            className={`bill-tab-item ${activeSubTab === 'bill' && bill.id === activeBill.id ? 'active' : ''}`}
            onClick={() => {
              setActiveBillId(bill.id);
              setActiveSubTab('bill');
            }}
          >
            <span>{bill.name}</span>
            <button
              className="bill-tab-close"
              title="Close Bill"
              onClick={(e) => handleCloseBillTab(e, bill.id)}
            >
              ×
            </button>
          </div>
        ))}

        <div
          className={`bill-tab-item ${activeSubTab === 'history' ? 'active' : ''}`}
          onClick={() => setActiveSubTab('history')}
        >
          <span>Bill History ({bills.length})</span>
        </div>
      </div>

      {/* + New Bill button */}
      <div style={{ marginBottom: '18px' }}>
        <button className="btn-new-bill" onClick={handleAddNewBill}>
          + New Bill
        </button>
      </div>

      {activeSubTab === 'history' ? (
        <BillHistory
          bills={bills}
          settings={settings}
          onDeleteBill={onDeleteBill}
          onEditBill={handleEditBill}
          onPurgeOldBills={onPurgeOldBills}
        />
      ) : (
        <>
          {activeBill.isEdit && (
            <div className="edit-bill-banner">
              <div className="edit-banner-info">
                <span className="edit-badge">✏️ திருத்தப் பில் (Editing Bill)</span>
                <span className="edit-bill-details">
                  பில் எண்: <strong>{activeBill.billNumber}</strong> | தேதி: <strong>{activeBill.date}</strong>
                </span>
              </div>
              <div className="edit-banner-actions">
                <button
                  type="button"
                  className="btn-save-edit"
                  disabled={isSaving}
                  onClick={() => handleSaveBill(false)}
                >
                  {savingMode === 'save' ? <Loader2 size={15} className="spin" /> : '✓'}
                  {savingMode === 'save' ? 'Saving...' : 'Save Changes'}
                </button>
                <button
                  type="button"
                  className="btn-print-edit"
                  disabled={isSaving}
                  onClick={() => handleSaveBill(true)}
                >
                  {savingMode === 'print' ? <Loader2 size={15} className="spin" /> : <Printer size={15} />}
                  {savingMode === 'print' ? 'Printing...' : 'Update & Print (F2)'}
                </button>
                <button type="button" className="btn-cancel-edit" onClick={handleCancelEdit}>
                  ✕ Cancel
                </button>
              </div>
            </div>
          )}

          {/* Bill Meta Row: Customer Name (unique), Bill Number & Date */}
          <div className="bill-meta-grid-3">
            <div className="meta-field-group" style={{ position: 'relative' }} ref={customerDropdownRef}>
              <label className="meta-label">
                Customer Name (வாடிக்கையாளர் பெயர்)
                {hasCustomer && (
                  <span
                    style={{
                      marginLeft: '8px',
                      fontSize: '12px',
                      color: matchedExistingCustomer
                        ? effectiveOldBalance > 0
                          ? '#d97706'
                          : '#16a34a'
                        : '#2563eb',
                      fontWeight: 700
                    }}
                  >
                    {loadingOldBalance
                      ? '(Checking old balance...)'
                      : matchedExistingCustomer
                        ? `• Existing (${matchedExistingCustomer.customerName}) | Old Bal: ₹${effectiveOldBalance.toFixed(2)}`
                        : '• New Unique Customer'}
                  </span>
                )}
              </label>
              <input
                type="text"
                className="meta-input customer-name-input"
                style={{ backgroundColor: '#ffffff', borderColor: hasCustomer ? '#3b82f6' : '#cbd5e1' }}
                placeholder="Enter customer name (optional for Cash)"
                value={activeBill.customerName || ''}
                onChange={(e) => {
                  updateActiveBill({ customerName: e.target.value });
                  setShowCustomerDropdown(true);
                }}
                onMouseDown={() => cancelPendingFocus()}
                onFocus={() => {
                  cancelPendingFocus();
                  if (customers.length > 0) setShowCustomerDropdown(true);
                }}
              />

              {showCustomerDropdown && matchingCustomers.length > 0 && (
                <div className="product-dropdown-list" style={{ left: 0, right: 0 }}>
                  {matchingCustomers.slice(0, 20).map((c) => (
                    <div
                      key={c.customerKey}
                      className="product-dropdown-item"
                      onClick={() => {
                        updateActiveBill({ customerName: c.customerName });
                        setOldBalance(Number(c.balance) || 0);
                        setShowCustomerDropdown(false);
                      }}
                    >
                      <div>
                        <div className="item-en-title">{c.customerName}</div>
                        {c.phone && (
                          <div style={{ fontSize: '11.5px', color: '#64748b' }}>📞 {c.phone}</div>
                        )}
                      </div>
                      <div
                        style={{
                          fontWeight: 800,
                          fontSize: '13px',
                          color: c.balance > 0 ? '#dc2626' : '#15803d'
                        }}
                      >
                        Old Bal: ₹{Number(c.balance || 0).toFixed(2)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="meta-field-group">
              <label className="meta-label">Bill Number</label>
              <input type="text" className="meta-input" value={activeBill.billNumber} readOnly />
            </div>

            <div className="meta-field-group">
              <label className="meta-label">Date</label>
              <input type="text" className="meta-input" value={activeBill.date} readOnly />
            </div>
          </div>

          {/* Billing Table (NO Stock Maintenance / Available Column) */}
          <div className="billing-table-wrapper">
            <table className="billing-table">
              <thead>
                <tr>
                  <th style={{ width: '5%' }}>#</th>
                  <th style={{ width: '32%' }}>PRODUCT (ENGLISH)</th>
                  <th style={{ width: '26%' }}>PRODUCT (TAMIL)</th>
                  <th style={{ width: '12%' }}>QUANTITY</th>
                  <th style={{ width: '10%' }}>PRICE</th>
                  <th style={{ width: '10%' }}>TOTAL</th>
                  <th style={{ width: '8%', textAlign: 'center' }}>ACTION</th>
                </tr>
              </thead>
              <tbody>
                {activeBill.rows.map((row, index) => {
                  const matchedProd = row.productId ? products.find((p) => p.id === row.productId) : null;
                  const currentPrice = matchedProd ? matchedProd.price : Number(row.price) || 0;
                  const qty = Number(row.quantity) || 0;
                  const currentTotal =
                    qty > 0 ? Number((qty * currentPrice).toFixed(2)) : Number(row.total) || 0;

                  const q = (row.productEn || '').toLowerCase().trim();
                  const matchingProducts = products.filter(
                    (p) =>
                      !q ||
                      p.nameEn.toLowerCase().includes(q) ||
                      p.nameTa.toLowerCase().includes(q) ||
                      (p.code && p.code.toLowerCase().includes(q))
                  );
                  const displayedProducts = matchingProducts.slice(0, 60);

                  return (
                    <tr key={row.id} data-row-id={row.id}>
                      <td>
                        <strong>{index + 1}</strong>
                      </td>

                      <td
                        className="product-search-cell"
                        onClick={() => searchInputRefs.current[row.id]?.focus()}
                      >
                        <input
                          ref={(el) => (searchInputRefs.current[row.id] = el)}
                          type="text"
                          className="product-search-input"
                          placeholder="Search product..."
                          value={row.productEn}
                          onChange={(e) => handleSearchChange(row.id, e.target.value)}
                          onMouseDown={() => cancelPendingFocus()}
                          onClick={(e) => {
                            e.stopPropagation();
                            cancelPendingFocus();
                            setActiveSearchRowId(row.id);
                          }}
                          onFocus={() => {
                            cancelPendingFocus();
                            setActiveSearchRowId(row.id);
                            setHighlightedDropdownIdx(0);
                            if (dropdownListRef.current) dropdownListRef.current.scrollTop = 0;
                          }}
                          onKeyDown={(e) => handleSearchKeyDown(e, row.id, displayedProducts)}
                        />

                        {activeSearchRowId === row.id && (
                          <div ref={dropdownListRef} className="product-dropdown-list">
                            {displayedProducts.map((prod, pIdx) => (
                              <div
                                key={prod.id}
                                ref={(el) => (dropdownItemRefs.current[pIdx] = el)}
                                className={`product-dropdown-item ${pIdx === highlightedDropdownIdx ? 'highlighted' : ''}`}
                                onClick={() => handleSelectProduct(row.id, prod)}
                                onMouseEnter={() => setHighlightedDropdownIdx(pIdx)}
                              >
                                <div>
                                  <div className="item-en-title">{prod.nameEn}</div>
                                  <div className="item-ta-sub">{prod.nameTa}</div>
                                </div>
                                <div style={{ textAlign: 'right' }}>
                                  <div className="item-price-badge">₹{Number(prod.price).toFixed(2)}</div>
                                  <div style={{ fontSize: '11px', color: '#64748b' }}>
                                    #{prod.code} • {prod.unit}
                                  </div>
                                </div>
                              </div>
                            ))}

                            {matchingProducts.length > 60 && (
                              <div
                                style={{
                                  padding: '8px 16px',
                                  fontSize: '12px',
                                  color: '#64748b',
                                  background: '#f8fafc',
                                  textAlign: 'center',
                                  borderTop: '1px solid #e2e8f0'
                                }}
                              >
                                மேலும் {matchingProducts.length - 60} பொருட்கள் உள்ளன (Type to narrow search)
                              </div>
                            )}

                            {matchingProducts.length === 0 && (
                              <div style={{ padding: '12px 16px', fontSize: '13px', color: '#94a3b8' }}>
                                {products.length === 0
                                  ? 'No products in DB yet — add products in "Add / Update Products" tab'
                                  : 'பொருட்கள் கிடைக்கவில்லை (No matching products)'}
                              </div>
                            )}
                          </div>
                        )}
                      </td>

                      <td>
                        <span className="tamil-name-text">
                          {matchedProd ? matchedProd.nameTa : row.productTa}
                        </span>
                      </td>

                      <td onClick={() => qtyInputRefs.current[row.id]?.focus()}>
                        <input
                          ref={(el) => (qtyInputRefs.current[row.id] = el)}
                          type="number"
                          step="0.05"
                          min="0.05"
                          className="qty-table-input"
                          value={row.quantity}
                          onChange={(e) => handleQuantityChange(row.id, e.target.value)}
                          onMouseDown={() => cancelPendingFocus()}
                          onFocus={() => cancelPendingFocus()}
                          onKeyDown={(e) => handleQtyKeyDown(e, row.id, index)}
                        />
                      </td>

                      <td style={{ fontWeight: 600, color: '#1e293b' }}>
                        ₹{Number(currentPrice || 0).toFixed(2)}
                      </td>

                      <td>
                        <strong style={{ fontSize: '15px' }}>
                          ₹{Number(currentTotal || 0).toFixed(2)}
                        </strong>
                      </td>

                      <td style={{ textAlign: 'center' }}>
                        <button className="btn-remove-row" onClick={() => handleRemoveRow(row.id)}>
                          Remove
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Totals: Bill Amount, Old Balance, Final Total (when Customer Name entered) */}
            {!hasCustomer ? (
              <div className="grand-total-row">
                <span className="grand-total-label">Total Bill Amount:</span>
                <span className="grand-total-value">₹{itemsTotal.toFixed(2)}</span>
              </div>
            ) : (
              <div className="customer-ledger-summary">
                <div className="ledger-row">
                  <span>Bill Amount (Total Bill Amount):</span>
                  <strong>₹{itemsTotal.toFixed(2)}</strong>
                </div>

                <div className="ledger-row">
                  <span>Old Balance ({cleanCustName}):</span>
                  <strong style={{ color: effectiveOldBalance > 0 ? '#d97706' : '#16a34a' }}>
                    + ₹{effectiveOldBalance.toFixed(2)}
                  </strong>
                </div>

                <div className="ledger-row total-highlight">
                  <span>Final Total (Old Balance + Bill Amount):</span>
                  <span style={{ color: '#2563eb' }}>₹{finalTotalAmount.toFixed(2)}</span>
                </div>
              </div>
            )}
          </div>

          <div className="bottom-actions-row">
            {activeBill.isEdit ? (
              <>
                <button type="button" className="btn-clear-bill" disabled={isSaving} onClick={handleCancelEdit}>
                  ✕ Cancel Edit
                </button>
                <div style={{ display: 'flex', gap: '12px' }}>
                  <button
                    type="button"
                    className="btn-save-bill"
                    disabled={isSaving}
                    onClick={() => handleSaveBill(false)}
                  >
                    {savingMode === 'save' ? <Loader2 size={17} className="spin" /> : <Check size={17} />}
                    <span>{savingMode === 'save' ? 'Saving...' : 'Save Changes'}</span>
                  </button>
                  <button
                    type="button"
                    className="btn-print-bill"
                    disabled={isSaving}
                    onClick={() => handleSaveBill(true)}
                  >
                    {savingMode === 'print' ? <Loader2 size={18} className="spin" /> : <Printer size={18} />}
                    <span>{savingMode === 'print' ? 'Printing...' : 'Update & Print'}</span>
                    <span className="shortcut-chip">F2</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <button type="button" className="btn-clear-bill" disabled={isSaving} onClick={handleClearBill}>
                  Clear Bill
                </button>
                <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn-save-bill"
                    disabled={isSaving}
                    onClick={() => handleSaveBill(false)}
                    title="Save bill to MongoDB without printing"
                  >
                    {savingMode === 'save' ? <Loader2 size={17} className="spin" /> : <Check size={17} />}
                    <span>{savingMode === 'save' ? 'Saving...' : 'Save Bill'}</span>
                  </button>
                  <button
                    type="button"
                    className="btn-print-bill"
                    disabled={isSaving}
                    onClick={() => handleSaveBill(true)}
                    title="Save & Print Bill (F2)"
                  >
                    {savingMode === 'print' ? <Loader2 size={18} className="spin" /> : <Printer size={18} />}
                    <span>{savingMode === 'print' ? 'Printing...' : 'Print Bill'}</span>
                    <span className="shortcut-chip">F2</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
