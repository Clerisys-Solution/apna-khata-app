import React, { useState } from 'react';
import { 
  Store, 
  User, 
  Phone, 
  QrCode, 
  Sparkles, 
  ArrowRight, 
  ShieldCheck
} from 'lucide-react';
import { LocalKhataStorage } from '../services/storage';
import { BusinessProfile } from '../types';

interface StoreOnboardingModalProps {
  onComplete: () => void;
}

export const StoreOnboardingModal: React.FC<StoreOnboardingModalProps> = ({ onComplete }) => {
  const [storeName, setStoreName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [upiId, setUpiId] = useState('');

  const handleCreateKhata = (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeName.trim() || !ownerName.trim()) return;

    const baseProfile = LocalKhataStorage.getBusinessProfile();
    const cleanProfile: BusinessProfile = {
      ...baseProfile,
      businessName: storeName.trim(),
      ownerName: ownerName.trim(),
      phone: phone.trim() || '',
      upiId: upiId.trim() || '',
    };

    // Initialize clean empty store with user profile and open dashboard immediately
    LocalKhataStorage.startRealStoreEmptySlate(cleanProfile);
    onComplete();
  };

  const handleExploreSampleData = () => {
    // Only load demo data when user explicitly clicks this option
    LocalKhataStorage.loadDemoData();
    onComplete();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex flex-col justify-end sm:justify-center items-center sm:p-4 animate-in fade-in duration-200">
      <div className="bg-white w-full sm:max-w-md sm:rounded-2xl rounded-t-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] border border-slate-200">
        
        {/* Header Banner */}
        <div className="bg-gradient-to-r from-[#EA580C] to-[#C2410C] text-white p-5 sm:p-6 shrink-0">
          <div className="w-11 h-11 rounded-xl bg-white/15 backdrop-blur-md flex items-center justify-center mb-3">
            <Store className="w-6 h-6 text-white"/>
          </div>
          <h2 className="text-xl font-extrabold tracking-tight">
            Welcome to Apna Khata
          </h2>
          <p className="text-xs text-orange-100 mt-1 font-medium leading-relaxed">
            Set up your store details to start tracking customer credit, payments, and invoices.
          </p>
        </div>

        {/* Setup Form */}
        <form onSubmit={handleCreateKhata} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 text-slate-800">
          
          {/* Shop Name Field */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Shop / Business Name <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                <Store className="w-4 h-4 text-[#EA580C]"/>
              </div>
              <input
                type="text"
                required
                autoFocus
                value={storeName}
                onChange={e => setStoreName(e.target.value)}
                placeholder="e.g. Laxmi General Store"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#EA580C] text-sm"
              />
            </div>
          </div>

          {/* Owner Name Field */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Proprietor / Owner Name <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                <User className="w-4 h-4 text-slate-500"/>
              </div>
              <input
                type="text"
                required
                value={ownerName}
                onChange={e => setOwnerName(e.target.value)}
                placeholder="e.g. Rajesh Sahoo"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#EA580C] text-sm"
              />
            </div>
          </div>

          {/* Phone Field (Optional) */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Phone Number <span className="text-slate-400 font-normal">(Optional)</span>
            </label>
            <div className="relative">
              <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                <Phone className="w-4 h-4 text-slate-500"/>
              </div>
              <input
                type="tel"
                value={phone}
                onChange={e => setPhone(e.target.value)}
                placeholder="e.g. 9861012345"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#EA580C] text-sm"
              />
            </div>
          </div>

          {/* UPI ID Field (Optional) */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Store UPI ID <span className="text-slate-400 font-normal">(Optional, for customer QR payments)</span>
            </label>
            <div className="relative">
              <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                <QrCode className="w-4 h-4 text-emerald-600"/>
              </div>
              <input
                type="text"
                value={upiId}
                onChange={e => setUpiId(e.target.value)}
                placeholder="e.g. name@okicici"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#EA580C] text-sm font-mono"
              />
            </div>
          </div>

          {/* Offline Security Note */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center gap-2.5 text-xs text-slate-600">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0"/>
            <span>100% Offline &amp; Private. Your records stay safely on this device.</span>
          </div>

          {/* Action Buttons */}
          <div className="pt-2 space-y-3">
            <button
              type="submit"
              className="w-full py-3.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-extrabold text-sm shadow-md shadow-orange-500/25 active:scale-98 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Create My Khata</span>
              <ArrowRight className="w-4 h-4"/>
            </button>

            <div className="text-center">
              <button
                type="button"
                onClick={handleExploreSampleData}
                className="text-xs font-bold text-slate-500 hover:text-[#EA580C] transition-colors inline-flex items-center gap-1.5 cursor-pointer py-1"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>Explore with Sample Data</span>
              </button>
            </div>
          </div>
        </form>

      </div>
    </div>
  );
};
