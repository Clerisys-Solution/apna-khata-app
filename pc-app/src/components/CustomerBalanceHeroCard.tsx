import React, { useState } from 'react';
import { Copy, Check, AlertTriangle } from 'lucide-react';
import { CustomerWithBalance } from '../types';

interface CustomerBalanceHeroCardProps {
  customer: CustomerWithBalance;
  currencySymbol?: string;
  onSettleFull?: () => void;
}

export const CustomerBalanceHeroCard: React.FC<CustomerBalanceHeroCardProps> = ({
  customer,
  currencySymbol = '₹',
  onSettleFull,
}) => {
  const [copied, setCopied] = useState(false);
  const netBalance = customer.netBalance;
  const hasDue = netBalance > 0;
  const isAdvance = netBalance < 0;

  const formatCurrency = (val: number) => {
    return `${currencySymbol}${Math.abs(val).toLocaleString('en-IN')}`;
  };

  const handleCopyDetails = () => {
    const text = `Customer: ${customer.name}\nPhone: ${customer.phone}\nCurrent Balance: ${formatCurrency(netBalance)} ${hasDue ? '(Due)' : '(Cleared)'}\nTotal Credit Given: ${formatCurrency(customer.totalGave)}\nTotal Received: ${formatCurrency(customer.totalGot)}`;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-2xs space-y-4">
      {/* Top Tier: Main Current Balance with Symmetrical Copy Action */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <span
            className={`text-xs font-bold uppercase tracking-wider block ${
              hasDue ? 'text-[#DC2626]' : 'text-[#0F172A]'
            }`}
          >
            {hasDue ? 'CURRENT BALANCE' : isAdvance ? 'ADVANCE CREDIT' : 'ACCOUNT CLEARED'}
          </span>

          <div
            className={`text-3xl sm:text-4xl font-black mt-1 tracking-tight ${
              hasDue ? 'text-[#DC2626]' : isAdvance ? 'text-emerald-700' : 'text-[#0F172A]'
            }`}
          >
            {formatCurrency(netBalance)}
            {hasDue && <span className="text-sm font-bold text-[#DC2626] ml-2">Due</span>}
          </div>

          {customer.isOverdue && (
            <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-900 border border-amber-200 text-xs font-bold">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
              <span>Overdue by {customer.overdueDays} days</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {hasDue && onSettleFull && (
            <button
              type="button"
              onClick={onSettleFull}
              className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-2xs active:scale-95 transition-all"
            >
              Settle Due
            </button>
          )}

          <button
            type="button"
            onClick={handleCopyDetails}
            title="Copy Balance Details"
            className="p-2 rounded-xl border border-[#CBD5E1] hover:bg-slate-50 text-[#475569] active:scale-95 transition-all shadow-2xs"
          >
            {copied ? (
              <Check className="w-4 h-4 text-emerald-600 stroke-[2.5]" />
            ) : (
              <Copy className="w-4 h-4 stroke-[2]" />
            )}
          </button>
        </div>
      </div>

      {/* Bottom Tier: Lifetime Stats Divider & Symmetrical Split Row */}
      <div className="pt-3 border-t border-[#F1F5F9]">
        <div className="grid grid-cols-2 gap-4">
          {/* Left Column: Total Credit Given */}
          <div>
            <span className="text-[11px] font-semibold text-[#64748B] block">
              Total Credit Given
            </span>
            <span className="text-[15px] font-bold text-[#DC2626] mt-0.5 block">
              {formatCurrency(customer.totalGave)}
            </span>
          </div>

          {/* Right Column: Total Cash Received */}
          <div>
            <span className="text-[11px] font-semibold text-[#64748B] block">
              Total Cash Received
            </span>
            <span className="text-[15px] font-bold text-[#16A34A] mt-0.5 block">
              {formatCurrency(customer.totalGot)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
