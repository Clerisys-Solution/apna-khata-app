import React, { useState, useEffect, useRef } from 'react';
import {
  TrendingDown,
  TrendingUp,
  IndianRupee,
  ChevronRight,
  Package,
  QrCode,
  UserPlus,
  ArrowUpRight,
  ArrowDownLeft,
  Users,
  Plus,
  FileText,
  Calendar,
  Wallet,
  Search,
  Database,
  ArrowRight,
  CheckCircle2,
  Clock,
  Sparkles,
  Sliders,
  Eye,
  EyeOff,
  AlertTriangle,
  BookOpen,
} from 'lucide-react';
import { BusinessProfile, CustomerWithBalance, DashboardSummary, DateFilter, Product, Transaction } from '../types';
import { LocalKhataStorage } from '../services/storage';
import { toPaise, fromPaise, addPaise, multiplyPaise } from '../utils/currencyMath';
import { QuickCashSaleModal } from './QuickCashSaleModal';
import { DailyCashSalesBreakdownModal } from './DailyCashSalesBreakdownModal';
import { ProfitEngineSettingsModal } from './ProfitEngineSettingsModal';
import { i18n } from '../services/i18n';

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
    const startValue =
      typeof prevValueRef.current === 'number' && !isNaN(prevValueRef.current) && isFinite(prevValueRef.current)
        ? prevValueRef.current
        : 0;
    const endValue = validEnd;
    prevValueRef.current = validEnd;

    const duration = 500;
    const startTime = performance.now();

    const animate = (currentTime: number) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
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

  return <span className={className}>{i18n.formatAmount(displayValue, symbol)}</span>;
};

export const Dashboard: React.FC<DashboardProps> = ({
  customers,
  totalDue,
  totalReceived,
  activeFilter,
  onFilterChange,
  onSelectCustomer,
  onAddCustomerClick,
  onNavigateToStock,
  onNavigateToReports,
  onOpenGlobalSearch,
  onOpenUpiQr,
  onRefreshData,
  profile,
}) => {
  const currencySymbol = profile.currencySymbol || '₹';

  const [isProfitModalOpen, setIsProfitModalOpen] = useState(false);
  const [showQuickCashModal, setShowQuickCashModal] = useState(false);
  const [showDailyCashModal, setShowDailyCashModal] = useState(false);
  const [productsList, setProductsList] = useState<Product[]>(() => LocalKhataStorage.getProducts());
  const [transactionsList, setTransactionsList] = useState<Transaction[]>(() => LocalKhataStorage.getTransactions());
  const [isCounterPrivacyOn, setIsCounterPrivacyOn] = useState(() => LocalKhataStorage.getCounterPrivacyMode());
  const [isLowStockDismissed, setIsLowStockDismissed] = useState(false);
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
  }, [customers, transactionsList]);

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

  // Low stock calculations
  const lowStockCount = productsList.filter(
    p => p.stock > 0 && p.stock <= (p.minStockAlert ?? p.minThreshold ?? 5)
  ).length;
  const outOfStockCount = productsList.filter(p => p.stock === 0).length;
  const totalStockAlerts = lowStockCount + outOfStockCount;

  useEffect(() => {
    setProductsList(LocalKhataStorage.getProducts());
    setTransactionsList(LocalKhataStorage.getTransactions());
  }, [customers]);

  const stats = LocalKhataStorage.getDashboardStats(activeFilter);
  const todayCashSales = stats.todayCounterCashSales || 0;
  const stockValuation = summary
    ? fromPaise(summary.totalStockValuePaise)
    : fromPaise(
        productsList.reduce(
          (accPaise, p) => addPaise(accPaise, multiplyPaise(toPaise(p.costPrice || p.sellingPrice), Number(p.stock) || 0)),
          0
        )
      );
  const totalVolume = fromPaise(
    addPaise(
      toPaise(todayCashSales),
      toPaise(totalDue),
      toPaise(totalReceived),
      toPaise(stockValuation)
    )
  );

  const handleCashSaleSuccess = () => {
    setProductsList(LocalKhataStorage.getProducts());
    setTransactionsList(LocalKhataStorage.getTransactions());
    onRefreshData?.();
  };

  const formatCurrency = (amount: number) => {
    return i18n.formatAmount(amount, currencySymbol);
  };

  const todayFormatted = new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  // Customer map for recent transactions table
  const customerMap = new Map<string, CustomerWithBalance>();
  customers.forEach(c => customerMap.set(c.id, c));

  const recentTransactions = transactionsList.slice(0, 7);

  // SVG Donut calculation
  const radius = 52;
  const circumference = 2 * Math.PI * radius; // ~326.72
  const segments = [
    { label: "Today's Galla", value: todayCashSales, color: '#10B981' },
    { label: 'Udhaar Due', value: totalDue, color: '#EA580C' },
    { label: 'Recovered Payments', value: totalReceived, color: '#F59E0B' },
    { label: 'Stock Valuation', value: stockValuation, color: '#64748B' },
  ];

  let accumulatedPercent = 0;
  const donutArcs = segments.map(seg => {
    const fraction = totalVolume > 0 ? seg.value / totalVolume : 0;
    const strokeDash = fraction * circumference;
    const strokeOffset = -accumulatedPercent * circumference;
    accumulatedPercent += fraction;
    return {
      ...seg,
      strokeDasharray: `${strokeDash} ${circumference - strokeDash}`,
      strokeDashoffset: strokeOffset,
      fraction,
    };
  });

  return (
    <div className="w-full space-y-6 pb-12 font-['Inter',sans-serif]">
      {/* ======================================================== */}
      {/* TOP HEADER BAR (Global Search + Actions + Store Profile) */}
      {/* ======================================================== */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-4 border-b border-slate-200">
        {/* Left: Global Search Input */}
        <div className="relative flex-1 max-w-md">
          <button
            type="button"
            onClick={onOpenGlobalSearch}
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-400 hover:border-orange-300 hover:text-slate-600 shadow-2xs transition-all text-xs cursor-pointer group text-left"
          >
            <div className="flex items-center gap-2.5">
              <Search className="w-4 h-4 text-slate-400 group-hover:text-orange-500 transition-colors" />
              <span>Search customers, transactions, or stock...</span>
            </div>
            <kbd className="hidden sm:inline-block px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-500 text-[10px] font-mono font-bold shadow-2xs">
              Ctrl+K
            </kbd>
          </button>
        </div>

        {/* Right: Actions + Store Profile Badge */}
        <div className="flex items-center gap-3 shrink-0 flex-wrap">
          {/* Counter Safe Privacy Toggle */}
          <button
            type="button"
            onClick={toggleCounterPrivacy}
            className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              isCounterPrivacyOn
                ? 'bg-amber-50 border-amber-300 text-amber-800 shadow-2xs'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
            title={
              isCounterPrivacyOn
                ? 'Counter Safe Mode (Profits Hidden) - Tap to reveal'
                : 'Counter Privacy: Hide Purchase Costs & Profit Margins from customer sight'
            }
          >
            {isCounterPrivacyOn ? (
              <>
                <EyeOff className="w-4 h-4 text-amber-600" />
                <span className="hidden sm:inline">Profits Hidden</span>
              </>
            ) : (
              <>
                <Eye className="w-4 h-4 text-slate-500" />
                <span className="hidden sm:inline">Hide Profits</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onAddCustomerClick}
            className="px-4 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-bold text-xs flex items-center gap-2 shadow-xs shadow-orange-500/20 transition-all active:scale-95 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>+ New Customer</span>
          </button>

          <div className="h-6 w-px bg-slate-200 mx-1 hidden sm:block" />

          {/* Store Profile Badge */}
          <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 shadow-2xs">
            <div className="w-7 h-7 rounded-lg bg-orange-100 text-[#EA580C] font-black text-xs flex items-center justify-center">
              {profile.businessName ? profile.businessName.charAt(0).toUpperCase() : 'A'}
            </div>
            <div className="text-left">
              <div className="text-xs font-bold text-slate-900 leading-tight truncate max-w-[140px]">
                {profile.businessName || 'Apna Khata'}
              </div>
              <div className="text-[10px] text-emerald-600 font-semibold flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" />
                Offline Ready
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ======================================================== */}
      {/* PROACTIVE LOW STOCK ALERT STRIP (Amber/Orange)           */}
      {/* ======================================================== */}
      {!isLowStockDismissed && totalStockAlerts > 0 && (
        <div className="p-4 rounded-2xl bg-amber-50/90 border border-amber-300 text-amber-950 flex items-center justify-between gap-3 shadow-xs animate-in fade-in duration-200">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-200/70 text-amber-900 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-amber-700" />
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-extrabold text-amber-950 truncate">
                ⚠️ Low Stock Alert: {totalStockAlerts} items are running low {outOfStockCount > 0 ? `(${outOfStockCount} Out of Stock)` : ''}
              </div>
              <div className="text-[11px] text-amber-800 truncate">
                Reorder products before shelves empty out. Send a quick reorder list on WhatsApp directly to distributors.
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onNavigateToStock}
              className="px-3.5 py-1.5 bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-bold rounded-xl shadow-xs active:scale-95 transition-all cursor-pointer"
            >
              View & Reorder
            </button>
            <button
              type="button"
              onClick={() => setIsLowStockDismissed(true)}
              className="p-1.5 text-amber-600 hover:text-amber-900 rounded-lg hover:bg-amber-100/60 transition-colors cursor-pointer"
              aria-label="Dismiss alert"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* ROW 1: WELCOME BANNER + STORE UPI / BACKUP CARD          */}
      {/* ======================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left (8 Columns): Clean Welcome Banner */}
        <div className="lg:col-span-8 bg-gradient-to-r from-orange-50/80 via-amber-50/40 to-white border border-orange-100/90 rounded-2xl p-6 shadow-xs flex flex-col justify-between relative overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-orange-100/80 text-orange-700 text-[11px] font-bold mb-2">
                <Calendar className="w-3.5 h-3.5 text-[#EA580C]" />
                <span>{todayFormatted}</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                Welcome back, {profile.ownerName || 'Proprietor'}!
              </h2>
              <p className="text-xs text-slate-600 font-medium mt-1">
                Store: <span className="font-bold text-slate-800">{profile.businessName || 'Laxmi Kirana & General Store'}</span>
              </p>
            </div>
            <div className="sm:text-right pt-2 sm:pt-0">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                Today's Galla (Cash)
              </span>
              <span className="text-2xl font-black text-emerald-700 tracking-tight">
                <AnimatedCounter value={todayCashSales} symbol={currencySymbol} />
              </span>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-orange-200/60 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
            <div className="flex items-center gap-4 flex-wrap">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span className="text-slate-500 font-medium">Counter Sales:</span>{' '}
                <strong className="text-slate-800">{i18n.formatCount(stats.todayCounterSalesCount || 0)}</strong>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-rose-500" />
                <span className="text-slate-500 font-medium">Active Udhaar:</span>{' '}
                <strong className="text-rose-600">{formatCurrency(totalDue)}</strong>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                <span className="text-slate-500 font-medium">Recovered Today:</span>{' '}
                <strong className="text-emerald-700">{formatCurrency(totalReceived)}</strong>
              </span>
            </div>

            <button
              type="button"
              onClick={() => setShowDailyCashModal(true)}
              className="text-xs font-bold text-[#EA580C] hover:text-[#C2410C] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>View Cash Breakdown</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Right (4 Columns): Quick Cash Sale Card (Instant Top Action) */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-orange-50 text-[#EA580C] flex items-center justify-center font-bold">
                  <Wallet className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                    Quick Cash Sale
                  </h3>
                  <p className="text-[11px] text-slate-500">Fast counter galla billing</p>
                </div>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                Galla Ready
              </span>
            </div>

            <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/80 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Today's Total</span>
                <span className="text-lg font-black text-slate-900">
                  <AnimatedCounter value={todayCashSales} symbol={currencySymbol} />
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowDailyCashModal(true)}
                className="text-xs font-bold text-[#EA580C] hover:underline cursor-pointer"
              >
                View Ledger &rarr;
              </button>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowQuickCashModal(true)}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition-all active:scale-95 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>+ Record Counter Sale</span>
            </button>
          </div>
        </div>
      </div>

      {/* Sleek, Compact Horizontal Store UPI & Backup Bar */}
      <div className="rounded-xl border border-slate-200 bg-white px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
        <div className="flex items-center gap-4 flex-wrap text-xs">
          <div className="flex items-center gap-2">
            <QrCode className="w-4 h-4 text-[#EA580C]" />
            <span className="text-slate-500 font-medium">Store UPI ID:</span>
            <span className="font-mono font-bold text-slate-800">{profile.upiId || 'rajesh@okicici'}</span>
          </div>
          <span className="hidden sm:inline text-slate-300">|</span>
          <div className="flex items-center gap-1.5 text-emerald-700 font-medium">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>Encrypted Local Database Synced</span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenUpiQr}
            className="py-1.5 px-3 rounded-lg bg-orange-50 hover:bg-orange-100 text-[#EA580C] border border-orange-200 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>Show QR Code</span>
          </button>
          <button
            type="button"
            onClick={onNavigateToReports}
            className="py-1.5 px-3 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <Database className="w-3.5 h-3.5 text-slate-500" />
            <span>Backup</span>
          </button>
        </div>
      </div>

      {/* ======================================================== */}
      {/* ROW 2: QUICK STORE ACTIONS (4 Columns)                   */}
      {/* ======================================================== */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Action 1: Give Udhaar */}
        <div
          onClick={onOpenGlobalSearch}
          className="bg-white rounded-xl p-4 border border-slate-200 hover:border-orange-200 hover:shadow-xs transition-all cursor-pointer flex items-center gap-3.5 group"
        >
          <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#EA580C] flex items-center justify-center group-hover:scale-105 transition-transform shrink-0">
            <ArrowUpRight className="w-5 h-5 text-rose-500" />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs font-bold text-slate-900 group-hover:text-[#EA580C] transition-colors truncate">
              Give Udhaar (Credit)
            </h4>
            <p className="text-[11px] text-slate-500 truncate">Record customer credit entry</p>
          </div>
        </div>

        {/* Action 2: Receive Payment */}
        <div
          onClick={onOpenGlobalSearch}
          className="bg-white rounded-xl p-4 border border-slate-200 hover:border-emerald-200 hover:shadow-xs transition-all cursor-pointer flex items-center gap-3.5 group"
        >
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center group-hover:scale-105 transition-transform shrink-0">
            <ArrowDownLeft className="w-5 h-5 text-emerald-600" />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs font-bold text-slate-900 group-hover:text-emerald-700 transition-colors truncate">
              Receive Payment
            </h4>
            <p className="text-[11px] text-slate-500 truncate">Record cash or UPI payment</p>
          </div>
        </div>

        {/* Action 3: Quick Cash Sale */}
        <div
          onClick={() => setShowQuickCashModal(true)}
          className="bg-white rounded-xl p-4 border border-slate-200 hover:border-slate-300 hover:shadow-xs transition-all cursor-pointer flex items-center gap-3.5 group"
        >
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center group-hover:scale-105 transition-transform shrink-0">
            <Wallet className="w-5 h-5 text-slate-700" />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs font-bold text-slate-900 group-hover:text-slate-800 transition-colors truncate">
              Quick Cash Sale
            </h4>
            <p className="text-[11px] text-slate-500 truncate">Galla counter billing</p>
          </div>
        </div>

        {/* Action 4: Stock & Inventory */}
        <div
          onClick={onNavigateToStock}
          className="bg-white rounded-xl p-4 border border-slate-200 hover:border-amber-200 hover:shadow-xs transition-all cursor-pointer flex items-center gap-3.5 group"
        >
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center group-hover:scale-105 transition-transform shrink-0">
            <Package className="w-5 h-5 text-amber-600" />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs font-bold text-slate-900 group-hover:text-amber-700 transition-colors truncate">
              Stock & Inventory
            </h4>
            <p className="text-[11px] text-slate-500 truncate">{productsList.length} items cataloged</p>
          </div>
        </div>
      </div>

      {/* ======================================================== */}
      {/* ROW 3: RECENT LEDGER ACTIVITY + KHATA & CASH STATISTICS  */}
      {/* ======================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left (7 Columns): Recent Ledger Activity Table */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#EA580C]" />
              <h3 className="font-extrabold text-sm text-slate-900">Recent Ledger Activity</h3>
              <span className="text-xs text-slate-400 font-medium">({transactionsList.length} entries)</span>
            </div>
            <button
              type="button"
              onClick={onNavigateToReports}
              className="text-xs font-bold text-[#EA580C] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>View Full Report</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentTransactions.length === 0 ? (
            <div className="p-12 text-center text-slate-400 space-y-3">
              <Users className="w-10 h-10 mx-auto text-slate-300" />
              <p className="font-bold text-sm text-slate-700">No transactions recorded yet</p>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                {customers.length === 0
                  ? 'Add your first customer or record a quick counter cash sale to start building your ledger.'
                  : 'Record customer credit or cash sales to track daily store cashflow.'}
              </p>
              {customers.length === 0 ? (
                <button
                  type="button"
                  onClick={onAddCustomerClick}
                  className="mt-2 px-4 py-2 bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-bold rounded-xl shadow-xs transition-all active:scale-95 cursor-pointer inline-flex items-center gap-1.5"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>+ Add First Customer</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowQuickCashModal(true)}
                  className="mt-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow-xs transition-all active:scale-95 cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>+ Quick Cash Sale</span>
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4">Customer / Cash Sale</th>
                    <th className="py-2.5 px-4">Mode</th>
                    <th className="py-2.5 px-4">Type</th>
                    <th className="py-2.5 px-4 text-right">Amount</th>
                    <th className="py-2.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentTransactions.map(tx => {
                    const cust = customerMap.get(tx.customerId);
                    const isWalkin = tx.is_counter_sale || tx.isCounterSale || tx.customerId === 'SYS_WALKIN_CASH';
                    const custName = isWalkin ? 'Counter Cash Sale' : cust?.name || 'Customer';
                    const dateStr = new Date(tx.date).toLocaleDateString('en-IN', {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    });
                    const isCredit = tx.type === 'UDHAAR';

                    return (
                      <tr
                        key={tx.id}
                        onClick={() => {
                          if (cust && !isWalkin) onSelectCustomer(cust);
                        }}
                        className={`hover:bg-slate-50/80 transition-colors ${
                          cust && !isWalkin ? 'cursor-pointer' : ''
                        }`}
                      >
                        <td className="py-3 px-4 text-slate-500 whitespace-nowrap">{dateStr}</td>
                        <td className="py-3 px-4 font-bold text-slate-900">
                          <div className="flex items-center gap-2">
                            <span>{custName}</span>
                            {isWalkin && (
                              <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-700 font-bold border border-emerald-200">
                                Cash
                              </span>
                            )}
                          </div>
                          {tx.note && (
                            <div className="text-[11px] text-slate-400 font-normal truncate max-w-xs">{tx.note}</div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-600 font-medium">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                            {tx.paymentMode || 'CASH'}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black ${
                              isCredit
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            }`}
                          >
                            {isCredit ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownLeft className="w-3 h-3" />}
                            {isCredit ? 'You Gave' : 'You Got'}
                          </span>
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-black text-xs whitespace-nowrap ${
                            isCredit ? 'text-rose-600' : 'text-emerald-700'
                          }`}
                        >
                          {formatCurrency(tx.amount)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap" onClick={e => e.stopPropagation()}>
                          {cust && !isWalkin ? (
                            <button
                              type="button"
                              onClick={() => onSelectCustomer(cust)}
                              className="px-2 py-0.5 rounded-lg border border-slate-200 bg-white hover:bg-orange-50 hover:border-orange-300 text-slate-700 hover:text-[#EA580C] font-bold text-[10px] inline-flex items-center gap-1 active:scale-95 transition-all cursor-pointer shadow-2xs"
                              title="Open Customer Passbook"
                            >
                              <BookOpen className="w-2.5 h-2.5 text-[#EA580C]" />
                              <span>Passbook</span>
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-400 font-medium">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right (5 Columns): Khata & Cash Statistics (Donut Chart + Legend + Tabs) */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-5">
          {/* Header & Filter Tabs */}
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 gap-2 flex-wrap">
            <h3 className="font-extrabold text-sm text-slate-900">Khata & Cash Statistics</h3>

            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
              {(
                [
                  { id: 'TODAY', label: 'Today' },
                  { id: 'THIS_MONTH', label: 'Month' },
                  { id: 'ALL_TIME', label: 'All Time' },
                ] as const
              ).map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onFilterChange(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    activeFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* SVG Donut Chart Card */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-6 py-2">
            <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
              <svg className="w-full h-full -rotate-90 transform" viewBox="0 0 120 120">
                {/* Background Track Circle */}
                <circle
                  cx="60"
                  cy="60"
                  r={radius}
                  fill="transparent"
                  stroke="#F1F5F9"
                  strokeWidth="12"
                />
                {totalVolume > 0 &&
                  donutArcs.map((arc, i) =>
                    arc.value > 0 ? (
                      <circle
                        key={i}
                        cx="60"
                        cy="60"
                        r={radius}
                        fill="transparent"
                        stroke={arc.color}
                        strokeWidth="12"
                        strokeDasharray={arc.strokeDasharray}
                        strokeDashoffset={arc.strokeDashoffset}
                        strokeLinecap="round"
                        className="transition-all duration-500 ease-out"
                      />
                    ) : null
                  )}
              </svg>

              {/* Donut Center Volume */}
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Total Volume
                </span>
                <span className="text-sm sm:text-base font-black text-slate-900 tracking-tight leading-tight">
                  {formatCurrency(totalVolume)}
                </span>
              </div>
            </div>

            {/* Breakdown Legend */}
            <div className="flex-1 w-full space-y-2.5">
              {segments.map((seg, idx) => (
                <div key={idx} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
                    <span className="text-slate-600 font-medium truncate">{seg.label}</span>
                  </div>
                  <span className="font-bold text-slate-900 shrink-0">{formatCurrency(seg.value)}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Bottom Margin / Cash Realization Toggle */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <div className="flex items-center gap-1.5 text-slate-500">
              <IndianRupee className="w-3.5 h-3.5 text-[#EA580C]" />
              <span>Est. Net Margin ({isCounterPrivacyOn ? '••%' : `${profile.customMarginPercent || 20}%`}):</span>
              <strong className="text-slate-900">
                {isCounterPrivacyOn
                  ? '••••'
                  : formatCurrency(Math.round((todayCashSales + totalReceived) * ((profile.customMarginPercent || 20) / 100)))}
              </strong>
            </div>
            <button
              type="button"
              onClick={() => setIsProfitModalOpen(true)}
              className="p-1 rounded text-slate-400 hover:text-[#EA580C] transition-colors cursor-pointer"
              title="Configure Profit Margins"
            >
              <Sliders className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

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

      {/* Profit Margin Settings Modal */}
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
