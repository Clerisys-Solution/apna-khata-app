import React, { useState, useRef } from 'react';
import { Camera, Calendar, Image as ImageIcon, X, Calculator, Plus, Trash2, ShoppingBag, ChevronDown, ChevronUp, Check, RefreshCw } from 'lucide-react';
import { CustomerWithBalance, Product, TransactionType } from '../types';
import { LocalKhataStorage } from '../services/storage';
import { generateSecureId } from '../utils/security';
import { ModalHeader } from './ModalHeader';

export interface CalculatorLineItem {
  id: string;
  name: string;
  quantity: number;
  unitPrice: number;
}

function evaluateMathExpression(expr: string): number | null {
  const cleaned = expr.trim().replace(/\s+/g, '');
  if (!cleaned) return null;
  if (/^-?\d+(\.\d+)?$/.test(cleaned)) {
    const val = parseFloat(cleaned);
    return isNaN(val) ? null : val;
  }
  if (!/^[\d+\-*/.()]+$/.test(cleaned)) return null;
  if (/[+\-*/]{2,}/.test(cleaned)) return null;
  try {
    const res = new Function(`'use strict'; return (${cleaned})`)();
    if (typeof res === 'number' && isFinite(res) && !isNaN(res)) {
      return Math.round((res + Number.EPSILON) * 100) / 100;
    }
  } catch {
    return null;
  }
  return null;
}

interface TransactionModalProps {
  customer: CustomerWithBalance;
  type: TransactionType;
  products: Product[];
  onClose: () => void;
  onSuccess: () => void;
}

export const TransactionModal: React.FC<TransactionModalProps> = ({
  customer,
  type,
  products,
  onClose,
  onSuccess,
}) => {
  const [amount, setAmount] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [billNumber, setBillNumber] = useState<string>('');
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'UPI' | 'OTHER'>('CASH');
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [productQuantity, setProductQuantity] = useState<number>(1);
  const [date, setDate] = useState<string>(new Date().toISOString().slice(0, 16));
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Multi-Item Bill Calculator State (Part 1)
  const [showCalculator, setShowCalculator] = useState<boolean>(false);
  const [autoSyncNote, setAutoSyncNote] = useState<boolean>(true);
  const [calcItems, setCalcItems] = useState<CalculatorLineItem[]>([
    { id: '1', name: '', quantity: 1, unitPrice: 0 },
  ]);

  const calcTotal = calcItems.reduce(
    (sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0),
    0
  );
  
  // Optional expected due date (Module 3)
  const defaultDueDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const [hasDueDate, setHasDueDate] = useState<boolean>(type === 'UDHAAR');
  const [dueDate, setDueDate] = useState<string>(defaultDueDate);

  // Photo proof attachment (Module 3)
  const [photoProofUrl, setPhotoProofUrl] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const evaluatedLiveAmount = evaluateMathExpression(amount);
  const isExpression = /[+\-*/]/.test(amount) && evaluatedLiveAmount !== null;

  const isUdhaar = type === 'UDHAAR';

  const quickAmounts = [50, 100, 200, 500, 1000, 2000];
  const quickNotes = isUdhaar
    ? ['Groceries & Flour', 'Rice & Cooking Oil', 'Dairy & Milk', 'Spices & Sugar', 'Snacks & Beverages', 'Dry Goods']
    : ['Cash on counter', 'Google Pay / PhonePe UPI', 'Bank Transfer', 'Partial Payment', 'Bill Cleared Full'];

  const handleQuickAddAmount = (addVal: number) => {
    const current = parseFloat(amount) || 0;
    setAmount((current + addVal).toString());
  };

  const handleSelectProduct = (prodId: string) => {
    setSelectedProductId(prodId);
    if (!prodId) return;
    const prod = products.find(p => p.id === prodId);
    if (prod) {
      setAmount((prod.sellingPrice * productQuantity).toString());
      setNote(`${prod.name} (${productQuantity} ${prod.unit})`);
    }
  };

  const handleQuantityChange = (qty: number) => {
    const newQty = Math.max(1, qty);
    setProductQuantity(newQty);
    if (selectedProductId) {
      const prod = products.find(p => p.id === selectedProductId);
      if (prod) {
        setAmount((prod.sellingPrice * newQty).toString());
        setNote(`${prod.name} (${newQty} ${prod.unit})`);
      }
    }
  };

  // Calculator line-item methods
  const handleUpdateCalcItem = (
    id: string,
    field: 'name' | 'quantity' | 'unitPrice',
    val: any
  ) => {
    setCalcItems(prev => {
      const updated = prev.map(item => {
        if (item.id === id) {
          return { ...item, [field]: val };
        }
        return item;
      });
      const newTotal = updated.reduce(
        (sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0),
        0
      );
      if (newTotal > 0) {
        setAmount(newTotal.toString());
      }
      if (autoSyncNote) {
        const itemizedStr = updated
          .filter(i => i.name.trim() && (Number(i.unitPrice) > 0 || Number(i.quantity) > 0))
          .map(i => `${i.name.trim()} (${i.quantity} × ₹${i.unitPrice})`)
          .join(', ');
        if (itemizedStr) {
          setNote(itemizedStr);
        }
      }
      return updated;
    });
  };

  const handleAddCalcItem = (name = '', unitPrice = 0, quantity = 1) => {
    const newItem: CalculatorLineItem = {
      id: generateSecureId('calc'),
      name,
      quantity,
      unitPrice,
    };
    setCalcItems(prev => {
      const updated = [...prev, newItem];
      const newTotal = updated.reduce(
        (sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0),
        0
      );
      if (newTotal > 0) {
        setAmount(newTotal.toString());
      }
      return updated;
    });
  };

  const handleRemoveCalcItem = (id: string) => {
    setCalcItems(prev => {
      const updated = prev.filter(i => i.id !== id);
      const newTotal = updated.reduce(
        (sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0),
        0
      );
      if (newTotal > 0) {
        setAmount(newTotal.toString());
      } else if (updated.length === 0) {
        setAmount('');
      }
      return updated.length > 0
        ? updated
        : [{ id: Date.now().toString(), name: '', quantity: 1, unitPrice: 0 }];
    });
  };

  const handleClearCalcItems = () => {
    setCalcItems([{ id: Date.now().toString(), name: '', quantity: 1, unitPrice: 0 }]);
    setAmount('');
  };

  const handleInsertStockProduct = (prod: Product) => {
    // Check if empty first item exists
    const hasEmptyFirst = calcItems.length === 1 && !calcItems[0].name && calcItems[0].unitPrice === 0;
    if (hasEmptyFirst) {
      handleUpdateCalcItem(calcItems[0].id, 'name', prod.name);
      handleUpdateCalcItem(calcItems[0].id, 'unitPrice', prod.sellingPrice);
      handleUpdateCalcItem(calcItems[0].id, 'quantity', 1);
    } else {
      handleAddCalcItem(prod.name, prod.sellingPrice, 1);
    }
  };

  const handleApplyCalcTotal = () => {
    setAmount(calcTotal.toString());
    const itemizedStr = calcItems
      .filter(i => i.name.trim())
      .map(i => `${i.name.trim()} (${i.quantity} × ₹${i.unitPrice})`)
      .join(', ');
    if (itemizedStr) {
      setNote(itemizedStr);
    }
  };

  const handlePhotoCapture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const compressed = await LocalKhataStorage.compressImage(file, 720, 0.65);
        setPhotoProofUrl(compressed);
      } catch {
        const reader = new FileReader();
        reader.onload = ev => {
          if (ev.target?.result) {
            setPhotoProofUrl(ev.target.result as string);
          }
        };
        reader.readAsDataURL(file);
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const evaluated = evaluateMathExpression(amount);
    const rawVal = evaluated !== null ? evaluated : parseFloat(amount);
    if (isNaN(rawVal) || rawVal <= 0) {
      alert('Please enter a valid amount.');
      return;
    }

    const parsedAmount = Math.round((Math.max(0.01, Math.min(100000000, rawVal)) + Number.EPSILON) * 100) / 100;

    setIsSubmitting(true);
    try {
      LocalKhataStorage.addTransaction({
        customerId: customer.id,
        type,
        amount: parsedAmount,
        date: new Date(date).toISOString(),
        dueDate: isUdhaar && hasDueDate && dueDate ? new Date(dueDate).toISOString() : undefined,
        note: note.trim() || undefined,
        billNumber: billNumber.trim() || undefined,
        paymentMode,
        photoProofUrl: photoProofUrl || undefined,
        productId: selectedProductId || undefined,
        productQuantity: selectedProductId ? productQuantity : undefined,
      });

      onSuccess();
    } catch (err: any) {
      alert(`Error saving transaction: ${err.message || String(err)}`);
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="bg-white w-full max-w-lg rounded-2xl border border-slate-200/80 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <ModalHeader
          title={isUdhaar ? 'Record You Gave (Credit)' : 'Record You Got (Payment)'}
          subtitle={`Customer: ${customer.name}`}
          onBack={onClose}
          onClose={onClose}
        />

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto scroll-left p-5 space-y-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          {/* Big Numeric Input */}
          <div>
            <label className="block text-xs font-black uppercase tracking-wider text-slate-500 mb-1">
              Amount *
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-black text-slate-400">
                ₹
              </span>
              <input
                type="text"
                inputMode="decimal"
                required
                autoFocus
                value={amount}
                onChange={e => setAmount(e.target.value)}
                placeholder="0 (e.g. 120+45+30)"
                className={`w-full pl-12 pr-4 py-3 text-3xl font-black rounded-xl border-2 focus:outline-none transition-all ${
                  isUdhaar
                    ? 'border-red-300 focus:border-red-600 focus:ring-2 focus:ring-red-100 text-red-600'
                    : 'border-emerald-300 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 text-emerald-600'
                }`}
              />
            </div>
            {isExpression && (
              <div className="mt-1.5 flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                <span>Calculated:</span>
                <span className="font-extrabold text-sm text-emerald-800">
                  = ₹{evaluatedLiveAmount.toLocaleString('en-IN')}
                </span>
              </div>
            )}
          </div>

          {/* Quick Amount Chips */}
          <div className="flex flex-wrap gap-1.5">
            {quickAmounts.map(v => (
              <button
                type="button"
                key={v}
                onClick={() => handleQuickAddAmount(v)}
                className="px-2.5 py-1 text-xs font-bold rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
              >
                +₹{v}
              </button>
            ))}
            {amount && (
              <button
                type="button"
                onClick={() => setAmount('')}
                className="px-2 py-1 text-xs font-bold text-red-500 hover:text-red-700"
              >
                Clear
              </button>
            )}
          </div>

          {/* Multi-Item Bill Calculator Widget (Requirement 1) */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 overflow-hidden shadow-2xs">
            {/* Calculator Toggle Bar */}
            <div
              onClick={() => setShowCalculator(prev => !prev)}
              className="p-3 flex items-center justify-between cursor-pointer hover:bg-slate-100/80 transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    isUdhaar ? 'bg-red-100 text-red-600' : 'bg-emerald-100 text-emerald-600'
                  }`}
                >
                  <Calculator className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black text-slate-900 tracking-tight">
                      Multi-Item Bill Calculator
                    </span>
                    {calcTotal > 0 && (
                      <span className="text-[10px] font-black px-1.5 py-0.2 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-200">
                        ₹{calcTotal.toLocaleString('en-IN')}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 truncate">
                    {showCalculator
                      ? 'Add items with quantities & unit prices'
                      : 'Auto-calculate total from multiple items & prices'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-xs font-bold text-slate-600">
                  {showCalculator ? 'Hide' : 'Calculate'}
                </span>
                {showCalculator ? (
                  <ChevronUp className="w-4 h-4 text-slate-500" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-500" />
                )}
              </div>
            </div>

            {/* Expandable Calculator Body */}
            {showCalculator && (
              <div className="p-3 pt-0 border-t border-slate-200/80 space-y-3 bg-white animate-in fade-in duration-150">
                {/* Quick Add from Inventory Stock Chips */}
                {products && products.length > 0 && (
                  <div className="pt-2.5">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1">
                        <ShoppingBag className="w-3 h-3 text-slate-500" />
                        <span>Quick-Add from Stock Products</span>
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-1">
                      {products.map(p => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => handleInsertStockProduct(p)}
                          className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-slate-700 flex items-center gap-1 border border-slate-200/60 transition-all active:scale-95"
                        >
                          <Plus className="w-2.5 h-2.5 text-slate-500" />
                          <span>{p.name}</span>
                          <span className="text-slate-500 font-normal">₹{p.sellingPrice}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Line Items List */}
                <div className="space-y-2 pt-1">
                  <div className="grid grid-cols-12 gap-1.5 text-[10px] font-black uppercase text-slate-400 px-1">
                    <div className="col-span-5">Item Particulars</div>
                    <div className="col-span-2 text-center">Qty</div>
                    <div className="col-span-2 text-right">Price (₹)</div>
                    <div className="col-span-2 text-right">Total</div>
                    <div className="col-span-1 text-center"></div>
                  </div>

                  {calcItems.map((item, index) => {
                    const lineTotal = (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0);
                    return (
                      <div
                        key={item.id}
                        className="grid grid-cols-12 gap-1.5 items-center p-1.5 rounded-xl bg-slate-50/70 border border-slate-200/70 text-xs"
                      >
                        {/* Item Name */}
                        <div className="col-span-5">
                          <input
                            type="text"
                            value={item.name}
                            onChange={e =>
                              handleUpdateCalcItem(item.id, 'name', e.target.value)
                            }
                            placeholder={`Item #${index + 1}`}
                            className="w-full px-2 py-1 rounded-lg border border-slate-200 bg-white font-medium text-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
                          />
                        </div>

                        {/* Quantity */}
                        <div className="col-span-2">
                          <input
                            type="number"
                            min="1"
                            step="any"
                            value={item.quantity}
                            onChange={e =>
                              handleUpdateCalcItem(
                                item.id,
                                'quantity',
                                Math.max(1, parseFloat(e.target.value) || 1)
                              )
                            }
                            className="w-full px-1.5 py-1 text-center rounded-lg border border-slate-200 bg-white font-bold text-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
                          />
                        </div>

                        {/* Unit Price */}
                        <div className="col-span-2">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={item.unitPrice === 0 && !item.name ? '' : item.unitPrice}
                            onChange={e =>
                              handleUpdateCalcItem(
                                item.id,
                                'unitPrice',
                                parseFloat(e.target.value) || 0
                              )
                            }
                            placeholder="0"
                            className="w-full px-1.5 py-1 text-right rounded-lg border border-slate-200 bg-white font-bold text-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
                          />
                        </div>

                        {/* Line Total */}
                        <div className="col-span-2 text-right font-black text-slate-800 text-xs">
                          ₹{lineTotal.toLocaleString('en-IN')}
                        </div>

                        {/* Remove Action */}
                        <div className="col-span-1 flex justify-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveCalcItem(item.id)}
                            title="Remove Line Item"
                            className="p-1 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Calculator Actions & Auto-Summary Footer */}
                <div className="pt-2 border-t border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => handleAddCalcItem('', 0, 1)}
                      className="px-2.5 py-1 text-xs font-bold text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg flex items-center gap-1 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Line Item</span>
                    </button>

                    <div className="text-right">
                      <div className="text-[10px] font-bold uppercase text-slate-400">
                        Calculated Total
                      </div>
                      <div className="text-base font-black text-slate-900">
                        ₹{calcTotal.toLocaleString('en-IN')}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1 text-xs">
                    <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoSyncNote}
                        onChange={e => setAutoSyncNote(e.target.checked)}
                        className="rounded text-blue-600 focus:ring-blue-500"
                      />
                      <span>Auto-fill note with itemized particulars</span>
                    </label>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleClearCalcItems}
                        className="text-[11px] font-bold text-slate-500 hover:text-red-600 transition-colors"
                      >
                        Reset
                      </button>
                      <button
                        type="button"
                        onClick={handleApplyCalcTotal}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-bold text-[11px] hover:bg-slate-800 transition-colors shadow-2xs"
                      >
                        Apply ₹{calcTotal}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Expected Due Date for Udhaar */}
          {isUdhaar && (
            <div className="p-3 bg-red-50/70 rounded-xl border border-red-200 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-black uppercase tracking-wider text-red-900 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-red-600" />
                  <span>Expected Payment Due Date</span>
                </label>
                <input
                  type="checkbox"
                  checked={hasDueDate}
                  onChange={e => setHasDueDate(e.target.checked)}
                  className="rounded text-red-600"
                />
              </div>
              {hasDueDate && (
                <div className="space-y-2">
                  <input
                    type="date"
                    value={dueDate}
                    onChange={e => setDueDate(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-red-300 text-xs font-semibold bg-white text-slate-900 focus:outline-none"
                  />
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setDueDate(new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10))}
                      className="px-2 py-0.5 rounded-md bg-white border border-red-200 text-red-700 hover:bg-red-100 text-[11px] font-bold transition-all cursor-pointer"
                    >
                      Tomorrow
                    </button>
                    <button
                      type="button"
                      onClick={() => setDueDate(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10))}
                      className="px-2 py-0.5 rounded-md bg-white border border-red-200 text-red-700 hover:bg-red-100 text-[11px] font-bold transition-all cursor-pointer"
                    >
                      +7 Days
                    </button>
                    <button
                      type="button"
                      onClick={() => setDueDate(new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10))}
                      className="px-2 py-0.5 rounded-md bg-white border border-red-200 text-red-700 hover:bg-red-100 text-[11px] font-bold transition-all cursor-pointer"
                    >
                      +15 Days
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const now = new Date();
                        const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);
                        setDueDate(lastDay.toISOString().slice(0, 10));
                      }}
                      className="px-2 py-0.5 rounded-md bg-white border border-red-200 text-red-700 hover:bg-red-100 text-[11px] font-bold transition-all cursor-pointer"
                    >
                      Month End
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Optional: Add from Stock */}
          {isUdhaar && products.length > 0 && (
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Select from Product Stock (Optional)
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <select
                    value={selectedProductId}
                    onChange={e => handleSelectProduct(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-white border border-slate-300 focus:outline-none"
                  >
                    <option value="">-- Choose Stock Item --</option>
                    {products.map(p => (
                      <option key={p.id} value={p.id}>
                        {p.name} (₹{p.sellingPrice}/{p.unit} - {p.stock} left)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <input
                    type="number"
                    min="1"
                    disabled={!selectedProductId}
                    value={productQuantity}
                    onChange={e => handleQuantityChange(parseInt(e.target.value) || 1)}
                    placeholder="Qty"
                    className="w-full px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-white border border-slate-300 focus:outline-none text-center"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Note Input */}
          <div>
            <label className="block text-xs font-black uppercase tracking-wider text-slate-500 mb-1">
              Note / Particulars
            </label>
            <input
              type="text"
              value={note}
              onChange={e => setNote(e.target.value)}
              placeholder={isUdhaar ? 'e.g. 5kg Flour, Cooking Oil...' : 'e.g. Cash received at counter...'}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
            />
          </div>

          {/* Quick Note Presets */}
          <div className="flex flex-wrap gap-1.5">
            {quickNotes.map(n => (
              <button
                type="button"
                key={n}
                onClick={() => setNote(note ? `${note}, ${n}` : n)}
                className="px-2 py-1 text-[11px] font-medium rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
              >
                {n}
              </button>
            ))}
          </div>

          {/* Photo Proof Attachment (Module 3 - camera/image_picker) */}
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5 text-blue-600" />
                <span>Attach Bill / Slip Photo Proof</span>
              </span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                ref={fileInputRef}
                onChange={handlePhotoCapture}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-xs font-bold text-slate-700 flex items-center gap-1"
              >
                <Camera className="w-3 h-3" />
                <span>{photoProofUrl ? 'Change Photo' : 'Capture Photo'}</span>
              </button>
            </div>

            {photoProofUrl && (
              <div className="relative inline-block mt-1">
                <img
                  src={photoProofUrl}
                  alt="Bill Slip Proof"
                  className="w-20 h-20 object-cover rounded-lg border border-slate-300 shadow-xs"
                />
                <button
                  type="button"
                  onClick={() => setPhotoProofUrl('')}
                  className="absolute -top-1.5 -right-1.5 bg-red-600 text-white rounded-full p-0.5 shadow-sm"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>

          {/* Invoice No & Payment Mode */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                Bill / Invoice No. (Optional)
              </label>
              <input
                type="text"
                value={billNumber}
                onChange={e => setBillNumber(e.target.value)}
                placeholder="e.g. INV-105"
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                Payment Mode
              </label>
              <select
                value={paymentMode}
                onChange={e => setPaymentMode(e.target.value as any)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 focus:outline-none bg-white font-semibold"
              >
                <option value="CASH">Cash</option>
                <option value="UPI">UPI / Digital</option>
                <option value="OTHER">Credit / Other</option>
              </select>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onClose}
              className="py-2.5 px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium text-xs transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className={`py-2.5 px-4 rounded-xl text-white font-medium text-xs shadow-xs transition-all active:scale-95 cursor-pointer ${
                isSubmitting ? 'opacity-60 cursor-not-allowed' : ''
              } ${
                isUdhaar
                  ? 'bg-orange-600 hover:bg-orange-700'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {isSubmitting ? 'Recording...' : (isUdhaar ? 'Confirm & Record Credit' : 'Confirm & Record Payment')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
