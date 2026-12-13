import React from 'react';
import { PieChart, TrendingUp, ShoppingBag } from 'lucide-react';
import { formatIndianFull, formatIndianCompact } from '../services/currencyFormatter';

export interface CategoryItem {
  id?: string;
  name: string;
  amount: number;
  percentage: number;
  color: string;
}

export type CategorySpend = CategoryItem;

export interface TrendPoint {
  month: string;
  billed: number;
  cleared: number;
}

export interface VendorAnalyticsProps {
  totalSpend?: number;
  categories?: CategoryItem[];
  trendData?: TrendPoint[];
  octBilled?: number;
  octCleared?: number;
}

export const VendorAnalyticsCards: React.FC<VendorAnalyticsProps> = ({
  totalSpend = 0,
  categories = [],
  trendData = [],
  octBilled = 0,
  octCleared = 0,
}) => {
  const safeCategories = categories || [];
  const safeTrend = trendData || [];

  const latestTrend = safeTrend.length > 0 
    ? safeTrend[safeTrend.length - 1] 
    : { month: 'This Month', billed: 0, cleared: 0 };
  const effectiveBilled = octBilled !== undefined ? octBilled : latestTrend.billed;
  const effectiveCleared = octCleared !== undefined ? octCleared : latestTrend.cleared;
  const latestMonthName = latestTrend.month || 'This Month';

  return (
    <div className="flex flex-col gap-4 my-4">
      
      {/* ========================================================
          CONTAINER 1: STOCK PURCHASE SHARE (Full Width Serial Container)
      ======================================================== */}
      <div className="w-full bg-white rounded-xl p-5 border border-slate-200/90 shadow-xs flex flex-col justify-between">
        
        {/* Header: Title Left, Compact Pill Right */}
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-orange-50 border border-orange-100 flex items-center justify-center text-[#EA580C] shrink-0">
              <PieChart className="w-4 h-4"/>
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-slate-900 truncate">
                Stock Purchase Share
              </h3>
              <p className="text-[11px] text-slate-500 font-medium truncate">
                Breakdown across categories
              </p>
            </div>
          </div>

          {/* Amount Badge: Auto-scales from ₹10k to ₹10L or ₹1Cr */}
          <div className="shrink-0 px-2.5 py-1 rounded-xl bg-orange-50 border border-orange-200/80 text-[#EA580C] text-xs font-black tracking-tight tabular-nums">
            {formatIndianCompact(totalSpend)}
          </div>
        </div>

        {/* Donut Chart: Auto-scaling Center Metric */}
        <div className="relative flex items-center justify-center py-4">
          <svg className="w-44 h-44 -rotate-90 transform" viewBox="0 0 100 100">
            <circle
              cx="50"
              cy="50"
              r="38"
              className={safeCategories.length === 0 ? "text-slate-200" : "text-slate-100"}
              strokeWidth={safeCategories.length === 0 ? "8" : "11"}
              strokeDasharray={safeCategories.length === 0 ? "4 4" : undefined}
              stroke="currentColor"
              fill="transparent"
            />
            {safeCategories.map((cat, idx) => {
              const cumulativeBefore = safeCategories.slice(0, idx).reduce((acc, c) => acc + c.percentage, 0);
              const segmentLength = (cat.percentage / 100) * 238.76;
              const dashoffset = -((cumulativeBefore / 100) * 238.76);
              return (
                <circle
                  key={cat.id || cat.name || idx}
                  cx="50"
                  cy="50"
                  r="38"
                  stroke={cat.color || '#EA580C'}
                  strokeWidth="11"
                  strokeDasharray={`${segmentLength} ${238.76 - segmentLength}`}
                  strokeDashoffset={dashoffset}
                  strokeLinecap={idx === 0 ? 'round' : 'butt'}
                  fill="transparent"
                  className="transition-all duration-700 ease-out"
                />
              );
            })}
          </svg>

          {/* Centered Number: Adapts Font Size for Large Figures */}
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Total Buys
            </span>
            <span className={`font-black text-slate-900 tracking-tight leading-tight my-0.5 tabular-nums ${
              totalSpend >= 10000000 ? 'text-base' : 'text-lg'
            }`}>
              {totalSpend > 0 ? formatIndianCompact(totalSpend) : '₹0'}
            </span>
            <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${
              totalSpend > 0
                ? 'text-emerald-700 bg-emerald-50 border-emerald-100'
                : 'text-slate-500 bg-slate-100 border-slate-200'
            }`}>
              {totalSpend > 0 ? '100% Tracked' : 'No Buys Yet'}
            </span>
          </div>
        </div>

        {/* Category List: Fixed 3-Zone Flex Grid (Zero Overlaps at Any Amount) */}
        <div className="pt-4 border-t border-slate-100 space-y-3">
          {safeCategories.length === 0 ? (
            <div className="py-6 px-4 rounded-2xl bg-slate-50/70 border border-dashed border-slate-200 flex flex-col items-center justify-center text-center">
              <div className="w-10 h-10 rounded-2xl bg-orange-50 border border-orange-100 flex items-center justify-center text-[#EA580C] mb-2 shadow-2xs">
                <ShoppingBag className="w-5 h-5"/>
              </div>
              <p className="text-xs font-black text-slate-700">No Stock Purchases Recorded</p>
              <p className="text-[11px] text-slate-400 max-w-xs mt-0.5 leading-relaxed">
                Record purchases from suppliers to track your categorized wholesale spending.
              </p>
            </div>
          ) : (
            safeCategories.map((cat, idx) => (
              <div key={cat.id || cat.name || idx} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs gap-2">
                  
                  {/* Zone 1: Category Name with Bullet (Truncated if long) */}
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span 
                      className="w-2.5 h-2.5 rounded-full shrink-0" 
                      style={{ backgroundColor: cat.color }} 
                    />
                    <span className="font-bold text-slate-700 truncate">
                      {cat.name}
                    </span>
                  </div>

                  {/* Zone 2: Percentage Badge */}
                  <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 font-bold text-[10px] shrink-0">
                    {cat.percentage}%
                  </span>

                  {/* Zone 3: Full Amount (Formatted with Indian Comma Standard) */}
                  <span className="font-black text-slate-900 text-xs shrink-0 text-right tabular-nums">
                    {formatIndianFull(cat.amount)}
                  </span>
                </div>

                {/* Progress Line */}
                <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                  <div 
                    className="h-full rounded-full transition-all duration-500" 
                    style={{ 
                      width: `${Math.min(cat.percentage, 100)}%`, 
                      backgroundColor: cat.color 
                    }} 
                  />
                </div>
              </div>
            ))
          )}
        </div>

      </div>

      {/* ========================================================
          CONTAINER 2: EXPENDITURE TRENDS (Full Width Serial Container)
      ======================================================== */}
      <div className="w-full bg-white rounded-xl p-5 border border-slate-200/90 shadow-xs flex flex-col justify-between">
        
        {/* Header */}
        <div className="flex items-start justify-between gap-3 mb-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
              <TrendingUp className="w-4 h-4"/>
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-slate-900 truncate">
                Expenditure Trends
              </h3>
              <p className="text-[11px] text-slate-500 font-medium truncate">
                Purchases billed vs cleared
              </p>
            </div>
          </div>

          {/* Legend Pills */}
          <div className="flex items-center gap-2 text-[11px] font-bold shrink-0">
            <div className="flex items-center gap-1 text-rose-600">
              <span className="w-2 h-2 rounded-full bg-rose-500" />
              <span>Billed</span>
            </div>
            <div className="flex items-center gap-1 text-emerald-600">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>Cleared</span>
            </div>
          </div>
        </div>

        {/* Line Chart */}
        <div className="relative w-full py-2">
          {safeTrend.length === 0 ? (
            <div className="py-8 px-4 rounded-2xl bg-slate-50/70 border border-dashed border-slate-200 flex flex-col items-center justify-center text-center my-2">
              <div className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 mb-2 shadow-2xs">
                <TrendingUp className="w-5 h-5"/>
              </div>
              <p className="text-xs font-black text-slate-700">No Billing Trends Recorded</p>
              <p className="text-[11px] text-slate-400 max-w-xs mt-0.5 leading-relaxed">
                Monthly billed amounts and cleared vendor payments will plot automatically as entries are added.
              </p>
            </div>
          ) : (
            (() => {
              const maxTrend = Math.max(...safeTrend.map(t => Math.max(t.billed, t.cleared)), 1000);
              const points = safeTrend.map((t, idx) => {
                const x = safeTrend.length === 1 ? 160 : 60 + (idx / (safeTrend.length - 1)) * 230;
                const yBilled = Math.round(115 - (t.billed / maxTrend) * 95);
                const yCleared = Math.round(115 - (t.cleared / maxTrend) * 95);
                return { ...t, x, yBilled, yCleared };
              });

              const billedPath = points.reduce((acc, p, i) => {
                if (i === 0) return `M ${p.x} ${p.yBilled}`;
                const prev = points[i - 1];
                const cx1 = prev.x + (p.x - prev.x) / 2;
                const cy1 = prev.yBilled;
                const cx2 = cx1;
                const cy2 = p.yBilled;
                return `${acc} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${p.x} ${p.yBilled}`;
              }, '');

              const clearedPath = points.reduce((acc, p, i) => {
                if (i === 0) return `M ${p.x} ${p.yCleared}`;
                const prev = points[i - 1];
                const cx1 = prev.x + (p.x - prev.x) / 2;
                const cy1 = prev.yCleared;
                const cx2 = cx1;
                const cy2 = p.yCleared;
                return `${acc} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${p.x} ${p.yCleared}`;
              }, '');

              return (
                <svg className="w-full h-44 overflow-visible" viewBox="0 0 320 140">
                  {[
                    { label: formatIndianCompact(maxTrend), y: 20 },
                    { label: formatIndianCompact(Math.round(maxTrend * 0.66)), y: 52 },
                    { label: formatIndianCompact(Math.round(maxTrend * 0.33)), y: 84 },
                    { label: '₹0', y: 115 },
                  ].map((line) => (
                    <g key={line.y}>
                      <line
                        x1="45"
                        y1={line.y}
                        x2="310"
                        y2={line.y}
                        stroke="#F1F5F9"
                        strokeDasharray="3 3"
                        strokeWidth="1"
                      />
                      <text 
                        x="38" 
                        y={line.y + 3.5} 
                        textAnchor="end" 
                        fontSize="9" 
                        fontWeight="600" 
                        fill="#94A3B8"
                        className="tabular-nums"
                      >
                        {line.label}
                      </text>
                    </g>
                  ))}

                  {points.length > 1 && (
                    <>
                      <path
                        d={billedPath}
                        fill="none"
                        stroke="#F43F5E"
                        strokeWidth="3"
                        strokeLinecap="round"
                      />
                      <path
                        d={clearedPath}
                        fill="none"
                        stroke="#10B981"
                        strokeWidth="3"
                        strokeLinecap="round"
                      />
                    </>
                  )}

                  {points.map((p) => (
                    <g key={p.month}>
                      <text x={p.x} y="132" textAnchor="middle" fontSize="10" fontWeight="700" fill="#64748B">
                        {p.month}
                      </text>
                      <circle cx={p.x} cy={p.yBilled} r="4" fill="#F43F5E" stroke="#FFFFFF" strokeWidth="2" />
                      <circle cx={p.x} cy={p.yCleared} r="4" fill="#10B981" stroke="#FFFFFF" strokeWidth="2" />
                    </g>
                  ))}
                </svg>
              );
            })()
          )}
        </div>

        {/* Quick Month Metrics Summary */}
        <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100">
          <div className="p-3 rounded-2xl bg-rose-50/70 border border-rose-100 flex flex-col justify-between">
            <span className="text-[10px] font-bold text-rose-700 uppercase tracking-wider block">
              {latestMonthName} Billed
            </span>
            <span className="text-sm font-black text-rose-950 tabular-nums mt-0.5">
              {formatIndianFull(effectiveBilled)}
            </span>
          </div>

          <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-100 flex flex-col justify-between">
            <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider block">
              {latestMonthName} Cleared
            </span>
            <span className="text-sm font-black text-emerald-950 tabular-nums mt-0.5">
              {formatIndianFull(effectiveCleared)}
            </span>
          </div>
        </div>

      </div>

    </div>
  );
};

export const VendorAnalyticsSection = VendorAnalyticsCards;
