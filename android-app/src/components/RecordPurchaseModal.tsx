import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  Plus,
  Trash2,
  Building2,
  Package,
  Calendar,
  Receipt,
  CreditCard,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  UserPlus,
  ChevronDown,
} from 'lucide-react';
import { Product, SupplierWithBalance } from '../types';
import { LocalKhataStorage } from '../services/storage';
import { ModalHeader } from './ModalHeader';
import { i18n } from '../services/i18n';
import { toPaise, fromPaise, addPaise, subtractPaise, multiplyPaise } from '../utils/currencyMath';

interface PurchaseItemRow {
  id: string;
  productId: string;
  productName: string;
  unit: string;
  quantity: number | '';
  rate: number | '';
  total: number;
}

interface RecordPurchaseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  initialSupplierId?: string;
  currencySymbol?: string;
}

export const RecordPurchaseModal: React.FC<RecordPurchaseModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  initialSupplierId,
  currencySymbol = '₹',
}) => {
  if (!isOpen) return null;

  // Load existing suppliers and products
  const [suppliers, setSuppliers] = useState<SupplierWithBalance[]>(() =>
    LocalKhataStorage.getSuppliersWithBalances()
  );
  const [products] = useState<Product[]>(() => LocalKhataStorage.getProducts());

  // Supplier selection / quick-create state
  const hasSuppliers = suppliers.length > 0;
  const [isNewSupplierMode, setIsNewSupplierMode] = useState<boolean>(!hasSuppliers);
  const [selectedSupplierId, setSelectedSupplierId] = useState<string>(() => {
    if (initialSupplierId && suppliers.some(s => s.id === initialSupplierId)) {
      return initialSupplierId;
    }
    return suppliers[0]?.id || '';
  });
  const [newSupplierName, setNewSupplierName] = useState('');
  const [newSupplierPhone, setNewSupplierPhone] = useState('');

  // Bill details
  const [invoiceNumber, setInvoiceNumber] = useState(() => {
    try {
      const existingTxs = LocalKhataStorage.getSupplierTransactions().filter(
        t => t.type === 'PURCHASE'
      );
      const nextSeq = existingTxs.length + 1;
      return `PUR-${String(nextSeq).padStart(3, '0')}`;
    } catch {
      return 'PUR-001';
    }
  });
  const [purchaseDate, setPurchaseDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [notes, setNotes] = useState('');

  // Stock Items rows
  const [items, setItems] = useState<PurchaseItemRow[]>([
    {
      id: 'row-1',
      productId: '',
      productName: '',
      unit: 'pcs',
      quantity: 10,
      rate: '',
      total: 0,
    },
  ]);

  // Payment Settlement
  const [manualTotalOverride, setManualTotalOverride] = useState<number | null>(null);
  const [amountPaidNow, setAmountPaidNow] = useState<number | ''>(0);
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE'>('UPI');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Auto-calculated item subtotal (exact integer paise)
  const itemsTotal = useMemo(() => {
    const totalPaise = items.reduce((sumPaise, it) => addPaise(sumPaise, toPaise(it.total || 0)), 0);
    return fromPaise(totalPaise);
  }, [items]);

  // Effective Total Bill Amount
  const totalBillAmount = manualTotalOverride !== null ? manualTotalOverride : itemsTotal;

  // Auto-calculated balance due to vendor (exact integer paise)
  const balanceDue = Math.max(
    0,
    fromPaise(subtractPaise(toPaise(totalBillAmount), toPaise(amountPaidNow || 0)))
  );

  const formatCurrency = (val: number) => {
    return i18n.formatAmount(val, currencySymbol);
  };

  // Item row operations
  const handleItemProductSelect = (rowId: string, prodId: string) => {
    const prod = products.find(p => p.id === prodId);
    setItems(prev =>
      prev.map(row => {
        if (row.id !== rowId) return row;
        if (!prod) {
          return { ...row, productId: '', productName: '', rate: '', total: 0 };
        }
        const unitCost = prod.costPrice || Math.round(prod.sellingPrice * 0.8) || 0;
        const qty = typeof row.quantity === 'number' ? row.quantity : 1;
        return {
          ...row,
          productId: prod.id,
          productName: prod.name,
          unit: prod.unit || 'pcs',
          rate: unitCost,
          total: qty * unitCost,
        };
      })
    );
  };

  const handleItemCustomName = (rowId: string, name: string) => {
    setItems(prev =>
      prev.map(row => {
        if (row.id !== rowId) return row;
        // Check if user typed an existing product name exactly
        const matched = products.find(
          p => p.name.toLowerCase() === name.trim().toLowerCase()
        );
        if (matched) {
          const unitCost = matched.costPrice || Math.round(matched.sellingPrice * 0.8) || 0;
          const qty = typeof row.quantity === 'number' ? row.quantity : 1;
          return {
            ...row,
            productId: matched.id,
            productName: matched.name,
            unit: matched.unit || 'pcs',
            rate: unitCost,
            total: qty * unitCost,
          };
        }
        return {
          ...row,
          productId: '',
          productName: name,
        };
      })
    );
  };

  const handleItemQuantityChange = (rowId: string, val: string) => {
    const qty = val === '' ? '' : Math.max(0, parseFloat(val) || 0);
    setItems(prev =>
      prev.map(row => {
        if (row.id !== rowId) return row;
        const currentRate = typeof row.rate === 'number' ? row.rate : 0;
        const totalPaise = typeof qty === 'number' ? multiplyPaise(toPaise(currentRate), qty) : 0;
        return {
          ...row,
          quantity: qty,
          total: fromPaise(totalPaise),
        };
      })
    );
  };

  const handleItemRateChange = (rowId: string, val: string) => {
    const rate = val === '' ? '' : Math.max(0, parseFloat(val) || 0);
    setItems(prev =>
      prev.map(row => {
        if (row.id !== rowId) return row;
        const currentQty = typeof row.quantity === 'number' ? row.quantity : 0;
        const totalPaise = typeof rate === 'number' ? multiplyPaise(toPaise(rate), currentQty) : 0;
        return {
          ...row,
          rate: rate,
          total: fromPaise(totalPaise),
        };
      })
    );
  };

  const handleItemUnitChange = (rowId: string, unit: string) => {
    setItems(prev =>
      prev.map(row => (row.id === rowId ? { ...row, unit } : row))
    );
  };

  const handleAddRow = () => {
    setItems(prev => [
      ...prev,
      {
        id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        productId: '',
        productName: '',
        unit: 'pcs',
        quantity: 10,
        rate: '',
        total: 0,
      },
    ]);
  };

  const handleRemoveRow = (rowId: string) => {
    if (items.length <= 1) return;
    setItems(prev => prev.filter(r => r.id !== rowId));
  };

  const handlePayFull = () => {
    setAmountPaidNow(totalBillAmount);
  };

  const handlePayZero = () => {
    setAmountPaidNow(0);
  };

  // Form submit handler
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    // 1. Resolve Supplier
    let finalSupplierId = selectedSupplierId;
    let finalSupplierName = '';

    if (isNewSupplierMode) {
      const cleanName = newSupplierName.trim();
      if (!cleanName) {
        setErrorMessage('Please enter the Supplier / Firm Name.');
        return;
      }
      const newSup = LocalKhataStorage.addSupplier({
        name: cleanName,
        phone: newSupplierPhone.trim() || '—',
        notes: 'Created via Stock Purchase Bill',
      });
      finalSupplierId = newSup.id;
      finalSupplierName = newSup.name;
    } else {
      const found = suppliers.find(s => s.id === selectedSupplierId);
      if (!found) {
        setErrorMessage('Please select a valid supplier or quick-add a new one.');
        return;
      }
      finalSupplierId = found.id;
      finalSupplierName = found.name;
    }

    // 2. Validate Items
    const validItems = items.filter(
      it => it.productName.trim() && (Number(it.quantity) || 0) > 0
    );
    if (validItems.length === 0) {
      setErrorMessage('Please add at least one stock item with a name and quantity.');
      return;
    }

    // 3. Update Inventory Stock for each item
    validItems.forEach(item => {
      const qty = Number(item.quantity) || 0;
      const rate = Number(item.rate) || 0;

      if (item.productId) {
        const prod = products.find(p => p.id === item.productId);
        if (prod) {
          const newStock = (prod.stock || 0) + qty;
          const updates: Partial<Product> = { stock: newStock };
          if (rate > 0) updates.costPrice = rate;
          LocalKhataStorage.updateProduct(prod.id, updates);
        }
      } else {
        // Check if name matches an existing product in storage
        const matched = products.find(
          p => p.name.toLowerCase() === item.productName.trim().toLowerCase()
        );
        if (matched) {
          const newStock = (matched.stock || 0) + qty;
          const updates: Partial<Product> = { stock: newStock };
          if (rate > 0) updates.costPrice = rate;
          LocalKhataStorage.updateProduct(matched.id, updates);
        } else {
          // Brand new product creation
          const selling = rate > 0 ? Math.round(rate * 1.25) : 0;
          LocalKhataStorage.addProduct({
            name: item.productName.trim(),
            stock: qty,
            costPrice: rate,
            sellingPrice: selling,
            unit: item.unit || 'pcs',
            minThreshold: 5,
          });
        }
      }
    });

    // 4. Record Supplier PURCHASE Transaction
    const itemsSummary = validItems
      .map(it => `${it.productName.trim()} (${it.quantity} ${it.unit})`)
      .join(', ');

    const itemDetails = validItems.map(it => ({
      productId: it.productId || undefined,
      productName: it.productName.trim(),
      quantity: Number(it.quantity) || 1,
      unit: it.unit || 'pcs',
      rate: Number(it.rate) || 0,
      total: Number(it.total) || 0,
    }));

    const billNote = notes.trim() || `Inward Stock: ${itemsSummary}`;
    const paidAmt = Math.min(totalBillAmount, Math.max(0, Number(amountPaidNow) || 0));

    LocalKhataStorage.addSupplierTransaction({
      supplierId: finalSupplierId,
      type: 'PURCHASE',
      amount: totalBillAmount,
      date: new Date(purchaseDate).toISOString(),
      invoiceNumber: invoiceNumber.trim() || undefined,
      paymentMode: paidAmt >= totalBillAmount ? paymentMode : 'OTHER',
      note: billNote,
      itemsSummary,
      items: itemDetails,
    });

    // 5. If amount paid now > 0, record the PAYMENT settlement voucher
    if (paidAmt > 0) {
      LocalKhataStorage.addSupplierTransaction({
        supplierId: finalSupplierId,
        type: 'PAYMENT',
        amount: paidAmt,
        date: new Date(purchaseDate).toISOString(),
        invoiceNumber: invoiceNumber.trim() || undefined,
        paymentMode: paymentMode,
        note: `Paid on Bill ${invoiceNumber.trim() || ''}`.trim(),
      });
    }

    // 6. Broadcast event so UI across all screens hydrates live
    window.dispatchEvent(new Event('khata-data-changed'));

    onSuccess();
    onClose();
  };

  const selectedSupplierObj = suppliers.find(s => s.id === selectedSupplierId);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150">
      <div className="bg-white w-full max-w-3xl rounded-2xl border border-slate-200/80 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <ModalHeader
          title="Record Stock Purchase (Inward Bill)"
          subtitle="Record vendor purchase invoice & automatically update inventory stock"
          onClose={onClose}
          onBack={onClose}
        />

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto flex-1 p-5 sm:p-6 space-y-5">
          {errorMessage && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2 animate-shake">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* ======================================================== */}
          {/* SECTION 1: SUPPLIER SELECTION & QUICK-CREATE             */}
          {/* ======================================================== */}
          <div className="bg-slate-50/80 border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#EA580C]" />
                <span className="text-xs font-black uppercase tracking-wider text-slate-700">
                  Vendor / Wholesaler Details
                </span>
              </div>

              {hasSuppliers && (
                <button
                  type="button"
                  onClick={() => setIsNewSupplierMode(!isNewSupplierMode)}
                  className="text-xs font-bold text-[#EA580C] hover:text-[#C2410C] flex items-center gap-1 transition-colors cursor-pointer"
                >
                  {isNewSupplierMode ? (
                    <>
                      <span>Choose Existing Supplier</span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>+ Quick Add Supplier</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {isNewSupplierMode ? (
              /* Inline Orange-Tinted Quick-Create Box */
              <div className="bg-orange-50/70 border border-orange-200 rounded-xl p-3.5 space-y-3 animate-in fade-in duration-150">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-[#EA580C] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    New Supplier Quick-Create
                  </span>
                  <span className="text-[10px] font-medium text-slate-500">
                    Will be saved automatically
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Supplier / Firm Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={newSupplierName}
                      onChange={e => setNewSupplierName(e.target.value)}
                      placeholder="e.g. Shree Ganesh Provisions"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-orange-200 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#EA580C] placeholder-slate-400 font-medium"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Phone Number (Optional)
                    </label>
                    <input
                      type="tel"
                      value={newSupplierPhone}
                      onChange={e => setNewSupplierPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder="10-digit mobile number"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-orange-200 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#EA580C] placeholder-slate-400 font-mono"
                    />
                  </div>
                </div>
              </div>
            ) : (
              /* Select Existing Supplier Dropdown */
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Select Supplier / Wholesaler <span className="text-rose-500">*</span>
                </label>
                <select
                  value={selectedSupplierId}
                  onChange={e => setSelectedSupplierId(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                >
                  {suppliers.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name} {s.companyName ? `(${s.companyName})` : ''} — Current Due:{' '}
                      {formatCurrency(s.balanceDue)}
                    </option>
                  ))}
                </select>

                {selectedSupplierObj && (
                  <div className="mt-2 text-[11px] text-slate-500 flex items-center justify-between">
                    <span>
                      {selectedSupplierObj.phone ? `Phone: ${selectedSupplierObj.phone}` : 'No phone listed'}
                    </span>
                    <span className="font-bold text-rose-600">
                      Existing Balance Due: {formatCurrency(selectedSupplierObj.balanceDue)}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ======================================================== */}
          {/* SECTION 2: INVOICE NUMBER & PURCHASE DATE                */}
          {/* ======================================================== */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Bill / Invoice No. <span className="text-slate-400 font-normal">(Auto-suggested)</span>
              </label>
              <div className="relative">
                <Receipt className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={invoiceNumber}
                  onChange={e => setInvoiceNumber(e.target.value)}
                  placeholder="e.g. PUR-001"
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-300 text-slate-900 font-mono font-bold focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Purchase Date <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="date"
                  required
                  value={purchaseDate}
                  onChange={e => setPurchaseDate(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                />
              </div>
            </div>
          </div>

          {/* ======================================================== */}
          {/* SECTION 3: STOCK ITEMS LIST                             */}
          {/* ======================================================== */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-[#EA580C]" />
                <span className="text-xs font-black uppercase tracking-wider text-slate-700">
                  Stock Items Purchased (Inward)
                </span>
              </div>
              <span className="text-[11px] font-semibold text-slate-400">
                Adds stock automatically upon saving
              </span>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100 bg-white">
              {/* Table Header */}
              <div className="bg-slate-50 px-3.5 py-2 grid grid-cols-12 gap-2 text-[11px] font-bold text-slate-600">
                <div className="col-span-5 sm:col-span-4">Item / Product</div>
                <div className="col-span-2">Unit</div>
                <div className="col-span-2 text-right">Qty</div>
                <div className="col-span-2 text-right">Cost Rate (₹)</div>
                <div className="col-span-1 text-right">Line Total (₹)</div>
              </div>

              {/* Row Items */}
              {items.map((row, idx) => (
                <div
                  key={row.id}
                  className="p-3 sm:px-3.5 sm:py-2.5 grid grid-cols-12 gap-2 items-center hover:bg-orange-50/20 transition-colors"
                >
                  {/* Product Selector / Name */}
                  <div className="col-span-5 sm:col-span-4 space-y-1">
                    <input
                      type="text"
                      list={`products-list-${row.id}`}
                      value={row.productName}
                      onChange={e => handleItemCustomName(row.id, e.target.value)}
                      placeholder="Type or select product..."
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-slate-900 font-semibold focus:outline-none focus:ring-1 focus:ring-[#EA580C]"
                    />
                    <datalist id={`products-list-${row.id}`}>
                      {products.map(p => (
                        <option key={p.id} value={p.name}>
                          Current Stock: {p.stock} {p.unit}
                        </option>
                      ))}
                    </datalist>

                    {row.productId ? (
                      <div className="text-[10px] text-emerald-600 font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Existing Product</span>
                      </div>
                    ) : row.productName.trim() ? (
                      <div className="text-[10px] text-orange-600 font-semibold flex items-center gap-1">
                        <Plus className="w-3 h-3" />
                        <span>New Product</span>
                      </div>
                    ) : null}
                  </div>

                  {/* Unit */}
                  <div className="col-span-2">
                    <select
                      value={row.unit}
                      onChange={e => handleItemUnitChange(row.id, e.target.value)}
                      className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:ring-1 focus:ring-[#EA580C]"
                    >
                      <option value="pcs">pcs</option>
                      <option value="kg">kg</option>
                      <option value="gm">gm</option>
                      <option value="litre">litre</option>
                      <option value="ml">ml</option>
                      <option value="pkt">pkt</option>
                      <option value="box">box</option>
                      <option value="bag">bag</option>
                      <option value="dozen">dozen</option>
                    </select>
                  </div>

                  {/* Quantity */}
                  <div className="col-span-2">
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      value={row.quantity}
                      onChange={e => handleItemQuantityChange(row.id, e.target.value)}
                      placeholder="Qty"
                      className="w-full px-2 py-1.5 text-xs text-right rounded-lg border border-slate-200 bg-white text-slate-900 font-bold focus:outline-none focus:ring-1 focus:ring-[#EA580C]"
                    />
                  </div>

                  {/* Rate */}
                  <div className="col-span-2">
                    <div className="relative">
                      <span className="absolute left-2 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 select-none">
                        ₹
                      </span>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={row.rate}
                        onChange={e => handleItemRateChange(row.id, e.target.value)}
                        placeholder="0.00"
                        className="w-full pl-5 pr-2 py-1.5 text-xs text-right rounded-lg border border-slate-200 bg-white text-slate-900 font-bold focus:outline-none focus:ring-1 focus:ring-[#EA580C]"
                      />
                    </div>
                  </div>

                  {/* Line Total & Remove */}
                  <div className="col-span-1 flex items-center justify-end gap-1.5">
                    <span className="text-xs font-black text-slate-900 truncate">
                      {formatCurrency(row.total)}
                    </span>
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveRow(row.id)}
                        className="p-1 rounded text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                        title="Remove row"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Add Line Button */}
            <button
              type="button"
              onClick={handleAddRow}
              className="px-3 py-1.5 rounded-lg border border-dashed border-orange-300 hover:border-orange-400 bg-orange-50/50 hover:bg-orange-50 text-[#EA580C] text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>+ Add Another Product Line</span>
            </button>
          </div>

          {/* ======================================================== */}
          {/* SECTION 4: PAYMENT SETTLEMENT (TOTAL, PAID, UDHAAR DUE)  */}
          {/* ======================================================== */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <span className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <CreditCard className="w-4 h-4 text-[#EA580C]" />
                Payment &amp; Ledger Settlement
              </span>

              {/* Quick shortcut buttons */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePayFull}
                  className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 transition-colors cursor-pointer"
                >
                  Paid in Full
                </button>
                <button
                  type="button"
                  onClick={handlePayZero}
                  className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer"
                >
                  Pay ₹0 (Full Udhaar)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Total Bill Amount */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Total Bill Amount (₹)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-black text-slate-400 select-none">
                    ₹
                  </span>
                  <input
                    type="number"
                    step="any"
                    value={totalBillAmount}
                    onChange={e => setManualTotalOverride(parseFloat(e.target.value) || 0)}
                    className="w-full pl-7 pr-3 py-2 text-sm font-black rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                  />
                </div>
              </div>

              {/* Amount Paid Now */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Amount Paid Now (₹)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-black text-emerald-600 select-none">
                    ₹
                  </span>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    max={totalBillAmount}
                    value={amountPaidNow}
                    onChange={e => setAmountPaidNow(e.target.value === '' ? '' : parseFloat(e.target.value) || 0)}
                    className="w-full pl-7 pr-3 py-2 text-sm font-black rounded-lg border border-emerald-300 bg-white text-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              {/* Payment Mode */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Payment Mode
                </label>
                <select
                  value={paymentMode}
                  onChange={e => setPaymentMode(e.target.value as any)}
                  className="w-full px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                >
                  <option value="UPI">UPI (GPay / PhonePe / Paytm)</option>
                  <option value="CASH">Cash</option>
                  <option value="BANK_TRANSFER">Bank Transfer (NEFT/IMPS)</option>
                  <option value="CHEQUE">Cheque</option>
                </select>
              </div>
            </div>

            {/* Live Balance Due Indicator */}
            <div
              className={`p-3 rounded-xl border flex items-center justify-between text-xs font-bold ${
                balanceDue > 0
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              <span>Balance Udhaar Due to Vendor:</span>
              <span className="text-sm font-black">
                {balanceDue > 0 ? `${formatCurrency(balanceDue)} (Added to Due)` : 'Settled (₹0 Due)'}
              </span>
            </div>
          </div>

          {/* Optional Bill Note */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Purchase Note / Remarks <span className="text-slate-400 font-normal">(Optional)</span>
            </label>
            <input
              type="text"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="e.g. Inward transport bill, goods arrived in good condition"
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
            />
          </div>

          {/* Action Buttons */}
          <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-extrabold text-xs shadow-md shadow-orange-500/20 active:scale-95 transition-all flex items-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Save Inward Stock Bill</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
