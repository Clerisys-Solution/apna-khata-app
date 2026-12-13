import React, { useState } from 'react';
import { CustomerWithBalance, PricingTier } from '../types';
import { LocalKhataStorage } from '../services/storage';
import { ModalHeader } from './ModalHeader';

interface CustomerModalProps {
  customerToEdit?: CustomerWithBalance | null;
  onClose: () => void;
  onSuccess: () => void;
}

export const CustomerModal: React.FC<CustomerModalProps> = ({
  customerToEdit,
  onClose,
  onSuccess,
}) => {
  const [name, setName] = useState(customerToEdit?.name || '');
  const [phone, setPhone] = useState(customerToEdit?.phone || '');
  const [address, setAddress] = useState(customerToEdit?.address || '');
  const [notes, setNotes] = useState(customerToEdit?.notes || '');
  const [pricingTier, setPricingTier] = useState<PricingTier>(customerToEdit?.pricingTier || 'STANDARD');
  const [customDiscount, setCustomDiscount] = useState<string>(
    customerToEdit?.customDiscountPercent ? String(customerToEdit.customDiscountPercent) : ''
  );
  const [openingBalance, setOpeningBalance] = useState('');
  const [balanceType, setBalanceType] = useState<'UDHAAR' | 'JAMA'>('UDHAAR');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const discountNum = parseFloat(customDiscount);
    const validDiscount = !isNaN(discountNum) && discountNum > 0 ? discountNum : undefined;

    if (customerToEdit) {
      LocalKhataStorage.updateCustomer(customerToEdit.id, {
        name: name.trim(),
        phone: phone.trim(),
        address: address.trim() || undefined,
        notes: notes.trim() || undefined,
        pricingTier,
        customDiscountPercent: validDiscount,
      });
    } else {
      const newCust = LocalKhataStorage.addCustomer({
        name: name.trim(),
        phone: phone.trim(),
        address: address.trim() || undefined,
        notes: notes.trim() || undefined,
        pricingTier,
        customDiscountPercent: validDiscount,
      });

      const initialBal = parseFloat(openingBalance);
      if (initialBal && initialBal > 0) {
        LocalKhataStorage.addTransaction({
          customerId: newCust.id,
          type: balanceType,
          amount: initialBal,
          date: new Date().toISOString(),
          note: balanceType === 'UDHAAR' ? 'Opening Balance (Due)' : 'Opening Balance (Advance)',
          paymentMode: 'CASH',
        });
      }
    }
    onSuccess();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex flex-col justify-end sm:justify-center items-center sm:p-4 animate-fade-overlay">
      <div className="bg-white w-full sm:max-w-md sm:rounded-xl rounded-t-xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-sheet-up border border-slate-200">
        
        {/* Header with Back and Close */}
        <ModalHeader
          title={customerToEdit ? 'Edit Customer' : 'Add New Customer'}
          subtitle={customerToEdit ? `Updating: ${customerToEdit.name}` : 'Create a new customer account'}
          onBack={onClose}
          onClose={onClose}
          variant="primary"
        />

        {/* Scrollable Form Body with Left-Handed Scrollbar */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto scroll-left p-5 space-y-4">
          <div>
            <label className="block text-xs font-black uppercase tracking-wider text-slate-600 mb-1.5">
              Customer Full Name *
            </label>
            <input
              type="text"
              required
              autoFocus
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="e.g. David Miller"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#EA580C] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-black uppercase tracking-wider text-slate-600 mb-1.5">
              Mobile Number (WhatsApp) *
            </label>
            <input
              type="tel"
              required
              value={phone}
              onChange={e => setPhone(e.target.value)}
              placeholder="e.g. 9876543201"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#EA580C] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-black uppercase tracking-wider text-slate-600 mb-1.5">
              Street / Building Address (Optional)
            </label>
            <input
              type="text"
              value={address}
              onChange={e => setAddress(e.target.value)}
              placeholder="e.g. House 12, West End Avenue"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#EA580C] text-sm"
            />
          </div>

          {!customerToEdit && (
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-2.5">
              <span className="text-[11px] font-black uppercase text-slate-600 tracking-wider">
                Initial Opening Balance (Optional)
              </span>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={openingBalance}
                  onChange={e => setOpeningBalance(e.target.value)}
                  placeholder="₹ 0.00"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                />
                <select
                  value={balanceType}
                  onChange={e => setBalanceType(e.target.value as any)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white font-bold text-xs text-slate-700 focus:outline-none"
                >
                  <option value="UDHAAR">Customer Due (+)</option>
                  <option value="JAMA">Customer Advance (-)</option>
                </select>
              </div>
            </div>
          )}

          {/* Customer Pricing Tier */}
          <div>
            <label className="block text-xs font-black uppercase tracking-wider text-slate-600 mb-1.5">
              Customer Pricing Tier
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { tier: 'STANDARD' as const, label: 'Standard', desc: 'Retail / MRP' },
                { tier: 'PREFERRED' as const, label: 'Preferred', desc: 'Repeat regular' },
                { tier: 'WHOLESALE' as const, label: 'Wholesale', desc: 'Bulk trader' },
              ].map(item => (
                <button
                  key={item.tier}
                  type="button"
                  onClick={() => setPricingTier(item.tier)}
                  className={`p-2.5 rounded-xl border text-left transition-all ${
                    pricingTier === item.tier
                      ? 'border-[#EA580C] bg-orange-50/70 text-orange-950 ring-1 ring-[#EA580C]'
                      : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="text-xs font-black flex items-center justify-between">
                    <span>{item.label}</span>
                    {pricingTier === item.tier && <span className="w-1.5 h-1.5 rounded-full bg-[#EA580C]" />}
                  </div>
                  <p className="text-[10px] text-slate-500 mt-0.5">{item.desc}</p>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-black uppercase tracking-wider text-slate-600 mb-1.5">
              Internal Ledger Note (Optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="e.g. Regular monthly wholesale customer"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 font-medium text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
            />
          </div>

          <div className="pt-2 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onClose}
              className="py-3 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs active:scale-95 transition-all"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="py-3 rounded-xl bg-[#EA580C] hover:bg-[#F97316] text-white font-black text-xs shadow-md shadow-orange-500/20 active:scale-95 transition-all"
            >
              {customerToEdit ? 'Save Changes' : 'Create Account'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
