import React, { useState, useRef } from 'react';
import {
  X,
  Coins,
  ShoppingCart,
  Plus,
  Minus,
  CheckCircle2,
  QrCode,
  Banknote,
  Search,
  Delete,
} from 'lucide-react';
import { Product, BusinessProfile } from '../types';
import { LocalKhataStorage } from '../services/storage';
import { useModalScrollLock } from '../hooks/useModalScrollLock';

interface QuickCashSaleModalProps {
  products: Product[];
  profile: BusinessProfile;
  onSuccess: (amount: number, count: number) => void;
  onClose: () => void;
}

export const QuickCashSaleModal: React.FC<QuickCashSaleModalProps> = ({
  products,
  profile,
  onSuccess,
  onClose,
}) => {
  useModalScrollLock(true);
  const currencySymbol = profile.currencySymbol || '₹';
  const [saleMode, setSaleMode] = useState<'QUICK' | 'CART'>('QUICK');
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'UPI'>('CASH');

  // Mode 1: Quick Amount Entry via In-App POS Numpad
  const [amountInput, setAmountInput] = useState<string>('');
  const [noteInput, setNoteInput] = useState<string>('');

  // Mode 2: Itemized Cart Sale
  const [cart, setCart] = useState<Record<string, number>>({});
  const [productSearch, setProductSearch] = useState('');

  const PRESET_AMOUNTS = [10, 20, 50, 100, 200, 500];
  const backspaceTimerRef = useRef<NodeJS.Timeout | null>(null);

  // POS Numpad Operations
  const handleNumpadDigit = (digit: string) => {
    if (window.navigator?.vibrate) {
      window.navigator.vibrate(20);
    }
    setAmountInput(prev => {
      // If currently empty or '0', replace with digit (unless typing 0 or 00)
      if (!prev || prev === '0') {
        if (digit === '0' || digit === '00') return '0';
        return digit;
      }
      const nextStr = prev + digit;
      // Maximum Limit: ₹9,99,999
      if (Number(nextStr) > 999999) return prev;
      return nextStr;
    });
  };

  const handleBackspace = () => {
    if (window.navigator?.vibrate) {
      window.navigator.vibrate(35);
    }
    setAmountInput(prev => {
      if (!prev || prev.length <= 1) return '';
      return prev.slice(0, -1);
    });
  };

  const handleStartBackspaceHold = () => {
    handleBackspace();
    backspaceTimerRef.current = setTimeout(() => {
      handleClearAmount();
      if (window.navigator?.vibrate) {
        window.navigator.vibrate([40, 40, 80]);
      }
    }, 500);
  };

  const handleStopBackspaceHold = () => {
    if (backspaceTimerRef.current) {
      clearTimeout(backspaceTimerRef.current);
      backspaceTimerRef.current = null;
    }
  };

  const handleClearAmount = () => {
    if (window.navigator?.vibrate) {
      window.navigator.vibrate(40);
    }
    setAmountInput('');
  };

  const handleAddPreset = (val: number) => {
    if (window.navigator?.vibrate) {
      window.navigator.vibrate(25);
    }
    setAmountInput(prev => {
      const current = Number(prev) || 0;
      const next = Math.min(999999, current + val);
      return next.toString();
    });
  };

  // Cart operations
  const handleUpdateCartQuantity = (productId: string, delta: number) => {
    setCart(prev => {
      const current = prev[productId] || 0;
      const next = current + delta;
      const updated = { ...prev };
      if (next <= 0) {
        delete updated[productId];
      } else {
        updated[productId] = next;
      }
      return updated;
    });
    if (window.navigator?.vibrate) {
      window.navigator.vibrate(20);
    }
  };

  const cartTotalAmount = Object.entries(cart).reduce((sum, [pId, qty]) => {
    const p = products.find(item => item.id === pId);
    return sum + (p ? p.sellingPrice * qty : 0);
  }, 0);

  const cartTotalItemsCount = Object.values(cart).reduce((sum, qty) => sum + qty, 0);

  const filteredProducts = products.filter(
    p =>
      p.name.toLowerCase().includes(productSearch.toLowerCase().trim()) ||
      (p.barcode && p.barcode.includes(productSearch.trim()))
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (saleMode === 'QUICK') {
      const numAmount = Number(amountInput);
      if (!numAmount || numAmount <= 0) return;

      LocalKhataStorage.recordCounterSale({
        amount: numAmount,
        paymentMode,
        note: noteInput.trim() || 'Counter Cash Sale',
      });

      if (window.navigator?.vibrate) {
        window.navigator.vibrate([30, 40]);
      }

      onSuccess(numAmount, 1);
    } else {
      if (cartTotalAmount <= 0) return;

      const itemsSummary = Object.entries(cart)
        .map(([pId, qty]) => {
          const p = products.find(prod => prod.id === pId);
          return `${p?.name || 'Item'} x${qty}`;
        })
        .join(', ');

      LocalKhataStorage.recordCounterSale({
        amount: cartTotalAmount,
        paymentMode,
        note: itemsSummary ? `Cart: ${itemsSummary}` : 'Itemized Counter Sale',
      });

      if (window.navigator?.vibrate) {
        window.navigator.vibrate([30, 40]);
      }

      onSuccess(cartTotalAmount, cartTotalItemsCount);
    }
  };

  const currentDisplayAmount =
    saleMode === 'QUICK' ? Number(amountInput) || 0 : cartTotalAmount;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="bg-white w-full max-w-lg rounded-2xl border border-slate-200/80 shadow-2xl flex flex-col overflow-hidden max-h-[92vh]">
        {/* 1. Top Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-white shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center font-bold shrink-0">
              <Coins className="w-5 h-5 text-orange-600" />
            </div>
            <div>
              <h3 className="font-semibold text-lg text-slate-900 leading-tight">
                Quick Cash Sale / Galla
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Record counter sale to cash drawer
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 2. Symmetrical Segmented Pill Tab Bar (44.h) */}
        <div className="px-4 sm:px-5 pt-2.5">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-2xl border border-slate-200">
            <button
              type="button"
              onClick={() => setSaleMode('QUICK')}
              className={`flex-1 py-1.5 px-3 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 ${
                saleMode === 'QUICK'
                  ? 'bg-white text-emerald-800 shadow-xs'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <Coins className="w-3.5 h-3.5 text-emerald-600" />
              <span>Fast Amount Entry</span>
            </button>
            <button
              type="button"
              onClick={() => setSaleMode('CART')}
              className={`flex-1 py-1.5 px-3 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 ${
                saleMode === 'CART'
                  ? 'bg-white text-emerald-800 shadow-xs'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <ShoppingCart className="w-3.5 h-3.5 text-emerald-600" />
              <span>Itemized Cart ({cartTotalItemsCount})</span>
            </button>
          </div>
        </div>

        {/* Modal Body Container */}
        <div className="px-4 py-2.5 sm:px-5 sm:py-3 space-y-2.5 flex-1 overflow-y-auto">
          {saleMode === 'QUICK' ? (
            /* Mode 1: Integrated High-Speed POS Numpad Workflow (Zero Scrollbar Overflow) */
            <div className="space-y-2.5">
              {/* 3. Hero Amount Display Card (Zero Keyboard Dependency, Zero Desktop Spin Arrows) */}
              <div className="p-3 sm:p-3.5 rounded-2xl bg-[#F0FDF4] border-[1.5px] border-[#86EFAC] relative text-center shadow-2xs">
                <div className="flex items-center justify-between mb-0.5">
                  <span className="text-[10px] font-black uppercase tracking-wider text-[#15803D]">
                    Sale Amount to Record
                  </span>
                  {amountInput && (
                    <button
                      type="button"
                      onClick={handleClearAmount}
                      className="text-[10px] font-bold text-[#15803D] bg-emerald-100 hover:bg-emerald-200 border border-[#86EFAC] px-2 py-0.5 rounded-full transition-colors active:scale-95"
                    >
                      Clear
                    </button>
                  )}
                </div>

                {/* Formatted Number Display with Gliding Fade Effect */}
                <div className="flex items-baseline justify-center gap-1.5 py-0.5 select-none">
                  <span className="text-2xl font-black text-[#15803D] leading-none">
                    {currencySymbol}
                  </span>
                  <div className="text-3xl sm:text-4xl font-black text-[#0F172A] tracking-tight leading-none min-w-[2ch]">
                    {amountInput ? (
                      Number(amountInput).toLocaleString('en-IN')
                    ) : (
                      <span className="text-slate-300 font-bold">0</span>
                    )}
                  </div>
                </div>
              </div>

              {/* 4. Compact Preset Strip (+₹10, +₹20, +₹50, +₹100, +₹200, +₹500) */}
              <div className="grid grid-cols-6 gap-1.5">
                {PRESET_AMOUNTS.map(preset => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleAddPreset(preset)}
                    className="py-1.5 rounded-xl bg-[#F8FAFC] hover:bg-emerald-50 border border-[#CBD5E1] hover:border-emerald-400 font-extrabold text-[11px] sm:text-xs text-[#0F172A] active:scale-92 transition-all flex items-center justify-center shadow-2xs select-none"
                  >
                    +{preset}
                  </button>
                ))}
              </div>

              {/* 5. In-App POS Custom Numeric Keypad (PosNumpadGrid) */}
              <div className="grid grid-cols-3 gap-1.5 sm:gap-2 pt-0.5">
                {/* Row 1: [1] [2] [3] */}
                {['1', '2', '3'].map(num => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => handleNumpadDigit(num)}
                    className="h-11 sm:h-12 rounded-xl bg-white border border-[#E2E8F0] text-xl font-bold text-[#0F172A] shadow-2xs hover:bg-slate-50 active:scale-[0.92] active:bg-slate-100 transition-all select-none flex items-center justify-center"
                  >
                    {num}
                  </button>
                ))}

                {/* Row 2: [4] [5] [6] */}
                {['4', '5', '6'].map(num => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => handleNumpadDigit(num)}
                    className="h-11 sm:h-12 rounded-xl bg-white border border-[#E2E8F0] text-xl font-bold text-[#0F172A] shadow-2xs hover:bg-slate-50 active:scale-[0.92] active:bg-slate-100 transition-all select-none flex items-center justify-center"
                  >
                    {num}
                  </button>
                ))}

                {/* Row 3: [7] [8] [9] */}
                {['7', '8', '9'].map(num => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => handleNumpadDigit(num)}
                    className="h-11 sm:h-12 rounded-xl bg-white border border-[#E2E8F0] text-xl font-bold text-[#0F172A] shadow-2xs hover:bg-slate-50 active:scale-[0.92] active:bg-slate-100 transition-all select-none flex items-center justify-center"
                  >
                    {num}
                  </button>
                ))}

                {/* Row 4: [00] [0] [⌫ Backspace] */}
                <button
                  type="button"
                  onClick={() => handleNumpadDigit('00')}
                  className="h-11 sm:h-12 rounded-xl bg-white border border-[#E2E8F0] text-lg font-bold text-[#0F172A] shadow-2xs hover:bg-slate-50 active:scale-[0.92] active:bg-slate-100 transition-all select-none flex items-center justify-center"
                >
                  00
                </button>

                <button
                  type="button"
                  onClick={() => handleNumpadDigit('0')}
                  className="h-11 sm:h-12 rounded-xl bg-white border border-[#E2E8F0] text-xl font-bold text-[#0F172A] shadow-2xs hover:bg-slate-50 active:scale-[0.92] active:bg-slate-100 transition-all select-none flex items-center justify-center"
                >
                  0
                </button>

                <button
                  type="button"
                  onMouseDown={handleStartBackspaceHold}
                  onMouseUp={handleStopBackspaceHold}
                  onMouseLeave={handleStopBackspaceHold}
                  onTouchStart={handleStartBackspaceHold}
                  onTouchEnd={handleStopBackspaceHold}
                  title="Backspace (Hold to clear all)"
                  className="h-11 sm:h-12 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] shadow-2xs hover:bg-rose-100 active:scale-[0.92] transition-all select-none flex items-center justify-center"
                >
                  <Delete className="w-5 h-5 stroke-[2.2]" />
                </button>
              </div>

              {/* Compact Tender Selection & Note */}
              <div className="flex items-center gap-2 pt-0.5">
                {/* Cash Toggle */}
                <button
                  type="button"
                  onClick={() => setPaymentMode('CASH')}
                  className={`flex-1 py-1.5 px-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                    paymentMode === 'CASH'
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-900 shadow-xs'
                      : 'bg-white border-[#CBD5E1] text-[#64748B]'
                  }`}
                >
                  <Banknote className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Cash Drawer</span>
                </button>

                {/* UPI Toggle */}
                <button
                  type="button"
                  onClick={() => setPaymentMode('UPI')}
                  className={`flex-1 py-1.5 px-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                    paymentMode === 'UPI'
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-900 shadow-xs'
                      : 'bg-white border-[#CBD5E1] text-[#64748B]'
                  }`}
                >
                  <QrCode className="w-3.5 h-3.5 text-emerald-600" />
                  <span>UPI QR Scan</span>
                </button>

                {/* Particulars Note */}
                <div className="flex-1">
                  <input
                    type="text"
                    value={noteInput}
                    onChange={e => setNoteInput(e.target.value)}
                    placeholder="Short note (optional)"
                    className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-white border border-[#CBD5E1] focus:outline-none focus:ring-1 focus:ring-emerald-500 text-[#0F172A] placeholder-[#94A3B8] font-medium"
                  />
                </div>
              </div>
            </div>
          ) : (
            /* Mode 2: Itemized Cart Sale */
            <div className="space-y-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={productSearch}
                  onChange={e => setProductSearch(e.target.value)}
                  placeholder="Search stock item to add..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
                />
              </div>

              {/* Product quick-add list */}
              <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
                {filteredProducts.length === 0 ? (
                  <div className="text-center py-6 text-xs text-[#64748B]">
                    No inventory products found.
                  </div>
                ) : (
                  filteredProducts.map(p => {
                    const inCartQty = cart[p.id] || 0;
                    return (
                      <div
                        key={p.id}
                        className={`p-2 rounded-2xl border transition-all flex items-center justify-between gap-2 ${
                          inCartQty > 0
                            ? 'bg-emerald-50/50 border-emerald-300'
                            : 'bg-white border-[#E2E8F0]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-extrabold text-xs text-[#0F172A] truncate">
                            {p.name}
                          </div>
                          <div className="text-[11px] text-[#64748B]">
                            {currencySymbol}{p.sellingPrice} • Stock: {p.stock} {p.unit}
                          </div>
                        </div>

                        {/* Stepper */}
                        <div className="flex items-center gap-1.5 shrink-0">
                          {inCartQty > 0 ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleUpdateCartQuantity(p.id, -1)}
                                className="w-7 h-7 rounded-lg bg-slate-200 text-slate-700 flex items-center justify-center font-bold text-xs active:scale-95"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-6 text-center text-xs font-black text-emerald-900">
                                {inCartQty}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleUpdateCartQuantity(p.id, 1)}
                                className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold text-xs active:scale-95"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleUpdateCartQuantity(p.id, 1)}
                              className="px-2.5 py-1 rounded-xl bg-emerald-100 hover:bg-emerald-200 text-emerald-800 text-xs font-extrabold active:scale-95 flex items-center gap-1"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Cart Summary Banner */}
              <div className="p-2.5 rounded-2xl bg-slate-900 text-white flex items-center justify-between text-xs font-bold">
                <div className="flex items-center gap-2">
                  <ShoppingCart className="w-4 h-4 text-emerald-400" />
                  <span>{cartTotalItemsCount} units in cart</span>
                </div>
                <span className="text-sm font-black text-emerald-400">
                  {currencySymbol}{cartTotalAmount.toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* 6. Bottom Action Bar */}
        <div className="p-4 bg-white border-t border-slate-100 flex items-center justify-between gap-3 shrink-0">
          <div className="text-left">
            <span className="text-[10px] font-bold uppercase text-slate-400 block leading-none">
              Total Sale
            </span>
            <span className="text-lg font-black text-slate-900 leading-tight">
              {currencySymbol}{currentDisplayAmount.toLocaleString('en-IN')}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="py-2.5 px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium text-xs transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={currentDisplayAmount <= 0}
              onClick={handleSubmit}
              className={`py-2.5 px-5 rounded-xl font-medium text-xs text-white shadow-xs flex items-center gap-2 active:scale-95 transition-all cursor-pointer ${
                currentDisplayAmount > 0
                  ? 'bg-orange-600 hover:bg-orange-700 shadow-orange-500/20'
                  : 'bg-slate-300 cursor-not-allowed shadow-none'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Record Sale ({currencySymbol}{currentDisplayAmount.toLocaleString('en-IN')})</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
