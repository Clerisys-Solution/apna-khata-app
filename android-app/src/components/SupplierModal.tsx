import React, { useState } from 'react';
import { SupplierWithBalance } from '../types';
import { LocalKhataStorage } from '../services/storage';
import { ModalHeader } from './ModalHeader';

interface SupplierModalProps {
  supplierToEdit?: SupplierWithBalance | null;
  onClose: () => void;
  onSuccess: () => void;
}

export const SupplierModal: React.FC<SupplierModalProps> = ({
  supplierToEdit,
  onClose,
  onSuccess,
}) => {
  const [name, setName] = useState(supplierToEdit?.name || '');
  const [companyName, setCompanyName] = useState(supplierToEdit?.companyName || '');
  const [phone, setPhone] = useState(supplierToEdit?.phone || '');
  const [address, setAddress] = useState(supplierToEdit?.address || '');
  const [gstNumber, setGstNumber] = useState(supplierToEdit?.gstNumber || '');
  const [notes, setNotes] = useState(supplierToEdit?.notes || '');
  const [openingDue, setOpeningDue] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    if (supplierToEdit) {
      LocalKhataStorage.updateSupplier(supplierToEdit.id, {
        name: name.trim(),
        companyName: companyName.trim() || undefined,
        phone: phone.trim(),
        address: address.trim() || undefined,
        gstNumber: gstNumber.trim() || undefined,
        notes: notes.trim() || undefined,
      });
    } else {
      const newSup = LocalKhataStorage.addSupplier({
        name: name.trim(),
        companyName: companyName.trim() || undefined,
        phone: phone.trim(),
        address: address.trim() || undefined,
        gstNumber: gstNumber.trim() || undefined,
        notes: notes.trim() || undefined,
      });

      const dueAmt = parseFloat(openingDue);
      if (dueAmt && dueAmt > 0) {
        LocalKhataStorage.addSupplierTransaction({
          supplierId: newSup.id,
          type: 'PURCHASE',
          amount: dueAmt,
          date: new Date().toISOString(),
          note: 'Opening Payable Due to Wholesaler',
          paymentMode: 'OTHER',
        });
      }
    }
    onSuccess();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex flex-col justify-end sm:justify-center items-center sm:p-4 animate-fade-overlay">
      <div className="bg-white w-full sm:max-w-md sm:rounded-xl rounded-t-xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-sheet-up border border-slate-200">
        
        {/* Dual Control Header */}
        <ModalHeader
          title={supplierToEdit ? 'Edit Seller' : 'Add New Seller (Supplier)'}
          subtitle={supplierToEdit ? `Updating: ${supplierToEdit.name}` : 'Record wholesaler or vendor inventory details'}
          onBack={onClose}
          onClose={onClose}
          variant="primary"
        />

        {/* Scrollable Body with Left-Handed Scrollbar */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto scroll-left p-5 space-y-4">
          <div>
            <label className="block text-xs font-black uppercase tracking-wider text-slate-600 mb-1.5">
              Contact Person / Rep Name *
            </label>
            <input
              type="text"
              required
              autoFocus
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="e.g. Ramesh Traders"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#EA580C] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-black uppercase tracking-wider text-slate-600 mb-1.5">
              Firm / Wholesale Company Name
            </label>
            <input
              type="text"
              value={companyName}
              onChange={e => setCompanyName(e.target.value)}
              placeholder="e.g. Ganesh Agro & Grain Mills"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#EA580C] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-black uppercase tracking-wider text-slate-600 mb-1.5">
              Phone Number *
            </label>
            <input
              type="tel"
              required
              value={phone}
              onChange={e => setPhone(e.target.value)}
              placeholder="e.g. 9823456780"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#EA580C] text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-black uppercase tracking-wider text-slate-600 mb-1.5">
                GSTIN (Optional)
              </label>
              <input
                type="text"
                value={gstNumber}
                onChange={e => setGstNumber(e.target.value.toUpperCase())}
                placeholder="27AABCU1234P1ZW"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono text-xs text-slate-900 uppercase focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
              />
            </div>
            <div>
              <label className="block text-xs font-black uppercase tracking-wider text-slate-600 mb-1.5">
                Opening Balance Due
              </label>
              <input
                type="number"
                min="0"
                step="any"
                disabled={!!supplierToEdit}
                value={openingDue}
                onChange={e => setOpeningDue(e.target.value)}
                placeholder="₹ 0.00"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-black uppercase tracking-wider text-slate-600 mb-1.5">
              Warehouse / Godown Address
            </label>
            <input
              type="text"
              value={address}
              onChange={e => setAddress(e.target.value)}
              placeholder="e.g. Sector 19, APMC Yard"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-medium text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
            />
          </div>

          <div>
            <label className="block text-xs font-black uppercase tracking-wider text-slate-600 mb-1.5">
              Internal Ledger Note (Optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="e.g. Direct supplier for bulk grains"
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
              {supplierToEdit ? 'Save Changes' : 'Add Seller'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
