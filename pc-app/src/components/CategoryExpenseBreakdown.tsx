import React from 'react';
import { NumberFormatter } from '../services/i18n';

export interface CategorySpendItem {
  name: string;
  amount: number;
  color: string;
}

interface CategoryExpenseBreakdownProps {
  categories: CategorySpendItem[];
  totalSpend: number;
  currencySymbol?: string;
}

export const CategoryExpenseBreakdown: React.FC<CategoryExpenseBreakdownProps> = ({
  categories,
  totalSpend,
  currencySymbol = '₹',
}) => {
  const sorted = [...categories].sort((a, b) => b.amount - a.amount);

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-5 shadow-2xs space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-[#0F172A]">
            Stock Purchase Categories
          </h3>
          <p className="text-xs text-[#64748B]">
            Itemized expenditure breakdown across supply categories
          </p>
        </div>
        <div className="text-right">
          <span className="text-[10px] uppercase font-bold text-[#64748B] block">Total Spend</span>
          <span className="text-sm font-black text-[#0F172A]">
            {NumberFormatter.formatCurrency(totalSpend, currencySymbol)}
          </span>
        </div>
      </div>

      <div className="space-y-3 pt-1">
        {sorted.map(cat => {
          const percentage = totalSpend > 0 ? Math.round((cat.amount / totalSpend) * 100) : 0;
          return (
            <div key={cat.name} className="space-y-1.5">
              {/* Top Line: Category Name on left, Amount & Percentage on right */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: cat.color }}
                  />
                  <span className="font-bold text-sm text-[#0F172A] truncate">
                    {cat.name}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-black text-sm text-[#0F172A]">
                    {currencySymbol}{cat.amount.toLocaleString('en-IN')}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-[#F1F5F9] text-[#475569] font-bold text-[11px]">
                    {percentage}%
                  </span>
                </div>
              </div>

              {/* Bottom Line: Rounded mini-progress bar */}
              <div className="w-full bg-[#F1F5F9] h-1.5 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500 ease-out"
                  style={{
                    width: `${Math.min(100, Math.max(2, percentage))}%`,
                    backgroundColor: cat.color,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
