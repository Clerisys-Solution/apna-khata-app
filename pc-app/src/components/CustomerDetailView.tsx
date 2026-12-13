import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  ArrowDownLeft,
  Phone,
  MessageCircle,
  FileText,
  Trash2,
  CheckCircle2,
  Copy,
  Check,
  TrendingDown,
  TrendingUp,
  Calendar,
  AlertTriangle,
  Printer,
  Camera,
  Image as ImageIcon,
  MoreVertical,
  Edit2,
  Undo2,
  FileSpreadsheet,
  Download,
  Table,
} from 'lucide-react';
import { BusinessProfile, CustomerWithBalance } from '../types';
import { LocalKhataStorage } from '../services/storage';
import { generateCustomerPdfStatement, generateThermalReceiptPdf, formatBankDetailsForWhatsApp } from '../services/pdfReport';
import { UpiPaymentQrModal } from './UpiPaymentQrModal';
import { CustomerProofGallery } from './CustomerProofGallery';
import { CustomerDetailsSubHeader } from './CustomerDetailsSubHeader';
import { CustomerBalanceHeroCard } from './CustomerBalanceHeroCard';
import { StatementIntervalModal } from './StatementIntervalModal';
import { ExportFormatModal } from './ExportFormatModal';
import { UniversalExportModal, ExportPeriodType, ExportFormatType, getDateRangeFromPeriod } from './UniversalExportModal';
import { exportCustomerCsv } from '../services/csvExport';
import { i18n, i18nService, NumberFormatter } from '../services/i18n';
import { ConfirmActionModal } from './ConfirmActionModal';
import { useModalScrollLock } from '../hooks/useModalScrollLock';
import { useScalablePagedList } from '../hooks/useScalableList';
import { Transaction } from '../types';

interface CustomerDetailViewProps {
  customer: CustomerWithBalance;
  profile: BusinessProfile;
  onBack: () => void;
  onRefresh: () => void;
  onOpenTransactionModal: (type: 'UDHAAR' | 'JAMA') => void;
  onEditCustomer: (customer: CustomerWithBalance) => void;
  embedded?: boolean;
}

export const CustomerDetailView: React.FC<CustomerDetailViewProps> = ({
  customer,
  profile,
  onBack,
  onRefresh,
  onOpenTransactionModal,
  onEditCustomer,
  embedded = false,
}) => {
  useModalScrollLock(!embedded);
  const [filterType, setFilterType] = useState<'ALL' | 'UDHAAR' | 'JAMA'>('ALL');
  type DateRangeOption = 'ALL' | 'TODAY' | 'LAST_7_DAYS' | 'LAST_30_DAYS' | 'CUSTOM';
  const [rangeOption, setRangeOption] = useState<DateRangeOption>('ALL');
  const [customStartDate, setCustomStartDate] = useState(
    new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );
  const [customEndDate, setCustomEndDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [activeDropdownTxId, setActiveDropdownTxId] = useState<string | null>(null);
  const [copiedReminder, setCopiedReminder] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [confirmConfig, setConfirmConfig] = useState<{
    isOpen: boolean;
    title: string;
    description: string;
    confirmLabel?: string;
    cancelLabel?: string;
    isDestructive?: boolean;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    description: '',
    onConfirm: () => { },
  });
  const [showQrModal, setShowQrModal] = useState(false);
  const [selectedPhotoProof, setSelectedPhotoProof] = useState<string | null>(null);
  const [showOverflowMenu, setShowOverflowMenu] = useState(false);
  const [showExportFormatModal, setShowExportFormatModal] = useState(false);
  const [showStatementModal, setShowStatementModal] = useState(false);
  const [isUniversalExportOpen, setIsUniversalExportOpen] = useState(false);
  const [exportInitialFormat, setExportInitialFormat] = useState<ExportFormatType>('PDF');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Cursor-paginated transaction loader (50 rows initially + infinite scroll append)
  const {
    items: pagedTransactions,
    totalCount: totalTxCount,
    hasMore: hasMoreTransactions,
    isLoading: isLoadingTransactions,
    loadMore: loadMoreTransactions,
    reload: reloadTransactions,
    sentinelRef: txSentinelRef,
  } = useScalablePagedList<Transaction>(
    async (offset, limit) => {
      return LocalKhataStorage.getCustomerTransactionsPage({
        customerId: customer.id,
        offset,
        limit,
        filterType,
      });
    },
    [customer.id, filterType, customer.transactionCount, customer.updatedAt],
    50
  );

  // Listen to global khata mutations to refresh current customer page
  React.useEffect(() => {
    const onChanged = () => {
      void reloadTransactions();
    };
    window.addEventListener('khata-data-changed', onChanged);
    return () => window.removeEventListener('khata-data-changed', onChanged);
  }, [reloadTransactions]);

  const fetchAllCustomerTransactionsForExport = async (): Promise<Transaction[]> => {
    const collected: Transaction[] = [];
    let offset = 0;
    const chunk = 2000;
    while (true) {
      const page = await LocalKhataStorage.getCustomerTransactionsPage({
        customerId: customer.id,
        offset,
        limit: chunk,
        filterType: 'ALL',
      });
      collected.push(...page.items);
      if (!page.hasMore || page.items.length === 0) break;
      offset += page.items.length;
    }
    return collected;
  };

  const openExportModal = (format: ExportFormatType) => {
    setExportInitialFormat(format);
    setIsUniversalExportOpen(true);
  };

  const handleUniversalExportConfirm = async (config: {
    period: ExportPeriodType;
    format: ExportFormatType;
    startDate?: string;
    endDate?: string;
  }) => {
    const allCustTxs =
      hasMoreTransactions || totalTxCount > transactions.length
        ? await fetchAllCustomerTransactionsForExport()
        : transactions;
    const { start, end } = getDateRangeFromPeriod(config.period, config.startDate, config.endDate);
    const targetTxs = allCustTxs.filter(t => {
      const tTime = new Date(t.date).getTime();
      return tTime >= start.getTime() && tTime <= end.getTime();
    });
    const periodLabel = config.period === 'CUSTOM'
      ? `${config.startDate || ''}_to_${config.endDate || ''}`
      : config.period;

    if (config.format === 'PDF') {
      await generateCustomerPdfStatement(customer, targetTxs, profile, false, periodLabel);
      showToast('PDF Statement exported to Documents/Apna Khata/Statements/');
    } else {
      const filename = exportCustomerCsv(customer, targetTxs, periodLabel);
      showToast(`CSV exported to Documents/Apna Khata/${filename}`);
    }
  };

  const passbookData = LocalKhataStorage.getCustomerPassbook(customer.id);
  const transactions = pagedTransactions.length > 0 ? pagedTransactions : (passbookData?.transactions || []);
  const netBalance = customer.netBalance ?? passbookData?.netBalance ?? 0;
  const hasDue = netBalance > 0;
  const isAdvance = netBalance < 0;

  const currencySymbol = profile.currencySymbol || '₹';

  const formatCurrency = (amount: number) => {
    return NumberFormatter.formatCurrency(amount, currencySymbol);
  };

  // WhatsApp reminder message matching Module 3 specification with direct UPI pay link
  const getWhatsAppMessage = () => {
    const dueAmount = formatCurrency(netBalance);
    const storeName = profile.businessName || 'Hamari Dukan';
    const storeUpi = profile.upiId?.trim();
    const cleanAmount = Math.max(0, netBalance);

    let msg = `Namaste ${customer.name} ji,\n\nApka ${storeName} par kul baaki hisaab (due balance) ${dueAmount} hai. Kripya samay par bhugtan karein.`;

    if (customer.earliestDueDate) {
      const dueFormatted = new Date(customer.earliestDueDate).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
      msg += `\nVaada Taarikh (Due Date): ${dueFormatted}`;
    }

    if (storeUpi && cleanAmount > 0) {
      const upiLink = `upi://pay?pa=${encodeURIComponent(storeUpi)}&pn=${encodeURIComponent(storeName)}&am=${cleanAmount.toFixed(2)}&cu=INR`;
      msg += `\n\nOnline UPI se turant bhugtan karne ke liye link par tap karein:\n${upiLink}\n\nYa is UPI ID par bhejein: ${storeUpi}`;
    }

    const bankBlock = formatBankDetailsForWhatsApp(profile);
    if (bankBlock) {
      msg += `\n\n${bankBlock}`;
    }

    msg += `\n\nDhanyawad,\n${storeName}\nPh: ${profile.phone || ''}`;
    return msg;
  };

  const handleSendWhatsApp = () => {
    const rawPhone = customer.phone.replace(/[^0-9]/g, '');
    const cleanPhone = rawPhone.length === 10 ? `91${rawPhone}` : rawPhone;
    const msg = getWhatsAppMessage();
    const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank');
  };

  const handleCopyReminder = () => {
    navigator.clipboard.writeText(getWhatsAppMessage());
    setCopiedReminder(true);
    setTimeout(() => setCopiedReminder(false), 2000);
  };

  const handleCall = () => {
    window.location.href = `tel:${customer.phone}`;
  };

  const getRangeLabel = () => {
    if (rangeOption === 'TODAY') return 'Today';
    if (rangeOption === 'LAST_7_DAYS') return 'Last 7 Days';
    if (rangeOption === 'LAST_30_DAYS') return 'Last 30 Days';
    if (rangeOption === 'CUSTOM') return `${customStartDate}_to_${customEndDate}`;
    return 'All_Transactions';
  };

  const nowMs = Date.now();
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const filterListByRange = (list: Transaction[]) =>
    list.filter(t => {
      const tTime = new Date(t.date).getTime();
      if (rangeOption === 'TODAY') {
        return tTime >= todayStart.getTime();
      } else if (rangeOption === 'LAST_7_DAYS') {
        return tTime >= (nowMs - 7 * 24 * 60 * 60 * 1000);
      } else if (rangeOption === 'LAST_30_DAYS') {
        return tTime >= (nowMs - 30 * 24 * 60 * 60 * 1000);
      } else if (rangeOption === 'CUSTOM') {
        const start = new Date(customStartDate).getTime();
        const end = new Date(customEndDate);
        end.setHours(23, 59, 59, 999);
        return tTime >= start && tTime <= end.getTime();
      }
      return true;
    });

  const dateFilteredTransactions = filterListByRange(transactions);

  const handleDownloadPdf = async () => {
    const rangeLabel = getRangeLabel();
    const source = hasMoreTransactions || totalTxCount > transactions.length
      ? filterListByRange(await fetchAllCustomerTransactionsForExport())
      : dateFilteredTransactions;
    await generateCustomerPdfStatement(customer, source, profile, false, rangeLabel);
    showToast(`PDF Statement exported to Documents/Apna Khata/Statements/`);
  };

  const handleDownloadThermal = () => {
    generateThermalReceiptPdf(customer, dateFilteredTransactions, profile);
  };

  const handleDownloadCsv = async () => {
    const rangeLabel = getRangeLabel();
    const source = hasMoreTransactions || totalTxCount > transactions.length
      ? filterListByRange(await fetchAllCustomerTransactionsForExport())
      : dateFilteredTransactions;
    const filename = exportCustomerCsv(customer, source, rangeLabel);
    showToast(`CSV exported to Documents/Apna Khata/${filename}`);
  };

  const handleVoidTx = (txId: string, amount: number, reason: 'CUSTOMER_RETURN' | 'WRONG_ENTRY') => {
    const actionLabel = reason === 'CUSTOMER_RETURN' ? 'Undo / Return item' : 'Delete wrong entry';
    setConfirmConfig({
      isOpen: true,
      title: reason === 'CUSTOMER_RETURN' ? 'Return Item Entry?' : 'Void Transaction?',
      description: `Void this entry of ${formatCurrency(amount)}? This will deduct the amount and restore customer balance.`,
      confirmLabel: 'Void Entry',
      isDestructive: true,
      onConfirm: () => {
        LocalKhataStorage.voidOrReverseTransaction(txId, reason, actionLabel);
        setActiveDropdownTxId(null);
        onRefresh();
      },
    });
  };

  const handleSettleFullBill = () => {
    if (netBalance <= 0) return;
    setConfirmConfig({
      isOpen: true,
      title: 'Settle Entire Balance?',
      description: `Settle entire outstanding balance of ${formatCurrency(netBalance)} in full?`,
      confirmLabel: 'Settle in Full',
      isDestructive: false,
      onConfirm: () => {
        LocalKhataStorage.addTransaction({
          customerId: customer.id,
          type: 'JAMA',
          amount: netBalance,
          date: new Date().toISOString(),
          note: 'Full account balance settled',
          paymentMode: 'CASH',
        });
        showToast('Account balance settled in full.');
        onRefresh();
      },
    });
  };

  const handleDeleteTx = (txId: string) => {
    setConfirmConfig({
      isOpen: true,
      title: 'Delete Transaction?',
      description: 'Are you sure you want to delete this transaction record? This action cannot be undone.',
      confirmLabel: 'Delete',
      isDestructive: true,
      onConfirm: () => {
        LocalKhataStorage.deleteTransaction(txId);
        onRefresh();
      },
    });
  };

  const handleDeleteCustomer = () => {
    LocalKhataStorage.deleteCustomer(customer.id);
    onBack();
    onRefresh();
  };

  const filteredTransactions = dateFilteredTransactions.filter(t => {
    if (filterType === 'UDHAAR') return t.type === 'UDHAAR';
    if (filterType === 'JAMA') return t.type === 'JAMA';
    return true;
  });

  return (
    <div className="flex flex-col h-full bg-[#F8FAFC] min-h-[calc(100vh-140px)] pb-36 transition-colors">
      {/* ======================================================== */}
      {/* TIER 1: PRIMARY APPBAR (STRICTLY <= 3 ACTIONS)            */}
      {/* ======================================================== */}
      <div className="bg-white border-b border-[#E2E8F0] sticky top-0 z-30 shadow-xs">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          {/* Leading Back button and Customer Name */}
          <div className="flex items-center gap-3 min-w-0">
            {!embedded && (
              <button
                type="button"
                onClick={onBack}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0F172A] transition-colors shrink-0"
                title="Go back"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <div className="min-w-0">
              <h2 className="font-extrabold text-lg text-[#0F172A] leading-tight truncate">
                {customer.name}
              </h2>
            </div>
          </div>

          {/* Primary AppBar Actions: + You Gave, + You Got, Statement PDF, Phone, Edit, Overflow */}
          <div className="flex items-center gap-2 shrink-0 relative flex-wrap">
            {/* + You Gave (Credit) Button */}
            <button
              type="button"
              onClick={() => onOpenTransactionModal('UDHAAR')}
              className="px-3 py-1.5 rounded-xl border border-orange-200 bg-orange-50 hover:bg-orange-100 text-[#EA580C] text-xs font-bold flex items-center gap-1 active:scale-95 transition-all cursor-pointer"
              title="Record You Gave (Credit Entry)"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>+ You Gave</span>
            </button>

            {/* + You Got (Payment) Button */}
            <button
              type="button"
              onClick={() => onOpenTransactionModal('JAMA')}
              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 shadow-xs active:scale-95 transition-all cursor-pointer"
              title="Record You Got (Cash / UPI Payment)"
            >
              <ArrowDownLeft className="w-3.5 h-3.5" />
              <span>+ You Got</span>
            </button>

            {/* 1-Tap Statement PDF ("Poora Hisaab") Export */}
            <button
              type="button"
              onClick={handleDownloadPdf}
              title="Download Statement PDF (Poora Hisaab)"
              className="px-2.5 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 shrink-0 text-slate-500" />
              <span className="hidden sm:inline">Statement</span>
            </button>

            {/* Action 1: Call Customer */}
            <button
              type="button"
              onClick={handleCall}
              title="Call customer"
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0F172A] active:scale-95 transition-all"
            >
              <Phone className="w-4 h-4" />
            </button>

            {/* Action 2: Edit Profile */}
            <button
              type="button"
              onClick={() => onEditCustomer(customer)}
              title="Edit Profile"
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0F172A] active:scale-95 transition-all"
            >
              <Edit2 className="w-4 h-4" />
            </button>

            {/* Action 3: Overflow Menu for secondary print and delete actions */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowOverflowMenu(!showOverflowMenu)}
                title="More actions"
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0F172A] active:scale-95 transition-all"
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {/* Floating Dropdown Popup */}
              {showOverflowMenu && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setShowOverflowMenu(false)}
                  />
                  <div className="absolute right-0 top-full mt-1.5 w-56 bg-white rounded-2xl shadow-xl border border-[#E2E8F0] p-1.5 z-50 animate-slide-fade-down space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setShowOverflowMenu(false);
                        handleDownloadPdf();
                      }}
                      className="w-full px-3 py-2 text-left rounded-xl hover:bg-slate-50 flex items-center gap-2.5 text-xs font-bold text-[#0F172A] transition-colors"
                    >
                      <FileText className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>Download A4 Statement</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowOverflowMenu(false);
                        handleDownloadThermal();
                      }}
                      className="w-full px-3 py-2 text-left rounded-xl hover:bg-slate-50 flex items-center gap-2.5 text-xs font-bold text-[#0F172A] transition-colors"
                    >
                      <Printer className="w-4 h-4 text-indigo-600 shrink-0" />
                      <span>Print Thermal Slip</span>
                    </button>

                    <div className="my-1 border-t border-slate-100" />

                    <button
                      type="button"
                      onClick={() => {
                        setShowOverflowMenu(false);
                        setShowDeleteConfirm(true);
                      }}
                      className="w-full px-3 py-2 text-left rounded-xl hover:bg-red-50 flex items-center gap-2.5 text-xs font-bold text-red-600 transition-colors"
                    >
                      <Trash2 className="w-4 h-4 text-red-600 shrink-0" />
                      <span>Delete Customer</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ======================================================== */}
      {/* TIER 2: CUSTOMER SUB-HEADER METADATA & ACTIONS (RULE B)  */}
      {/* ======================================================== */}
      <CustomerDetailsSubHeader
        customer={customer}
        onSendWhatsApp={handleSendWhatsApp}
        onExportStatement={() => setShowExportFormatModal(true)}
      />

      <div className="max-w-4xl mx-auto w-full px-4 pt-3 pb-12 space-y-4">
        {/* ======================================================== */}
        {/* 3. SYMMETRICAL CUSTOMER HERO BALANCE CARD                */}
        {/* ======================================================== */}
        <CustomerBalanceHeroCard
          customer={customer}
          currencySymbol={currencySymbol}
          onSettleFull={hasDue ? handleSettleFullBill : undefined}
        />

        {/* ======================================================== */}
        {/* 4. OFFLINE MULTI-PHOTO PROOF GALLERY (UP TO 30 PHOTOS)   */}
        {/* ======================================================== */}
        <CustomerProofGallery
          customerId={customer.id}
          customerName={customer.name}
          currencySymbol={currencySymbol}
        />

        {/* =========================================================================
            LEDGER PASSBOOK SECTION
           ========================================================================= */}
        <div className="bg-white rounded-xl p-5 border border-slate-200/90 shadow-xs space-y-4 my-4">

          {/* Header with Badges & Export Buttons */}
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
                Ledger Passbook
              </h3>
              <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[10px] font-black flex items-center justify-center">
                {filteredTransactions.length}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openExportModal('PDF')}
                className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-all shadow-2xs cursor-pointer"
                title="Download PDF Passbook Statement"
              >
                <FileText className="w-3.5 h-3.5 text-rose-600" />
                <span>PDF Passbook</span>
              </button>
              <button
                type="button"
                onClick={() => openExportModal('CSV')}
                className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-all shadow-2xs cursor-pointer"
                title="Download CSV Statement"
              >
                <Table className="w-3.5 h-3.5 text-emerald-600" />
                <span>CSV</span>
              </button>
            </div>
          </div>

          {/* 1. HORIZONTAL DATE RANGE CHIPS (Fully Scrollable, Zero Truncation) */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1 pr-8">
            {(
              [
                { id: 'ALL', label: 'All Time' },
                { id: 'TODAY', label: 'Today' },
                { id: 'LAST_7_DAYS', label: 'Last 7 Days' },
                { id: 'LAST_30_DAYS', label: 'Last 30 Days' },
                { id: 'CUSTOM', label: 'Custom Range' },
              ] as const
            ).map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setRangeOption(chip.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all duration-150 active:scale-95 cursor-pointer ${rangeOption === chip.id
                    ? 'bg-[#EA580C] text-white shadow-xs'
                    : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700 border border-transparent'
                  }`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          {/* 2. TRANSACTION TYPE FILTER CHIPS */}
          <div className="flex items-center gap-1.5 py-1">
            {(
              [
                { id: 'ALL', label: 'All' },
                { id: 'UDHAAR', label: 'Gave (+)' },
                { id: 'JAMA', label: 'Received (-)' },
              ] as const
            ).map((type) => (
              <button
                key={type.id}
                type="button"
                onClick={() => setFilterType(type.id)}
                className={`px-3 py-1 rounded-xl text-xs font-bold transition-all active:scale-95 cursor-pointer ${filterType === type.id
                    ? 'bg-[#EA580C] text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
              >
                {type.label}
              </button>
            ))}
          </div>

          {/* Custom Date Range Picker */}
          {rangeOption === 'CUSTOM' && (
            <div className="grid grid-cols-2 gap-2 pt-1 bg-slate-50 p-2 rounded-xl border border-slate-200">
              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase block mb-0.5">Start Date</label>
                <input
                  type="date"
                  value={customStartDate}
                  onChange={e => setCustomStartDate(e.target.value)}
                  className="w-full text-xs font-semibold px-2 py-1 rounded-lg border border-slate-200 bg-white text-slate-900"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase block mb-0.5">End Date</label>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={e => setCustomEndDate(e.target.value)}
                  className="w-full text-xs font-semibold px-2 py-1 rounded-lg border border-slate-200 bg-white text-slate-900"
                />
              </div>
            </div>
          )}

          {/* 3. PASSBOOK TABLE CONTAINER */}
          {filteredTransactions.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 text-center border border-slate-200 shadow-xs">
              <Calendar className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-700">No transactions recorded yet</p>
              <p className="text-xs text-slate-400 mt-1">
                Tap the You Gave or You Got button below to add an entry.
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-visible">
              {/* ORANGE TABLE HEADER: Uncolliding Dedicated Flex Layout */}
              <div className="w-full bg-[#E05A1B] text-white text-[11px] font-bold uppercase tracking-wider rounded-t-xl px-4 py-3 flex items-center justify-between select-none">
                <span className="flex-1 text-left">Date, Due & Note</span>
                <span className="w-24 text-center">You Gave (+)</span>
                <span className="w-24 text-right pr-2">You Got (-)</span>
                <span className="w-8 text-center">Act</span> {/* Dedicated 32px width for the 3-dots */}
              </div>

              {/* Table Rows (Clean White Background, Solid Black Typography, Soft Orange Hover, Overflow Visible) */}
              <div className="divide-y divide-slate-100 bg-white rounded-b-xl overflow-visible">
                {filteredTransactions.map((tx) => {
                  const isUdhaar = tx.type === 'UDHAAR';
                  const dateObj = new Date(tx.date);
                  const isTxOverdue =
                    isUdhaar && tx.dueDate && new Date(tx.dueDate).getTime() < Date.now();
                  const isVoided = tx.status === 'VOIDED' || tx.status === 'RETURNED';

                  const formattedDate = dateObj.toLocaleDateString('en-US', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  });
                  const formattedTime = dateObj.toLocaleTimeString('en-US', {
                    hour: '2-digit',
                    minute: '2-digit',
                  });

                  return (
                    <div
                      key={tx.id}
                      className={`w-full px-4 py-3.5 flex items-center justify-between text-xs bg-white hover:bg-orange-50/30 transition-colors relative ${isVoided ? 'bg-slate-50/60 opacity-70' : ''
                        }`}
                    >
                      {/* Left: Date, Due & Note */}
                      <div className="flex-1 min-w-0 pr-2 flex flex-col">
                        <div className="text-[10px] font-bold text-slate-500 mb-0.5">
                          {formattedDate} • {formattedTime}
                        </div>
                        <div className="flex items-baseline gap-1.5 flex-wrap">
                          {/* PRIMARY TITLE: SOLID BLACK */}
                          <span
                            className={`font-black text-slate-950 text-sm tracking-tight ${isVoided ? 'line-through text-slate-400' : ''
                              }`}
                          >
                            {tx.note || (isUdhaar ? 'Opening Balance' : 'Payment Received')}
                          </span>
                          {/* SUBTITLE BADGE: CLEAN BLACK/SLATE */}
                          {tx.billNumber && (
                            <span className="text-xs font-extrabold text-slate-800">
                              (#{tx.billNumber})
                            </span>
                          )}
                          {isVoided && (
                            <span className="bg-rose-100 text-rose-700 px-1.5 py-0.2 rounded font-black text-[9px] uppercase">
                              [{tx.status}]
                            </span>
                          )}
                          {tx.dueDate && (
                            <span
                              className={`text-[10px] font-semibold ${isTxOverdue ? 'text-amber-700 font-bold' : 'text-slate-500'
                                }`}
                            >
                              Due: {new Date(tx.dueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                            </span>
                          )}
                          {tx.photoProofUrl && (
                            <button
                              type="button"
                              onClick={() => setSelectedPhotoProof(tx.photoProofUrl!)}
                              title="View photo proof of bill"
                              className="p-1 rounded-md bg-blue-50 text-blue-600 hover:bg-blue-100 active:scale-95 transition-all inline-flex items-center gap-1 cursor-pointer"
                            >
                              <ImageIcon className="w-3.5 h-3.5" />
                              <span className="text-[9px] font-bold">Proof</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* You Gave (+) Column */}
                      <div className="w-24 text-center font-black tabular-nums">
                        {isUdhaar ? (
                          <span
                            className={`text-sm ${isVoided ? 'line-through text-slate-400' : 'text-rose-600'
                              }`}
                          >
                            {formatCurrency(tx.amount)}
                          </span>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </div>

                      {/* You Got (-) Column */}
                      <div className="w-24 text-right pr-2 font-black tabular-nums">
                        {!isUdhaar ? (
                          <span
                            className={`text-sm ${isVoided ? 'line-through text-slate-400' : 'text-emerald-600'
                              }`}
                          >
                            {formatCurrency(tx.amount)}
                          </span>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </div>

                      {/* FIXED 3-DOTS ACTION WRAPPER (Dedicated 32px width) */}
                      <div className="w-8 flex items-center justify-center relative">
                        {!isVoided ? (
                          <div className="relative inline-block text-left">
                            {/* 3-Dots Trigger Button */}
                            <button
                              type="button"
                              onClick={() => setActiveDropdownTxId(activeDropdownTxId === tx.id ? null : tx.id)}
                              className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 active:scale-90 transition-all cursor-pointer"
                              aria-label="Actions"
                              title="Actions"
                            >
                              <MoreVertical className="w-4 h-4" />
                            </button>

                            {/* DROPDOWN MENU (Anchored top-right with z-50) */}
                            {activeDropdownTxId === tx.id && (
                              <>
                                {/* Invisible Backdrop to close on click outside */}
                                <div
                                  className="fixed inset-0 z-40"
                                  onClick={() => setActiveDropdownTxId(null)}
                                />

                                {/* Action Menu Box */}
                                <div className="absolute right-0 top-full mt-1.5 w-48 min-w-[180px] bg-white border border-slate-200 rounded-xl shadow-xl z-50 py-1.5 overflow-hidden animate-slide-fade-down text-left">
                                  {tx.photoProofUrl && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActiveDropdownTxId(null);
                                        setSelectedPhotoProof(tx.photoProofUrl!);
                                      }}
                                      className="w-full px-4 py-2 text-left text-xs font-bold text-blue-600 hover:bg-blue-50 flex items-center gap-2.5 transition cursor-pointer"
                                    >
                                      <ImageIcon className="w-3.5 h-3.5" />
                                      <span>View Photo Receipt</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveDropdownTxId(null);
                                      handleVoidTx(tx.id, tx.amount, 'CUSTOMER_RETURN');
                                    }}
                                    className="w-full px-4 py-2.5 text-left text-xs font-bold text-orange-600 hover:bg-orange-50 flex items-center gap-2.5 transition cursor-pointer"
                                  >
                                    <Undo2 className="w-3.5 h-3.5" />
                                    <span>Undo / Return Item</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveDropdownTxId(null);
                                      handleVoidTx(tx.id, tx.amount, 'WRONG_ENTRY');
                                    }}
                                    className="w-full px-4 py-2.5 text-left text-xs font-bold text-red-600 hover:bg-red-50 flex items-center gap-2.5 transition cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Delete Wrong Entry</span>
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleDeleteTx(tx.id)}
                            title="Purge record"
                            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-300 hover:text-red-600 active:scale-95 transition-all cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Infinite Scroll Sentinel for Customer Ledger */}
              <div
                ref={txSentinelRef}
                className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 rounded-b-xl flex items-center justify-between text-[11px] text-slate-500"
              >
                <span>
                  Loaded <strong className="text-slate-800">{filteredTransactions.length}</strong> of{' '}
                  <strong className="text-slate-800">{Math.max(totalTxCount, filteredTransactions.length)}</strong> entries
                </span>
                {hasMoreTransactions && (
                  <button
                    type="button"
                    onClick={() => void loadMoreTransactions()}
                    disabled={isLoadingTransactions}
                    className="px-2.5 py-1 rounded-lg bg-orange-50 text-[#EA580C] font-bold border border-orange-200 hover:bg-orange-100 disabled:opacity-50 cursor-pointer"
                  >
                    {isLoadingTransactions ? 'Loading...' : 'Load Next 50'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>



      {/* UPI QR Payment Modal */}
      {showQrModal && (
        <UpiPaymentQrModal
          profile={profile}
          initialAmount={netBalance > 0 ? netBalance : undefined}
          customerName={customer.name}
          onClose={() => setShowQrModal(false)}
        />
      )}

      {/* Photo Proof Viewer Modal */}
      {selectedPhotoProof && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#1C2541] rounded-2xl max-w-lg w-full p-4 shadow-2xl space-y-3 border border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1">
                <Camera className="w-4 h-4 text-blue-600 dark:text-blue-400" /> Attached Bill Photo Proof
              </span>
              <button
                onClick={() => setSelectedPhotoProof(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 font-bold"
              >
                ✕
              </button>
            </div>
            <div className="rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-900 max-h-[450px] flex items-center justify-center">
              <img
                src={selectedPhotoProof}
                alt="Bill Proof"
                className="max-h-[440px] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-sm w-full p-6 text-[#0F172A] shadow-2xl space-y-4 border border-[#CBD5E1] animate-in fade-in zoom-in-95 duration-150">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto border border-rose-200">
              <Trash2 className="w-6 h-6" />
            </div>
            <div className="text-center">
              <h3 className="font-black text-lg text-[#0F172A]">Delete {customer.name}?</h3>
              <p className="text-xs text-[#64748B] mt-2 leading-relaxed">
                Delete <strong className="text-[#0F172A]">{customer.name}</strong>? All associated passbook records, balance calculations, and proof images will be permanently erased.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                className="py-2.5 rounded-xl border border-[#CBD5E1] text-[#334155] hover:bg-slate-100 font-bold text-xs active:scale-95 transition-all"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteCustomer}
                className="py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-md shadow-rose-600/30 active:scale-95 transition-all"
              >
                Permanently Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Universal Export Format Selector (Ask PDF vs CSV first) */}
      {showExportFormatModal && (
        <ExportFormatModal
          party={customer}
          partyType="CUSTOMER"
          onSelectPdf={() => setShowStatementModal(true)}
          onSelectCsv={handleDownloadCsv}
          onClose={() => setShowExportFormatModal(false)}
        />
      )}

      {/* Multi-Interval Statement Export Modal */}
      {showStatementModal && (
        <StatementIntervalModal
          type="CUSTOMER"
          target={customer}
          profile={profile}
          onClose={() => setShowStatementModal(false)}
        />
      )}

      {/* Universal Export Modal */}
      <UniversalExportModal
        isOpen={isUniversalExportOpen}
        title={`Export ${customer.name}'s Passbook`}
        subtitle="Select timeframe and statement format"
        initialFormat={exportInitialFormat}
        onClose={() => setIsUniversalExportOpen(false)}
        onConfirm={handleUniversalExportConfirm}
      />

      {/* Universal Action Confirmation Modal */}
      <ConfirmActionModal
        isOpen={confirmConfig.isOpen}
        title={confirmConfig.title}
        description={confirmConfig.description}
        confirmLabel={confirmConfig.confirmLabel}
        isDestructive={confirmConfig.isDestructive}
        onConfirm={confirmConfig.onConfirm}
        onClose={() => setConfirmConfig(prev => ({ ...prev, isOpen: false }))}
      />

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-2xl shadow-xl text-xs font-bold flex items-center gap-2 border border-slate-700 animate-in fade-in duration-150">
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
};
