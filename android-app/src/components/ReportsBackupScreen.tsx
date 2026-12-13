import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  ShieldCheck,
  Download,
  Upload,
  FileSpreadsheet,
  Trash2,
  Database,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Share2,
  Printer,
  Calendar,
  FileText,
  Clock,
  TrendingUp,
  DollarSign,
  Layers,
  ChevronRight,
  HelpCircle,
  Receipt,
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

  const isAnnualAuditNeeded = LocalKhataStorage.checkAnnualAuditNeeded();
  const dailyClosing = LocalKhataStorage.getDailyClosingSummary();
  const currencySymbol = profile.currencySymbol || '₹';

  const getDynamicFinancialYear = () => {
    const now = new Date();
    const currentYear = now.getFullYear();
    // Indian Financial Year starts April 1 (month index 3)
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

  const handleDownloadAnnualReport = async () => {
    try {
      setIsGeneratingAudit(true);

      // Collect store info from profile or defaults
      const storeName = profile.businessName || 'Laxmi Kirana & General Store';
      const ownerName = profile.ownerName || 'Rajesh Sahoo';
      const phone = profile.phone || '9861012345';
      const signature = localStorage.getItem('apna_khata_owner_signature');
      const gstin = profile.gstin || '';
      const financialYear = getDynamicFinancialYear();

      // Top Debtors directly from live customers who have netBalance > 0
      const topDebtors = customers
        .filter(c => c.netBalance > 0)
        .sort((a, b) => b.netBalance - a.netBalance)
        .slice(0, 15)
        .map(c => {
          const custTxs = transactions.filter(t => t.customerId === c.id && t.type === 'UDHAAR' && t.status !== 'VOIDED');
          let daysOverdue = 0;
          if (c.earliestDueDate) {
            daysOverdue = Math.max(0, Math.floor((Date.now() - new Date(c.earliestDueDate).getTime()) / (1000 * 60 * 60 * 24)));
          } else if (custTxs.length > 0) {
            const oldestDate = Math.min(...custTxs.map(t => new Date(t.date).getTime()));
            daysOverdue = Math.max(0, Math.floor((Date.now() - oldestDate) / (1000 * 60 * 60 * 24)));
          }
          return {
            name: c.name,
            phone: c.phone || 'N/A',
            amount: c.netBalance,
            daysOverdue,
            status: daysOverdue > 30 ? 'Overdue' : 'Active Notice',
          };
        });

      // Category-wise inventory valuation directly from live stock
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

      // Live metrics calculated directly from stored ledger
      const validTxs = transactions.filter(t => t.status !== 'VOIDED');
      const creditGiven = validTxs.filter(t => t.type === 'UDHAAR').reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
      const cashIn = validTxs.filter(t => t.type === 'JAMA').reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
      const totalRecovered = cashIn;
      const pendingDues = customers.filter(c => c.netBalance > 0).reduce((sum, c) => sum + c.netBalance, 0);
      const counterSales = validTxs.filter(t => t.is_counter_sale || t.isCounterSale).reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
      const grossSales = creditGiven + counterSales || (creditGiven + cashIn);
      const stockValuation = products.reduce((acc, p) => acc + ((p.sellingPrice || 0) * (p.stock || 0)), 0);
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

      // Live dynamic monthly breakdown grouped from real entries
      const monthlyMap = new Map<string, { month: string; sales: number; cash: number; udhaar: number; profit: number }>();
      validTxs.forEach(t => {
        const d = new Date(t.date);
        if (isNaN(d.getTime())) return;
        const sortKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const monthLabel = d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
        const curr = monthlyMap.get(sortKey) || { month: monthLabel, sales: 0, cash: 0, udhaar: 0, profit: 0 };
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

      const monthlyBreakdown = sortedMonths.length > 0 ? sortedMonths : [
        {
          month: new Date().toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }),
          sales: grossSales,
          cash: cashIn,
          udhaar: creditGiven,
          profit: estimatedProfit,
        },
      ];

      // Construct report payload using real ledger state
      await AuditReportService.generateStoreAuditPDF({
        storeName,
        ownerName,
        phone,
        gstin,
        reportType: 'Annual',
        financialYear,
        dateRange: `01 Apr ${financialYear.split('–')[0]?.trim() || '2025'} to 31 Mar ${financialYear.split('–')[1]?.trim() || '2026'}`,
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
        message: 'Annual Store Audit Dossier PDF generated successfully and saved!',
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
        message: `${filename} exported as RFC 4180 spreadsheet with formula sanitization!`,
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
      const filename = `apna_khata_release_backup_${new Date().toISOString().slice(0, 10)}.db.json`;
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
        message: 'Database backup exported to Documents/Apna Khata/ successfully!',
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
            message: `Database restored! (${res.counts?.customers} customers, ${res.counts?.transactions} transactions, ${res.counts?.products} products)`,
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
      description: 'Restore sample provisions store records? This will populate standard customer, product, and ledger demonstration data.',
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
      description: 'CRITICAL WARNING: Are you sure you want to delete ALL local data permanently? This will erase all customer ledgers, inventory, and transaction records.',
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
    ? new Date(profile.lastAnnualAuditDate).toLocaleDateString('en-US', {
      dateStyle: 'medium',
    })
    : 'Never performed';

  return (
    <div className="flex flex-col h-full bg-slate-100 min-h-[calc(100vh-140px)] pb-24 font-['Plus_Jakarta_Sans',sans-serif]">
      {/* Top Header */}
      <div className="bg-white text-[#0F172A] border-b border-[#E2E8F0] sticky top-0 z-30 shadow-xs">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 active:scale-95 transition-all cursor-pointer"
            title="Go Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-[#EA580C]" />
            <h1 className="text-base font-black text-slate-900 tracking-tight">
              Audit Reports & Data Backup
            </h1>
          </div>
          <div className="w-9" />
        </div>
      </div>

      <div className="max-w-4xl mx-auto w-full px-4 py-4 space-y-4">
        {/* Quick Explainer Guide Banner */}
        <div className="p-3 bg-orange-50/50 border border-orange-200/70 rounded-2xl flex items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-orange-100/80 text-[#EA580C] flex items-center justify-center shrink-0">
              <HelpCircle className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 truncate">
                How Balances & Profits Are Calculated
              </div>
              <div className="text-[10px] text-slate-500 truncate">
                Retail markup, COGS margins, and audit trail rules
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowExplainer(true)}
            className="px-3 py-1.5 bg-white hover:bg-orange-50 text-[#EA580C] border border-orange-200 text-xs font-black rounded-xl shrink-0 active:scale-95 transition-all shadow-2xs cursor-pointer"
          >
            View Guide
          </button>
        </div>

        {/* AUTOMATED 1-YEAR AUDIT TRIGGER BANNER */}
        {isAnnualAuditNeeded && (
          <div className="rounded-xl p-5 bg-gradient-to-r from-[#0B132B] via-[#1C2541] to-[#0B132B] border-2 border-[#D4AF37] text-white shadow-xl space-y-3 animate-in fade-in slide-in-from-top-4 duration-300">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#D4AF37]/20 border border-[#D4AF37]/50 flex items-center justify-center text-[#D4AF37] shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black uppercase tracking-wider text-[#D4AF37]">
                      Automated 1-Year Local Trigger
                    </span>
                    <span className="bg-amber-500/20 text-[#D4AF37] text-[10px] font-bold px-2 py-0.2 rounded-full border border-amber-500/30">
                      365 Days Elapsed
                    </span>
                  </div>
                  <h4 className="font-black text-base text-white mt-0.5">
                    Annual Financial Audit Ready for Archive
                  </h4>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                    It has been 365+ days since the last annual audit. Generate the unified 4-section comprehensive report to preserve your yearly ledger and tax summary.
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-1 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleDownloadAnnualReport}
                disabled={isGeneratingAudit}
                className="px-4 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-amber-400 text-slate-950 font-black text-xs shadow-lg shadow-amber-500/20 active:scale-95 transition-all flex items-center gap-2 cursor-pointer"
              >
                <FileText className="w-4 h-4" />
                <span>{isGeneratingAudit ? 'Compiling PDF...' : i18n.t('annual_audit')}</span>
              </button>
              <span className="text-xs text-slate-400">
                Last recorded audit: <strong className="text-slate-200">{lastAnnualAuditStr}</strong>
              </span>
            </div>
          </div>
        )}

        {/* Offline Backup Health Alert Banner */}
        {showBackupBanner && LocalKhataStorage.checkAutoBackupNeeded() && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 flex items-start gap-3 shadow-xs">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <h4 className="font-bold text-xs text-amber-950">
                Backup Overdue: Export Your Offline Ledger File
              </h4>
              <p className="text-[11px] text-amber-800 mt-0.5 leading-relaxed">
                You haven't exported an offline backup in over 7 days. Export a JSON backup copy now so you never lose customer ledger records or inventory stock data.
              </p>
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleBackupDatabase}
                  className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs active:scale-95 transition-all shadow-xs"
                >
                  Export Backup Now
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowBackupBanner(false)}
              className="text-amber-500 hover:text-amber-800 p-1 text-xs font-bold"
              aria-label="Dismiss banner"
            >
              ✕
            </button>
          </div>
        )}

        {/* Feedback Alert */}
        {feedback && (
          <div
            className={`p-4 rounded-2xl border text-xs font-bold flex items-center gap-2.5 ${feedback.type === 'success'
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
              className="text-slate-400 hover:text-slate-700 text-sm font-bold"
            >
              ✕
            </button>
          </div>
        )}

        {/* FEATURE 1: COMPREHENSIVE MULTI-TIER PDF AUDIT REPORT ENGINE */}
        <div className="bg-white rounded-xl p-5 sm:p-6 border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center font-black">
                <Layers className="w-5 h-5 text-[#D4AF37]" />
              </div>
              <div>
                <h3 className="font-black text-base text-slate-900">
                  Annual Store Audit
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
                  className={`py-2 px-3 rounded-xl text-xs font-black transition-all ${auditInterval === tab.id
                      ? 'bg-[#0B132B] text-white shadow-md border border-[#D4AF37]/50'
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
          <div className="bg-[#F8FAFC] rounded-2xl p-4 border border-slate-200/90 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 text-[11px]">
              <div className="font-black text-slate-800 tracking-tight">
                EXECUTIVE PREVIEW <span className="font-semibold text-slate-500 font-mono">(FY {getDynamicFinancialYear()})</span>
              </div>
              <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full shrink-0">
                {previewAuditData.executiveSummary.transactionCount} entries in period
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 bg-white rounded-xl border border-slate-200">
                <span className="text-[10px] font-bold text-slate-400 uppercase">{i18n.t('gross_sales')}</span>
                <div className="text-base font-black text-slate-900 mt-0.5 truncate">
                  {formatIndianCompact(previewAuditData.executiveSummary.totalGrossSalesRevenue)}
                </div>
              </div>

              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200">
                <span className="text-[10px] font-bold text-emerald-700 uppercase">{i18n.t('cash_in')}</span>
                <div className="text-base font-black text-emerald-600 mt-0.5 truncate">
                  {formatIndianCompact(previewAuditData.executiveSummary.totalCashCollected)}
                </div>
              </div>

              <div className="p-3 bg-red-50 rounded-xl border border-red-200">
                <span className="text-[10px] font-bold text-red-700 uppercase">{i18n.t('pending_due')}</span>
                <div className="text-base font-black text-red-600 mt-0.5 truncate">
                  {formatIndianCompact(previewAuditData.executiveSummary.totalOutstandingDue)}
                </div>
              </div>

              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200">
                <span className="text-[10px] font-bold text-amber-800 uppercase">{i18n.t('est_net_profit')}</span>
                <div className="text-base font-black text-amber-900 mt-0.5 truncate">
                  {formatIndianCompact(previewAuditData.executiveSummary.netEstimatedEarnings)}
                </div>
              </div>
            </div>

            {/* Breakdown summary notes */}
            <div className="text-[11px] text-slate-500 flex items-center justify-between pt-1 border-t border-slate-200">
              <span>Section 2: {previewAuditData.inventoryPerformance.length} Products Tracked</span>
              <span>Section 3: {previewAuditData.customerAudit.length} Customer Ledgers</span>
              <span>Section 4: {previewAuditData.transactionsLog.length} Chronological Logs</span>
            </div>
          </div>

          {/* Action Trigger Button: Multi-Page Comprehensive PDF Audit Dossier */}
          <button
            type="button"
            disabled={isGeneratingAudit}
            onClick={handleDownloadAnnualReport}
            className="w-full py-3.5 bg-slate-900 hover:bg-slate-800 active:scale-98 text-white rounded-2xl font-black text-xs flex items-center justify-center gap-2 shadow-md transition-all disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-4 h-4 text-orange-400" />
            <span>
              {isGeneratingAudit ? 'Compiling Audit Dossier...' : 'Download Annual Business Report'}
            </span>
          </button>
        </div>

        {/* DAILY CLOSING SUMMARY SLIP (80mm Thermal Slip) */}
        <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Printer className="w-5 h-5 text-indigo-600" />
              <h3 className="font-black text-base text-slate-900">
                {i18n.t('daily_closing_slip')}
              </h3>
            </div>
            <span className="text-[11px] font-bold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full flex items-center gap-1.5 shrink-0">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <span>{new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</span>
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-center">
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
              <div className="text-xs text-slate-400 font-bold uppercase">Opening</div>
              <div className="text-base font-black text-slate-800 mt-0.5">
                {currencySymbol}{dailyClosing.openingBalance.toLocaleString()}
              </div>
            </div>
            <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-100">
              <div className="text-xs text-emerald-700 font-bold uppercase">Cash In (+)</div>
              <div className="text-base font-black text-emerald-600 mt-0.5">
                +{currencySymbol}{dailyClosing.totalCashReceived.toLocaleString()}
              </div>
            </div>
            <div className="p-3 bg-red-50 rounded-xl border border-red-100">
              <div className="text-xs text-red-700 font-bold uppercase">Credit Out (-)</div>
              <div className="text-base font-black text-red-600 mt-0.5">
                -{currencySymbol}{dailyClosing.totalCreditGiven.toLocaleString()}
              </div>
            </div>
            <div className="p-3 bg-blue-50 rounded-xl border border-blue-100">
              <div className="text-xs text-blue-700 font-bold uppercase">Closing Balance</div>
              <div className="text-base font-black text-blue-700 mt-0.5">
                {currencySymbol}{dailyClosing.netClosingBalance.toLocaleString()}
              </div>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={handleGenerateClosingSlip}
              className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 active:scale-98 text-white rounded-2xl font-black text-xs flex items-center justify-center gap-2 shadow-md shadow-indigo-600/20 transition-all cursor-pointer"
            >
              <Receipt className="w-4 h-4 text-indigo-200" />
              <span>Download 80mm Closing Slip (PDF)</span>
            </button>
          </div>
        </div>

        {/* DATABASE BACKUP & RESTORE ACTION CARDS (NO OVERFLOW) */}
        <div className="bg-white rounded-xl p-5 sm:p-6 border border-[#E2E8F0] shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <Database className="w-5 h-5 text-[#EA580C]" />
            <h3 className="font-extrabold text-base text-[#0F172A]">
              Encrypted Data Backup & Restore
            </h3>
          </div>
          <p className="text-xs text-[#64748B] leading-relaxed">
            Keep your store ledgers, customer passbooks, and inventory secure with offline encrypted data files.
          </p>

          <div className="space-y-3.5">
            {/* Card 1: Backup Data */}
            <div className="p-4 rounded-2xl bg-orange-50/50 border border-orange-100 flex flex-col space-y-3">
              <div>
                <h4 className="font-bold text-sm text-[#0F172A]">{i18n.t('backup_data')}</h4>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Save a local copy of your accounts, inventory, and sales
                </p>
              </div>

              {/* Full-width button row with two equal-sized flex-1 buttons */}
              <div className="flex flex-col sm:flex-row items-stretch gap-2.5 w-full">
                <button
                  type="button"
                  onClick={handleBackupDatabase}
                  className="flex-1 min-w-0 py-2.5 px-4 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs active:scale-98 transition-all"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span className="truncate">Download Backup</span>
                </button>

                <button
                  type="button"
                  onClick={handleNativeShareBackup}
                  className="flex-1 min-w-0 py-2.5 px-4 rounded-xl bg-white hover:bg-slate-50 border border-[#CBD5E1] text-[#0F172A] font-bold text-xs flex items-center justify-center gap-2 shadow-2xs active:scale-98 transition-all"
                >
                  <Share2 className="w-4 h-4 shrink-0 text-[#EA580C]" />
                  <span className="truncate">Share to Drive/WhatsApp</span>
                </button>
              </div>
            </div>

            {/* Card 2: Restore Data */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-[#E2E8F0] flex flex-col space-y-3">
              <div>
                <h4 className="font-bold text-sm text-[#0F172A]">{i18n.t('restore_data')}</h4>
                <p className="text-xs text-[#64748B] mt-0.5">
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
                className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-100 border border-[#CBD5E1] text-[#0F172A] font-bold text-xs flex items-center justify-center gap-2 active:scale-98 transition-all shadow-2xs"
              >
                <Upload className="w-4 h-4 text-[#EA580C]" />
                <span>Select Backup File</span>
              </button>
            </div>
          </div>
        </div>

        {/* CSV EXPORTS */}
        <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm space-y-3">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
            <h3 className="font-black text-base text-slate-900">
              Export Excel / CSV Spreadsheets
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
            <button
              onClick={() => exportTransactionsToCsv(transactions, customerMap)}
              className="flex items-center justify-center gap-2 p-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-bold active:scale-95 transition-all"
            >
              <Download className="w-4 h-4 text-emerald-600" />
              <span>All Transactions CSV</span>
            </button>

            <button
              onClick={() => exportCustomersToCsv(customers)}
              className="flex items-center justify-center gap-2 p-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-bold active:scale-95 transition-all"
            >
              <Download className="w-4 h-4 text-blue-600" />
              <span>Customer Dues CSV</span>
            </button>

            <button
              onClick={() => exportProductsToCsv(products)}
              className="flex items-center justify-center gap-2 p-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-bold active:scale-95 transition-all"
            >
              <Download className="w-4 h-4 text-amber-600" />
              <span>Stock Inventory CSV</span>
            </button>
          </div>
        </div>

        {/* MAINTENANCE UTILITIES */}
        <div className="bg-white rounded-xl p-4 border border-slate-200/90 shadow-2xs space-y-3">
          <div className="text-xs font-black uppercase tracking-wider text-slate-800">
            Quick Maintenance
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleResetSampleData}
              className="p-3 rounded-2xl border border-slate-200 bg-slate-50/60 hover:bg-slate-100 text-slate-800 flex flex-col items-center justify-center gap-1.5 active:scale-95 transition-all text-center cursor-pointer"
            >
              <Database className="w-4 h-4 text-[#EA580C]" />
              <span className="text-xs font-bold leading-tight">Load Sample Data</span>
              <span className="text-[9px] text-slate-400">Add demo store records</span>
            </button>

            <button
              type="button"
              onClick={handleClearAll}
              className="p-3 rounded-2xl border border-rose-200 bg-rose-50/40 hover:bg-rose-100/60 text-rose-700 flex flex-col items-center justify-center gap-1.5 active:scale-95 transition-all text-center cursor-pointer"
            >
              <Trash2 className="w-4 h-4 text-rose-600" />
              <span className="text-xs font-bold leading-tight">Clear All Data</span>
              <span className="text-[9px] text-rose-400">Wipe local accounts</span>
            </button>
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
