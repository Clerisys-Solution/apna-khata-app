import React from 'react';
import { Plus, Wallet } from 'lucide-react';
import { i18n } from '../services/i18n';

interface DailyCounterCashCardProps {
  totalAmount: number;
  count: number;
  currencySymbol?: string;
  onQuickSalePressed: () => void;
  onTapDetails?: () => void;
}

export const DailyCounterCashCard: React.FC<DailyCounterCashCardProps> = ({
  totalAmount,
  count,
  currencySymbol = '₹',
  onQuickSalePressed,
  onTapDetails,
}) => {
  const formattedAmount = i18n.formatAmount(totalAmount, currencySymbol);

  const triggerHaptic = () => {
    if (typeof window !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(15);
      } catch {
        // Ignore vibration errors if restricted
      }
    }
  };

  return (
    <div
      onClick={() => {
        triggerHaptic();
        onTapDetails?.();
      }}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onTapDetails?.();
        }
      }}
      className="w-full bg-gradient-to-r from-[#F0FDF4] to-[#FFFFFF] rounded-2xl border border-[#A7F3D0] p-4 shadow-[0_4px_12px_rgba(0,0,0,0.03)] hover:border-[#86EFAC] transition-all cursor-pointer select-none group"
    >
      <div className="flex items-center justify-between gap-3">
        {/* LEFT COLUMN: Financial Ledger Information */}
        <div className="flex-1 min-w-0">
          {/* Sub-header Row with Icon, Title, and Count Pill */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="w-7 h-7 rounded-lg bg-[#DCFCE7] flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4 text-[#15803D]" />
            </div>
            <span className="text-[13px] font-semibold text-[#166534]">
              {i18n.t('cash_counter')}
            </span>
            <div className="px-2 py-0.5 rounded-md bg-[#DCFCE7] border border-[#BBF7D0]">
              <span className="text-[11px] font-semibold text-[#15803D]">
                {i18n.formatCount(count)} {i18n.t('sales_today')}
              </span>
            </div>
          </div>

          {/* Row 2: Large Bold Metric & Caption */}
          <div className="mt-2">
            <div className="text-2xl sm:text-[26px] font-black text-[#0F172A] tracking-tight leading-tight">
              {formattedAmount}
            </div>
            <div className="text-[11px] text-[#64748B] font-medium mt-0.5">
              {i18n.t('walkin_cleared')}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Symmetrical Action Button */}
        <div className="shrink-0 flex items-center">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              triggerHaptic();
              onQuickSalePressed();
            }}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black rounded-2xl flex items-center gap-1.5 shadow-sm active:scale-95 transition-all"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>{i18n.t('quick_sale').replace(/^\+\s*/, '')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
