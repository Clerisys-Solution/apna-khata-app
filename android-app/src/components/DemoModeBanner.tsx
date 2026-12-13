import React, { useState } from 'react';
import { Sparkles, AlertTriangle, ArrowRight, Store } from 'lucide-react';
import { LocalKhataStorage } from '../services/storage';

interface DemoModeBannerProps {
  onWipeComplete: () => void;
}

export const DemoModeBanner: React.FC<DemoModeBannerProps> = ({ onWipeComplete }) => {
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  const handleConfirmWipe = () => {
    LocalKhataStorage.clearAllStoreDataPreservingProfile();
    setShowConfirmModal(false);
    onWipeComplete();
  };

  return (
    <>
      <aside aria-label="Demo mode indicator" className="bg-[#FFFBEB] border-b border-[#FCD34D] px-4 py-2 text-[#92400E] shadow-xs">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="p-1 rounded-md bg-amber-100 text-amber-800 shrink-0">
              <Sparkles className="w-3.5 h-3.5" />
            </span>
            <span className="text-xs font-semibold truncate">
              Demo Mode Active • Sample Kirana data loaded
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowConfirmModal(true)}
            className="px-3 py-1 rounded-full bg-[#EA580C] hover:bg-[#C2410C] text-white font-bold text-xs shadow-xs active:scale-95 transition-all shrink-0 flex items-center gap-1"
          >
            <Store className="w-3 h-3" />
            <span>Start Real Store</span>
          </button>
        </div>
      </aside>

      {/* Confirmation Modal */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl max-w-sm w-full p-6 text-[#0F172A] shadow-2xl space-y-4 border border-[#E2E8F0]">
            <div className="w-12 h-12 rounded-2xl bg-orange-100 text-[#EA580C] flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1.5">
              <h3 className="font-extrabold text-base text-[#0F172A]">
                Ready to manage your real business?
              </h3>
              <p className="text-xs text-[#64748B] leading-relaxed">
                This will permanently wipe all sample customers, mock inventory, and test transactions. Your shop profile details will be kept.
              </p>
            </div>

            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-left text-[11px] font-semibold text-amber-900 space-y-1">
              <div>• Customers, transactions & bills = reset to 0</div>
              <div>• Mock products & suppliers = removed</div>
              <div>• Shop Name & UPI ID = preserved safely</div>
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0F172A] font-bold text-xs transition-colors"
              >
                Keep Demo Data
              </button>
              <button
                type="button"
                onClick={handleConfirmWipe}
                className="flex-1 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-bold text-xs shadow-xs active:scale-95 transition-all flex items-center justify-center gap-1"
              >
                <span>Wipe & Start Fresh</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
