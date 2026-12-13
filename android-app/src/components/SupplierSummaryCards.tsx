import React from 'react';
import { SupplierWithBalance } from '../types';
import { i18n } from '../services/i18n';

interface SupplierSummaryCardsProps {
  suppliers: SupplierWithBalance[];
  currencySymbol?: string;
}

export const SupplierSummaryCards: React.FC<SupplierSummaryCardsProps> = ({
  suppliers,
  currencySymbol = '₹',
}) => {
  const totalPayable = suppliers.reduce((sum, s) => sum + (s.balanceDue > 0 ? s.balanceDue : 0), 0);
  const totalPaid = suppliers.reduce((sum, s) => sum + s.totalPaid, 0);
  const totalPurchases = suppliers.reduce((sum, s) => sum + s.totalPurchases, 0);
  const vendorsToPay = suppliers.filter(s => s.balanceDue > 0).length;
  const paymentsClearedCount = suppliers.filter(s => s.totalPaid > 0).length;
  const totalBills = suppliers.reduce((sum, s) => sum + s.transactionCount, 0);

  const formatCurrency = (val: number) => {
    return `${currencySymbol}${Math.abs(val).toLocaleString('en-IN')}`;
  };

  return (
    <div className="space-y-2.5">
      {/* Top Tier: Primary Highlights (2 Equal Columns) */}
      <div className="grid grid-cols-2 gap-3">
        {/* Left Card: Total Payable Debt */}
        <div className="bg-[#FEF2F2] border border-[#FCA5A5] rounded-2xl p-4 shadow-2xs">
          <span className="text-[11px] font-bold text-[#991B1B] uppercase tracking-wider block">
            {i18n.t('total_payable')}
          </span>
          <div className="text-xl sm:text-2xl font-black text-[#7F1D1D] mt-1 tracking-tight truncate">
            {formatCurrency(totalPayable)}
          </div>
          <span className="text-[11px] font-medium text-[#64748B] mt-0.5 block">
            {vendorsToPay} {vendorsToPay === 1 ? 'vendor' : 'vendors'} to pay
          </span>
        </div>

        {/* Right Card: Total Settled Payments */}
        <div className="bg-[#ECFDF5] border border-[#6EE7B7] rounded-2xl p-4 shadow-2xs">
          <span className="text-[11px] font-bold text-[#065F46] uppercase tracking-wider block">
            {i18n.t('total_paid')}
          </span>
          <div className="text-xl sm:text-2xl font-black text-[#047857] mt-1 tracking-tight truncate">
            {formatCurrency(totalPaid)}
          </div>
          <span className="text-[11px] font-medium text-[#64748B] mt-0.5 block">
            {paymentsClearedCount} payments cleared
          </span>
        </div>
      </div>

      {/* Bottom Tier: Full-Width Metadata Strip */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl px-4 py-2.5 flex items-center justify-between text-xs text-[#64748B] shadow-2xs">
        <div className="flex items-center gap-2">
          <span className="font-bold text-[#0F172A]">Active Suppliers:</span>
          <span>{suppliers.length}</span>
        </div>
        <span className="text-slate-300">•</span>
        <div className="flex items-center gap-1.5 truncate">
          <span className="font-bold text-[#0F172A]">Total Purchases:</span>
          <span className="font-bold text-[#0F172A]">{formatCurrency(totalPurchases)}</span>
          <span className="hidden sm:inline text-[#64748B]">({totalBills} records)</span>
        </div>
      </div>
    </div>
  );
};
