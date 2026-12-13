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
  Download,
  AlertTriangle,
  Receipt,
  CreditCard,
  BarChart3,
  TrendingUp,
  PieChart,
  ShoppingBag,
  MapPin,
  MoreVertical,
  ExternalLink,
  X,
} from 'lucide-react';
import {
  Supplier,
  SupplierTransaction,
  SupplierWithBalance,
  BusinessProfile,
} from '../types';
import { LocalKhataStorage } from '../services/storage';
import { useDebouncedValue, useScalablePagedList, useInfiniteSentinel } from '../hooks/useScalableList';
import { toPaise, fromPaise, addPaise } from '../utils/currencyMath';
import { StatementIntervalModal } from './StatementIntervalModal';
import { ExportFormatModal } from './ExportFormatModal';
import { exportSupplierCsv as generateSupplierCsv } from '../services/csvExport';
import { ExportService } from '../services/exportService';
import { generateSupplierPdfStatement, generateVendorSummaryPdf } from '../services/pdfReport';
import { UniversalExportModal, ExportPeriodType, ExportFormatType, getDateRangeFromPeriod } from './UniversalExportModal';
import { UnifiedSegmentedTabBar } from './UnifiedSegmentedTabBar';
import { SupplierModal } from './SupplierModal';
import { RecordPurchaseModal } from './RecordPurchaseModal';
import { PurchaseBillDetailsModal } from './PurchaseBillDetailsModal';
import { i18n, NumberFormatter } from '../services/i18n';
import { ConfirmActionModal } from './ConfirmActionModal';
import { useModalScrollLock } from '../hooks/useModalScrollLock';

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
  // Navigation: Ledger vs Purchases
  const [activeTab, setActiveTab] = useState<'LEDGER' | 'PURCHASES'>('LEDGER');

  const [suppliers, setSuppliers] = useState<SupplierWithBalance[]>(() =>
    LocalKhataStorage.getSuppliersWithBalances()
  );

  // Tab 1 (Vendors) filters & scalable cursor pagination (50 per batch)
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSupplierSearch = useDebouncedValue(searchQuery, 250);
  const [filterChip, setFilterChip] = useState<'ALL' | 'ONLY_DUES' | 'SETTLED'>('ALL');
  const supplierPageSize = 50;

  // Tab 2 (Purchases) filters & scalable windowing (50 per batch)
  const [purchaseSearch, setPurchaseSearch] = useState('');
  const debouncedPurchaseSearch = useDebouncedValue(purchaseSearch, 250);
  const [purchaseFilter, setPurchaseFilter] = useState<'ALL' | 'PAID' | 'CREDIT'>('ALL');
  const [purchaseVisibleLimit, setPurchaseVisibleLimit] = useState(50);

  // Selected supplier for detail passbook modal
  const [selectedSupplier, setSelectedSupplier] = useState<SupplierWithBalance | null>(null);

  // Modals state
  const [showAddSupplierModal, setShowAddSupplierModal] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [statementModalSupplier, setStatementModalSupplier] = useState<SupplierWithBalance | null>(null);
  const [exportTargetSupplier, setExportTargetSupplier] = useState<SupplierWithBalance | null>(null);
  const [showFullReportExportModal, setShowFullReportExportModal] = useState(false);
  const [isUniversalExportOpen, setIsUniversalExportOpen] = useState(false);
  const [showDetailMenu, setShowDetailMenu] = useState(false);
  const [supplierPendingDelete, setSupplierPendingDelete] = useState<SupplierWithBalance | null>(null);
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

  // Transaction form state
  const [showTransactionModal, setShowTransactionModal] = useState(false);
  const [txType, setTxType] = useState<'PURCHASE' | 'PAYMENT'>('PURCHASE');
  const [txTargetSupplier, setTxTargetSupplier] = useState<SupplierWithBalance | null>(null);
  const [txAmount, setTxAmount] = useState('');
  const [txDate, setTxDate] = useState(new Date().toISOString().slice(0, 10));
  const [txDueDate, setTxDueDate] = useState('');
  const [txInvoiceNumber, setTxInvoiceNumber] = useState('');
  const [txPaymentMode, setTxPaymentMode] = useState<
    'CASH' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE' | 'OTHER'
  >('UPI');
  const [txNote, setTxNote] = useState('');
  const [txItemsSummary, setTxItemsSummary] = useState('');

  // Dedicated Record Stock Purchase Modal state
  const [showRecordPurchaseModal, setShowRecordPurchaseModal] = useState(false);
  const [purchaseModalSupplierId, setPurchaseModalSupplierId] = useState<string | undefined>(undefined);

  // Dedicated Purchase Bill Details Modal state
  const [selectedPurchaseTx, setSelectedPurchaseTx] = useState<SupplierTransaction | null>(null);
  const [selectedPurchaseSupplier, setSelectedPurchaseSupplier] = useState<SupplierWithBalance | null>(null);

  // Passbook transaction filter state
  const [passbookFilter, setPassbookFilter] = useState<'ALL' | 'PURCHASE' | 'PAYMENT'>('ALL');

  // Lock scrolling on desktop when any modal is open
  const isAnyModalOpen =
    !!selectedSupplier ||
    showAddSupplierModal ||
    showTransactionModal ||
    showRecordPurchaseModal ||
    !!selectedPurchaseTx ||
    isUniversalExportOpen ||
    showFullReportExportModal ||
    !!exportTargetSupplier ||
    !!statementModalSupplier ||
    !!supplierPendingDelete ||
    confirmModalConfig.isOpen;

  useModalScrollLock(isAnyModalOpen);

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

  // KPI calculations (exact integer paise)
  const totalPayables = fromPaise(
    suppliers.reduce((sum, s) => addPaise(sum, s.balanceDue > 0 ? toPaise(s.balanceDue) : 0), 0)
  );
  const totalPurchases = fromPaise(
    suppliers.reduce((sum, s) => addPaise(sum, toPaise(s.totalPurchases)), 0)
  );
  const totalPaymentsMade = fromPaise(
    suppliers.reduce((sum, s) => addPaise(sum, toPaise(s.totalPaid)), 0)
  );
  const suppliersWithDuesCount = suppliers.filter(s => s.balanceDue > 0).length;

  const {
    items: pagedDbSuppliers,
    totalCount: dbTotalSuppliers,
    hasMore: hasMoreSuppliers,
    isLoading: isLoadingSuppliers,
    loadMore: loadMoreSuppliers,
    sentinelRef: supplierSentinelRef,
  } = useScalablePagedList<SupplierWithBalance>(
    async (offset, limit) => {
      return LocalKhataStorage.getSuppliersPage({
        offset,
        limit,
        searchQuery: debouncedSupplierSearch,
      });
    },
    [debouncedSupplierSearch, suppliers.length, filterChip],
    supplierPageSize
  );

  // Filtered Suppliers for Tab 1
  const filteredSuppliers = useMemo(() => {
    const source = pagedDbSuppliers.length > 0 || debouncedSupplierSearch ? pagedDbSuppliers : suppliers;
    return source.filter(s => {
      if (filterChip === 'ONLY_DUES' && s.balanceDue <= 0) return false;
      if (filterChip === 'SETTLED' && s.balanceDue > 0) return false;
      const q = debouncedSupplierSearch.toLowerCase().trim();
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        (s.companyName && s.companyName.toLowerCase().includes(q)) ||
        s.phone.includes(q) ||
        (s.gstNumber && s.gstNumber.toLowerCase().includes(q))
      );
    });
  }, [pagedDbSuppliers, suppliers, filterChip, debouncedSupplierSearch]);

  const paginatedSuppliers = filteredSuppliers;

  // All Supplier Transactions
  const allSupplierTxs = useMemo(() => {
    return LocalKhataStorage.getSupplierTransactions();
  }, [suppliers, showTransactionModal]);

  // Supplier Map for quick name resolution
  const supplierMap = useMemo(() => {
    const map = new Map<string, SupplierWithBalance>();
    suppliers.forEach(s => map.set(s.id, s));
    return map;
  }, [suppliers]);

  // Purchase Transactions (Tab 2)
  const purchaseTxs = useMemo(() => {
    return allSupplierTxs
      .filter(t => t.type === 'PURCHASE')
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [allSupplierTxs]);

  const paidPurchasesCount = useMemo(() => {
    return purchaseTxs.filter(t => t.paymentMode && t.paymentMode !== 'OTHER').length;
  }, [purchaseTxs]);

  const creditPurchasesCount = useMemo(() => {
    return purchaseTxs.filter(t => !t.paymentMode || t.paymentMode === 'OTHER').length;
  }, [purchaseTxs]);

  // Filtered Purchases (250ms debounced search + 50-row infinite windowing)
  const filteredPurchases = useMemo(() => {
    return purchaseTxs.filter(t => {
      const isPaid = t.paymentMode && t.paymentMode !== 'OTHER';
      if (purchaseFilter === 'PAID' && !isPaid) return false;
      if (purchaseFilter === 'CREDIT' && isPaid) return false;

      const q = debouncedPurchaseSearch.toLowerCase().trim();
      if (!q) return true;

      const s = supplierMap.get(t.supplierId);
      const sName = (s?.name || '').toLowerCase();
      const sCompany = (s?.companyName || '').toLowerCase();
      const inv = (t.invoiceNumber || '').toLowerCase();
      const note = (t.note || '').toLowerCase();
      const items = (t.itemsSummary || '').toLowerCase();

      return (
        sName.includes(q) ||
        sCompany.includes(q) ||
        inv.includes(q) ||
        note.includes(q) ||
        items.includes(q)
      );
    });
  }, [purchaseTxs, purchaseFilter, debouncedPurchaseSearch, supplierMap]);

  const paginatedPurchases = filteredPurchases.slice(0, purchaseVisibleLimit);
  const purchaseSentinelRef = useInfiniteSentinel({
    hasMore: purchaseVisibleLimit < filteredPurchases.length,
    isLoading: false,
    onLoadMore: () => setPurchaseVisibleLimit(prev => prev + 50),
  });

  // --- ANALYTICS DATA AGGREGATION FOR ROW 2 ---
  // 1. Monthly Trends (Purchases vs Payments)
  const monthlyTrendData = useMemo(() => {
    const monthlyDataMap: {
      [monthKey: string]: { month: string; billed: number; cleared: number; timestamp: number };
    } = {};

    allSupplierTxs.forEach(t => {
      const d = new Date(t.date);
      const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const monthLabel = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });

      if (!monthlyDataMap[monthKey]) {
        monthlyDataMap[monthKey] = {
          month: monthLabel,
          billed: 0,
          cleared: 0,
          timestamp: new Date(d.getFullYear(), d.getMonth(), 1).getTime(),
        };
      }

      const amt = Number(t.amount) || 0;
      if (t.type === 'PURCHASE') {
        monthlyDataMap[monthKey].billed += amt;
      } else {
        monthlyDataMap[monthKey].cleared += amt;
      }
    });

    const list = Object.values(monthlyDataMap).sort((a, b) => a.timestamp - b.timestamp);
    return list.slice(-6); // Last 6 months
  }, [allSupplierTxs]);

  // 2. Category Spend Breakdown
  const categorySpendData = useMemo(() => {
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
    const totalProcurement = Object.values(categoryMap).reduce((a, b) => a + b, 0);

    return Object.entries(categoryMap)
      .filter(([_, val]) => val > 0)
      .map(([name, value], index) => ({
        name,
        value,
        color: CATEGORY_COLORS[index % CATEGORY_COLORS.length],
        percentage: totalProcurement > 0 ? Math.round((value / totalProcurement) * 100) : 0,
      }));
  }, [allSupplierTxs]);

  const totalProcurementSpend = useMemo(() => {
    return categorySpendData.reduce((acc, c) => acc + c.value, 0);
  }, [categorySpendData]);

  // Supplier CRUD
  const handleOpenAddSupplier = () => {
    setEditingSupplier(null);
    setShowAddSupplierModal(true);
  };

  const handleOpenEditSupplier = (s: Supplier, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingSupplier(s);
    setShowAddSupplierModal(true);
  };

  const handleDeleteSupplier = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const target =
      suppliers.find(s => s.id === id) || (selectedSupplier?.id === id ? selectedSupplier : null);
    if (!target) return;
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

  // Dedicated Stock Purchase Modal Handler
  const handleOpenRecordPurchase = (supplier?: SupplierWithBalance | null, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setPurchaseModalSupplierId(supplier?.id);
    setShowRecordPurchaseModal(true);
  };

  // Transaction Handler (for Payments & Legacy vouchers)
  const handleOpenTransaction = (
    supplier: SupplierWithBalance | null,
    type: 'PURCHASE' | 'PAYMENT',
    e?: React.MouseEvent,
    defaultAmount?: number,
    invoiceNumber?: string
  ) => {
    if (e) e.stopPropagation();
    if (type === 'PURCHASE') {
      handleOpenRecordPurchase(supplier);
      return;
    }

    if (!supplier && suppliers.length === 0) {
      showToast('Please add a supplier first before recording payments.');
      setShowAddSupplierModal(true);
      return;
    }

    const target = supplier || suppliers[0];
    setTxTargetSupplier(target);
    setTxType('PAYMENT');
    setTxAmount(defaultAmount && defaultAmount > 0 ? String(defaultAmount) : '');
    setTxDate(new Date().toISOString().slice(0, 10));
    setTxDueDate('');
    setTxInvoiceNumber(invoiceNumber || '');
    setTxPaymentMode('UPI');
    setTxNote(invoiceNumber ? `Payment for Bill #${invoiceNumber}` : '');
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
    const updatedSuppliers = LocalKhataStorage.getSuppliersWithBalances();
    setSuppliers(updatedSuppliers);
    if (selectedSupplier && selectedSupplier.id === txTargetSupplier.id) {
      const refreshed = updatedSuppliers.find(s => s.id === selectedSupplier.id);
      setSelectedSupplier(refreshed || null);
    }
    window.dispatchEvent(new Event('khata-data-changed'));
    showToast(txType === 'PURCHASE' ? 'Purchase bill recorded' : 'Vendor payment saved');
  };

  const handleDeleteTransaction = (txId: string) => {
    setConfirmModalConfig({
      isOpen: true,
      title: 'Delete Ledger Entry?',
      description: 'Are you sure you want to delete this supplier transaction record permanently? Balances will be recalculated.',
      confirmLabel: 'Delete Entry',
      isDestructive: true,
      onConfirm: () => {
        LocalKhataStorage.deleteSupplierTransaction(txId);
        const updatedSuppliers = LocalKhataStorage.getSuppliersWithBalances();
        setSuppliers(updatedSuppliers);
        if (selectedSupplier) {
          const refreshed = updatedSuppliers.find(s => s.id === selectedSupplier.id);
          setSelectedSupplier(refreshed || null);
        }
        window.dispatchEvent(new Event('khata-data-changed'));
        showToast('Ledger entry deleted and balances updated');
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
    const rangeLabel =
      config.period === 'CUSTOM'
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
        const sName = s?.name || selectedSupplier?.name || 'Vendor';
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

  // Selected supplier cursor-paginated Passbook transactions (50 per scroll batch)
  const {
    items: pagedPassbookTxs,
    hasMore: hasMorePassbookTxs,
    isLoading: isLoadingPassbookTxs,
    loadMore: loadMorePassbookTxs,
    sentinelRef: passbookSentinelRef,
  } = useScalablePagedList<SupplierTransaction>(
    async (offset, limit) => {
      if (!selectedSupplier) {
        return { items: [], totalMatched: 0, hasMore: false };
      }
      return LocalKhataStorage.getSupplierTransactionsPage({
        supplierId: selectedSupplier.id,
        offset,
        limit,
        filterType: passbookFilter,
      });
    },
    [selectedSupplier?.id, selectedSupplier?.transactionCount, passbookFilter, suppliers.length, showTransactionModal],
    50
  );

  const selectedSupplierTransactions = useMemo(() => {
    if (!selectedSupplier) return [];
    if (pagedPassbookTxs.length > 0) return pagedPassbookTxs;
    return LocalKhataStorage.getSupplierTransactions()
      .filter(t => t.supplierId === selectedSupplier.id)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [selectedSupplier, pagedPassbookTxs, suppliers, showTransactionModal]);

  const filteredPassbookTransactions = useMemo(() => {
    if (passbookFilter === 'ALL') return selectedSupplierTransactions;
    return selectedSupplierTransactions.filter(t => t.type === passbookFilter);
  }, [selectedSupplierTransactions, passbookFilter]);

  return (
    <div className="w-full min-h-screen bg-[#F8FAFC] pb-16 font-['Inter',sans-serif]">
      {/* ======================================================== */}
      {/* 1. FULL-WIDTH TOP HEADER BAR                             */}
      {/* ======================================================== */}
      <div className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-2xs">
        <div className="w-full px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 transition-colors cursor-pointer"
                title="Go back"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-xl font-bold text-slate-900 tracking-tight">
                  Vendor Dues & Supplier Khata
                </h1>
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700">
                  {formatCurrency(totalPayables)} Total Payables
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                {suppliers.length} Active Vendors • {purchaseTxs.length} Stock Purchases Recorded
              </p>
            </div>
          </div>

          {/* Right Action Controls: Context-aware CTA buttons */}
          <div className="flex items-center gap-2.5 flex-wrap">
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
              className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 transition-all flex items-center gap-2 text-xs font-semibold active:scale-95 shadow-2xs cursor-pointer"
            >
              <Download className="w-4 h-4 text-slate-600" />
              <span>Export Report</span>
            </button>

            {activeTab === 'PURCHASES' ? (
              <>
                {/* Secondary + Add Supplier Outline Button */}
                <button
                  type="button"
                  onClick={handleOpenAddSupplier}
                  className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 transition-all flex items-center gap-1.5 text-xs font-semibold active:scale-95 shadow-2xs cursor-pointer"
                  title="Add New Vendor / Supplier"
                >
                  <Building2 className="w-4 h-4 text-slate-500" />
                  <span>+ Add Supplier</span>
                </button>

                {/* Primary + Record Stock Purchase Button */}
                <button
                  type="button"
                  onClick={() => handleOpenRecordPurchase()}
                  className="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold rounded-xl shadow-xs active:scale-95 transition-all flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  <span>+ Record Stock Purchase</span>
                </button>
              </>
            ) : (
              /* Primary + Add Supplier Button on Vendors & Ledgers tab */
              <button
                type="button"
                onClick={handleOpenAddSupplier}
                className="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold rounded-xl shadow-xs active:scale-95 transition-all flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>+ Add Supplier</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Full-Width Content Container */}
      <div className="w-full px-6 py-6 space-y-6">
        {/* Navigation Tabs: Vendors & Ledgers vs Stock Purchases */}
        <UnifiedSegmentedTabBar
          activeTabId={activeTab}
          onTabChange={id => setActiveTab(id as 'LEDGER' | 'PURCHASES')}
          tabs={[
            {
              id: 'LEDGER',
              label: `Vendors & Ledgers (${suppliers.length})`,
              icon: <Building2 className="w-4 h-4" />,
            },
            {
              id: 'PURCHASES',
              label: `Stock Purchases (${purchaseTxs.length})`,
              icon: <Receipt className="w-4 h-4" />,
            },
          ]}
        />

        {/* ======================================================== */}
        {/* TAB 1: VENDORS & LEDGERS                                 */}
        {/* ======================================================== */}
        {activeTab === 'LEDGER' && (
          <div className="space-y-6 animate-slide-fade-up">
            {/* ROW 1 — 4-COLUMN VENDOR KPI SUMMARY CARDS */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Card 1: Total Payable */}
              <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 shadow-2xs flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-rose-800 uppercase tracking-wider">
                    Total Payable (Udhaar)
                  </span>
                  <span className="p-2 bg-rose-100 rounded-xl text-rose-600">
                    <ArrowUpRight className="w-4 h-4" />
                  </span>
                </div>
                <div className="text-2xl font-black text-rose-900 mt-2 tracking-tight">
                  {formatCurrency(totalPayables)}
                </div>
                <span className="text-xs font-medium text-rose-700 mt-1 block">
                  {suppliersWithDuesCount} {suppliersWithDuesCount === 1 ? 'vendor' : 'vendors'} with pending dues
                </span>
              </div>

              {/* Card 2: Total Paid */}
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 shadow-2xs flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-800 uppercase tracking-wider">
                    Total Paid
                  </span>
                  <span className="p-2 bg-emerald-100 rounded-xl text-emerald-600">
                    <CheckCircle2 className="w-4 h-4" />
                  </span>
                </div>
                <div className="text-2xl font-black text-emerald-900 mt-2 tracking-tight">
                  {formatCurrency(totalPaymentsMade)}
                </div>
                <span className="text-xs font-medium text-emerald-700 mt-1 block">
                  {suppliers.filter(s => s.totalPaid > 0).length} cleared settlements
                </span>
              </div>

              {/* Card 3: Active Suppliers */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Active Suppliers
                  </span>
                  <span className="p-2 bg-orange-50 rounded-xl text-orange-600">
                    <Building2 className="w-4 h-4" />
                  </span>
                </div>
                <div className="text-2xl font-black text-slate-900 mt-2 tracking-tight">
                  {suppliers.length}
                </div>
                <span className="text-xs font-medium text-slate-500 mt-1 block">
                  Registered trade partners
                </span>
              </div>

              {/* Card 4: Total Stock Purchases */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Total Stock Purchases
                  </span>
                  <span className="p-2 bg-slate-100 rounded-xl text-slate-600">
                    <Receipt className="w-4 h-4" />
                  </span>
                </div>
                <div className="text-2xl font-black text-slate-900 mt-2 tracking-tight">
                  {formatCurrency(totalPurchases)}
                </div>
                <span className="text-xs font-medium text-slate-500 mt-1 block">
                  Across all recorded bills
                </span>
              </div>
            </div>

            {/* ROW 2 — ANALYTICS SPLIT (7 COLS TREND + 5 COLS DONUT) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left (7 cols): Purchases vs Payments Trend */}
              <div className="lg:col-span-7 bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs flex flex-col justify-between">
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-orange-50 border border-orange-100 flex items-center justify-center text-orange-600 shrink-0">
                      <TrendingUp className="w-4.5 h-4.5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Purchases vs. Payments Trend
                      </h3>
                      <p className="text-xs text-slate-500">
                        Monthly procurement bills vs vendor payments
                      </p>
                    </div>
                  </div>

                  {/* Legend */}
                  <div className="flex items-center gap-3 text-xs font-semibold shrink-0">
                    <div className="flex items-center gap-1.5 text-rose-600">
                      <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                      <span>Billed</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-emerald-600">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                      <span>Cleared</span>
                    </div>
                  </div>
                </div>

                {/* SVG Trend Chart */}
                <div className="w-full pt-2">
                  {monthlyTrendData.length === 0 ? (
                    <div className="py-12 px-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center">
                      <TrendingUp className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                      <p className="text-xs font-bold text-slate-700">No Monthly Trend Data Yet</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        As you record purchase bills and payments, monthly comparison bars will appear here.
                      </p>
                    </div>
                  ) : (
                    (() => {
                      const maxVal = Math.max(
                        ...monthlyTrendData.map(d => Math.max(d.billed, d.cleared)),
                        1000
                      );

                      return (
                        <div className="space-y-4">
                          <div className="grid grid-cols-6 gap-3 items-end h-44 pt-4 pb-2 border-b border-slate-100">
                            {monthlyTrendData.map((d, idx) => {
                              const billedHeight = Math.max(6, Math.round((d.billed / maxVal) * 120));
                              const clearedHeight = Math.max(6, Math.round((d.cleared / maxVal) * 120));

                              return (
                                <div key={idx} className="flex flex-col items-center gap-1.5 h-full justify-end group">
                                  <div className="flex items-end gap-1.5 w-full justify-center">
                                    {/* Billed Bar */}
                                    <div
                                      style={{ height: `${billedHeight}px` }}
                                      className="w-3.5 bg-rose-500 rounded-t-md hover:bg-rose-600 transition-all cursor-pointer relative"
                                      title={`${d.month} Billed: ${formatCurrency(d.billed)}`}
                                    />
                                    {/* Cleared Bar */}
                                    <div
                                      style={{ height: `${clearedHeight}px` }}
                                      className="w-3.5 bg-emerald-500 rounded-t-md hover:bg-emerald-600 transition-all cursor-pointer relative"
                                      title={`${d.month} Cleared: ${formatCurrency(d.cleared)}`}
                                    />
                                  </div>
                                  <span className="text-[11px] font-bold text-slate-600 truncate">
                                    {d.month}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium">
                            <span>Showing last {monthlyTrendData.length} months performance</span>
                            <span>Max Scale: {formatCurrency(maxVal)}</span>
                          </div>
                        </div>
                      );
                    })()
                  )}
                </div>
              </div>

              {/* Right (5 cols): Category Spend Share Donut */}
              <div className="lg:col-span-5 bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs flex flex-col justify-between">
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-orange-50 border border-orange-100 flex items-center justify-center text-orange-600 shrink-0">
                      <PieChart className="w-4.5 h-4.5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Category Spend Share
                      </h3>
                      <p className="text-xs text-slate-500">
                        Breakdown across product segments
                      </p>
                    </div>
                  </div>

                  <span className="px-2.5 py-1 rounded-xl bg-orange-50 border border-orange-200 text-orange-700 text-xs font-bold tabular-nums">
                    {formatCurrency(totalProcurementSpend)}
                  </span>
                </div>

                {/* Donut Chart and Legend */}
                {categorySpendData.length === 0 ? (
                  <div className="py-12 px-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center my-auto">
                    <ShoppingBag className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-xs font-bold text-slate-700">No Category Purchases Yet</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Items purchased in purchase bills will automatically map into category shares.
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row items-center gap-4 py-2">
                    {/* SVG Donut */}
                    <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
                      <svg className="w-36 h-36 -rotate-90 transform" viewBox="0 0 100 100">
                        <circle
                          cx="50"
                          cy="50"
                          r="38"
                          className="text-slate-100"
                          strokeWidth="11"
                          stroke="currentColor"
                          fill="transparent"
                        />
                        {categorySpendData.map((cat, idx) => {
                          const cumulativeBefore = categorySpendData
                            .slice(0, idx)
                            .reduce((acc, c) => acc + c.percentage, 0);
                          const segmentLength = (cat.percentage / 100) * 238.76;
                          const dashoffset = -((cumulativeBefore / 100) * 238.76);
                          return (
                            <circle
                              key={idx}
                              cx="50"
                              cy="50"
                              r="38"
                              stroke={cat.color}
                              strokeWidth="11"
                              strokeDasharray={`${segmentLength} ${238.76 - segmentLength}`}
                              strokeDashoffset={dashoffset}
                              fill="transparent"
                              className="transition-all duration-500"
                            />
                          );
                        })}
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                          Categories
                        </span>
                        <span className="text-sm font-black text-slate-900">
                          {categorySpendData.length}
                        </span>
                      </div>
                    </div>

                    {/* Category List */}
                    <div className="flex-1 space-y-2 w-full">
                      {categorySpendData.slice(0, 4).map((cat, idx) => (
                        <div key={idx} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: cat.color }}
                              />
                              <span className="font-semibold text-slate-800 truncate">
                                {cat.name}
                              </span>
                            </div>
                            <span className="font-bold text-slate-900 shrink-0">
                              {cat.percentage}%
                            </span>
                          </div>
                          <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-500"
                              style={{
                                width: `${Math.min(cat.percentage, 100)}%`,
                                backgroundColor: cat.color,
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* ROW 3 — FULL-WIDTH SUPPLIERS LEDGER TABLE */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
              {/* Table Toolbar: Filter Chips + Search */}
              <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
                {/* Filter Pills */}
                <div className="flex items-center gap-1.5 overflow-x-auto">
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
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                        filterChip === chip.id
                          ? 'bg-orange-600 text-white shadow-2xs'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>

                {/* Search Bar */}
                <div className="relative w-full md:w-80">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="Search supplier name, company, phone..."
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500 text-slate-800 placeholder-slate-400"
                  />
                </div>
              </div>

              {/* Table Body */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/75 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[11px]">
                    <tr>
                      <th className="py-3 px-4">Supplier & Company</th>
                      <th className="py-3 px-4">Phone & GSTIN</th>
                      <th className="py-3 px-4 text-right">Total Purchased</th>
                      <th className="py-3 px-4 text-right">Total Paid</th>
                      <th className="py-3 px-4 text-right">Net Payable</th>
                      <th className="py-3 px-4 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                    {paginatedSuppliers.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-12 text-center text-slate-400">
                          <Building2 className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                          <p className="font-bold text-slate-700">No suppliers found</p>
                          <p className="text-xs text-slate-400 mt-0.5">
                            {searchQuery ? 'Try matching another name or phone' : 'Click + Add Supplier above to get started'}
                          </p>
                        </td>
                      </tr>
                    ) : (
                      paginatedSuppliers.map(s => {
                        const hasDue = s.balanceDue > 0;
                        const initials = s.name.slice(0, 2).toUpperCase();

                        return (
                          <tr key={s.id} className="hover:bg-slate-50/80 transition-colors">
                            {/* Supplier & Company */}
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-xl bg-orange-100 text-orange-700 font-black flex items-center justify-center shrink-0 text-xs">
                                  {initials}
                                </div>
                                <div className="min-w-0">
                                  <div className="font-bold text-slate-900 truncate">
                                    {s.name}
                                  </div>
                                  <div className="text-[11px] text-slate-500 truncate">
                                    {s.companyName || 'Trade Vendor'}
                                  </div>
                                </div>
                              </div>
                            </td>

                            {/* Phone & GSTIN */}
                            <td className="py-3 px-4">
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-1.5 text-slate-700 font-medium">
                                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                                  <span>{s.phone || 'No phone'}</span>
                                </div>
                                {s.gstNumber && (
                                  <span className="font-mono text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
                                    GST: {s.gstNumber}
                                  </span>
                                )}
                              </div>
                            </td>

                            {/* Total Purchased */}
                            <td className="py-3 px-4 text-right font-bold text-slate-900 tabular-nums">
                              {formatCurrency(s.totalPurchases)}
                            </td>

                            {/* Total Paid */}
                            <td className="py-3 px-4 text-right font-bold text-emerald-700 tabular-nums">
                              {formatCurrency(s.totalPaid)}
                            </td>

                            {/* Net Payable */}
                            <td className="py-3 px-4 text-right tabular-nums">
                              {hasDue ? (
                                <span className="inline-block px-2.5 py-1 rounded-full text-xs font-black bg-rose-50 text-rose-700 border border-rose-200">
                                  {formatCurrency(s.balanceDue)} Due
                                </span>
                              ) : (
                                <span className="inline-block px-2.5 py-1 rounded-full text-xs font-black bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  Settled ₹0
                                </span>
                              )}
                            </td>

                            {/* Actions */}
                            <td className="py-3 px-4 text-center">
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  type="button"
                                  onClick={e => handleOpenTransaction(s, 'PURCHASE', e)}
                                  className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs border border-rose-200 transition-colors cursor-pointer"
                                  title="Record Purchase Bill"
                                >
                                  + Bill
                                </button>
                                <button
                                  type="button"
                                  onClick={e => handleOpenTransaction(s, 'PAYMENT', e)}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-xs border border-emerald-200 transition-colors cursor-pointer"
                                  title="Record Payment Made"
                                >
                                  Pay
                                </button>
                                <button
                                  type="button"
                                  onClick={e => handleWhatsAppStatement(s, e)}
                                  className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 transition-colors cursor-pointer"
                                  title="Send WhatsApp Statement"
                                >
                                  <MessageCircle className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSelectedSupplier(s)}
                                  className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition-colors cursor-pointer"
                                  title="View Passbook Ledger"
                                >
                                  Passbook
                                </button>
                                <button
                                  type="button"
                                  onClick={e => handleDeleteSupplier(s.id, e)}
                                  className="p-1.5 text-slate-300 hover:text-rose-600 rounded-lg transition-colors cursor-pointer"
                                  title="Delete supplier"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Infinite Scroll Sentinel Bar */}
              <div ref={supplierSentinelRef} className="p-4 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500 font-medium">
                <div>
                  Showing <span className="font-bold text-slate-800">{paginatedSuppliers.length}</span> of{' '}
                  <span className="font-bold text-slate-800">{dbTotalSuppliers || filteredSuppliers.length}</span> suppliers
                  {isLoadingSuppliers && <span className="ml-2 text-[#EA580C] font-bold">Loading...</span>}
                </div>

                {hasMoreSuppliers && (
                  <button
                    type="button"
                    disabled={isLoadingSuppliers}
                    onClick={() => void loadMoreSuppliers()}
                    className="px-3 py-1.5 rounded-lg border border-orange-200 bg-orange-50 text-[#EA580C] font-bold hover:bg-orange-100 disabled:opacity-40 cursor-pointer"
                  >
                    {isLoadingSuppliers ? 'Loading...' : 'Load Next 50'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 2: STOCK PURCHASES (PURCHASE ORDERS & STOCK INWARD)  */}
        {/* ======================================================== */}
        {activeTab === 'PURCHASES' && (
          <div className="space-y-6 animate-slide-fade-up">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
              {/* Purchases Toolbar: Filter Pills + Search + Primary + Record Stock Purchase */}
              <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
                {/* Filter Pills */}
                <div className="flex items-center gap-1.5 overflow-x-auto">
                  {(
                    [
                      { id: 'ALL', label: `All Purchases (${purchaseTxs.length})` },
                      { id: 'PAID', label: `Paid / Cleared (${paidPurchasesCount})` },
                      { id: 'CREDIT', label: `Credit / Pending (${creditPurchasesCount})` },
                    ] as const
                  ).map(chip => (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => {
                        setPurchaseFilter(chip.id);
                        setPurchaseVisibleLimit(50);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                        purchaseFilter === chip.id
                          ? 'bg-orange-600 text-white shadow-2xs'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>

                {/* Right: Search & + Record Stock Purchase */}
                <div className="flex items-center gap-3 w-full md:w-auto">
                  <div className="relative flex-1 md:w-72">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={purchaseSearch}
                      onChange={e => {
                        setPurchaseSearch(e.target.value);
                        setPurchaseVisibleLimit(50);
                      }}
                      placeholder="Search bill #, vendor, or item..."
                      className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500 text-slate-800 placeholder-slate-400"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenRecordPurchase(suppliers[0] || null)}
                    className="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold rounded-xl shadow-xs active:scale-95 transition-all flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                    <span>+ Record Stock Purchase</span>
                  </button>
                </div>
              </div>

              {/* Purchases Desktop Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/75 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[11px]">
                    <tr>
                      <th className="py-3 px-4">Bill / Purchase ID</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Vendor / Supplier Name</th>
                      <th className="py-3 px-4">Items & Description</th>
                      <th className="py-3 px-4 text-right">Total Amount</th>
                      <th className="py-3 px-4 text-center">Payment Status</th>
                      <th className="py-3 px-4 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                    {paginatedPurchases.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-12 text-center text-slate-400">
                          <Receipt className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                          <p className="font-bold text-slate-700">No stock purchase records found</p>
                          <p className="text-xs text-slate-400 mt-0.5">
                            {purchaseSearch ? (
                              'Try matching another invoice number or vendor'
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleOpenRecordPurchase(suppliers[0] || null)}
                                className="text-orange-600 hover:text-orange-700 font-bold hover:underline cursor-pointer"
                              >
                                Click + Record Stock Purchase to record a new inward bill
                              </button>
                            )}
                          </p>
                        </td>
                      </tr>
                    ) : (
                      paginatedPurchases.map(tx => {
                        const supp = supplierMap.get(tx.supplierId);
                        const isPaid = tx.paymentMode && tx.paymentMode !== 'OTHER';
                        const billId = tx.invoiceNumber || `PO-${tx.id.slice(-6).toUpperCase()}`;
                        const dateFormatted = new Date(tx.date).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        });

                        return (
                          <tr key={tx.id} className="hover:bg-slate-50/80 transition-colors">
                            {/* Bill / Purchase ID */}
                            <td className="py-3 px-4 font-mono font-bold text-slate-900">
                              <div className="flex items-center gap-1.5">
                                <Receipt className="w-3.5 h-3.5 text-orange-500" />
                                <span>{billId}</span>
                              </div>
                            </td>

                            {/* Date */}
                            <td className="py-3 px-4 text-slate-600">
                              {dateFormatted}
                            </td>

                            {/* Vendor / Supplier */}
                            <td className="py-3 px-4">
                              <div className="font-bold text-slate-900">
                                {supp?.name || 'Unknown Supplier'}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {supp?.companyName || 'Trade Partner'}
                              </div>
                            </td>

                            {/* Items & Description */}
                            <td className="py-3 px-4 max-w-xs">
                              <div className="font-semibold text-slate-800 truncate">
                                {tx.itemsSummary || tx.note || 'Stock inward items'}
                              </div>
                              {tx.itemsSummary && tx.note && (
                                <div className="text-[11px] text-slate-400 truncate">
                                  {tx.note}
                                </div>
                              )}
                            </td>

                            {/* Total Amount */}
                            <td className="py-3 px-4 text-right font-black text-slate-900 tabular-nums">
                              {formatCurrency(tx.amount)}
                            </td>

                            {/* Payment Status */}
                            <td className="py-3 px-4 text-center">
                              {isPaid ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>Paid ({tx.paymentMode})</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                  <AlertTriangle className="w-3 h-3" />
                                  <span>Credit Due</span>
                                </span>
                              )}
                            </td>

                            {/* Actions */}
                            <td className="py-3 px-4 text-center">
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedPurchaseTx(tx);
                                    setSelectedPurchaseSupplier(supp || null);
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-orange-50 hover:bg-orange-100 text-[#EA580C] border border-orange-200 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                                  title="View Inward Purchase Bill Details"
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                  <span>View Bill</span>
                                </button>

                                {(!isPaid || (supp && supp.balanceDue > 0)) && (
                                  <button
                                    type="button"
                                    onClick={e => {
                                      if (supp) {
                                        const allTxs = LocalKhataStorage.getSupplierTransactions().filter(t => t.supplierId === supp.id);
                                        const linkedPayments = tx.invoiceNumber
                                          ? allTxs.filter(t => t.type === 'PAYMENT' && t.invoiceNumber === tx.invoiceNumber)
                                          : [];
                                        const isPaidDirectly = tx.paymentMode && tx.paymentMode !== 'OTHER';
                                        const paidSoFar = isPaidDirectly ? tx.amount : linkedPayments.reduce((s, p) => s + (p.amount || 0), 0);
                                        const remainingDue = Math.max(0, tx.amount - paidSoFar);
                                        const defaultAmt = remainingDue > 0 ? remainingDue : (supp.balanceDue > 0 ? Math.min(tx.amount, supp.balanceDue) : tx.amount);

                                        handleOpenTransaction(supp, 'PAYMENT', e, defaultAmt, tx.invoiceNumber || '');
                                      }
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-xs border border-emerald-200 transition-colors cursor-pointer"
                                    title="Record Payment for This Bill"
                                  >
                                    Pay
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => handleDeleteTransaction(tx.id)}
                                  className="p-1.5 text-slate-300 hover:text-rose-600 rounded-lg transition-colors cursor-pointer"
                                  title="Delete record"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Purchases Infinite Scroll Sentinel Bar */}
              {filteredPurchases.length > 0 && (
                <div ref={purchaseSentinelRef} className="p-4 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500 font-medium">
                  <div>
                    Showing <span className="font-bold text-slate-800">{paginatedPurchases.length}</span> of{' '}
                    <span className="font-bold text-slate-800">{filteredPurchases.length}</span> purchases
                  </div>

                  {purchaseVisibleLimit < filteredPurchases.length && (
                    <button
                      type="button"
                      onClick={() => setPurchaseVisibleLimit(prev => prev + 50)}
                      className="px-3 py-1.5 rounded-lg border border-orange-200 bg-orange-50 text-[#EA580C] font-bold hover:bg-orange-100 cursor-pointer"
                    >
                      Load Next 50
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ======================================================== */}
      {/* SUPPLIER DETAIL PASSBOOK MODAL (EXECUTIVE DESKTOP)       */}
      {/* ======================================================== */}
      {selectedSupplier && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150 font-['Inter',sans-serif]">
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden border border-slate-200">
            {/* Executive Top Header */}
            <div className="px-6 py-4 border-b border-slate-200 bg-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3.5 min-w-0">
                {/* Avatar Badge */}
                <div className="w-11 h-11 rounded-xl bg-orange-50 border border-orange-200 text-[#EA580C] font-black text-base flex items-center justify-center shrink-0">
                  {selectedSupplier.name.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-black text-base text-slate-900 truncate">
                      {selectedSupplier.name}
                    </h3>
                    {selectedSupplier.companyName && (
                      <span className="text-xs font-semibold text-slate-500 truncate hidden sm:inline">
                        ({selectedSupplier.companyName})
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-0.5">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                      <Phone className="w-3.5 h-3.5 text-slate-400" />
                      {selectedSupplier.phone || 'No phone'}
                    </span>
                    {selectedSupplier.gstNumber && (
                      <>
                        <span className="text-slate-300">•</span>
                        <span className="font-mono text-[11px] bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded font-bold">
                          GSTIN: {selectedSupplier.gstNumber}
                        </span>
                      </>
                    )}
                    {selectedSupplier.address && (
                      <>
                        <span className="text-slate-300 hidden md:inline">•</span>
                        <span className="truncate max-w-[200px] text-slate-400 hidden md:inline">
                          {selectedSupplier.address}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Header Right Actions */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setExportTargetSupplier(selectedSupplier)}
                  className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 shadow-2xs cursor-pointer"
                  title="Export Supplier Passbook PDF / CSV"
                >
                  <Download className="w-3.5 h-3.5 text-[#EA580C]" />
                  <span className="hidden sm:inline">Export Passbook</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleWhatsAppStatement(selectedSupplier)}
                  className="p-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition-colors cursor-pointer"
                  title="Share Statement on WhatsApp"
                >
                  <MessageCircle className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={e => handleOpenEditSupplier(selectedSupplier, e)}
                  className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
                  title="Edit Supplier Details"
                >
                  <Edit2 className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedSupplier(null)}
                  className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
                  title="Close Passbook"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {/* 3-Card Horizontal Summary Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* 1. Total Purchased */}
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 shadow-2xs">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block mb-1">
                    Total Purchased
                  </span>
                  <div className="text-xl font-black text-slate-900 tracking-tight">
                    {formatCurrency(selectedSupplier.totalPurchases)}
                  </div>
                  <span className="text-[11px] text-slate-400 mt-1 block font-medium">
                    All inward stock bills recorded
                  </span>
                </div>

                {/* 2. Total Paid */}
                <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/60 shadow-2xs">
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 block mb-1">
                    Total Paid
                  </span>
                  <div className="text-xl font-black text-emerald-800 tracking-tight">
                    {formatCurrency(selectedSupplier.totalPaid)}
                  </div>
                  <span className="text-[11px] text-emerald-600 mt-1 block font-medium">
                    Cleared through UPI, Cash & Bank
                  </span>
                </div>

                {/* 3. Net Payable (Udhaar) */}
                <div className="p-4 rounded-xl border-2 border-[#EA580C] bg-orange-50/40 shadow-2xs relative">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-orange-900">
                      Net Payable (Udhaar)
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                        selectedSupplier.balanceDue <= 0
                          ? 'bg-emerald-100 border-emerald-300 text-emerald-800'
                          : 'bg-amber-100 border-amber-300 text-amber-900'
                      }`}
                    >
                      {selectedSupplier.balanceDue <= 0 ? 'Settled ₹0' : 'Pending Dues'}
                    </span>
                  </div>
                  <div className="text-xl font-black text-orange-700 tracking-tight">
                    {formatCurrency(selectedSupplier.balanceDue)}
                  </div>
                  <span className="text-[11px] text-orange-800/80 mt-1 block font-medium">
                    Current outstanding debt
                  </span>
                </div>
              </div>

              {/* Action & Filter Toolbar */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
                {/* Segmented Filter Pills */}
                <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setPassbookFilter('ALL')}
                    className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                      passbookFilter === 'ALL'
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    All Entries ({selectedSupplierTransactions.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPassbookFilter('PURCHASE')}
                    className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                      passbookFilter === 'PURCHASE'
                        ? 'bg-white text-[#EA580C] shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Purchase Bills ({selectedSupplierTransactions.filter(t => t.type === 'PURCHASE').length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPassbookFilter('PAYMENT')}
                    className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                      passbookFilter === 'PAYMENT'
                        ? 'bg-white text-emerald-700 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Payments Made ({selectedSupplierTransactions.filter(t => t.type === 'PAYMENT').length})
                  </button>
                </div>

                {/* Right Action Buttons */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenRecordPurchase(selectedSupplier)}
                    className="flex-1 sm:flex-none px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-2xs transition-all active:scale-95 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Record Purchase Bill</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenTransaction(selectedSupplier, 'PAYMENT')}
                    className="flex-1 sm:flex-none px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-2xs transition-all active:scale-95 cursor-pointer"
                  >
                    <ArrowUpRight className="w-3.5 h-3.5" />
                    <span>Record Payment Made</span>
                  </button>
                </div>
              </div>

              {/* Professional Ledger Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-2xs">
                {filteredPassbookTransactions.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400">
                    No ledger entries match the selected filter.
                  </div>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[11px]">
                      <tr>
                        <th className="py-2.5 px-3.5">Date &amp; Ref #</th>
                        <th className="py-2.5 px-3.5">Type</th>
                        <th className="py-2.5 px-3.5">Particulars &amp; Mode</th>
                        <th className="py-2.5 px-3.5 text-right">Amount (₹)</th>
                        <th className="py-2.5 px-3.5 text-center w-14">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                      {filteredPassbookTransactions.map(tx => {
                        const isPurchase = tx.type === 'PURCHASE';
                        const dateStr = new Date(tx.date).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        });

                        return (
                          <tr key={tx.id} className="hover:bg-slate-50/70 transition-colors">
                            {/* Date & Ref # */}
                            <td className="py-3 px-3.5 whitespace-nowrap">
                              <div className="font-bold text-slate-900">{dateStr}</div>
                              {tx.invoiceNumber && (
                                <span className="font-mono text-[11px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded font-semibold mt-0.5 inline-block">
                                  #{tx.invoiceNumber}
                                </span>
                              )}
                            </td>

                            {/* Type Badge */}
                            <td className="py-3 px-3.5 whitespace-nowrap">
                              {isPurchase ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black bg-amber-50 text-amber-800 border border-amber-200">
                                  <Receipt className="w-3 h-3 text-amber-600" />
                                  <span>BILL PURCHASE</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black bg-emerald-50 text-emerald-800 border border-emerald-200">
                                  <ArrowUpRight className="w-3 h-3 text-emerald-600" />
                                  <span>PAYMENT MADE</span>
                                </span>
                              )}
                            </td>

                            {/* Particulars & Mode */}
                            <td className="py-3 px-3.5 max-w-xs">
                              <div className="font-semibold text-slate-900 truncate">
                                {tx.note || (isPurchase ? 'Stock Inward Bill' : 'Vendor Payment')}
                              </div>
                              {tx.itemsSummary && (
                                <div className="text-[11px] text-slate-500 truncate mt-0.5">
                                  Items: {tx.itemsSummary}
                                </div>
                              )}
                              {tx.paymentMode && (
                                <span className="text-[10px] text-slate-400 font-medium">
                                  Mode: {tx.paymentMode}
                                </span>
                              )}
                            </td>

                            {/* Amount */}
                            <td className="py-3 px-3.5 text-right font-black font-mono tabular-nums whitespace-nowrap">
                              <span
                                className={`text-sm ${
                                  isPurchase ? 'text-slate-900' : 'text-emerald-700'
                                }`}
                              >
                                {isPurchase ? '+ ' : '- '}
                                {formatCurrency(tx.amount)}
                              </span>
                            </td>

                            {/* Delete Action */}
                            <td className="py-3 px-3.5 text-center whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => handleDeleteTransaction(tx.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                title="Delete entry and recalculate balances"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
                {hasMorePassbookTxs && (
                  <div ref={passbookSentinelRef} className="p-3 bg-slate-50 border-t border-slate-100 flex items-center justify-center">
                    <button
                      type="button"
                      disabled={isLoadingPassbookTxs}
                      onClick={() => void loadMorePassbookTxs()}
                      className="px-3 py-1 rounded-lg border border-orange-200 bg-orange-50 text-[#EA580C] text-xs font-bold hover:bg-orange-100 cursor-pointer"
                    >
                      {isLoadingPassbookTxs ? 'Loading...' : 'Load Next 50 Entries'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* DEDICATED PURCHASE BILL DETAILS MODAL                    */}
      {/* ======================================================== */}
      {selectedPurchaseTx && (
        <PurchaseBillDetailsModal
          isOpen={!!selectedPurchaseTx}
          transaction={selectedPurchaseTx}
          supplier={selectedPurchaseSupplier}
          currencySymbol={currencySymbol}
          profile={profile}
          onClose={() => {
            setSelectedPurchaseTx(null);
            setSelectedPurchaseSupplier(null);
          }}
          onRecordPayment={(supp, billNo, dueAmt) => {
            setSelectedPurchaseTx(null);
            setSelectedPurchaseSupplier(null);
            handleOpenTransaction(supp, 'PAYMENT', undefined, dueAmt, billNo);
          }}
        />
      )}

      {/* ======================================================== */}
      {/* RECORD STOCK PURCHASE (INWARD BILL) MODAL                */}
      {/* ======================================================== */}
      {showRecordPurchaseModal && (
        <RecordPurchaseModal
          isOpen={showRecordPurchaseModal}
          initialSupplierId={purchaseModalSupplierId}
          currencySymbol={currencySymbol}
          onClose={() => {
            setShowRecordPurchaseModal(false);
            setPurchaseModalSupplierId(undefined);
          }}
          onSuccess={() => {
            refreshSuppliers();
            showToast('Stock purchase bill recorded & live inventory stock updated');
          }}
        />
      )}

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
            showToast(
              editingSupplier ? 'Supplier updated successfully' : 'New supplier added to ledger'
            );
          }}
        />
      )}

      {/* ======================================================== */}
      {/* RECORD TRANSACTION MODAL (PURCHASE OR PAYMENT)           */}
      {/* ======================================================== */}
      {showTransactionModal && txTargetSupplier && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 text-slate-900 shadow-2xl space-y-4 animate-slide-fade-up border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-extrabold text-base text-slate-900">
                  {txType === 'PURCHASE'
                    ? 'Record Purchase Bill (You Owe)'
                    : 'Record Payment Made (You Paid)'}
                </h3>
                <p className="text-xs text-slate-500">
                  Transaction will be recorded in supplier ledger
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTransactionModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveTransaction} className="space-y-3.5">
              {/* Select Supplier Dropdown */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Vendor / Supplier *
                </label>
                <select
                  value={txTargetSupplier.id}
                  onChange={e => {
                    const found = suppliers.find(s => s.id === e.target.value);
                    if (found) setTxTargetSupplier(found);
                  }}
                  className="w-full px-3 py-2 text-xs font-medium rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                >
                  {suppliers.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name} {s.companyName ? `(${s.companyName})` : ''} - Due:{' '}
                      {formatCurrency(s.balanceDue)}
                    </option>
                  ))}
                </select>
              </div>

              {/* Amount Input */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Amount ({currencySymbol}) *
                </label>
                <div className="relative rounded-xl shadow-2xs">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                    <span className="text-xl font-black text-slate-400">₹</span>
                  </div>
                  <input
                    type="number"
                    step="any"
                    required
                    autoFocus
                    value={txAmount}
                    onChange={e => setTxAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full pl-9 pr-4 py-2.5 text-xl font-black rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500 placeholder:text-slate-300 font-mono"
                  />
                </div>
              </div>

              {/* Date & Bill No */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Bill / Entry Date
                  </label>
                  <input
                    type="date"
                    required
                    value={txDate}
                    onChange={e => setTxDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Invoice / Bill #
                  </label>
                  <input
                    type="text"
                    value={txInvoiceNumber}
                    onChange={e => setTxInvoiceNumber(e.target.value)}
                    placeholder="e.g. PO-841"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>
              </div>

              {/* Payment Mode */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Payment Mode
                </label>
                <select
                  value={txPaymentMode}
                  onChange={e => setTxPaymentMode(e.target.value as any)}
                  className="w-full px-3 py-2 text-xs font-medium rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                >
                  <option value="UPI">UPI (Google Pay, PhonePe, Paytm)</option>
                  <option value="CASH">Cash</option>
                  <option value="BANK_TRANSFER">Bank Transfer (NEFT/IMPS)</option>
                  <option value="CHEQUE">Cheque</option>
                  <option value="OTHER">Credit / Vendor Account</option>
                </select>
              </div>

              {/* Items Summary */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Items Purchased (Summary)
                </label>
                <input
                  type="text"
                  value={txItemsSummary}
                  onChange={e => setTxItemsSummary(e.target.value)}
                  placeholder="e.g. 50 bags Wheat Flour, 20 tins Cooking Oil"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>

              {/* Particulars Note */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Particulars / Note
                </label>
                <input
                  type="text"
                  value={txNote}
                  onChange={e => setTxNote(e.target.value)}
                  placeholder={
                    txType === 'PURCHASE' ? 'Purchase order bill' : 'Settlement via UPI'
                  }
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>

              {/* Buttons */}
              <div className="pt-3 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowTransactionModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`flex-1 py-2.5 rounded-xl text-white font-extrabold text-xs shadow-md active:scale-95 transition-all cursor-pointer ${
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

      {/* Universal Export Format Selector */}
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
        title={
          selectedSupplier
            ? `Export ${selectedSupplier.name} Statement`
            : 'Export Vendor & Stock Buys Report'
        }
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

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-emerald-600 text-white px-4 py-2.5 rounded-2xl shadow-xl text-xs font-bold flex items-center gap-2 border border-emerald-500 animate-in fade-in duration-150">
          <CheckCircle2 className="w-4 h-4 text-white shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
};
