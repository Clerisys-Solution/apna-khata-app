import React, { useState } from 'react';
import { 
  Store, 
  User, 
  Phone, 
  QrCode, 
  CheckCircle2, 
  Sparkles, 
  ArrowRight, 
  ChevronRight,
  ShieldCheck
} from 'lucide-react';
import { LocalKhataStorage } from '../services/storage';
import { BusinessProfile } from '../types';

interface StoreOnboardingModalProps {
  onComplete: () => void;
}

export const StoreOnboardingModal: React.FC<StoreOnboardingModalProps> = ({ onComplete }) => {
  const [step, setStep] = useState<'form' | 'congratulations'>('form');
  const [storeName, setStoreName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [upiId, setUpiId] = useState('');

  const handleSaveStore = (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeName.trim()) return;

    const currentProfile = LocalKhataStorage.getBusinessProfile();
    const updatedProfile: BusinessProfile = {
      ...currentProfile,
      businessName: storeName.trim(),
      ownerName: ownerName.trim() || 'Store Proprietor',
      phone: phone.trim() || currentProfile.phone,
      upiId: upiId.trim() || undefined,
    };

    // Initialize clean empty store with user profile
    LocalKhataStorage.startRealStoreEmptySlate(updatedProfile);
    
    // Switch to confirmation view
    setStep('congratulations');
  };

  const handleSkip = () => {
    // Start with clean slate and default profile
    LocalKhataStorage.startRealStoreEmptySlate();
    setStep('congratulations');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex flex-col justify-end sm:justify-center items-center sm:p-4 animate-fade-overlay">
      <div className="bg-white w-full sm:max-w-md sm:rounded-xl rounded-t-xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-sheet-up border border-slate-200">
        
        {/* ================= STEP 1: SETUP FORM ================= */}
        {step === 'form' && (
          <>
            {/* Header Banner */}
            <div className="bg-gradient-to-tr from-[#EA580C] via-[#F97316] to-[#FB923C] text-white p-6 relative shrink-0">
              <div className="flex items-center justify-between mb-3">
                <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center shadow-inner">
                  <Store className="w-6 h-6 text-white"/>
                </div>
                <button
                  type="button"
                  onClick={handleSkip}
                  className="px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 active:scale-95 text-xs font-black tracking-wide text-white transition-all border border-white/20"
                >
                  Skip for Now →
                </button>
              </div>
              <h2 className="text-xl font-black tracking-tight leading-snug">
                Welcome to Apna Khata!
              </h2>
              <p className="text-xs text-orange-100 mt-1 font-medium leading-relaxed">
                Set up your shop profile in 30 seconds to generate branded PDF invoices, UPI QR slips, and ledger passbooks.
              </p>
            </div>

            {/* Scrollable Form Body with Left Scrollbar */}
            <form onSubmit={handleSaveStore} className="flex-1 overflow-y-auto scroll-left p-5 space-y-4 text-slate-800">
              
              {/* Store Name Field */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-600 mb-1.5">
                  Shop / Store Name *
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
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#EA580C] text-sm"
                  />
                </div>
              </div>

              {/* Owner Name Field */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-600 mb-1.5">
                  Proprietor / Owner Name
                </label>
                <div className="relative">
                  <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                    <User className="w-4 h-4 text-slate-500"/>
                  </div>
                  <input
                    type="text"
                    value={ownerName}
                    onChange={e => setOwnerName(e.target.value)}
                    placeholder="e.g. Ramesh Kumar"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#EA580C] text-sm"
                  />
                </div>
              </div>

              {/* Phone Field */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-600 mb-1.5">
                  Store Contact / WhatsApp Number
                </label>
                <div className="relative">
                  <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                    <Phone className="w-4 h-4 text-slate-500"/>
                  </div>
                  <input
                    type="tel"
                    value={phone}
                    onChange={e => setPhone(e.target.value)}
                    placeholder="e.g. 9876543210"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#EA580C] text-sm"
                  />
                </div>
              </div>

              {/* UPI ID Field */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-600 mb-1.5">
                  UPI ID for Payments (Optional)
                </label>
                <div className="relative">
                  <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                    <QrCode className="w-4 h-4 text-emerald-600"/>
                  </div>
                  <input
                    type="text"
                    value={upiId}
                    onChange={e => setUpiId(e.target.value)}
                    placeholder="e.g. yourstore@okhdfcbank"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#EA580C] text-sm font-mono"
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Enables instant QR codes on customer credit slips for zero-touch settlement.
                </p>
              </div>

              {/* Privacy Trust Card */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center gap-2.5 text-xs text-slate-600">
                <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0"/>
                <span>100% Offline & Private. Your customer books never leave your phone.</span>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 space-y-2">
                <button
                  type="submit"
                  className="w-full py-3.5 rounded-xl bg-[#EA580C] hover:bg-[#F97316] text-white font-black text-sm shadow-md shadow-orange-500/30 active:scale-95 transition-all flex items-center justify-center gap-2"
                >
                  <span>Complete Setup & Start</span>
                  <ArrowRight className="w-4 h-4"/>
                </button>
                <button
                  type="button"
                  onClick={handleSkip}
                  className="w-full py-2.5 text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors"
                >
                  I'll fill this later in Settings
                </button>
              </div>
            </form>
          </>
        )}

        {/* ================= STEP 2: CONGRATULATIONS CELEBRATION ================= */}
        {step === 'congratulations' && (
          <div className="p-6 text-center space-y-5 animate-sheet-up">
            <div className="w-20 h-20 rounded-full bg-emerald-100 border-4 border-emerald-500/20 text-emerald-600 flex items-center justify-center mx-auto shadow-lg shadow-emerald-500/20">
              <CheckCircle2 className="w-10 h-10 animate-bounce"/>
            </div>

            <div>
              <span className="text-xs font-black uppercase tracking-wider text-emerald-600 flex items-center justify-center gap-1.5">
                <Sparkles className="w-4 h-4"/>
                <span>Store Profile Initialized</span>
              </span>
              <h3 className="text-2xl font-black text-slate-900 mt-1">
                Congratulations!
              </h3>
              <p className="text-xs text-slate-600 mt-1.5 max-w-xs mx-auto">
                Your digital ledger is ready. Customer credit, cash sales, and thermal receipts are now active.
              </p>
            </div>

            {/* Store Preview Card */}
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl text-left space-y-1.5">
              <div className="text-[10px] font-black uppercase text-slate-400">Active Register</div>
              <div className="font-black text-slate-900 text-base">
                {storeName.trim() || 'Apna Khata Store'}
              </div>
              <div className="text-xs text-slate-600 font-medium">
                Proprietor: <strong className="text-slate-800">{ownerName.trim() || 'Merchant'}</strong>
              </div>
            </div>

            {/* Start Button */}
            <div className="pt-2">
              <button
                type="button"
                onClick={onComplete}
                className="w-full py-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-sm tracking-wide shadow-xl active:scale-95 transition-all flex items-center justify-center gap-2"
              >
                <span>Open Dashboard Now</span>
                <ChevronRight className="w-4 h-4"/>
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};
