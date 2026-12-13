import React, { useState, useEffect, useRef } from 'react';
import {
  TrendingDown,
  TrendingUp,
  IndianRupee,
  ChevronRight,
  Package,
  FileSpreadsheet,
  Building2,
  QrCode,
  UserPlus,
  ArrowUpRight,
  ArrowDownLeft,
  MessageCircle,
  AlertTriangle,
  Clock,
  Sparkles,
  Users,
  Coins,
  Plus,
  Info,
  Download,
  FileText,
  Sliders,
  Table,
  Calendar,
  Eye,
  EyeOff,
} from 'lucide-react';
import { BusinessProfile, CustomerWithBalance, DashboardSummary, DateFilter, Product } from '../types';
import { LocalKhataStorage } from '../services/storage';
import { fromPaise } from '../utils/currencyMath';
import { QuickCashSaleModal } from './QuickCashSaleModal';
import { DailyCashSalesBreakdownModal } from './DailyCashSalesBreakdownModal';
import { DailyCounterCashCard } from './DailyCounterCashCard';
import { ProfitEngineSettingsModal } from './ProfitEngineSettingsModal';
import { generateDuesSummaryPdf, generateCollectionsSummaryPdf } from '../services/pdfReport';
import { exportDuesToCsv, exportCollectionsToCsv } from '../services/csvReport';
import { i18n, i18nService, NumberFormatter } from '../services/i18n';

interface DashboardProps {
  customers: CustomerWithBalance[];
  totalDue: number;
  totalReceived: number;
  activeFilter: DateFilter;
  onFilterChange: (filter: DateFilter) => void;
  onSelectCustomer: (customer: CustomerWithBalance) => void;
  onAddCustomerClick: () => void;
  onQuickTransactionClick: (customer: CustomerWithBalance, type: 'UDHAAR' | 'JAMA') => void;
  onNavigateToStock: () => void;
  onNavigateToReports: () => void;
  onNavigateToBusinessSettings: () => void;
  onOpenGlobalSearch: () => void;
  onOpenUpiQr: () => void;
  onNavigateToCustomers?: () => void;
  onRefreshData?: () => void;
  profile: BusinessProfile;
}

// Animated Stat Counter
const AnimatedCounter: React.FC<{
  value: number;
  symbol: string;
  className?: string;
}> = ({ value, symbol, className }) => {
  const [displayValue, setDisplayValue] = useState(0);
  const prevValueRef = useRef(0);

  useEffect(() => {
    const validEnd = typeof value === 'number' && !isNaN(value) && isFinite(value) ? value : 0;
    const startValue = typeof prevValueRef.current === 'number' && !isNaN(prevValueRef.current) && isFinite(prevValueRef.current) ? prevValueRef.current : 0;
    const endValue = validEnd;
    prevValueRef.current = validEnd;

    const duration = 750;
    const startTime = performance.now();

    const animate = (currentTime: number) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // Ease out cubic
      const easeProgress = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(startValue + (endValue - startValue) * easeProgress);
      setDisplayValue(isNaN(current) ? 0 : current);

      if (progress < 1) {
        requestAnimationFrame(animate);
      } else {
        setDisplayValue(endValue);
      }
    };

    const animId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animId);
  }, [value]);

  return (
    <span className={className}>
      {i18n.formatAmount(displayValue, symbol)}
    </span>
  );
};

export const Dashboard: React.FC<DashboardProps> = ({
  customers,
  totalDue,
  totalReceived,
  activeFilter,
  onFilterChange,
  onSelectCustomer,
  onAddCustomerClick,
  onQuickTransactionClick,
  onNavigateToStock,
  onNavigateToReports,
  onNavigateToBusinessSettings,
  onOpenGlobalSearch,
  onOpenUpiQr,
  onNavigateToCustomers,
  onRefreshData,
  profile,
}) => {
  const currencySymbol = profile.currencySymbol || '₹';

  const [isProfitModalOpen, setIsProfitModalOpen] = useState(false);
  const [dueExportOpen, setDueExportOpen] = useState(false);
  const [receivedExportOpen, setReceivedExportOpen] = useState(false);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);

  useEffect(() => {
    let active = true;
    LocalKhataStorage.getDashboardSummary()
      .then(res => {
        if (active) setSummary(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [customers]);

  const profitMode = profile.profitMode || 'CUSTOM_MARGIN';
  const isCashMode = profitMode === 'CASH_REALIZATION' || profitMode === 'REALIZED_CASH';

  const handleToggleProfitMode = () => {
    const newMode = isCashMode ? 'CUSTOM_MARGIN' : 'CASH_REALIZATION';
    const updatedProfile: BusinessProfile = {
      ...profile,
      profitMode: newMode,
    };
    LocalKhataStorage.saveBusinessProfile(updatedProfile);
    onRefreshData?.();
  };

  const handleProfitInfoClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsProfitModalOpen(true);
  };

  // Compute Net Estimated Earnings (Gross margin) for current filter
  const stats = LocalKhataStorage.getDashboardStats(activeFilter);
  const netEarnings = stats.netEstimatedEarnings ?? Math.round(totalReceived * ((profile.customMarginPercent || 20) / 100));
  const dueCustomers = customers.filter(c => c.netBalance > 0);
  const overdueCustomers = customers.filter(c => c.isOverdue);
  const _summaryReceivable = summary ? fromPaise(summary.totalReceivablePaise) : totalDue;
  void _summaryReceivable;

  const handleExportDues = async (format: 'pdf' | 'csv') => {
    try {
      if (format === 'pdf') {
        await generateDuesSummaryPdf(customers, profile);
      } else {
        exportDuesToCsv(customers);
      }
    } catch (err) {
      console.error('Error exporting dues:', err);
    }
  };

  const handleExportReceived = async (format: 'pdf' | 'csv') => {
    try {
      const transactions = LocalKhataStorage.getTransactions();
      const customersMap: Record<string, string> = {};
      customers.forEach(c => {
        customersMap[c.id] = c.name;
      });

      const now = new Date();
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      let filterStartTime = 0;
      if (activeFilter === 'TODAY') {
        filterStartTime = startOfToday;
      } else if (activeFilter === 'THIS_WEEK') {
        const day = now.getDay();
        const diff = now.getDate() - day + (day === 0 ? -6 : 1);
        const monday = new Date(now.setDate(diff));
        monday.setHours(0, 0, 0, 0);
        filterStartTime = monday.getTime();
      } else if (activeFilter === 'THIS_MONTH') {
        filterStartTime = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
      }

      const periodTxs = transactions.filter(t => {
        const tTime = new Date(t.date).getTime();
        return tTime >= filterStartTime;
      });

      const filterLabel =
        activeFilter === 'TODAY'
          ? 'Today'
          : activeFilter === 'THIS_WEEK'
            ? 'This Week'
            : activeFilter === 'THIS_MONTH'
              ? 'This Month'
              : 'All Time';

      if (format === 'pdf') {
        await generateCollectionsSummaryPdf(periodTxs, customersMap, filterLabel, profile, totalReceived);
      } else {
        exportCollectionsToCsv(periodTxs, customersMap, filterLabel);
      }
    } catch (err) {
      console.error('Error exporting collections:', err);
    }
  };

  const formatCurrency = (amount: number) => {
    return i18n.formatAmount(amount, currencySymbol);
  };

  const handleDirectWhatsApp = (c: CustomerWithBalance, e: React.MouseEvent) => {
    e.stopPropagation();
    const phone = c.phone.replace(/[^0-9]/g, '');
    const cleanPhone = phone.length === 10 ? `91${phone}` : phone;
    const amountStr = formatCurrency(c.netBalance);
    const dueDateStr = c.earliestDueDate
      ? new Date(c.earliestDueDate).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
      : 'the earliest';
    const msg = `Hello ${c.name}, your pending balance at ${profile.businessName} is ${amountStr}, due by ${dueDateStr}. Please clear it at your earliest convenience.`;
    const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank');
  };

  const [showQuickCashModal, setShowQuickCashModal] = useState(false);
  const [showDailyCashModal, setShowDailyCashModal] = useState(false);
  const [productsList, setProductsList] = useState<Product[]>(() => LocalKhataStorage.getProducts());
  const [isCounterPrivacyOn, setIsCounterPrivacyOn] = useState(() => LocalKhataStorage.getCounterPrivacyMode());
  const [isLowStockDismissed, setIsLowStockDismissed] = useState(false);

  useEffect(() => {
    const handlePrivacyChange = () => {
      setIsCounterPrivacyOn(LocalKhataStorage.getCounterPrivacyMode());
    };
    window.addEventListener('khata-privacy-mode-changed', handlePrivacyChange);
    return () => window.removeEventListener('khata-privacy-mode-changed', handlePrivacyChange);
  }, []);

  const toggleCounterPrivacy = () => {
    const nextVal = !isCounterPrivacyOn;
    setIsCounterPrivacyOn(nextVal);
    LocalKhataStorage.setCounterPrivacyMode(nextVal);
  };

  const lowStockCount = productsList.filter(
    p => p.stock > 0 && p.stock <= (p.minStockAlert ?? p.minThreshold ?? 5)
  ).length;
  const outOfStockCount = productsList.filter(p => p.stock === 0).length;
  const totalStockAlerts = lowStockCount + outOfStockCount;

  const handleCashSaleSuccess = () => {
    setProductsList(LocalKhataStorage.getProducts());
  };

  const todayFormatted = new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  return (
    <div className="space-y-4 pb-24">
      {/* Top Store Header / Live Date Badge */}
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <div className="text-[11px] font-bold text-slate-500">
            Prop: {profile.ownerName || 'Rajesh Sahoo'}
          </div>
          {/* Counter Privacy Toggle Button */}
          <button
            type="button"
            onClick={toggleCounterPrivacy}
            className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold flex items-center gap-1 transition-all ${
              isCounterPrivacyOn
                ? 'bg-amber-50 border-amber-300 text-amber-800'
                : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
            }`}
            title={isCounterPrivacyOn ? 'Counter Safe Mode (Profits Hidden)' : 'Hide Profit Margins'}
          >
            {isCounterPrivacyOn ? (
              <>
                <EyeOff className="w-3 h-3 text-amber-600" />
                <span>Profits Hidden</span>
              </>
            ) : (
              <>
                <Eye className="w-3 h-3 text-slate-500" />
                <span>Hide Profits</span>
              </>
            )}
          </button>
        </div>
        <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200/80 text-[10px] font-bold text-slate-600">
          <Calendar className="w-3 h-3 text-[#EA580C]" />
          <span>{todayFormatted}</span>
        </div>
      </div>

      {/* Proactive Low Stock Alert Strip */}
      {!isLowStockDismissed && totalStockAlerts > 0 && (
        <div className="p-3 rounded-xl bg-amber-50/90 border border-amber-300 text-amber-950 flex items-center justify-between gap-2 shadow-xs">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-bold truncate">
                ⚠️ Low Stock Alert: {totalStockAlerts} items running low {outOfStockCount > 0 ? `(${outOfStockCount} Out of Stock)` : ''}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onNavigateToStock}
              className="px-2.5 py-1 bg-[#EA580C] hover:bg-[#C2410C] text-white text-[11px] font-bold rounded-lg"
            >
              View
            </button>
            <button
              type="button"
              onClick={() => setIsLowStockDismissed(true)}
              className="p-1 text-amber-600 hover:text-amber-900"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Financial Summary */}
      <section aria-label="Financial Summary" className="space-y-3">
        {/* Today's Galla (Cash Counter) */}
        <DailyCounterCashCard
          totalAmount={stats.todayCounterCashSales || 0}
          count={stats.todayCounterSalesCount || 0}
          currencySymbol={currencySymbol}
          onQuickSalePressed={() => setShowQuickCashModal(true)}
          onTapDetails={() => setShowDailyCashModal(true)}
        />

        {/* Tier 1: Split Row (Total to Collect & Today Received) */}
        <div className="grid grid-cols-2 gap-3">
          {/* Left Card: Total To Collect */}
          <div className="bg-[#FEF2F2] rounded-xl p-4 border border-[#FCA5A5] shadow-[0_4px_12px_rgba(239,68,68,0.06)] flex flex-col justify-between relative">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wider text-[#991B1B]">
                  {i18n.t('total_to_collect')}
                </span>
                <div className="flex items-center gap-1.5">
                  {/* Quick Export Menu */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDueExportOpen(!dueExportOpen);
                        setReceivedExportOpen(false);
                      }}
                      className="w-7 h-7 rounded-full bg-white/90 border border-red-200 text-red-600 flex items-center justify-center hover:bg-white active:scale-95 transition-all shadow-xs"
                      title="Export Dues"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>

                    {dueExportOpen && (
                      <>
                        {/* Click-away overlay */}
                        <div
                          className="fixed inset-0 z-40"
                          onClick={() => setDueExportOpen(false)}
                        />

                        {/* Dropdown Menu anchored right */}
                        <div className="absolute right-0 top-full mt-1.5 z-50 w-44 bg-white rounded-2xl shadow-xl border border-slate-100 p-1.5 ring-1 ring-black/5 animate-scale-in">
                          <div className="px-2 py-1 border-b border-slate-100 mb-1">
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">
                              Export Dues
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setDueExportOpen(false);
                              handleExportDues('pdf');
                            }}
                            className="w-full text-left px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-red-50 hover:text-red-700 rounded-xl flex items-center gap-2 transition-colors"
                          >
                            <FileText className="w-3.5 h-3.5 text-red-500" />
                            <span>Export Dues (PDF)</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDueExportOpen(false);
                              handleExportDues('csv');
                            }}
                            className="w-full text-left px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 rounded-xl flex items-center gap-2 transition-colors"
                          >
                            <Table className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Export Dues (CSV)</span>
                          </button>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="w-6 h-6 rounded-full bg-rose-200/60 flex items-center justify-center text-[#EF4444]">
                    <TrendingDown className="w-3.5 h-3.5" />
                  </div>
                </div>
              </div>

              <div className="text-xl sm:text-2xl font-black text-[#991B1B] mt-2 tracking-tight">
                <AnimatedCounter value={totalDue} symbol={currencySymbol} />
              </div>
            </div>

            <div className="mt-3">
              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-white text-[#991B1B] border border-red-200 shadow-2xs">
                {i18n.formatCount(stats.customersWithDueCount || dueCustomers.length)} {i18n.t('accounts_pending')}
              </span>
            </div>
          </div>

          {/* Right Card: Today Received */}
          <div className="bg-[#ECFDF5] rounded-xl p-4 border border-[#6EE7B7] shadow-[0_4px_12px_rgba(16,185,129,0.06)] flex flex-col justify-between relative">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wider text-[#065F46]">
                  {i18n.t('today_received')}
                </span>
                <div className="flex items-center gap-1.5">
                  {/* Quick Export Menu */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setReceivedExportOpen(!receivedExportOpen);
                        setDueExportOpen(false);
                      }}
                      className="w-7 h-7 rounded-full bg-white/90 border border-emerald-200 text-emerald-600 flex items-center justify-center hover:bg-white active:scale-95 transition-all shadow-xs"
                      title="Export Collections"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>

                    {receivedExportOpen && (
                      <>
                        {/* Click-away overlay */}
                        <div
                          className="fixed inset-0 z-40"
                          onClick={() => setReceivedExportOpen(false)}
                        />

                        {/* Dropdown Menu anchored right */}
                        <div className="absolute right-0 top-full mt-1.5 z-50 w-44 bg-white rounded-2xl shadow-xl border border-slate-100 p-1.5 ring-1 ring-black/5 animate-scale-in">
                          <div className="px-2 py-1 border-b border-slate-100 mb-1">
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">
                              Export Collections
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setReceivedExportOpen(false);
                              handleExportReceived('pdf');
                            }}
                            className="w-full text-left px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 rounded-xl flex items-center gap-2 transition-colors"
                          >
                            <FileText className="w-3.5 h-3.5 text-emerald-500" />
                            <span>Export Today (PDF)</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setReceivedExportOpen(false);
                              handleExportReceived('csv');
                            }}
                            className="w-full text-left px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-blue-50 hover:text-blue-700 rounded-xl flex items-center gap-2 transition-colors"
                          >
                            <Table className="w-3.5 h-3.5 text-blue-600" />
                            <span>Export Today (CSV)</span>
                          </button>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="w-6 h-6 rounded-full bg-emerald-200/60 flex items-center justify-center text-[#10B981]">
                    <TrendingUp className="w-3.5 h-3.5" />
                  </div>
                </div>
              </div>

              <div className="text-xl sm:text-2xl font-black text-[#065F46] mt-2 tracking-tight">
                <AnimatedCounter value={totalReceived} symbol={currencySymbol} />
              </div>
            </div>

            <div className="mt-3">
              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-white text-[#065F46] border border-emerald-200 shadow-2xs">
                {i18n.t('cash_upi_cleared')}
              </span>
            </div>
          </div>
        </div>

        {/* Tier 2: Full-Width Card (Estimated Profit with Period Filter Chips & Discrete Toggle Switch) */}
        <div className="bg-white rounded-xl p-4 sm:p-5 border border-[#E2E8F0] shadow-[0_4px_12px_rgba(0,0,0,0.04)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#64748B] uppercase tracking-wider">
                <IndianRupee className="w-4 h-4 text-emerald-600" />
                <span>
                  {isCashMode
                    ? (activeFilter === 'TODAY' ? `${i18n.t('cash_in_hand')} (${i18n.t('filter_today')})` : `${i18n.t('cash_in_hand')} (${activeFilter.replace('_', ' ')})`)
                    : profitMode === 'ITEMIZED_COGS'
                      ? 'ITEMIZED NET SPREAD (COGS)'
                      : `${i18n.t('est_net_profit')} (${profile.customMarginPercent || 20}%)`}
                </span>
                <button
                  type="button"
                  onClick={handleProfitInfoClick}
                  className="p-1 rounded-lg text-slate-400 hover:text-[#EA580C] hover:bg-orange-50 transition-colors"
                  title="Configure Profit Margin Settings"
                >
                  <Sliders className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-[#0F172A] mt-1 tracking-tight">
                {isCounterPrivacyOn ? (
                  <span>••••</span>
                ) : (
                  <AnimatedCounter
                    value={
                      isCashMode
                        ? (stats.realizedCashInHand ?? stats.totalReceivedToday)
                        : (stats.netEstimatedEarnings ?? netEarnings)
                    }
                    symbol={currencySymbol}
                  />
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {/* Discrete Mode Toggle Switch: ON = Formula Margin, OFF = Realized Cash Flow */}
              <div className="flex items-center gap-1.5 bg-[#F8FAFC] px-2.5 py-1 rounded-2xl border border-[#E2E8F0]">
                <span className={`text-[11px] font-extrabold ${isCashMode ? 'text-slate-900 font-black' : 'text-slate-400'}`}>
                  Cash
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={!isCashMode}
                  onClick={handleToggleProfitMode}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${!isCashMode ? 'bg-[#16A34A]' : 'bg-slate-300'
                    }`}
                  title={`Toggle Net Profit Mode: Currently ${!isCashMode ? 'ON (Margin Mode)' : 'OFF (Realized Cash Flow)'}`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${!isCashMode ? 'translate-x-4' : 'translate-x-0'
                      }`}
                  />
                </button>
                <span className={`text-[11px] font-extrabold ${!isCashMode ? 'text-emerald-700 font-black' : 'text-slate-400'}`}>
                  Margin
                </span>
              </div>

              {/* Period Filter Chips */}
              <div className="flex items-center gap-1 bg-[#F8FAFC] p-1 rounded-2xl border border-[#E2E8F0] overflow-x-auto">
                {(
                  [
                    { id: 'TODAY', label: i18n.t('filter_today') },
                    { id: 'THIS_WEEK', label: i18n.t('filter_week') },
                    { id: 'THIS_MONTH', label: i18n.t('filter_month') },
                    { id: 'ALL_TIME', label: i18n.t('filter_all_time') },
                  ] as const
                ).map(tab => (
                  <button
                    key={tab.id}
                    onClick={() => onFilterChange(tab.id)}
                    className={`px-3 py-1 rounded-xl text-xs font-bold whitespace-nowrap active:scale-95 transition-all ${activeFilter === tab.id
                        ? 'bg-[#EA580C] text-white shadow-xs'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                      }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-[#64748B]">
            <span>
              {isCashMode
                ? 'Realized gross cash flow collected from cleared customer payments & counter cash'
                : profitMode === 'ITEMIZED_COGS'
                  ? 'Calculated from actual product cost vs selling price spread'
                  : `Benchmark ${profile.customMarginPercent || 20}% retail gross markup on sales volume`}
            </span>
            <button
              type="button"
              onClick={() => setIsProfitModalOpen(true)}
              className="shrink-0 px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-800 text-[11px] font-black hover:bg-emerald-100 transition-colors"
            >
              {isCashMode
                ? 'In-Hand'
                : profitMode === 'ITEMIZED_COGS'
                  ? 'True COGS'
                  : `${profile.customMarginPercent || 20}% Margin`}
            </button>
          </div>
        </div>
      </section>

      {/* QUICK ACTIONS ROW */}
      <section aria-label="Quick Actions" className="grid grid-cols-2 gap-2.5">
        <button
          onClick={onNavigateToStock}
          className="flex items-center justify-between p-3.5 rounded-2xl bg-white border border-[#E2E8F0] hover:border-[#EA580C] shadow-xs hover:shadow-md active:scale-[0.98] transition-all group"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-orange-50 text-[#EA580C] flex items-center justify-center font-black">
              <Package className="w-4 h-4" />
            </div>
            <div className="text-left">
              <div className="text-xs font-black text-[#0F172A]">{i18n.t('stock_tracker')}</div>
              <div className="text-[10px] text-[#64748B]">{i18n.t('stock_stepper')}</div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#EA580C] transition-colors" />
        </button>

        <button
          onClick={onNavigateToReports}
          className="flex items-center justify-between p-3.5 rounded-2xl bg-white border border-[#E2E8F0] hover:border-emerald-500 shadow-xs hover:shadow-md active:scale-[0.98] transition-all group"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-black">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div className="text-left">
              <div className="text-xs font-black text-[#0F172A]">{i18n.t('audit_reports')}</div>
              <div className="text-[10px] text-[#64748B]">{i18n.t('monthly_annual')}</div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 transition-colors" />
        </button>
      </section>

      {/* RECENT OUTSTANDING DUES WITH STAGGERED ANIMATION */}
      <section aria-label="Pending Dues" className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <h3 className="font-extrabold text-sm text-[#0F172A]">
              {i18n.t('top_pending_dues')}
            </h3>
            {overdueCustomers.length > 0 && (
              <span className="text-[10px] font-black bg-rose-100 text-rose-800 px-2 py-0.5 rounded-full border border-rose-300">
                {i18n.formatCount(overdueCustomers.length)} {i18n.t('due')}
              </span>
            )}
          </div>

          {onNavigateToCustomers && (
            <button
              onClick={onNavigateToCustomers}
              className="text-xs font-bold text-[#EA580C] hover:underline flex items-center gap-1"
            >
              <span>{i18n.t('view_all')} ({i18n.formatCount(customers.length)})</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {dueCustomers.length === 0 ? (
          <div className="bg-white rounded-xl p-6 text-center border border-[#E2E8F0] shadow-xs space-y-2">
            <Users className="w-10 h-10 text-slate-300 mx-auto mb-1" />
            <h4 className="font-bold text-sm text-[#0F172A]">
              {customers.length === 0 ? "No customers yet" : i18n.t('all_clear_dues', 'All Clear! No Outstanding Dues')}
            </h4>
            <p className="text-xs text-[#64748B] max-w-xs mx-auto">
              {customers.length === 0 
                ? "Add your first customer to start tracking udhaar and recording payments."
                : "All customer bills are settled. Use the button below to add a new ledger account."}
            </p>
            <button
              onClick={onAddCustomerClick}
              className="mt-3 px-4 py-2 bg-[#EA580C] text-white text-xs font-bold rounded-xl shadow-xs active:scale-95 transition-all"
            >
              {customers.length === 0 ? "+ Add First Customer" : i18n.t('add_customer')}
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            {dueCustomers.slice(0, 5).map((c, index) => {
              const initials = c.name
                .trim()
                .split(' ')
                .map(p => p[0])
                .slice(0, 2)
                .join('')
                .toUpperCase() || '?';

              return (
                <div
                  key={c.id}
                  style={{
                    animationDelay: `${Math.min(index * 40, 300)}ms`,
                  }}
                  onClick={() => onSelectCustomer(c)}
                  className="bg-white rounded-2xl p-3.5 border border-[#E2E8F0] shadow-[0_4px_12px_rgba(0,0,0,0.02)] hover:border-slate-300 transition-all cursor-pointer animate-slide-fade-up"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-rose-50 text-rose-700 font-black text-xs flex items-center justify-center shrink-0 border border-rose-200">
                        {initials}
                      </div>

                      <div className="min-w-0">
                        <div className="font-extrabold text-sm text-[#0F172A] truncate">
                          {c.name}
                        </div>
                        <div className="text-[11px] text-[#64748B] flex items-center gap-1 mt-0.5">
                          <span>{c.phone}</span>
                          {c.isOverdue && (
                            <span className="text-rose-600 font-bold flex items-center gap-0.5">
                              • {i18n.t('due')} {i18n.formatCount(c.overdueDays || 0)}d
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-sm font-black text-[#EF4444]">
                        {formatCurrency(c.netBalance)}
                      </div>
                      <div className="mt-0.5">
                        <button
                          onClick={e => handleDirectWhatsApp(c, e)}
                          title="Send WhatsApp payment reminder"
                          className="px-2 py-0.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[10px] font-extrabold border border-emerald-200 flex items-center gap-1 active:scale-95 transition-all"
                        >
                          <MessageCircle className="w-3 h-3 fill-emerald-600" />
                          <span>{i18n.t('remind')}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Quick Cash Sale / Galla Modal */}
      {showQuickCashModal && (
        <QuickCashSaleModal
          products={productsList}
          profile={profile}
          onSuccess={handleCashSaleSuccess}
          onClose={() => setShowQuickCashModal(false)}
        />
      )}

      {/* Daily Cash Sales Breakdown Modal */}
      {showDailyCashModal && (
        <DailyCashSalesBreakdownModal
          profile={profile}
          onClose={() => setShowDailyCashModal(false)}
          onOpenNewSale={() => setShowQuickCashModal(true)}
          onRefresh={onRefreshData}
        />
      )}

      {/* Profit Engine Settings Modal */}
      <ProfitEngineSettingsModal
        isOpen={isProfitModalOpen}
        onClose={() => setIsProfitModalOpen(false)}
        onSaved={() => {
          onRefreshData?.();
        }}
      />
    </div>
  );
};
