import React from 'react';
import { BarChart3, TrendingUp, TrendingDown } from 'lucide-react';
import { BarDataPoint } from '../services/timeAnalyticsService';
import { formatIndianFull, formatIndianCompact } from '../services/currencyFormatter';

interface RealtimeBarChartCardProps {
  title: string;
  subtitle: string;
  bars: BarDataPoint[];
  totalInflow: number;
  totalOutflow: number;
}

export const RealtimeBarChartCard: React.FC<RealtimeBarChartCardProps> = ({
  title,
  subtitle,
  bars,
  totalInflow,
  totalOutflow,
}) => {
  // Determine chart maximum height limit
  const maxVal = Math.max(
    ...bars.map(b => Math.max(b.salesInflow, b.stockOutflow)),
    1000
  );

  const chartHeight = 140;
  const chartWidth = 320;

  return (
    <div className="bg-white rounded-xl p-5 border border-slate-200/90 shadow-xs flex flex-col justify-between">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-orange-50 border border-orange-100 flex items-center justify-center text-[#EA580C] shrink-0">
            <BarChart3 className="w-5 h-5"/>
          </div>
          <div>
            <h3 className="text-sm font-black text-slate-900">{title}</h3>
            <p className="text-[11px] text-slate-500 font-medium">{subtitle}</p>
          </div>
        </div>

        {/* Legend */}
        <div className="flex items-center gap-3 text-xs font-bold shrink-0">
          <div className="flex items-center gap-1.5 text-emerald-600">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
            <span>Sales</span>
          </div>
          <div className="flex items-center gap-1.5 text-rose-600">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
            <span>Stock Buys</span>
          </div>
        </div>
      </div>

      {/* SVG Bar Chart Canvas */}
      <div className="relative w-full py-2">
        <svg className="w-full h-44 overflow-visible" viewBox={`0 0 ${chartWidth} ${chartHeight + 30}`}>
          {/* Background Grid Lines */}
          {[0, 0.33, 0.66, 1].map((pct) => {
            const y = chartHeight - pct * (chartHeight - 20) - 10;
            const val = Math.round(maxVal * pct);
            return (
              <g key={pct}>
                <line
                  x1="45"
                  y1={y}
                  x2={chartWidth - 10}
                  y2={y}
                  stroke="#F1F5F9"
                  strokeDasharray="4 4"
                  strokeWidth="1"
                />
                <text
                  x="38"
                  y={y + 3.5}
                  textAnchor="end"
                  fontSize="9"
                  fontWeight="600"
                  fill="#94A3B8"
                  className="tabular-nums"
                >
                  {formatIndianCompact(val)}
                </text>
              </g>
            );
          })}

          {/* Render Bars */}
          {bars.map((bar, i) => {
            const groupWidth = (chartWidth - 60) / Math.max(bars.length, 1);
            const xBase = 55 + i * groupWidth;
            const barW = Math.min(groupWidth * 0.35, 18);

            const salesH = (bar.salesInflow / maxVal) * (chartHeight - 25);
            const stockH = (bar.stockOutflow / maxVal) * (chartHeight - 25);

            const ySales = chartHeight - salesH - 10;
            const yStock = chartHeight - stockH - 10;

            return (
              <g key={bar.label}>
                {/* Sales Bar (Emerald) */}
                <rect
                  x={xBase}
                  y={ySales}
                  width={barW}
                  height={Math.max(salesH, 2)}
                  rx="4"
                  fill="#10B981"
                  className="transition-all duration-500 ease-out"
                />

                {/* Stock Outflow Bar (Rose) */}
                <rect
                  x={xBase + barW + 3}
                  y={yStock}
                  width={barW}
                  height={Math.max(stockH, 2)}
                  rx="4"
                  fill="#F43F5E"
                  className="transition-all duration-500 ease-out"
                />

                {/* X-Axis Slot Label */}
                <text
                  x={xBase + barW}
                  y={chartHeight + 14}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fill="#64748B"
                >
                  {bar.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Aggregate Bottom Bar */}
      <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100">
        <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold text-emerald-800 uppercase block">Total Sales</span>
            <span className="text-sm font-black text-emerald-950 tabular-nums">
              {formatIndianFull(totalInflow)}
            </span>
          </div>
          <TrendingUp className="w-4 h-4 text-emerald-600"/>
        </div>

        <div className="p-3 rounded-2xl bg-rose-50/70 border border-rose-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold text-rose-800 uppercase block">Total Stock Buys</span>
            <span className="text-sm font-black text-rose-950 tabular-nums">
              {formatIndianFull(totalOutflow)}
            </span>
          </div>
          <TrendingDown className="w-4 h-4 text-rose-600"/>
        </div>
      </div>
    </div>
  );
};

