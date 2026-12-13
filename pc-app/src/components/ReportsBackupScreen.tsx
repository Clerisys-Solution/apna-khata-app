import React, { useRef, useState, useMemo } from 'react';
import {
  ArrowLeft,
  Download,
  Upload,
  FileSpreadsheet,
  Trash2,
  Database,
  CheckCircle2,
  AlertTriangle,
  Share2,
  Printer,
  Calendar,
  FileText,
  Clock,
  Layers,
  HelpCircle,
  Receipt,
  TrendingUp,
  BarChart3,
  PieChart,
  Activity,
  ShieldCheck,
} from 'lucide-react';
import { LedgerExplainerModal } from './LedgerExplainerModal';
import {
  AuditReportInterval,
  BusinessProfile,
  CustomerWithBalance,
  Product,
  Transaction,
} from '../types';
import { LocalKhataStorage } from '../services/storage';
import {
  exportCustomersToCsv,
  exportProductsToCsv,
  exportTransactionsToCsv,
} from '../services/csvReport';
import { generateDailyClosingSlip, PdfReportService } from '../services/pdfReport';
import { AuditReportService } from '../services/auditReportService';
import { ExportFormatModal } from './ExportFormatModal';
import { CsvExportService } from '../services/csvExport';
import { ExportService } from '../services/exportService';
import { ConfirmActionModal } from './ConfirmActionModal';
import { formatIndianCompact } from '../services/currencyFormatter';
import { i18n } from '../services/i18n';

interface ReportsBackupScreenProps {
  customers: CustomerWithBalance[];
  transactions: Transaction[];
  products: Product[];
  profile: BusinessProfile;
  onBack: () => void;
  onRefresh: () => void;
}

export const ReportsBackupScreen: React.FC<ReportsBackupScreenProps> = ({
  customers,
  transactions,
  products,
  profile,
  onBack,
  onRefresh,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );
  const [confirmConfig, setConfirmConfig] = useState<{
    isOpen: boolean;
    title: string;
    description: string;
    confirmLabel?: string;
    isDestructive?: boolean;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    description: '',
    onConfirm: () => { },
  });

  const [showBackupBanner, setShowBackupBanner] = useState<boolean>(true);
  // Multi-tier Audit Report State
  const [auditInterval, setAuditInterval] = useState<AuditReportInterval>('ANNUAL');
  const [customStart, setCustomStart] = useState<string>(
    new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );
  const [customEnd, setCustomEnd] = useState<string>(new Date().toISOString().slice(0, 10));
  const [isGeneratingAuditPdf, setIsGeneratingAuditPdf] = useState(false);
  const [isGeneratingAudit, setIsGeneratingAudit] = useState(false);
  const [showAuditExportModal, setShowAuditExportModal] = useState(false);
  const [showExplainer, setShowExplainer] = useState(false);

  const dailyClosing = LocalKhataStorage.getDailyClosingSummary();
  const currencySymbol = profile.currencySymbol || '₹';

  const getDynamicFinancialYear = () => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const isAfterApril = now.getMonth() >= 3;
    const startYear = isAfterApril ? currentYear : currentYear - 1;
    const endYear = startYear + 1;
    return `${startYear} – ${endYear}`;
  };

  // Compute live preview of selected audit interval
  const previewAuditData = LocalKhataStorage.getComprehensiveAuditReportData(
    auditInterval,
    customStart,
    customEnd
  );

  // -------------------------------------------------------------
  // REAL FINANCIAL ANALYTICS DATA COMPUTATION
  // -------------------------------------------------------------
  const analyticsData = useMemo(() => {
    const validTxs = transactions.filter(t => t.status !== 'VOIDED');

    // High level metrics
    const cashIn = validTxs
      .filter(t => t.type === 'JAMA')
      .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
    const creditGiven = validTxs
      .filter(t => t.type === 'UDHAAR')
      .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
    const counterSales = validTxs
      .filter(t => t.is_counter_sale || t.isCounterSale)
      .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
    const pendingDues = customers
      .filter(c => c.netBalance > 0)
      .reduce((sum, c) => sum + c.netBalance, 0);
    const stockValuation = products.reduce(
      (sum, p) => sum + (p.sellingPrice || 0) * (p.stock || 0),
      0
    );

    // Total business volume / valuation
    const totalTurnover = counterSales + cashIn + pendingDues + stockValuation;

    // 1. Trend Data for the last 7 days
    const days: { dateLabel: string; cashIn: number; creditGiven: number }[] = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const dateStr = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

      let dayCash = 0;
      let dayCredit = 0;
      validTxs.forEach(t => {
        if (t.date && t.date.slice(0, 10) === dateStr) {
          const amt = Number(t.amount) || 0;
          if (t.type === 'JAMA') dayCash += amt;
          else if (t.type === 'UDHAAR') dayCredit += amt;
        }
      });

      days.push({ dateLabel: label, cashIn: dayCash, creditGiven: dayCredit });
    }

    // 2. Monthly Comparison (last 5 months)
    const monthlyList: { monthLabel: string; grossSales: number; cashCollected: number }[] = [];
    for (let i = 4; i >= 0; i--) {
      const targetMonth = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const y = targetMonth.getFullYear();
      const m = targetMonth.getMonth();
      const monthLabel = targetMonth.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });

      let mSales = 0;
      let mCash = 0;
      validTxs.forEach(t => {
        const td = new Date(t.date);
        if (td.getFullYear() === y && td.getMonth() === m) {
          const amt = Number(t.amount) || 0;
          if (t.type === 'UDHAAR' || t.is_counter_sale || t.isCounterSale) {
            mSales += amt;
          }
          if (t.type === 'JAMA') {
            mCash += amt;
          }
        }
      });

      monthlyList.push({
        monthLabel,
        grossSales: mSales,
        cashCollected: mCash,
      });
    }

    return {
      cashIn,
      creditGiven,
      counterSales,
      pendingDues,
      stockValuation,
      totalTurnover,
      trendDays: days,
      monthlyList,
    };
  }, [transactions, customers, products]);

  const handleDownloadAnnualReport = async () => {
    try {
      setIsGeneratingAudit(true);

      const storeName = profile.businessName || 'Laxmi Kirana & General Store';
      const ownerName = profile.ownerName || 'Rajesh Sahoo';
      const phone = profile.phone || '9861012345';
      const signature = localStorage.getItem('apna_khata_owner_signature');
      const gstin = profile.gstin || '';
      const financialYear = getDynamicFinancialYear();

      const topDebtors = customers
        .filter(c => c.netBalance > 0)
        .sort((a, b) => b.netBalance - a.netBalance)
        .slice(0, 15)
        .map(c => {
          const custTxs = transactions.filter(
            t => t.customerId === c.id && t.type === 'UDHAAR' && t.status !== 'VOIDED'
          );
          let daysOverdue = 0;
          if (c.earliestDueDate) {
            daysOverdue = Math.max(
              0,
              Math.floor((Date.now() - new Date(c.earliestDueDate).getTime()) / (1000 * 60 * 60 * 24))
            );
          } else if (custTxs.length > 0) {
            const oldestDate = Math.min(...custTxs.map(t => new Date(t.date).getTime()));
            daysOverdue = Math.max(
              0,
              Math.floor((Date.now() - oldestDate) / (1000 * 60 * 60 * 24))
            );
          }
          return {
            name: c.name,
            phone: c.phone || 'N/A',
            amount: c.netBalance,
            daysOverdue,
            status: daysOverdue > 30 ? 'Overdue' : 'Active Notice',
          };
        });

      const categoryMap = new Map<string, { count: number; cost: number; retail: number }>();
      products.forEach(p => {
        const cat = (p as any).category || 'Kirana & Staples';
        const curr = categoryMap.get(cat) || { count: 0, cost: 0, retail: 0 };
        curr.count += 1;
        const costPrice = p.costPrice || (p.sellingPrice * 0.8);
        curr.cost += costPrice * (p.stock || 0);
        curr.retail += (p.sellingPrice || 0) * (p.stock || 0);
        categoryMap.set(cat, curr);
      });

      const inventorySummary = Array.from(categoryMap.entries()).map(([cat, val]) => ({
        category: cat,
        itemCount: val.count,
        costValue: Math.round(val.cost),
        retailValue: Math.round(val.retail),
      }));

      const validTxs = transactions.filter(t => t.status !== 'VOIDED');
      const creditGiven = validTxs
        .filter(t => t.type === 'UDHAAR')
        .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
      const cashIn = validTxs
        .filter(t => t.type === 'JAMA')
        .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
      const totalRecovered = cashIn;
      const pendingDues = customers
        .filter(c => c.netBalance > 0)
        .reduce((sum, c) => sum + c.netBalance, 0);
      const counterSales = validTxs
        .filter(t => t.is_counter_sale || t.isCounterSale)
        .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
      const grossSales = creditGiven + counterSales || creditGiven + cashIn;
      const stockValuation = products.reduce(
        (acc, p) => acc + (p.sellingPrice || 0) * (p.stock || 0),
        0
      );
      const margin = (profile.customMarginPercent || 20) / 100;
      const estimatedProfit = Math.round(grossSales * margin);

      const metrics = {
        grossSales,
        cashIn,
        creditGiven,
        totalRecovered,
        pendingDues,
        estimatedProfit,
        stockValuation,
      };

      const monthlyMap = new Map<
        string,
        { month: string; sales: number; cash: number; udhaar: number; profit: number }
      >();
      validTxs.forEach(t => {
        const d = new Date(t.date);
        if (isNaN(d.getTime())) return;
        const sortKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const monthLabel = d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
        const curr = monthlyMap.get(sortKey) || {
          month: monthLabel,
          sales: 0,
          cash: 0,
          udhaar: 0,
          profit: 0,
        };
        const amt = Number(t.amount) || 0;
        if (t.type === 'UDHAAR') {
          curr.udhaar += amt;
          curr.sales += amt;
        } else {
          curr.cash += amt;
          if (t.is_counter_sale || t.isCounterSale) {
            curr.sales += amt;
          }
        }
        curr.profit = Math.round(curr.sales * margin);
        monthlyMap.set(sortKey, curr);
      });

      const sortedMonths = Array.from(monthlyMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, val]) => val);

      const monthlyBreakdown =
        sortedMonths.length > 0
          ? sortedMonths
          : [
            {
              month: new Date().toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }),
              sales: grossSales,
              cash: cashIn,
              udhaar: creditGiven,
              profit: estimatedProfit,
            },
          ];

      await AuditReportService.generateStoreAuditPDF({
        storeName,
        ownerName,
        phone,
        gstin,
        reportType: 'Annual',
        financialYear,
        dateRange: `01 Apr ${financialYear.split('–')[0]?.trim() || '2025'} to 31 Mar ${financialYear.split('–')[1]?.trim() || '2026'
          }`,
        metrics,
        monthlyBreakdown,
        topDebtors,
        inventorySummary,
        signatureImage: signature,
      });

      LocalKhataStorage.recordAnnualAuditPerformed();
      onRefresh();

      setFeedback({
        type: 'success',
        message: 'Annual Store Audit Dossier PDF compiled and downloaded successfully!',
      });
    } catch (err: any) {
      console.error('Audit PDF generation failed:', err);
      setFeedback({
        type: 'error',
        message: `Failed to compile audit PDF: ${err.message || String(err)}`,
      });
    } finally {
      setIsGeneratingAudit(false);
    }
  };

  const handleGenerateAuditReport = async () => {
    setIsGeneratingAuditPdf(true);
    try {
      const data = LocalKhataStorage.getComprehensiveAuditReportData(
        auditInterval,
        customStart,
        customEnd
      );
      await PdfReportService.generateComprehensiveAuditPdf(data, profile);

      if (auditInterval === 'ANNUAL') {
        LocalKhataStorage.recordAnnualAuditPerformed();
        onRefresh();
      }

      setFeedback({
        type: 'success',
        message: `${data.periodLabel} PDF generated with all 4 audit sections and saved to Downloads!`,
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: `Failed to compile audit PDF: ${err.message || String(err)}`,
      });
    } finally {
      setIsGeneratingAuditPdf(false);
    }
  };

  const handleGenerateAuditReportCsv = () => {
    try {
      const data = LocalKhataStorage.getComprehensiveAuditReportData(
        auditInterval,
        customStart,
        customEnd
      );
      const filename = CsvExportService.exportBusinessReportCsv(
        data,
        profile.businessName,
        auditInterval
      );

      if (auditInterval === 'ANNUAL') {
        LocalKhataStorage.recordAnnualAuditPerformed();
        onRefresh();
      }

      setFeedback({
        type: 'success',
        message: `${filename} exported as spreadsheet!`,
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: `Failed to generate audit CSV: ${err.message || String(err)}`,
      });
    }
  };

  const handleBackupDatabase = async () => {
    try {
      const jsonBackup = await LocalKhataStorage.exportDatabaseBackup();
      const filename = `apna_khata_backup_${new Date().toISOString().slice(0, 10)}.db.json`;
      await ExportService.exportFile({
        filename,
        mimeType: 'application/json',
        data: jsonBackup,
        isBase64: false,
        title: 'Apna Khata Database Backup',
      });

      LocalKhataStorage.recordBackupPerformed();
      setFeedback({
        type: 'success',
        message: 'Encrypted database backup downloaded successfully!',
      });
      onRefresh();
    } catch (e: any) {
      setFeedback({ type: 'error', message: `Backup failed: ${e.message}` });
    }
  };

  const handleNativeShareBackup = async () => {
    await handleBackupDatabase();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async event => {
      const content = event.target?.result as string;
      if (content) {
        const res = await LocalKhataStorage.importDatabaseBackup(content);
        if (res.success) {
          setFeedback({
            type: 'success',
            message: `Database restored successfully! (${res.counts?.customers} customers, ${res.counts?.transactions} transactions, ${res.counts?.products} products)`,
          });
          onRefresh();
        } else {
          setFeedback({ type: 'error', message: res.message });
        }
      }
    };
    reader.readAsText(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleGenerateClosingSlip = () => {
    generateDailyClosingSlip(dailyClosing, profile);
    setFeedback({
      type: 'success',
      message: 'Daily Closing Summary Slip generated & downloaded!',
    });
  };

  const handleResetSampleData = () => {
    setConfirmConfig({
      isOpen: true,
      title: 'Reset to Sample Data?',
      description:
        'Restore sample provisions store records? This will populate standard customer, product, and ledger demonstration data.',
      confirmLabel: 'Restore Sample Data',
      isDestructive: false,
      onConfirm: () => {
        LocalKhataStorage.resetToSampleData();
        setFeedback({
          type: 'success',
          message: 'Sample customer, product, and transaction records restored successfully!',
        });
        onRefresh();
      },
    });
  };

  const handleClearAll = () => {
    setConfirmConfig({
      isOpen: true,
      title: 'Delete All Local Data?',
      description:
        'CRITICAL WARNING: Are you sure you want to delete ALL local data permanently? This will erase all customer ledgers, inventory, and transaction records.',
      confirmLabel: 'Permanently Erase',
      isDestructive: true,
      onConfirm: () => {
        LocalKhataStorage.clearAllData();
        setFeedback({
          type: 'success',
          message: 'All local database tables cleared.',
        });
        onRefresh();
      },
    });
  };

  const customerMap: Record<string, string> = {};
  customers.forEach(c => {
    customerMap[c.id] = c.name;
  });

  const lastAnnualAuditStr = profile.lastAnnualAuditDate
    ? new Date(profile.lastAnnualAuditDate).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })
    : 'Never performed';

  // SVG Area / Line calculations for 7-day trend
  const [donutPeriod, setDonutPeriod] = useState<'TODAY' | 'THIS_MONTH' | 'ANNUAL'>('ANNUAL');
  const [hoveredSegment, setHoveredSegment] = useState<string | null>(null);

  const maxTrendVal = Math.max(
    1000,
    ...analyticsData.trendDays.map(d => Math.max(d.cashIn, d.creditGiven))
  );

  const trendSvgPoints = useMemo(() => {
    const width = 460;
    const height = 140;
    const paddingX = 30;
    const paddingBottom = 20;
    const paddingTop = 15;
    const chartHeight = height - paddingTop - paddingBottom;
    const chartWidth = width - paddingX * 2;
    const step = chartWidth / (analyticsData.trendDays.length - 1);

    const cashPoints = analyticsData.trendDays.map((d, i) => {
      const x = paddingX + i * step;
      const y = height - paddingBottom - (d.cashIn / maxTrendVal) * chartHeight;
      return { x, y, val: d.cashIn, label: d.dateLabel };
    });

    const creditPoints = analyticsData.trendDays.map((d, i) => {
      const x = paddingX + i * step;
      const y = height - paddingBottom - (d.creditGiven / maxTrendVal) * chartHeight;
      return { x, y, val: d.creditGiven, label: d.dateLabel };
    });

    const toPath = (pts: { x: number; y: number }[]) =>
      pts.reduce((acc, p, i) => (i === 0 ? `M ${p.x} ${p.y}` : `${acc} L ${p.x} ${p.y}`), '');

    const toAreaPath = (pts: { x: number; y: number }[]) => {
      const line = toPath(pts);
      const baselineY = height - paddingBottom;
      const firstX = pts[0].x;
      const lastX = pts[pts.length - 1].x;
      return `${line} L ${lastX} ${baselineY} L ${firstX} ${baselineY} Z`;
    };

    return {
      width,
      height,
      cashLine: toPath(cashPoints),
      cashArea: toAreaPath(cashPoints),
      creditLine: toPath(creditPoints),
      creditArea: toAreaPath(creditPoints),
      cashPoints,
      creditPoints,
      baselineY: height - paddingBottom,
    };
  }, [analyticsData.trendDays, maxTrendVal]);

  // Dynamic Donut chart calculations based on selected donutPeriod
  const donutData = useMemo(() => {
    const validTxs = transactions.filter(t => t.status !== 'VOIDED');
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const currYear = now.getFullYear();
    const currMonth = now.getMonth();

    const periodTxs = validTxs.filter(t => {
      if (donutPeriod === 'ANNUAL') return true;
      const td = new Date(t.date);
      if (donutPeriod === 'TODAY') {
        return t.date && t.date.slice(0, 10) === todayStr;
      }
      if (donutPeriod === 'THIS_MONTH') {
        return td.getFullYear() === currYear && td.getMonth() === currMonth;
      }
      return true;
    });

    const periodCashIn = periodTxs
      .filter(t => t.type === 'JAMA')
      .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
    const periodCounterSales = periodTxs
      .filter(t => t.is_counter_sale || t.isCounterSale)
      .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
    const pendingDues = customers
      .filter(c => c.netBalance > 0)
      .reduce((sum, c) => sum + c.netBalance, 0);
    const stockValuation = products.reduce(
      (sum, p) => sum + (p.sellingPrice || 0) * (p.stock || 0),
      0
    );

    const periodTurnover = periodCounterSales + periodCashIn + pendingDues + stockValuation;
    const safeTotal = periodTurnover || 1;

    const segments = [
      {
        label: 'Cash Counter Sales',
        amount: periodCounterSales,
        percent: Math.round((periodCounterSales / safeTotal) * 100),
        color: '#10B981', // Emerald
      },
      {
        label: 'Udhaar Recovered',
        amount: periodCashIn,
        percent: Math.round((periodCashIn / safeTotal) * 100),
        color: '#2563EB', // Blue
      },
      {
        label: 'Pending Udhaar',
        amount: pendingDues,
        percent: Math.round((pendingDues / safeTotal) * 100),
        color: '#EA580C', // Brand Orange
      },
      {
        label: 'Stock Value',
        amount: stockValuation,
        percent: Math.round((stockValuation / safeTotal) * 100),
        color: '#64748B', // Slate
      },
    ];

    const radius = 62;
    const circumference = 2 * Math.PI * radius;
    let accumulatedPercent = 0;

    const arcs = segments.map(seg => {
      const strokeDasharray = `${(seg.percent / 100) * circumference} ${circumference}`;
      const strokeDashoffset = -((accumulatedPercent / 100) * circumference);
      accumulatedPercent += seg.percent;
      return {
        ...seg,
        radius,
        circumference,
        strokeDasharray,
        strokeDashoffset,
      };
    });

    return { segments, arcs, totalTurnover: periodTurnover };
  }, [transactions, customers, products, donutPeriod]);

  // Grouped Bar chart calculations
  const maxMonthVal = Math.max(
    1000,
    ...analyticsData.monthlyList.map(m => Math.max(m.grossSales, m.cashCollected))
  );

  return (
    <div className="flex flex-col h-full bg-slate-50 min-h-[calc(100vh-80px)] pb-24 font-['Plus_Jakarta_Sans',sans-serif]">
      {/* Top Header */}
      <div className="bg-white text-slate-900 border-b border-slate-200 sticky top-0 z-30 shadow-2xs">
        <div className="w-full px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 active:scale-95 transition-all cursor-pointer"
              title="Go Back"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-[#EA580C]" />
                <h1 className="text-xl font-black text-slate-900 tracking-tight">
                  Reports & Financial Audit
                </h1>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Financial statements, CA-ready audit dossiers, and encrypted database exports
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowExplainer(true)}
              className="px-3.5 py-2 bg-orange-50 hover:bg-orange-100 text-[#EA580C] border border-orange-200 text-xs font-bold rounded-xl flex items-center gap-2 active:scale-95 transition-all cursor-pointer shadow-2xs"
            >
              <HelpCircle className="w-4 h-4" />
              <span>Calculation Guide</span>
            </button>
          </div>
        </div>
      </div>

      <div className="w-full px-6 py-6 space-y-6">
        {/* Feedback Alert */}
        {feedback && (
          <div
            className={`p-4 rounded-2xl border text-xs font-bold flex items-center gap-3 ${feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : 'bg-red-50 border-red-300 text-red-900'
              }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
            )}
            <span className="flex-1">{feedback.message}</span>
            <button
              onClick={() => setFeedback(null)}
              className="text-slate-400 hover:text-slate-700 text-sm font-bold cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* Offline Backup Health Alert Banner */}
        {showBackupBanner && LocalKhataStorage.checkAutoBackupNeeded() && (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 flex items-start gap-3 shadow-xs">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <h4 className="font-bold text-xs text-amber-950">
                Backup Overdue: Export Your Offline Ledger File
              </h4>
              <p className="text-[11px] text-amber-800 mt-0.5 leading-relaxed">
                You haven't exported an offline backup in over 7 days. Export an encrypted backup copy
                now so you never lose customer ledger records or inventory stock data.
              </p>
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleBackupDatabase}
                  className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs active:scale-95 transition-all shadow-xs cursor-pointer"
                >
                  Export Backup Now
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowBackupBanner(false)}
              className="text-amber-500 hover:text-amber-800 p-1 text-xs font-bold cursor-pointer"
              aria-label="Dismiss banner"
            >
              ✕
            </button>
          </div>
        )}

        {/* TOP HERO BANNER: REFINED HIGH-CONTRAST EXECUTIVE CARD */}
        <div className="rounded-2xl p-6 bg-gradient-to-r from-orange-50 via-white to-amber-50/60 border border-orange-200 border-l-4 border-l-[#EA580C] shadow-sm relative overflow-hidden">
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-2 max-w-2xl">
              <div className="flex items-center gap-2.5">
                <span className="bg-orange-100 text-[#EA580C] text-[11px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full border border-orange-200">
                  Official Store Audit Dossier
                </span>
                <span className="bg-slate-100 text-slate-700 text-[11px] font-bold px-2.5 py-0.5 rounded-full border border-slate-200">
                  FY {getDynamicFinancialYear()}
                </span>
              </div>
              <h2 className="text-2xl font-black tracking-tight text-slate-900">
                Annual Financial Audit &amp; Tax Summary
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed font-medium">
                Compile and archive your yearly gross turnover, inventory valuation, top debtor
                passbooks, and profit calculation into a verified CA-compliant PDF audit dossier.
              </p>
              <div className="flex items-center gap-4 pt-1 text-[11px] text-slate-500">
                <span>
                  Last audit compiled:{' '}
                  <strong className="text-slate-800 underline">{lastAnnualAuditStr}</strong>
                </span>
                <span>•</span>
                <span>
                  Total Active Customers:{' '}
                  <strong className="text-slate-800">{customers.length}</strong>
                </span>
              </div>
            </div>

            <div className="shrink-0 flex items-center gap-3">
              <button
                type="button"
                onClick={handleDownloadAnnualReport}
                disabled={isGeneratingAudit}
                className="px-5 py-3 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-black text-xs shadow-md shadow-orange-500/20 active:scale-95 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-75"
              >
                <FileText className="w-4 h-4 text-white" />
                <span>
                  {isGeneratingAudit
                    ? 'Compiling Audit Dossier...'
                    : 'Compile & Archive Annual Audit PDF'}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* SECTION: VISUAL FINANCIAL ANALYTICS SECTION (FULL WIDTH GRID) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* LEFT 8 COLS: AREA & BAR CHARTS */}
          <div className="lg:col-span-8 space-y-6 flex flex-col justify-between">
            {/* 1. Cash In vs. Credit Trend (7-Day Area Chart) */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-orange-50 text-[#EA580C] flex items-center justify-center">
                    <Activity className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-black text-sm text-slate-900">
                      Cash In vs. Credit Trend (Recent Days)
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Comparing cash receipts against udhaar credit issued
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-4 text-xs font-bold">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
                    <span className="text-slate-600">Cash In (₹)</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-orange-500 inline-block" />
                    <span className="text-slate-600">Credit Given (₹)</span>
                  </div>
                </div>
              </div>

              {/* Responsive SVG Area Chart */}
              <div className="w-full overflow-x-auto pt-2">
                <svg
                  viewBox={`0 0 ${trendSvgPoints.width} ${trendSvgPoints.height}`}
                  className="w-full h-44 overflow-visible"
                >
                  <defs>
                    <linearGradient id="cashGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10B981" stopOpacity="0.25" />
                      <stop offset="100%" stopColor="#10B981" stopOpacity="0.0" />
                    </linearGradient>
                    <linearGradient id="creditGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#EA580C" stopOpacity="0.25" />
                      <stop offset="100%" stopColor="#EA580C" stopOpacity="0.0" />
                    </linearGradient>
                  </defs>

                  {/* Horizontal grid lines */}
                  {[0.25, 0.5, 0.75, 1].map((pct, i) => {
                    const y = trendSvgPoints.baselineY - pct * 105;
                    return (
                      <g key={i}>
                        <line
                          x1={20}
                          y1={y}
                          x2={trendSvgPoints.width - 20}
                          y2={y}
                          stroke="#F1F5F9"
                          strokeDasharray="4 4"
                          strokeWidth="1"
                        />
                        <text
                          x={15}
                          y={y + 3}
                          fill="#94A3B8"
                          fontSize="9"
                          fontWeight="600"
                          textAnchor="end"
                        >
                          {formatIndianCompact(Math.round(maxTrendVal * pct))}
                        </text>
                      </g>
                    );
                  })}

                  {/* Baseline */}
                  <line
                    x1={20}
                    y1={trendSvgPoints.baselineY}
                    x2={trendSvgPoints.width - 20}
                    y2={trendSvgPoints.baselineY}
                    stroke="#E2E8F0"
                    strokeWidth="1"
                  />

                  {/* Area fills */}
                  <path d={trendSvgPoints.cashArea} fill="url(#cashGrad)" />
                  <path d={trendSvgPoints.creditArea} fill="url(#creditGrad)" />

                  {/* Line strokes */}
                  <path
                    d={trendSvgPoints.cashLine}
                    fill="none"
                    stroke="#10B981"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d={trendSvgPoints.creditLine}
                    fill="none"
                    stroke="#EA580C"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {/* Cash Points */}
                  {trendSvgPoints.cashPoints.map((pt, idx) => (
                    <g key={`cash-${idx}`}>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r="3.5"
                        fill="#FFFFFF"
                        stroke="#10B981"
                        strokeWidth="2"
                      />
                      <text
                        x={pt.x}
                        y={trendSvgPoints.baselineY + 14}
                        fill="#64748B"
                        fontSize="9"
                        fontWeight="600"
                        textAnchor="middle"
                      >
                        {pt.label}
                      </text>
                    </g>
                  ))}

                  {/* Credit Points */}
                  {trendSvgPoints.creditPoints.map((pt, idx) => (
                    <circle
                      key={`cred-${idx}`}
                      cx={pt.x}
                      cy={pt.y}
                      r="3.5"
                      fill="#FFFFFF"
                      stroke="#EA580C"
                      strokeWidth="2"
                    />
                  ))}
                </svg>
              </div>
            </div>

            {/* 2. Monthly Sales & Collections Comparison (Grouped Bar Chart) */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                    <BarChart3 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-black text-sm text-slate-900">
                      Monthly Turnover & Cash Recovery
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Gross turnover (blue) vs actual cash recovered (green)
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-4 text-xs font-bold">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block" />
                    <span className="text-slate-600">Gross Sales (₹)</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
                    <span className="text-slate-600">Cash Collected (₹)</span>
                  </div>
                </div>
              </div>

              {/* Pure SVG Grouped Bar Chart */}
              <div className="w-full overflow-x-auto pt-2">
                <svg viewBox="0 0 460 140" className="w-full h-40 overflow-visible">
                  {/* Grid Lines */}
                  {[0.33, 0.66, 1].map((pct, i) => {
                    const y = 115 - pct * 95;
                    return (
                      <g key={i}>
                        <line
                          x1={30}
                          y1={y}
                          x2={440}
                          y2={y}
                          stroke="#F1F5F9"
                          strokeDasharray="4 4"
                          strokeWidth="1"
                        />
                        <text
                          x={25}
                          y={y + 3}
                          fill="#94A3B8"
                          fontSize="9"
                          fontWeight="600"
                          textAnchor="end"
                        >
                          {formatIndianCompact(Math.round(maxMonthVal * pct))}
                        </text>
                      </g>
                    );
                  })}
                  <line x1={30} y1={115} x2={440} y2={115} stroke="#E2E8F0" strokeWidth="1" />

                  {/* Render Monthly Grouped Bars */}
                  {analyticsData.monthlyList.map((m, i) => {
                    const groupWidth = (410 / analyticsData.monthlyList.length);
                    const groupX = 35 + i * groupWidth;
                    const barWidth = 14;

                    const salesH = Math.max(3, (m.grossSales / maxMonthVal) * 95);
                    const cashH = Math.max(3, (m.cashCollected / maxMonthVal) * 95);

                    const salesY = 115 - salesH;
                    const cashY = 115 - cashH;

                    return (
                      <g key={i}>
                        {/* Sales Bar */}
                        <rect
                          x={groupX + groupWidth / 2 - barWidth - 2}
                          y={salesY}
                          width={barWidth}
                          height={salesH}
                          rx="3"
                          fill="#2563EB"
                        />
                        {/* Cash Bar */}
                        <rect
                          x={groupX + groupWidth / 2 + 2}
                          y={cashY}
                          width={barWidth}
                          height={cashH}
                          rx="3"
                          fill="#10B981"
                        />
                        {/* Month Label */}
                        <text
                          x={groupX + groupWidth / 2}
                          y={130}
                          fill="#64748B"
                          fontSize="10"
                          fontWeight="600"
                          textAnchor="middle"
                        >
                          {m.monthLabel}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>
          </div>

          {/* RIGHT 4 COLS: REVENUE & KHATA SPLIT DONUT (Interactive) */}
          <div className="lg:col-span-4 bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <PieChart className="w-5 h-5 text-indigo-600" />
                  <h3 className="font-black text-sm text-slate-900">
                    Revenue & Khata Split
                  </h3>
                </div>

                {/* Compact Period Filter Pills */}
                <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                  {(
                    [
                      { id: 'TODAY' as const, label: 'Today' },
                      { id: 'THIS_MONTH' as const, label: 'This Month' },
                      { id: 'ANNUAL' as const, label: 'Annual' },
                    ] as const
                  ).map(pill => (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setDonutPeriod(pill.id)}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-all cursor-pointer ${
                        donutPeriod === pill.id
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                Asset & cash composition for {donutPeriod === 'TODAY' ? 'today' : donutPeriod === 'THIS_MONTH' ? 'current month' : 'full fiscal year'}
              </p>
            </div>

            {/* Donut Graphic */}
            <div className="relative flex items-center justify-center py-4">
              <svg viewBox="0 0 160 160" className="w-48 h-48 -rotate-90">
                {/* Background Track */}
                <circle
                  cx="80"
                  cy="80"
                  r={donutData.arcs[0]?.radius || 62}
                  fill="transparent"
                  stroke="#F1F5F9"
                  strokeWidth="20"
                />

                {/* Segments with Hover Interactions */}
                {donutData.arcs.map((arc, i) => {
                  const isHovered = hoveredSegment === arc.label;
                  return (
                    <circle
                      key={i}
                      cx="80"
                      cy="80"
                      r={arc.radius}
                      fill="transparent"
                      stroke={arc.color}
                      strokeWidth={isHovered ? 24 : 20}
                      strokeDasharray={arc.strokeDasharray}
                      strokeDashoffset={arc.strokeDashoffset}
                      strokeLinecap="round"
                      onMouseEnter={() => setHoveredSegment(arc.label)}
                      onMouseLeave={() => setHoveredSegment(null)}
                      onClick={() => setHoveredSegment(prev => prev === arc.label ? null : arc.label)}
                      className="transition-all duration-300 cursor-pointer hover:opacity-90"
                      style={{
                        filter: isHovered ? 'drop-shadow(0 2px 6px rgba(0,0,0,0.2))' : undefined,
                      }}
                    />
                  );
                })}
              </svg>

              {/* Center Metrics (Interactive upon Hover / Click) */}
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none p-2">
                {(() => {
                  const activeSeg = hoveredSegment
                    ? donutData.segments.find(s => s.label === hoveredSegment)
                    : null;
                  if (activeSeg) {
                    return (
                      <>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 max-w-[120px] truncate">
                          {activeSeg.label}
                        </span>
                        <span className="text-base font-black text-slate-900 mt-0.5">
                          {formatIndianCompact(activeSeg.amount)}
                        </span>
                        <span className="text-[10px] font-bold text-orange-600 bg-orange-50 px-1.5 rounded-full mt-0.5">
                          {activeSeg.percent}% of total
                        </span>
                      </>
                    );
                  }
                  return (
                    <>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Total Turnover
                      </span>
                      <span className="text-lg font-black text-slate-900 mt-0.5">
                        {formatIndianCompact(donutData.totalTurnover)}
                      </span>
                      <span className="text-[10px] text-slate-400 font-medium">
                        {donutPeriod === 'TODAY' ? 'Today' : donutPeriod === 'THIS_MONTH' ? 'Month' : 'Annual'}
                      </span>
                    </>
                  );
                })()}
              </div>
            </div>

            {/* Legend & Details with Interactive Hover */}
            <div className="space-y-1.5 pt-2 border-t border-slate-100">
              {donutData.segments.map((seg, idx) => {
                const isHovered = hoveredSegment === seg.label;
                return (
                  <div
                    key={idx}
                    onMouseEnter={() => setHoveredSegment(seg.label)}
                    onMouseLeave={() => setHoveredSegment(null)}
                    onClick={() => setHoveredSegment(prev => prev === seg.label ? null : seg.label)}
                    className={`flex items-center justify-between text-xs px-2 py-1.5 rounded-xl transition-all cursor-pointer ${
                      isHovered
                        ? 'bg-orange-50/80 shadow-2xs font-semibold'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 transition-transform"
                        style={{
                          backgroundColor: seg.color,
                          transform: isHovered ? 'scale(1.3)' : 'scale(1)',
                        }}
                      />
                      <span className={`truncate ${isHovered ? 'text-slate-900 font-black' : 'text-slate-700'}`}>
                        {seg.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-slate-900 font-black">
                        {formatIndianCompact(seg.amount)}
                      </span>
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md min-w-[32px] text-center ${
                        isHovered ? 'bg-orange-200/80 text-orange-950 font-black' : 'bg-slate-100 text-slate-500'
                      }`}>
                        {seg.percent}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* SECTION: BALANCED 2-COLUMN DESKTOP UTILITY GRID */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
          {/* COLUMN 1: AUDIT REPORTS & THERMAL CLOSING SLIP */}
          <div className="space-y-6">
            {/* FEATURE 1: MULTI-TIER AUDIT REPORT CARD */}
            <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-2xs space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-orange-50 text-orange-600 flex items-center justify-center font-black">
                    <Layers className="w-5 h-5 text-[#EA580C]" />
                  </div>
                  <div>
                    <h3 className="font-black text-base text-slate-900">
                      Periodic Business Reports & Tax
                    </h3>
                    <p className="text-xs text-slate-500">
                      4 Structured Sections: Store Summary, Stock Check, Customer Ledger & Logs
                    </p>
                  </div>
                </div>
              </div>

              {/* Interval Selectors */}
              <div className="space-y-2 pt-1">
                <span className="text-xs font-bold text-slate-600 uppercase tracking-wider block">
                  Select Reporting Interval:
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'MONTHLY', label: 'Monthly' },
                      { id: 'QUARTERLY', label: 'Quarterly' },
                      { id: 'ANNUAL', label: 'Annual (1 Year)' },
                      { id: 'CUSTOM', label: 'Custom Range' },
                    ] as const
                  ).map(tab => (
                    <button
                      key={tab.id}
                      onClick={() => setAuditInterval(tab.id)}
                      className={`py-2 px-3 rounded-xl text-xs font-black transition-all cursor-pointer ${auditInterval === tab.id
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                        }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Custom Date Pickers */}
                {auditInterval === 'CUSTOM' && (
                  <div className="grid grid-cols-2 gap-3 pt-2">
                    <div>
                      <label className="text-[11px] font-bold text-slate-500">Start Date</label>
                      <input
                        type="date"
                        value={customStart}
                        onChange={e => setCustomStart(e.target.value)}
                        className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-500">End Date</label>
                      <input
                        type="date"
                        value={customEnd}
                        onChange={e => setCustomEnd(e.target.value)}
                        className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Live Preview Metrics Breakdown */}
              <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200/80 text-[11px]">
                  <div className="font-black text-slate-800 tracking-tight">
                    EXECUTIVE PREVIEW{' '}
                    <span className="font-semibold text-slate-500 font-mono">
                      (FY {getDynamicFinancialYear()})
                    </span>
                  </div>
                  <span className="text-[10px] font-bold text-slate-500 bg-white border border-slate-200 px-2 py-0.5 rounded-full shrink-0">
                    {previewAuditData.executiveSummary.transactionCount} entries in period
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="p-3 bg-white rounded-xl border border-slate-200">
                    <span className="text-[10px] font-bold text-slate-400 uppercase">
                      {i18n.t('gross_sales')}
                    </span>
                    <div className="text-base font-black text-slate-900 mt-0.5 truncate">
                      {formatIndianCompact(
                        previewAuditData.executiveSummary.totalGrossSalesRevenue
                      )}
                    </div>
                  </div>

                  <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200">
                    <span className="text-[10px] font-bold text-emerald-700 uppercase">
                      {i18n.t('cash_in')}
                    </span>
                    <div className="text-base font-black text-emerald-600 mt-0.5 truncate">
                      {formatIndianCompact(previewAuditData.executiveSummary.totalCashCollected)}
                    </div>
                  </div>

                  <div className="p-3 bg-red-50 rounded-xl border border-red-200">
                    <span className="text-[10px] font-bold text-red-700 uppercase">
                      {i18n.t('pending_due')}
                    </span>
                    <div className="text-base font-black text-red-600 mt-0.5 truncate">
                      {formatIndianCompact(previewAuditData.executiveSummary.totalOutstandingDue)}
                    </div>
                  </div>

                  <div className="p-3 bg-amber-50 rounded-xl border border-amber-200">
                    <span className="text-[10px] font-bold text-amber-800 uppercase">
                      {i18n.t('est_net_profit')}
                    </span>
                    <div className="text-base font-black text-amber-900 mt-0.5 truncate">
                      {formatIndianCompact(previewAuditData.executiveSummary.netEstimatedEarnings)}
                    </div>
                  </div>
                </div>

                <div className="text-[11px] text-slate-500 flex items-center justify-between pt-1 border-t border-slate-200">
                  <span>Section 2: {previewAuditData.inventoryPerformance.length} Products</span>
                  <span>Section 3: {previewAuditData.customerAudit.length} Customers</span>
                  <span>Section 4: {previewAuditData.transactionsLog.length} Logs</span>
                </div>
              </div>

              {/* Action Trigger Buttons: Royal Blue Primary Button */}
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={isGeneratingAuditPdf}
                  onClick={handleGenerateAuditReport}
                  className="flex-1 py-3.5 bg-blue-600 hover:bg-blue-700 active:scale-98 text-white rounded-xl font-black text-xs flex items-center justify-center gap-2 shadow-md transition-all disabled:opacity-50 cursor-pointer"
                >
                  <Download className="w-4 h-4 text-white" />
                  <span>
                    {isGeneratingAuditPdf
                      ? 'Compiling Report PDF...'
                      : `Download ${auditInterval} Report (PDF)`}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowAuditExportModal(true)}
                  className="py-3.5 px-4 bg-slate-100 hover:bg-slate-200 active:scale-98 text-slate-700 rounded-xl font-bold text-xs flex items-center justify-center gap-2 border border-slate-200 transition-all cursor-pointer"
                  title="Export Options"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                  <span>CSV</span>
                </button>
              </div>
            </div>

            {/* FEATURE 2: DAILY CLOSING SUMMARY SLIP (80mm Thermal Slip) */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Printer className="w-5 h-5 text-indigo-600" />
                  <h3 className="font-black text-base text-slate-900">
                    {i18n.t('daily_closing_slip')}
                  </h3>
                </div>
                <span className="text-[11px] font-bold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full flex items-center gap-1.5 shrink-0">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  <span>
                    {new Date().toLocaleDateString('en-IN', {
                      weekday: 'short',
                      day: 'numeric',
                      month: 'short',
                    })}
                  </span>
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-center">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                  <div className="text-[10px] text-slate-400 font-bold uppercase">Opening</div>
                  <div className="text-sm font-black text-slate-800 mt-0.5 truncate">
                    {currencySymbol}
                    {dailyClosing.openingBalance.toLocaleString()}
                  </div>
                </div>
                <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-100">
                  <div className="text-[10px] text-emerald-700 font-bold uppercase">Cash In (+)</div>
                  <div className="text-sm font-black text-emerald-600 mt-0.5 truncate">
                    +{currencySymbol}
                    {dailyClosing.totalCashReceived.toLocaleString()}
                  </div>
                </div>
                <div className="p-3 bg-red-50 rounded-xl border border-red-100">
                  <div className="text-[10px] text-red-700 font-bold uppercase">Credit Out (-)</div>
                  <div className="text-sm font-black text-red-600 mt-0.5 truncate">
                    -{currencySymbol}
                    {dailyClosing.totalCreditGiven.toLocaleString()}
                  </div>
                </div>
                <div className="p-3 bg-blue-50 rounded-xl border border-blue-100">
                  <div className="text-[10px] text-blue-700 font-bold uppercase">Closing Balance</div>
                  <div className="text-sm font-black text-blue-700 mt-0.5 truncate">
                    {currencySymbol}
                    {dailyClosing.netClosingBalance.toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleGenerateClosingSlip}
                  className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 active:scale-98 text-white rounded-xl font-black text-xs flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer"
                >
                  <Receipt className="w-4 h-4 text-indigo-200" />
                  <span>Download 80mm Closing Slip (PDF)</span>
                </button>
              </div>
            </div>
          </div>

          {/* COLUMN 2: DATABASE BACKUP, SPREADSHEETS & MAINTENANCE */}
          <div className="space-y-6">
            {/* ENCRYPTED DATABASE BACKUP & RESTORE */}
            <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-2xs space-y-4">
              <div className="flex items-center gap-2">
                <Database className="w-5 h-5 text-[#EA580C]" />
                <h3 className="font-extrabold text-base text-slate-900">
                  Encrypted Data Backup & Restore
                </h3>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Keep your store ledgers, customer passbooks, and inventory secure with offline
                encrypted data files.
              </p>

              <div className="space-y-3.5">
                {/* Backup Data */}
                <div className="p-4 rounded-2xl bg-orange-50/50 border border-orange-100 flex flex-col space-y-3">
                  <div>
                    <h4 className="font-bold text-sm text-slate-900">{i18n.t('backup_data')}</h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Save a local encrypted copy of your accounts, inventory, and sales
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch gap-2.5 w-full">
                    <button
                      type="button"
                      onClick={handleBackupDatabase}
                      className="flex-1 min-w-0 py-2.5 px-4 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs active:scale-98 transition-all cursor-pointer"
                    >
                      <Download className="w-4 h-4 shrink-0" />
                      <span className="truncate">Download Backup</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleNativeShareBackup}
                      className="flex-1 min-w-0 py-2.5 px-4 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-bold text-xs flex items-center justify-center gap-2 shadow-2xs active:scale-98 transition-all cursor-pointer"
                    >
                      <Share2 className="w-4 h-4 shrink-0 text-[#EA580C]" />
                      <span className="truncate">Share Backup File</span>
                    </button>
                  </div>
                </div>

                {/* Restore Data */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col space-y-3">
                  <div>
                    <h4 className="font-bold text-sm text-slate-900">{i18n.t('restore_data')}</h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Import accounts from a previously saved backup file
                    </p>
                  </div>

                  <input
                    type="file"
                    ref={fileInputRef}
                    accept=".json,.db,.sqlite"
                    onChange={handleFileChange}
                    className="hidden"
                  />

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-bold text-xs flex items-center justify-center gap-2 active:scale-98 transition-all shadow-2xs cursor-pointer"
                  >
                    <Upload className="w-4 h-4 text-[#EA580C]" />
                    <span>Select Backup File</span>
                  </button>
                </div>
              </div>
            </div>

            {/* CSV SPREADSHEETS */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs space-y-3">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                <h3 className="font-black text-base text-slate-900">
                  Export Excel / CSV Spreadsheets
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => exportTransactionsToCsv(transactions, customerMap)}
                  className="flex items-center justify-center gap-2 p-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-bold active:scale-95 transition-all cursor-pointer"
                >
                  <Download className="w-4 h-4 text-emerald-600" />
                  <span>All Transactions CSV</span>
                </button>

                <button
                  type="button"
                  onClick={() => exportCustomersToCsv(customers)}
                  className="flex items-center justify-center gap-2 p-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-bold active:scale-95 transition-all cursor-pointer"
                >
                  <Download className="w-4 h-4 text-blue-600" />
                  <span>Customer Dues CSV</span>
                </button>

                <button
                  type="button"
                  onClick={() => exportProductsToCsv(products)}
                  className="flex items-center justify-center gap-2 p-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-bold active:scale-95 transition-all cursor-pointer"
                >
                  <Download className="w-4 h-4 text-amber-600" />
                  <span>Stock Inventory CSV</span>
                </button>
              </div>
            </div>

            {/* QUICK MAINTENANCE */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs space-y-3">
              <div className="flex items-center gap-2">
                <Database className="w-5 h-5 text-slate-700" />
                <h3 className="font-black text-base text-slate-900">
                  Quick Maintenance
                </h3>
              </div>
              <p className="text-xs text-slate-500">
                Restore initial sample demonstration records or clear local ledger tables.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleResetSampleData}
                  className="flex items-center justify-center gap-2 p-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-bold active:scale-95 transition-all cursor-pointer"
                >
                  <Database className="w-4 h-4 text-[#EA580C]" />
                  <span>Load Sample Demo Data</span>
                </button>

                <button
                  type="button"
                  onClick={handleClearAll}
                  className="flex items-center justify-center gap-2 p-3 rounded-xl bg-rose-50/50 hover:bg-rose-100/70 border border-rose-200 text-rose-700 text-xs font-bold active:scale-95 transition-all cursor-pointer"
                >
                  <Trash2 className="w-4 h-4 text-rose-600" />
                  <span>Clear All Local Data</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Universal Export Selection Modal (PDF vs CSV) for Business Reports */}
      {showAuditExportModal && (
        <ExportFormatModal
          entityName={`${auditInterval} Business Report`}
          entityType="BUSINESS_REPORT"
          title="Export & Share Records"
          subtitle={`Choose your preferred export format for ${previewAuditData.periodLabel}`}
          onSelectPdf={handleGenerateAuditReport}
          onSelectCsv={handleGenerateAuditReportCsv}
          onClose={() => setShowAuditExportModal(false)}
        />
      )}

      {/* Ledger Calculations Explainer Modal */}
      {showExplainer && (
        <LedgerExplainerModal onClose={() => setShowExplainer(false)} />
      )}

      {/* Confirmation Modal */}
      <ConfirmActionModal
        isOpen={confirmConfig.isOpen}
        title={confirmConfig.title}
        description={confirmConfig.description}
        confirmLabel={confirmConfig.confirmLabel}
        isDestructive={confirmConfig.isDestructive}
        onConfirm={confirmConfig.onConfirm}
        onClose={() => setConfirmConfig(prev => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
};
