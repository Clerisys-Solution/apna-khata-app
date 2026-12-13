import React, { useState, useMemo } from 'react';
import {
  ArrowLeft,
  Building2,
  Plus,
  Search,
  Phone,
  MessageCircle,
  FileText,
  Calendar,
  Clock,
  ArrowUpRight,
  ArrowDownLeft,
  CheckCircle2,
  Trash2,
  Edit2,
  PlusCircle,
  Download,
  AlertTriangle,
  Receipt,
  CreditCard,
  UserCheck,
  BarChart3,
  TrendingDown,
  TrendingUp,
  ShoppingBag,
  MapPin,
  MoreVertical,
} from 'lucide-react';
import {
  Supplier,
  SupplierTransaction,
  SupplierWithBalance,
  BusinessProfile,
} from '../types';
import { LocalKhataStorage } from '../services/storage';
import { SupplierSummaryCards } from './SupplierSummaryCards';
import { SupplierListTile } from './SupplierListTile';
import { StatementIntervalModal } from './StatementIntervalModal';
import { ExportFormatModal } from './ExportFormatModal';
import { exportSupplierCsv as generateSupplierCsv } from '../services/csvExport';
import { ExportService } from '../services/exportService';
import { generateSupplierPdfStatement, generateVendorSummaryPdf } from '../services/pdfReport';
import { UniversalExportModal, ExportPeriodType, ExportFormatType, getDateRangeFromPeriod } from './UniversalExportModal';
import { UnifiedSegmentedTabBar } from './UnifiedSegmentedTabBar';
import { SupplierModal } from './SupplierModal';
import { VendorAnalyticsCards, CategorySpend, TrendPoint } from './VendorAnalyticsCards';
import { i18n, i18nService, NumberFormatter } from '../services/i18n';
import { TimeAnalyticsService, TimeHorizon } from '../services/timeAnalyticsService';
import { RealtimeBarChartCard } from './RealtimeBarChartCard';
import { ConfirmActionModal } from './ConfirmActionModal';

interface SupplierKhataScreenProps {
  onBack?: () => void;
  profile: BusinessProfile;
  currencySymbol?: string;
}

export const SupplierKhataScreen: React.FC<SupplierKhataScreenProps> = ({
  onBack,
  profile,
  currencySymbol = '₹',
}) => {
  // Navigation: Ledger vs Analytics
  const [activeTab, setActiveTab] = useState<'LEDGER' | 'ANALYTICS'>('LEDGER');

  // Time Analytics Horizon
  const [selectedHorizon, setSelectedHorizon] = useState<TimeHorizon>('TODAY');
  const [analyticsCustomStart, setAnalyticsCustomStart] = useState<string>('');
  const [analyticsCustomEnd, setAnalyticsCustomEnd] = useState<string>('');

  const [suppliers, setSuppliers] = useState<SupplierWithBalance[]>(() =>
    LocalKhataStorage.getSuppliersWithBalances()
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [filterChip, setFilterChip] = useState<'ALL' | 'ONLY_DUES' | 'SETTLED'>('ALL');

  // Selected supplier for detail passbook modal
  const [selectedSupplier, setSelectedSupplier] = useState<SupplierWithBalance | null>(null);

  // Modals
  const [showAddSupplierModal, setShowAddSupplierModal] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [statementModalSupplier, setStatementModalSupplier] = useState<SupplierWithBalance | null>(null);
  const [exportTargetSupplier, setExportTargetSupplier] = useState<SupplierWithBalance | null>(null);
  const [showFullReportExportModal, setShowFullReportExportModal] = useState(false);
  const [isUniversalExportOpen, setIsUniversalExportOpen] = useState(false);
  const [showDetailMenu, setShowDetailMenu] = useState(false);
  const [supplierPendingDelete, setSupplierPendingDelete] = useState<SupplierWithBalance | null>(null);
  const [deleteWarningDuesSupplier, setDeleteWarningDuesSupplier] = useState<SupplierWithBalance | null>(null);
  const [confirmModalConfig, setConfirmModalConfig] = useState<{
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
    onConfirm: () => {},
  });
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const [showTransactionModal, setShowTransactionModal] = useState(false);
  const [txType, setTxType] = useState<'PURCHASE' | 'PAYMENT'>('PURCHASE');
  const [txTargetSupplier, setTxTargetSupplier] = useState<SupplierWithBalance | null>(null);

  // Supplier Form state
  const [name, setName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [notes, setNotes] = useState('');

  // Transaction Form state
  const [txAmount, setTxAmount] = useState('');
  const [txDate, setTxDate] = useState(new Date().toISOString().slice(0, 10));
  const [txDueDate, setTxDueDate] = useState('');
  const [txInvoiceNumber, setTxInvoiceNumber] = useState('');
  const [txPaymentMode, setTxPaymentMode] = useState<
    'CASH' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE' | 'OTHER'
  >('UPI');
  const [txNote, setTxNote] = useState('');
  const [txItemsSummary, setTxItemsSummary] = useState('');

  const refreshSuppliers = () => {
    const list = LocalKhataStorage.getSuppliersWithBalances();
    setSuppliers(list);
    if (selectedSupplier) {
      const refreshed = list.find(s => s.id === selectedSupplier.id);
      setSelectedSupplier(refreshed || null);
    }
  };

  const formatCurrency = (amt: number) => {
    return NumberFormatter.formatCurrency(amt, currencySymbol);
  };

  // KPI calculations
  const totalPayables = suppliers.reduce(
    (sum, s) => sum + (s.balanceDue > 0 ? s.balanceDue : 0),
    0
  );
  const totalPurchases = suppliers.reduce((sum, s) => sum + s.totalPurchases, 0);
  const totalPaymentsMade = suppliers.reduce((sum, s) => sum + s.totalPaid, 0);
  const suppliersWithDuesCount = suppliers.filter(s => s.balanceDue > 0).length;

  // Filtered Suppliers
  const filteredSuppliers = suppliers.filter(s => {
    if (filterChip === 'ONLY_DUES' && s.balanceDue <= 0) return false;
    if (filterChip === 'SETTLED' && s.balanceDue > 0) return false;
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      (s.companyName && s.companyName.toLowerCase().includes(q)) ||
      s.phone.includes(q) ||
      (s.gstNumber && s.gstNumber.toLowerCase().includes(q))
    );
  });

  // --- ANALYTICS DATA AGGREGATION ---
  const allSupplierTxs = LocalKhataStorage.getSupplierTransactions();

  // Real-time time horizon analytics computation
  const timeMetrics = useMemo(() => {
    return TimeAnalyticsService.getMetrics(selectedHorizon, analyticsCustomStart, analyticsCustomEnd);
  }, [selectedHorizon, analyticsCustomStart, analyticsCustomEnd, suppliers, allSupplierTxs]);

  // 1. Supplier payables ranking
  const sortedSuppliersByPayable = [...suppliers].sort(
    (a, b) => b.balanceDue - a.balanceDue
  );

  // 2. Category Spend Breakdown
  const categoryMap: { [cat: string]: number } = {
    'Grains & Flour': 0,
    'Edible Oils': 0,
    'Packaging & Bags': 0,
    'Dairy & Provisions': 0,
    'General Supplies': 0,
  };

  allSupplierTxs
    .filter(t => t.type === 'PURCHASE')
    .forEach(t => {
      const text = `${t.note || ''} ${t.itemsSummary || ''}`.toLowerCase();
      const amt = Number(t.amount) || 0;
      if (
        text.includes('flour') ||
        text.includes('grain') ||
        text.includes('rice') ||
        text.includes('wheat') ||
        text.includes('sugar') ||
        text.includes('salt')
      ) {
        categoryMap['Grains & Flour'] += amt;
      } else if (
        text.includes('oil') ||
        text.includes('ghee') ||
        text.includes('mustard') ||
        text.includes('sunflower')
      ) {
        categoryMap['Edible Oils'] += amt;
      } else if (
        text.includes('bag') ||
        text.includes('pack') ||
        text.includes('plastic') ||
        text.includes('box') ||
        text.includes('roll')
      ) {
        categoryMap['Packaging & Bags'] += amt;
      } else if (
        text.includes('butter') ||
        text.includes('milk') ||
        text.includes('dairy') ||
        text.includes('cheese')
      ) {
        categoryMap['Dairy & Provisions'] += amt;
      } else {
        categoryMap['General Supplies'] += amt;
      }
    });

  const CATEGORY_COLORS = ['#EA580C', '#10B981', '#6366F1', '#F59E0B', '#8B5CF6'];

  const categorySpendData = Object.entries(categoryMap)
    .filter(([_, val]) => val > 0)
    .map(([name, value], index) => ({
      name,
      value,
      color: CATEGORY_COLORS[index % CATEGORY_COLORS.length],
    }));

  const totalProcurementSpend = categorySpendData.reduce((acc, c) => acc + c.value, 0);

  // 3. Monthly Expenditure Trends (Purchases vs Payments)
  const monthlyDataMap: {
    [monthKey: string]: { month: string; purchases: number; payments: number; timestamp: number };
  } = {};

  allSupplierTxs.forEach(t => {
    const d = new Date(t.date);
    const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const monthLabel = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });

    if (!monthlyDataMap[monthKey]) {
      monthlyDataMap[monthKey] = {
        month: monthLabel,
        purchases: 0,
        payments: 0,
        timestamp: new Date(d.getFullYear(), d.getMonth(), 1).getTime(),
      };
    }

    const amt = Number(t.amount) || 0;
    if (t.type === 'PURCHASE') {
      monthlyDataMap[monthKey].purchases += amt;
    } else {
      monthlyDataMap[monthKey].payments += amt;
    }
  });

  const rawMonthlyList = Object.values(monthlyDataMap).sort(
    (a, b) => a.timestamp - b.timestamp
  );

  const analyticsCategories: CategorySpend[] = categorySpendData.length > 0
    ? categorySpendData.map(c => ({
        name: c.name,
        amount: c.value,
        color: c.color,
        percentage: totalProcurementSpend > 0 ? Math.round((c.value / totalProcurementSpend) * 100) : 0,
      }))
    : [];

  const analyticsTrendData: TrendPoint[] = rawMonthlyList.length > 0
    ? rawMonthlyList.slice(-3).map(d => ({
        month: d.month,
        billed: d.purchases,
        cleared: d.payments,
      }))
    : [];

  // Supplier CRUD
  const handleOpenAddSupplier = () => {
    setEditingSupplier(null);
    setName('');
    setCompanyName('');
    setPhone('');
    setAddress('');
    setGstNumber('');
    setNotes('');
    setShowAddSupplierModal(true);
  };

  const handleOpenEditSupplier = (s: Supplier, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingSupplier(s);
    setName(s.name);
    setCompanyName(s.companyName || '');
    setPhone(s.phone);
    setAddress(s.address || '');
    setGstNumber(s.gstNumber || '');
    setNotes(s.notes || '');
    setShowAddSupplierModal(true);
  };

  const handleSaveSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    if (editingSupplier) {
      LocalKhataStorage.updateSupplier(editingSupplier.id, {
        name: name.trim(),
        companyName: companyName.trim() || undefined,
        phone: phone.trim() || '0000000000',
        address: address.trim() || undefined,
        gstNumber: gstNumber.trim() || undefined,
        notes: notes.trim() || undefined,
      });
    } else {
      LocalKhataStorage.addSupplier({
        name: name.trim(),
        companyName: companyName.trim() || undefined,
        phone: phone.trim() || '0000000000',
        address: address.trim() || undefined,
        gstNumber: gstNumber.trim() || undefined,
        notes: notes.trim() || undefined,
      });
    }

    setShowAddSupplierModal(false);
    refreshSuppliers();
  };

  const handleDeleteSupplier = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const target = suppliers.find(s => s.id === id) || (selectedSupplier?.id === id ? selectedSupplier : null);
    if (!target) return;

    // Always open confirmation modal directly, bypassing any balance block
    setSupplierPendingDelete(target);
  };

  const confirmDeleteSupplierPermanently = (supplier: SupplierWithBalance) => {
    LocalKhataStorage.deleteSupplier(supplier.id);
    if (selectedSupplier && selectedSupplier.id === supplier.id) {
      setSelectedSupplier(null);
    }
    setSupplierPendingDelete(null);
    refreshSuppliers();
    showToast(`${supplier.name} deleted successfully.`);
  };

  // Transaction Handler
  const handleOpenTransaction = (
    supplier: SupplierWithBalance,
    type: 'PURCHASE' | 'PAYMENT',
    e?: React.MouseEvent
  ) => {
    if (e) e.stopPropagation();
    setTxTargetSupplier(supplier);
    setTxType(type);
    setTxAmount('');
    setTxDate(new Date().toISOString().slice(0, 10));
    setTxDueDate('');
    setTxInvoiceNumber('');
    setTxPaymentMode(type === 'PAYMENT' ? 'UPI' : 'OTHER');
    setTxNote('');
    setTxItemsSummary('');
    setShowTransactionModal(true);
  };

  const handleSaveTransaction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!txTargetSupplier) return;
    const amt = parseFloat(txAmount);
    if (!amt || amt <= 0) return;

    LocalKhataStorage.addSupplierTransaction({
      supplierId: txTargetSupplier.id,
      type: txType,
      amount: amt,
      date: new Date(txDate).toISOString(),
      dueDate: txDueDate ? new Date(txDueDate).toISOString() : undefined,
      invoiceNumber: txInvoiceNumber.trim() || undefined,
      paymentMode: txPaymentMode,
      note: txNote.trim() || (txType === 'PURCHASE' ? 'Stock Purchase Bill' : 'Vendor Payment'),
      itemsSummary: txItemsSummary.trim() || undefined,
    });

    setShowTransactionModal(false);
    refreshSuppliers();
  };

  const handleDeleteTransaction = (txId: string) => {
    setConfirmModalConfig({
      isOpen: true,
      title: 'Delete Transaction?',
      description: 'Are you sure you want to delete this supplier transaction record permanently?',
      confirmLabel: 'Delete',
      isDestructive: true,
      onConfirm: () => {
        LocalKhataStorage.deleteSupplierTransaction(txId);
        refreshSuppliers();
      },
    });
  };

  const handleWhatsAppStatement = (s: SupplierWithBalance, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const cleanPhone = s.phone.replace(/[^0-9]/g, '');
    const phoneWithCountry = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    const balanceStr = formatCurrency(s.balanceDue);

    const message = encodeURIComponent(
      `🙏 *Namaste ${s.name} Ji* (${s.companyName || 'Vendor'})\n\n` +
        `Here is the account statement from *${profile.businessName}*:\n` +
        `• Total Purchases: ${formatCurrency(s.totalPurchases)}\n` +
        `• Total Payments Made: ${formatCurrency(s.totalPaid)}\n` +
        `• *Current Balance Payable: ${balanceStr}*\n\n` +
        `Thank you for your continuous supply & partnership!`
    );

    window.open(`https://wa.me/${phoneWithCountry}?text=${message}`, '_blank');
  };

  const handleDownloadSupplierCsv = (s: SupplierWithBalance) => {
    const sTxs = LocalKhataStorage.getSupplierTransactions().filter(t => t.supplierId === s.id);
    const filename = generateSupplierCsv(s, sTxs);
    showToast(`Downloaded spreadsheet: ${filename}`);
  };

  const exportSupplierCsv = () => {
    const headers = [
      'Supplier Name',
      'Company',
      'Phone',
      'GSTIN',
      'Total Purchases',
      'Total Paid',
      'Balance Due',
    ];
    const rows = suppliers.map(s => [
      `"${s.name.replace(/"/g, '""')}"`,
      `"${(s.companyName || '').replace(/"/g, '""')}"`,
      s.phone,
      s.gstNumber || '',
      s.totalPurchases,
      s.totalPaid,
      s.balanceDue,
    ]);

    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const filename = `supplier_khata_${new Date().toISOString().slice(0, 10)}.csv`;
    ExportService.exportFile({
      filename,
      mimeType: 'text/csv;charset=utf-8;',
      data: '\uFEFF' + csvContent,
      isBase64: false,
      title: 'Supplier Khata Report',
    });
    showToast('Exported full supplier summary CSV');
  };

  const handleUniversalExportConfirm = async (config: {
    period: ExportPeriodType;
    format: ExportFormatType;
    startDate?: string;
    endDate?: string;
  }) => {
    const { start, end } = getDateRangeFromPeriod(config.period, config.startDate, config.endDate);
    const rangeLabel = config.period === 'CUSTOM'
      ? `${config.startDate || ''}_to_${config.endDate || ''}`
      : config.period;

    if (config.format === 'PDF') {
      if (selectedSupplier) {
        const sTxs = LocalKhataStorage.getSupplierTransactions()
          .filter(t => t.supplierId === selectedSupplier.id)
          .filter(t => {
            const time = new Date(t.date).getTime();
            return time >= start.getTime() && time <= end.getTime();
          });
        await generateSupplierPdfStatement(selectedSupplier, sTxs, profile, rangeLabel);
        showToast(`Vendor statement PDF exported for ${selectedSupplier.name}`);
      } else {
        await generateVendorSummaryPdf(suppliers, profile, rangeLabel);
        showToast('Vendor Dues summary PDF exported');
      }
    } else {
      // CSV Export
      const allTxs = LocalKhataStorage.getSupplierTransactions().filter(t => {
        const time = new Date(t.date).getTime();
        return time >= start.getTime() && time <= end.getTime();
      });

      const suppMap = suppliers.reduce((acc, s) => {
        acc[s.id] = s;
        return acc;
      }, {} as Record<string, SupplierWithBalance>);

      const targetTxs = selectedSupplier 
        ? allTxs.filter(t => t.supplierId === selectedSupplier.id)
        : allTxs;

      const headers = ['Date', 'Vendor', 'Bill No', 'Total Paid', 'Balance Due'];
      const rows = targetTxs.map(t => {
        const s = suppMap[t.supplierId];
        const sName = s?.name || (selectedSupplier?.name || 'Vendor');
        const dateStr = new Date(t.date).toLocaleDateString('en-IN');
        const billNo = t.invoiceNumber || '-';
        const paidAmt = t.type === 'PAYMENT' ? t.amount : 0;
        const dueAmt = s?.balanceDue || 0;
        return [
          `"${dateStr}"`,
          `"${sName.replace(/"/g, '""')}"`,
          `"${billNo.replace(/"/g, '""')}"`,
          paidAmt,
          dueAmt,
        ];
      });

      const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
      const filename = `vendor_procurement_${rangeLabel.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.csv`;
      await ExportService.exportFile({
        filename,
        mimeType: 'text/csv;charset=utf-8;',
        data: '\uFEFF' + csvContent,
        isBase64: false,
        title: 'Vendor Procurement Sheet',
      });
      showToast('Vendor procurement CSV exported');
    }
  };

  // Selected supplier transactions
  const selectedSupplierTransactions = selectedSupplier
    ? LocalKhataStorage.getSupplierTransactions()
        .filter(t => t.supplierId === selectedSupplier.id)
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    : [];

  return (
    <div className="flex flex-col h-full bg-[#F8FAFC] min-h-[calc(100vh-140px)] pb-32">
      {/* ======================================================== */}
      {/* TOP HEADER SCAFFOLD (RULE A: <= 3 ACTIONS)               */}
      {/* ======================================================== */}
      <div className="bg-white border-b border-[#E2E8F0] sticky top-0 z-30 shadow-[0_2px_8px_rgba(0,0,0,0.02)]">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0F172A] transition-colors"
                title="Go back"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <div>
              <h2 className="font-bold text-lg text-[#0F172A] leading-tight">
                {i18n.t('vendor_dues')}
              </h2>
              <p className="text-xs text-[#DC2626] font-semibold">
                {suppliers.length} vendors • {formatCurrency(totalPayables)} total payables
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (suppliers.length === 0) {
                  showToast('No supplier data available to export');
                  return;
                }
                setIsUniversalExportOpen(true);
              }}
              title="Export Report"
              className="px-3 py-2 rounded-xl bg-[#F8FAFC] hover:bg-slate-100 text-[#0F172A] border border-[#CBD5E1] transition-all flex items-center gap-1.5 text-xs font-semibold active:scale-95 shadow-2xs"
            >
              <Download className="w-4 h-4 text-[#0F172A]" />
              <span className="hidden sm:inline">Export Report</span>
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto w-full px-4 pt-3.5 pb-32 space-y-3.5">
        {/* UnifiedSegmentedTabBar: guaranteed 14px clearance from AppBar divider */}
        <UnifiedSegmentedTabBar
          activeTabId={activeTab}
          onTabChange={id => setActiveTab(id as 'LEDGER' | 'ANALYTICS')}
          tabs={[
            {
              id: 'LEDGER',
              label: `Vendors & Ledgers (${suppliers.length})`,
              icon: <Building2 className="w-4 h-4" />,
            },
            {
              id: 'ANALYTICS',
              label: i18n.t('stock_buys'),
              icon: <BarChart3 className="w-4 h-4" />,
            },
          ]}
        />

        {/* ======================================================== */}
        {/* TAB 2: ANALYTICS & PROCUREMENT DASHBOARD                 */}
        {/* ======================================================== */}
        {activeTab === 'ANALYTICS' ? (
          <div className="space-y-4 animate-slide-fade-up">
            {/* TIME HORIZON SELECTOR */}
            <div className="bg-white rounded-xl p-4 border border-[#E2E8F0] shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#EA580C]" />
                  <span className="text-xs font-black text-slate-800 uppercase tracking-wider">
                    Analytics Horizon
                  </span>
                </div>
                <span className="text-[11px] font-bold text-slate-500">
                  {selectedHorizon === 'TODAY' ? 'Real-time Today' :
                   selectedHorizon === 'TOMORROW' ? 'Upcoming Due Dates' :
                   selectedHorizon === 'THIS_MONTH' ? 'Current Month' :
                   selectedHorizon === 'THIS_YEAR' ? 'Full Fiscal Year' : 'Custom Interval'}
                </span>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1 pr-6">
                {[
                  { id: 'TODAY' as TimeHorizon, label: 'Today' },
                  { id: 'TOMORROW' as TimeHorizon, label: 'Tomorrow (Dues)' },
                  { id: 'THIS_MONTH' as TimeHorizon, label: 'Monthly' },
                  { id: 'THIS_YEAR' as TimeHorizon, label: 'Yearly' },
                  { id: 'CUSTOM' as TimeHorizon, label: 'Custom' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSelectedHorizon(tab.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black whitespace-nowrap transition-all ${
                      selectedHorizon === tab.id
                        ? 'bg-[#EA580C] text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {selectedHorizon === 'CUSTOM' && (
                <div className="pt-2 border-t border-slate-100 flex items-center gap-2 text-xs">
                  <div className="flex-1">
                    <label className="text-[10px] font-bold text-slate-500 block mb-1">Start Date</label>
                    <input
                      type="date"
                      value={analyticsCustomStart}
                      onChange={(e) => setAnalyticsCustomStart(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#EA580C]"
                    />
                  </div>
                  <div className="flex-1">
                    <label className="text-[10px] font-bold text-slate-500 block mb-1">End Date</label>
                    <input
                      type="date"
                      value={analyticsCustomEnd}
                      onChange={(e) => setAnalyticsCustomEnd(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#EA580C]"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* REAL-TIME DUAL-COLUMN SVG BAR CHART */}
            <RealtimeBarChartCard
              title={
                selectedHorizon === 'TODAY' ? "Today's Sales vs Purchases" :
                selectedHorizon === 'TOMORROW' ? "Tomorrow's Expected Dues vs Pipeline" :
                selectedHorizon === 'THIS_MONTH' ? "Monthly Performance & Procurement" :
                selectedHorizon === 'THIS_YEAR' ? "Annual Retail vs Stock Buys" :
                "Custom Period Financial Inflow vs Outflow"
              }
              subtitle="Real-time transaction inflow compared to vendor debits"
              bars={timeMetrics.chartBars}
              totalInflow={timeMetrics.totalSales}
              totalOutflow={timeMetrics.totalStockBuys}
            />

            {/* KPI STATS: 2-TIER RESPONSIVE SUMMARY METRICS (ZERO CLIPPING) */}
            <SupplierSummaryCards suppliers={suppliers} currencySymbol={currencySymbol} />

            {/* SECTION 1: TOTAL PAYABLE BALANCES PER SUPPLIER (CARD LIST) */}
            <div className="bg-white rounded-xl p-5 border border-[#E2E8F0] shadow-xs space-y-3">
              <div className="flex items-center justify-between mb-3 px-1">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-[#EA580C]" />
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">
                    {i18n.t('supplier_payable_dues')}
                  </h3>
                </div>
                <span className="text-[10px] font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">
                  By Highest Due
                </span>
              </div>

              <div className="space-y-2.5 pt-1">
                {sortedSuppliersByPayable.map((s, idx) => {
                  const hasDue = s.balanceDue > 0;
                  const debtPercent =
                    totalPayables > 0 ? Math.round((s.balanceDue / totalPayables) * 100) : 0;

                  return (
                    <div
                      key={s.id}
                      className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs mb-3"
                    >
                      {/* Row 1: Supplier Identity & Balance */}
                      <div className="flex items-start justify-between gap-2 mb-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-8 h-8 rounded-xl font-black text-xs flex items-center justify-center shrink-0 border ${
                              hasDue
                                ? 'bg-rose-50 text-rose-700 border-rose-100'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-100'
                            }`}
                          >
                            #{idx + 1}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-black text-sm text-slate-900 truncate">
                                {s.name}
                              </span>
                              {hasDue && (
                                <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold shrink-0">
                                  {debtPercent}% of Debt
                                </span>
                              )}
                            </div>
                            {!hasDue && (
                              <div className="text-[11px] text-slate-500 truncate mt-0.5">
                                {s.companyName || 'Vendor'} • {s.phone}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Due Amount Header */}
                        <div className="text-right shrink-0">
                          <div
                            className={`text-base font-black leading-none ${
                              hasDue ? 'text-rose-600' : 'text-emerald-700'
                            }`}
                          >
                            {hasDue ? formatCurrency(s.balanceDue) : 'Settled'}
                          </div>
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mt-1">
                            {hasDue ? 'You Owe' : 'Cleared'}
                          </span>
                        </div>
                      </div>

                      {/* Row 2: Clean Progress Bar (Isolated Row - Zero Text Collision) */}
                      {hasDue && (
                        <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden mb-3">
                          <div
                            className="bg-rose-500 h-full rounded-full transition-all duration-500"
                            style={{ width: `${Math.min(debtPercent, 100)}%` }}
                          />
                        </div>
                      )}

                      {/* Row 3: Action Buttons */}
                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => handleWhatsAppStatement(s)}
                          className="p-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100 active:scale-95 transition-all flex items-center gap-1.5 text-xs font-bold"
                          title="Send WhatsApp Reminder"
                        >
                          <MessageCircle className="w-4 h-4 text-emerald-600" />
                          <span className="text-xs">Remind</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedSupplier(s)}
                          className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 active:scale-95 transition-all shadow-xs"
                        >
                          Passbook
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* SECTION 2 & 3: PRODUCTION FINANCIAL DASHBOARD ANALYTICS CARDS */}
            <VendorAnalyticsCards
              totalSpend={totalProcurementSpend}
              categories={analyticsCategories}
              trendData={analyticsTrendData}
            />
          </div>
        ) : (
          /* ======================================================== */
          /* TAB 1: SUPPLIERS & LEDGERS                               */
          /* ======================================================== */
          <div className="space-y-4">
            {/* 2-TIER RESPONSIVE SUPPLIER SUMMARY METRICS (ZERO CLIPPING) */}
            <SupplierSummaryCards suppliers={suppliers} currencySymbol={currencySymbol} />

            {/* Search Bar & Filter Chips */}
            <div className="space-y-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search supplier name, company, phone, or GST..."
                  className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl bg-white border border-[#CBD5E1] shadow-xs focus:outline-none focus:ring-2 focus:ring-[#EA580C] font-medium text-[#0F172A] placeholder-[#64748B]"
                />
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {(
                  [
                    { id: 'ALL', label: `All Suppliers (${suppliers.length})` },
                    { id: 'ONLY_DUES', label: `Pending Dues (${suppliersWithDuesCount})` },
                    {
                      id: 'SETTLED',
                      label: `Settled (${suppliers.length - suppliersWithDuesCount})`,
                    },
                  ] as const
                ).map(chip => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setFilterChip(chip.id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all shrink-0 ${
                      filterChip === chip.id
                        ? 'bg-[#EA580C] text-white shadow-xs'
                        : 'bg-white text-[#334155] border border-[#CBD5E1] hover:bg-slate-50'
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Supplier Cards List with Staggered Entrance Animation */}
            {filteredSuppliers.length === 0 ? (
              <div className="bg-white rounded-xl p-8 text-center border border-[#E2E8F0] shadow-xs">
                <Building2 className="w-12 h-12 text-[#94A3B8] mx-auto mb-2" />
                <h4 className="font-extrabold text-base text-[#0F172A]">
                  {searchQuery ? 'No suppliers match your search' : 'No suppliers added yet'}
                </h4>
                <p className="text-xs text-[#64748B] mt-1 max-w-sm mx-auto">
                  {searchQuery
                    ? 'Try adjusting your search query or filter.'
                    : 'Keep track of vendor credit bills, payments, and purchase orders in one place.'}
                </p>
                <button
                  type="button"
                  onClick={handleOpenAddSupplier}
                  className="mt-4 px-5 py-2.5 bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-extrabold rounded-xl shadow-md shadow-orange-500/20 active:scale-95 transition-all"
                >
                  + Add First Supplier
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredSuppliers.map((s, idx) => (
                  <SupplierListTile
                    key={s.id}
                    index={idx + 1}
                    name={s.name}
                    category={s.companyName}
                    phone={s.phone}
                    balanceDue={s.balanceDue}
                    onOpenPassbook={() => setSelectedSupplier(s)}
                    onWhatsAppRemind={() => handleWhatsAppStatement(s)}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ======================================================== */}
      {/* SUPPLIER DETAIL PASSBOOK MODAL                           */}
      {/* ======================================================== */}
      {selectedSupplier && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-[#F8FAFC] rounded-xl max-w-2xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden animate-slide-fade-up border border-[#E2E8F0]">
            {/* Top AppBar / Modal Header */}
            <div className="p-4 sm:p-5 border-b border-[#E2E8F0] bg-white flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setSelectedSupplier(null)}
                  className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0F172A] transition-colors shrink-0"
                  title="Close"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div className="min-w-0">
                  <h3 className="font-extrabold text-base sm:text-lg text-[#0F172A] truncate">
                    {selectedSupplier.name}
                  </h3>
                  {selectedSupplier.companyName && (
                    <p className="text-xs text-[#64748B] truncate">
                      {selectedSupplier.companyName}
                    </p>
                  )}
                </div>
              </div>

              {/* Header Action Buttons: Phone, Edit, 3-Dot Options */}
              <div className="flex items-center gap-1.5 shrink-0">
                {selectedSupplier.phone && (
                  <button
                    type="button"
                    onClick={() => {
                      const clean = selectedSupplier.phone.replace(/[^0-9]/g, '');
                      window.open(`tel:${clean}`);
                    }}
                    title="Call Supplier"
                    className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#334155] transition-colors"
                  >
                    <Phone className="w-4 h-4" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={e => handleOpenEditSupplier(selectedSupplier, e)}
                  title="Edit Supplier"
                  className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#334155] transition-colors"
                >
                  <Edit2 className="w-4 h-4" />
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowDetailMenu(prev => !prev)}
                    title="More Options"
                    className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#334155] transition-colors"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>

                  {showDetailMenu && (
                    <div className="absolute right-0 top-full mt-1.5 w-48 bg-white rounded-2xl shadow-xl border border-slate-200 py-1.5 z-50 animate-in fade-in duration-100">
                      <button
                        type="button"
                        onClick={() => {
                          setShowDetailMenu(false);
                          setExportTargetSupplier(selectedSupplier);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs font-bold text-[#0F172A] hover:bg-slate-50 flex items-center gap-2"
                      >
                        <Download className="w-4 h-4 text-slate-500" />
                        <span>Export Passbook</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowDetailMenu(false);
                          handleWhatsAppStatement(selectedSupplier);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs font-bold text-emerald-700 hover:bg-emerald-50 flex items-center gap-2"
                      >
                        <MessageCircle className="w-4 h-4 text-emerald-600" />
                        <span>WhatsApp Passbook</span>
                      </button>
                      <div className="h-px bg-slate-100 my-1" />
                      <button
                        type="button"
                        onClick={() => {
                          setShowDetailMenu(false);
                          handleDeleteSupplier(selectedSupplier.id);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs font-bold text-rose-600 hover:bg-rose-50 flex items-center gap-2"
                      >
                        <Trash2 className="w-4 h-4 text-rose-500" />
                        <span>Delete Supplier</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Scrollable Passbook Body with Dedicated 16px Padding (Zero Header Collision!) */}
            <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
              {/* SUPPLIER META & STATUS BANNER (Guaranteed 0 Clipping!) */}
              <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-[#E2E8F0] shadow-xs space-y-3">
                {/* Row 1: Contact Details */}
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                  <div className="flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-[#64748B]" />
                    <span className="font-semibold">{selectedSupplier.phone || 'No phone'}</span>
                  </div>
                  {selectedSupplier.address && (
                    <>
                      <span className="text-slate-300">•</span>
                      <div className="flex items-center gap-1.5 min-w-0">
                        <MapPin className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                        <span className="truncate">{selectedSupplier.address}</span>
                      </div>
                    </>
                  )}
                  {selectedSupplier.gstNumber && (
                    <>
                      <span className="text-slate-300">•</span>
                      <span className="font-mono text-[11px] bg-slate-100 px-1.5 py-0.5 rounded text-slate-700">
                        GST: {selectedSupplier.gstNumber}
                      </span>
                    </>
                  )}
                </div>

                <div className="h-px bg-[#F1F5F9]" />

                {/* Row 2: Status Chip & Universal Export Trigger */}
                <div className="flex items-center justify-between gap-3">
                  {/* Status Pill */}
                  <div
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border ${
                      selectedSupplier.balanceDue <= 0
                        ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
                        : 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
                    }`}
                  >
                    {selectedSupplier.balanceDue <= 0 ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#047857]" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 text-[#DC2626]" />
                    )}
                    <span>
                      {selectedSupplier.balanceDue <= 0 ? 'Account Fully Settled' : 'Pending Dues'}
                    </span>
                  </div>

                  {/* Universal Export Button (Prompts PDF vs CSV) */}
                  <button
                    type="button"
                    onClick={() => setExportTargetSupplier(selectedSupplier)}
                    className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 text-[#0F172A] border border-[#CBD5E1] text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 shadow-2xs"
                  >
                    <Download className="w-3.5 h-3.5 text-orange-600" />
                    <span>Export Passbook</span>
                  </button>
                </div>
              </div>

              {/* VENDOR OUTSTANDING CARD: BRAND ORANGE GRADIENT (NO BLACK BACKGROUND) */}
              <div className="bg-gradient-to-r from-orange-600 to-amber-600 rounded-xl p-5 text-white shadow-md shadow-orange-500/15 mb-4">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-orange-100">
                    Net Outstanding to Vendor
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-xs text-[10px] font-black text-white">
                    {totalPayables > 0 ? Math.round((selectedSupplier.balanceDue / totalPayables) * 100) : 100}% of Debt
                  </span>
                </div>

                <div className="flex items-baseline justify-between">
                  <div className="text-3xl font-black tabular-nums tracking-tight">
                    {formatCurrency(selectedSupplier.balanceDue)}
                  </div>
                  <div className="text-right text-xs">
                    <div className="text-orange-100">Purchases: <span className="font-black text-white">{formatCurrency(selectedSupplier.totalPurchases)}</span></div>
                    <div className="text-orange-100">Paid: <span className="font-black text-white">{formatCurrency(selectedSupplier.totalPaid)}</span></div>
                  </div>
                </div>
              </div>

              {/* UNCLASHED ACTION BUTTONS (SINGLE + AND ↗ WITHOUT DUPLICATE SIGNS) */}
              <div className="grid grid-cols-2 gap-3 mb-4">
                <button
                  type="button"
                  onClick={() => handleOpenTransaction(selectedSupplier, 'PURCHASE')}
                  className="py-3 px-3 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-black rounded-2xl active:scale-95 transition-all flex items-center justify-center gap-1.5 shadow-2xs"
                >
                  <span className="text-sm leading-none">+</span>
                  <span>Record Purchase Bill</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenTransaction(selectedSupplier, 'PAYMENT')}
                  className="py-3 px-3 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-xs font-black rounded-2xl active:scale-95 transition-all flex items-center justify-center gap-1.5 shadow-2xs"
                >
                  <span className="text-sm leading-none">↗</span>
                  <span>Record Payment Made</span>
                </button>
              </div>

              {/* Transactions Log */}
              <div>
                <h4 className="font-extrabold text-sm text-[#0F172A] mb-2 flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-[#EA580C]" />
                  <span>Ledger Transactions History</span>
                </h4>

                {selectedSupplierTransactions.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[#64748B] bg-slate-50 rounded-2xl border border-slate-200">
                    No transactions recorded for this supplier yet.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden bg-white">
                    {selectedSupplierTransactions.map(tx => {
                      const isPurchase = tx.type === 'PURCHASE';
                      const dateStr = new Date(tx.date).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      });

                      return (
                        <div
                          key={tx.id}
                          className="p-3.5 flex items-center justify-between hover:bg-slate-50/80 transition-colors"
                        >
                          <div className="min-w-0 pr-3">
                            <div className="flex items-center gap-2">
                              <span
                                className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-md ${
                                  isPurchase
                                    ? 'bg-rose-100 text-rose-800'
                                    : 'bg-emerald-100 text-emerald-800'
                                }`}
                              >
                                {isPurchase ? 'Bill / Purchase' : 'Payment Made'}
                              </span>
                              <span className="text-xs text-[#64748B]">{dateStr}</span>
                              {tx.invoiceNumber && (
                                <span className="text-[11px] font-mono text-slate-500 bg-slate-100 px-1.5 py-0.2 rounded">
                                  #{tx.invoiceNumber}
                                </span>
                              )}
                            </div>

                            <p className="text-xs font-bold text-[#0F172A] mt-1">
                              {tx.note}
                            </p>
                            {tx.itemsSummary && (
                              <p className="text-[11px] text-[#64748B] mt-0.5">
                                Items: {tx.itemsSummary}
                              </p>
                            )}
                            {tx.paymentMode && (
                              <span className="text-[10px] text-slate-400 font-medium">
                                Mode: {tx.paymentMode}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <span
                              className={`text-base font-black ${
                                isPurchase ? 'text-rose-700' : 'text-emerald-700'
                              }`}
                            >
                              {isPurchase ? '+' : '-'} {formatCurrency(tx.amount)}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDeleteTransaction(tx.id)}
                              className="p-1.5 text-slate-300 hover:text-red-600 rounded-lg transition-colors"
                              title="Delete record"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* ADD / EDIT SUPPLIER MODAL                                */}
      {/* ======================================================== */}
      {/* ======================================================== */}
      {/* ADD / EDIT SUPPLIER MODAL                                */}
      {/* ======================================================== */}
      {showAddSupplierModal && (
        <SupplierModal
          supplierToEdit={editingSupplier as SupplierWithBalance | null}
          onClose={() => {
            setShowAddSupplierModal(false);
            setEditingSupplier(null);
          }}
          onSuccess={() => {
            setShowAddSupplierModal(false);
            setEditingSupplier(null);
            refreshSuppliers();
            showToast(editingSupplier ? 'Supplier updated successfully' : 'New supplier added to ledger');
          }}
        />
      )}

      {/* ======================================================== */}
      {/* RECORD TRANSACTION MODAL (PURCHASE OR PAYMENT)           */}
      {/* ======================================================== */}
      {showTransactionModal && txTargetSupplier && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 text-[#0F172A] shadow-2xl space-y-4 animate-slide-fade-up">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div>
                <h3 className="font-extrabold text-base text-[#0F172A]">
                  {txType === 'PURCHASE' ? 'Record Purchase Bill (You Owe)' : 'Record Payment Made (You Paid)'}
                </h3>
                <p className="text-xs text-[#64748B]">
                  Supplier: <strong>{txTargetSupplier.name}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTransactionModal(false)}
                className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center text-xs font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveTransaction} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">
                  Amount ({currencySymbol}) *
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  autoFocus
                  value={txAmount}
                  onChange={e => setTxAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3 py-2.5 text-lg font-black rounded-xl border border-[#CBD5E1] text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">
                    Bill / Entry Date
                  </label>
                  <input
                    type="date"
                    required
                    value={txDate}
                    onChange={e => setTxDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[#CBD5E1] text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">
                    Invoice / Bill #
                  </label>
                  <input
                    type="text"
                    value={txInvoiceNumber}
                    onChange={e => setTxInvoiceNumber(e.target.value)}
                    placeholder="e.g. PO-841"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[#CBD5E1] font-mono text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">
                  Payment Mode
                </label>
                <select
                  value={txPaymentMode}
                  onChange={e => setTxPaymentMode(e.target.value as any)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-[#CBD5E1] text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                >
                  <option value="UPI">UPI (Google Pay, PhonePe, Paytm)</option>
                  <option value="CASH">Cash</option>
                  <option value="BANK_TRANSFER">Bank Transfer (NEFT/IMPS)</option>
                  <option value="CHEQUE">Cheque</option>
                  <option value="OTHER">Credit / Vendor Account</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">
                  Items Purchased (Summary)
                </label>
                <input
                  type="text"
                  value={txItemsSummary}
                  onChange={e => setTxItemsSummary(e.target.value)}
                  placeholder="e.g. 50 bags Wheat Flour, 20 tins Cooking Oil"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-[#CBD5E1] text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">
                  Particulars / Note
                </label>
                <input
                  type="text"
                  value={txNote}
                  onChange={e => setTxNote(e.target.value)}
                  placeholder={txType === 'PURCHASE' ? 'Purchase order bill' : 'Settlement via UPI'}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-[#CBD5E1] text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                />
              </div>

              <div className="pt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowTransactionModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0F172A] font-bold text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`flex-1 py-2.5 rounded-xl text-white font-extrabold text-xs shadow-md active:scale-95 transition-all ${
                    txType === 'PURCHASE'
                      ? 'bg-rose-600 hover:bg-rose-700 shadow-rose-500/20'
                      : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-500/20'
                  }`}
                >
                  {txType === 'PURCHASE' ? 'Save Purchase Bill' : 'Record Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* FLOATING ACTION BUTTON: ANCHORED INSIDE MAX-W-MD CONTAINER */}
      {activeTab === 'LEDGER' && (
        <div className="fixed bottom-20 inset-x-0 z-30 flex justify-center pointer-events-none">
          <div className="w-full max-w-md relative flex justify-end px-4 pointer-events-none">
            <button
              type="button"
              onClick={handleOpenAddSupplier}
              className="pointer-events-auto h-12 px-5 bg-[#EA580C] hover:bg-[#F97316] text-white text-xs font-black rounded-2xl shadow-lg shadow-orange-500/30 active:scale-95 transition-all flex items-center gap-2 border border-orange-400/30 cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>{i18n.t('add_supplier').replace(/^\+\s*/, '')}</span>
            </button>
          </div>
        </div>
      )}

      {/* Universal Export Format Selector (Ask PDF vs CSV first) */}
      {showFullReportExportModal && (
        <ExportFormatModal
          title="Export Supplier Records"
          subtitle="Choose your preferred export format for supplier ledgers"
          entityName="All Suppliers Summary"
          entityType="SUPPLIER"
          onSelectPdf={() => {
            setShowFullReportExportModal(false);
            if (selectedSupplier) {
              setStatementModalSupplier(selectedSupplier);
            } else if (suppliers.length > 0) {
              setStatementModalSupplier(suppliers[0]);
            }
          }}
          onSelectCsv={() => {
            setShowFullReportExportModal(false);
            exportSupplierCsv();
          }}
          onClose={() => setShowFullReportExportModal(false)}
        />
      )}

      {exportTargetSupplier && (
        <ExportFormatModal
          party={exportTargetSupplier}
          partyType="SUPPLIER"
          onSelectPdf={() => {
            setStatementModalSupplier(exportTargetSupplier);
            setExportTargetSupplier(null);
          }}
          onSelectCsv={() => {
            handleDownloadSupplierCsv(exportTargetSupplier);
            setExportTargetSupplier(null);
          }}
          onClose={() => setExportTargetSupplier(null)}
        />
      )}

      {/* Supplier Statement Export Modal */}
      {statementModalSupplier && (
        <StatementIntervalModal
          type="SUPPLIER"
          target={statementModalSupplier}
          profile={profile}
          onClose={() => setStatementModalSupplier(null)}
        />
      )}

      {/* Universal Export Modal */}
      <UniversalExportModal
        isOpen={isUniversalExportOpen}
        title={selectedSupplier ? `Export ${selectedSupplier.name} Statement` : "Export Vendor & Stock Buys Report"}
        subtitle="Select timeframe and statement format"
        onClose={() => setIsUniversalExportOpen(false)}
        onConfirm={handleUniversalExportConfirm}
      />

      {/* Confirmation Modal Dialog for Supplier Deletion */}
      <ConfirmActionModal
        isOpen={!!supplierPendingDelete}
        title={supplierPendingDelete ? `Delete ${supplierPendingDelete.name}?` : 'Delete Supplier?'}
        description={
          supplierPendingDelete
            ? `Delete '${supplierPendingDelete.name}'? All transactions, purchase records, and associated balance calculations will be permanently erased.`
            : ''
        }
        confirmLabel="Permanently Delete"
        isDestructive={true}
        onConfirm={() => {
          if (supplierPendingDelete) {
            confirmDeleteSupplierPermanently(supplierPendingDelete);
          }
        }}
        onCancel={() => setSupplierPendingDelete(null)}
      />

      {/* Transaction Action Confirmation Modal */}
      <ConfirmActionModal
        isOpen={confirmModalConfig.isOpen}
        title={confirmModalConfig.title}
        description={confirmModalConfig.description}
        confirmLabel={confirmModalConfig.confirmLabel}
        isDestructive={confirmModalConfig.isDestructive}
        onConfirm={confirmModalConfig.onConfirm}
        onClose={() => setConfirmModalConfig(prev => ({ ...prev, isOpen: false }))}
      />

      {/* Toast Notification (Floating Emerald SnackBar) */}
      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-[#16A34A] text-white px-4 py-2.5 rounded-2xl shadow-xl text-xs font-bold flex items-center gap-2 border border-emerald-500 animate-in fade-in duration-150">
          <CheckCircle2 className="w-4 h-4 text-white shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
};
