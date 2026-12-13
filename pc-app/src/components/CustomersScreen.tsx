import React, { useState, useMemo } from 'react';
import {
  Search,
  X,
  UserPlus,
  Phone,
  MessageCircle,
  Clock,
  ArrowUpRight,
  ArrowDownLeft,
  FileText,
  Download,
  Users,
  CheckCircle2,
  AlertTriangle,
  BookOpen,
} from 'lucide-react';
import { CustomerWithBalance, BusinessProfile } from '../types';
import { LocalKhataStorage } from '../services/storage';
import { BulkWhatsAppModal } from './BulkWhatsAppModal';
import { UniversalExportModal, ExportPeriodType, ExportFormatType } from './UniversalExportModal';
import { CustomerDetailView } from './CustomerDetailView';
import { generateCustomerPdfStatement, generateDuesSummaryPdf, formatBankDetailsForWhatsApp } from '../services/pdfReport';
import { exportCustomersToCsv } from '../services/csvReport';
import { i18n } from '../services/i18n';
import { useDebouncedValue, useScalablePagedList } from '../hooks/useScalableList';
import { toPaise, fromPaise, addPaise } from '../utils/currencyMath';

interface CustomersScreenProps {
  customers: CustomerWithBalance[];
  onSelectCustomer: (customer: CustomerWithBalance) => void;
  onAddCustomerClick: () => void;
  onQuickTransactionClick: (customer: CustomerWithBalance, type: 'UDHAAR' | 'JAMA') => void;
  profile: BusinessProfile;
  isSplitView?: boolean;
  selectedCustomerId?: string;
  onRefresh?: () => void;
  onEditCustomer?: (customer: CustomerWithBalance) => void;
}

export type CustomerFilterTab = 'ALL' | 'OVERDUE' | 'HIGHEST_BALANCE' | 'SETTLED';

export const CustomersScreen: React.FC<CustomersScreenProps> = ({
  customers,
  onSelectCustomer,
  onAddCustomerClick,
  onQuickTransactionClick,
  profile,
  onRefresh,
  onEditCustomer,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<CustomerFilterTab>('ALL');
  const [selectedCustomerIds, setSelectedCustomerIds] = useState<Set<string>>(new Set());
  const [activeDrawerCustomer, setActiveDrawerCustomer] = useState<CustomerWithBalance | null>(null);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const debouncedSearch = useDebouncedValue(searchQuery, 250);
  const pageSize = 50;

  const {
    items: pagedDbCustomers,
    totalCount: dbTotalCustomers,
    hasMore: hasMoreCustomers,
    isLoading: isLoadingCustomersPage,
    loadMore: loadMoreCustomers,
    sentinelRef,
  } = useScalablePagedList<CustomerWithBalance>(
    async (offset, limit) => {
      return LocalKhataStorage.getCustomersPage({
        offset,
        limit,
        searchQuery: debouncedSearch,
        sortBy: filterTab === 'HIGHEST_BALANCE' ? 'balance' : 'updatedAt',
      });
    },
    [debouncedSearch, filterTab, customers.length],
    pageSize
  );

  const currencySymbol = profile.currencySymbol || '₹';

  const formatCurrency = (amount: number) => {
    return i18n.formatAmount(amount, currencySymbol);
  };

  const isDueOrOverdue = (c: CustomerWithBalance) => {
    if (c.netBalance <= 0) return false;
    if (c.isOverdue) return true;
    if (c.earliestDueDate) {
      const dueTime = new Date(c.earliestDueDate).getTime();
      return dueTime <= Date.now() + 24 * 60 * 60 * 1000;
    }
    return false;
  };

  const nonSystemCustomers = useMemo(
    () => customers.filter(c => !c.is_system_walkin && c.id !== 'SYS_WALKIN_CASH'),
    [customers]
  );

  const countAll = nonSystemCustomers.length;
  const countOverdue = nonSystemCustomers.filter(c => isDueOrOverdue(c)).length;
  const countHighest = nonSystemCustomers.filter(c => c.netBalance > 0).length;
  const countSettled = nonSystemCustomers.filter(c => c.netBalance === 0).length;

  // New this month count
  const currentMonth = new Date().getMonth();
  const currentYear = new Date().getFullYear();
  const currentMonthLabel = new Date().toLocaleDateString('en-IN', { month: 'short' });
  const newThisMonthCount = nonSystemCustomers.filter(c => {
    if (c.createdAt) {
      const d = new Date(c.createdAt);
      return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
    }
    return false;
  }).length;

  // Recovery Rate
  const settledOrPayingCount = nonSystemCustomers.filter(c => c.netBalance === 0 || c.totalGot > 0).length;
  const recoveryRate = countAll > 0 ? Math.round((settledOrPayingCount / countAll) * 100) : 100;

  // Filter & Sort Logic
  const filteredCustomers = useMemo(() => {
    return nonSystemCustomers
      .filter(c => {
        if (filterTab === 'OVERDUE' && !isDueOrOverdue(c)) return false;
        if (filterTab === 'HIGHEST_BALANCE' && c.netBalance <= 0) return false;
        if (filterTab === 'SETTLED' && c.netBalance !== 0) return false;

        const q = searchQuery.toLowerCase().trim();
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.phone.includes(q) ||
          (c.address && c.address.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (filterTab === 'HIGHEST_BALANCE') {
          return b.netBalance - a.netBalance;
        }
        if (filterTab === 'OVERDUE') {
          const dueA = a.earliestDueDate ? new Date(a.earliestDueDate).getTime() : 0;
          const dueB = b.earliestDueDate ? new Date(b.earliestDueDate).getTime() : 0;
          return dueA - dueB || b.netBalance - a.netBalance;
        }
        return b.netBalance - a.netBalance;
      });
  }, [nonSystemCustomers, filterTab, searchQuery]);

  // Pagination calculation: use indexed cursor page slices (50 items/chunk) when ALL/HIGHEST_BALANCE
  const paginatedCustomers = useMemo(() => {
    if (filterTab === 'OVERDUE') {
      return pagedDbCustomers.filter(c => isDueOrOverdue(c));
    }
    if (filterTab === 'SETTLED') {
      return pagedDbCustomers.filter(c => c.netBalance === 0);
    }
    if (filterTab === 'HIGHEST_BALANCE') {
      return pagedDbCustomers.filter(c => c.netBalance > 0);
    }
    return pagedDbCustomers.length > 0 || debouncedSearch
      ? pagedDbCustomers
      : filteredCustomers.slice(0, pageSize);
  }, [pagedDbCustomers, filterTab, debouncedSearch, filteredCustomers]);
  // Bulk Selection
  const toggleSelect = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedCustomerIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const selectAllFiltered = () => {
    if (selectedCustomerIds.size === paginatedCustomers.length && paginatedCustomers.length > 0) {
      setSelectedCustomerIds(new Set());
    } else {
      setSelectedCustomerIds(new Set(paginatedCustomers.map(c => c.id)));
    }
  };

  const clearSelection = () => {
    setSelectedCustomerIds(new Set());
  };

  const selectedList = customers.filter(c => selectedCustomerIds.has(c.id));
  const selectedDueList = selectedList.filter(c => c.netBalance > 0);
  const totalSelectedDue = fromPaise(
    selectedDueList.reduce((sumPaise, c) => addPaise(sumPaise, toPaise(c.netBalance)), 0)
  );

  // Individual WhatsApp Reminder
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
    const bankBlock = formatBankDetailsForWhatsApp(profile);
    const msg = `Hello ${c.name}, your pending balance at ${profile.businessName} is ${amountStr}, due by ${dueDateStr}. Please clear it at your earliest convenience via UPI or cash.${bankBlock ? `\n\n${bankBlock}` : ''}`;
    const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank');
  };

  // 1-Tap Statement PDF Export
  const handleExportCustomerPdf = async (c: CustomerWithBalance, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const passbook = LocalKhataStorage.getCustomerPassbook(c.id);
      if (passbook) {
        await generateCustomerPdfStatement(c, passbook.transactions, profile);
      }
    } catch (err) {
      console.error('PDF export error:', err);
    }
  };

  const handleExportConfirm = async (config: {
    period: ExportPeriodType;
    format: ExportFormatType;
  }) => {
    if (config.format === 'PDF') {
      await generateDuesSummaryPdf(filteredCustomers, profile);
    } else {
      await exportCustomersToCsv(filteredCustomers);
    }
  };

  return (
    <div className="w-full space-y-6 pb-16 font-['Inter',sans-serif]">
      {/* ======================================================== */}
      {/* ROW 1: 4-COLUMN CUSTOMER KPI SUMMARY CARDS               */}
      {/* ======================================================== */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Customers */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
              Total Customers
            </span>
            <div className="text-2xl font-black text-slate-900 mt-1">
              {countAll}
            </div>
            <span className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1 mt-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" />
              Active Ledger Accounts
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-orange-50 text-[#EA580C] flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
        </div>

        {/* Card 2: New This Month */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
              New This Month
            </span>
            <div className="text-2xl font-black text-slate-900 mt-1">
              {newThisMonthCount}
            </div>
            <span className="text-[11px] text-slate-500 font-medium mt-1 block">
              Added in {currentMonthLabel}
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <UserPlus className="w-5 h-5" />
          </div>
        </div>

        {/* Card 3: Recovery Rate */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
              Recovery Rate
            </span>
            <div className="text-2xl font-black text-emerald-700 mt-1">
              {recoveryRate}%
            </div>
            <span className="text-[11px] text-slate-500 font-medium mt-1 block">
              {settledOrPayingCount} paying or settled
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        {/* Card 4: Overdue Accounts */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
              Overdue Accounts
            </span>
            <div className="text-2xl font-black text-rose-600 mt-1">
              {countOverdue}
            </div>
            <span className="text-[11px] text-rose-600 font-medium mt-1 block">
              Pending collections
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* ======================================================== */}
      {/* ROW 2: FULL-WIDTH CUSTOMER TABLE & TOOLBAR               */}
      {/* ======================================================== */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs space-y-4">
        {/* Row 1: Search + Actions */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-lg">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search customer by name, phone, or address..."
              className="w-full pl-10 pr-9 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-900 placeholder-slate-400 focus:bg-white focus:border-[#EA580C] outline-hidden transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={() => setIsExportModalOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
              title="Export Customer Accounts to PDF or CSV"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>Export PDF / CSV</span>
            </button>

            <button
              type="button"
              onClick={onAddCustomerClick}
              className="px-4 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-bold flex items-center gap-1.5 shadow-xs shadow-orange-500/20 active:scale-95 transition-all cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>+ Add Customer</span>
            </button>
          </div>
        </div>

        {/* Row 2: Filter Tabs */}
        <div className="flex items-center justify-between gap-3 pt-1 border-t border-slate-100 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap">
            {[
              { id: 'ALL' as const, label: 'All Customers', count: countAll },
              { id: 'OVERDUE' as const, label: 'Overdue / Due Today', count: countOverdue },
              { id: 'HIGHEST_BALANCE' as const, label: 'Highest Balance', count: countHighest },
              { id: 'SETTLED' as const, label: 'Settled (₹0)', count: countSettled },
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  filterTab === tab.id
                    ? 'bg-orange-50 text-[#EA580C] border border-orange-200 shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                    filterTab === tab.id
                      ? 'bg-orange-200/60 text-[#EA580C]'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          <div className="text-xs text-slate-400 font-medium">
            Showing <strong className="text-slate-700">{filteredCustomers.length}</strong> accounts
          </div>
        </div>
      </div>

      {/* ======================================================== */}
      {/* FULL-WIDTH CUSTOMERS DATA TABLE                          */}
      {/* ======================================================== */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {filteredCustomers.length === 0 ? (
          <div className="p-16 text-center text-slate-400 space-y-3">
            <Users className="w-12 h-12 mx-auto text-slate-300" />
            <h3 className="font-extrabold text-sm text-slate-800">
              {customers.length === 0 ? 'No customers yet' : 'No matching customer accounts'}
            </h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              {customers.length === 0
                ? 'Add your first customer to start tracking udhaar, recording payments, and sending WhatsApp reminders.'
                : `No customers found matching "${searchQuery}".`}
            </p>
            <button
              type="button"
              onClick={onAddCustomerClick}
              className="mt-2 px-4 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer active:scale-95 transition-all"
            >
              <UserPlus className="w-4 h-4" />
              <span>+ Add Customer</span>
            </button>
          </div>
        ) : (
          <div>
            <div className="w-full overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-2.5 lg:px-3 w-9">
                      <input
                        type="checkbox"
                        checked={
                          selectedCustomerIds.size === paginatedCustomers.length &&
                          paginatedCustomers.length > 0
                        }
                        onChange={selectAllFiltered}
                        className="w-4 h-4 rounded text-[#EA580C] focus:ring-[#EA580C] border-slate-300 cursor-pointer"
                      />
                    </th>
                    <th className="py-3 px-2.5 lg:px-3">Customer Name & Phone</th>
                    <th className="py-3 px-2 lg:px-3 whitespace-nowrap">Last Activity</th>
                    <th className="py-3 px-2 lg:px-3 text-right whitespace-nowrap">Total Given</th>
                    <th className="py-3 px-2 lg:px-3 text-right whitespace-nowrap">Total Got</th>
                    <th className="py-3 px-2 lg:px-3 text-center whitespace-nowrap">Net Balance</th>
                    <th className="py-3 px-2.5 lg:px-3 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedCustomers.map(c => {
                    const hasDue = c.netBalance > 0;
                    const isAdvance = c.netBalance < 0;
                    const isSelected = selectedCustomerIds.has(c.id);

                    const initials =
                      c.name
                        .trim()
                        .split(' ')
                        .map(p => p[0])
                        .slice(0, 2)
                        .join('')
                        .toUpperCase() || 'C';

                    const lastDateStr = c.lastTransactionDate
                      ? new Date(c.lastTransactionDate).toLocaleDateString('en-IN', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })
                      : 'No entries';

                    return (
                      <tr
                        key={c.id}
                        onClick={() => {
                          setActiveDrawerCustomer(c);
                          onSelectCustomer(c);
                        }}
                        className={`hover:bg-orange-50/40 transition-colors cursor-pointer group ${
                          isSelected ? 'bg-orange-50/30' : ''
                        }`}
                      >
                        {/* Checkbox */}
                        <td
                          className="py-3.5 px-2.5 lg:px-3"
                          onClick={e => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={e => toggleSelect(c.id, e as any)}
                            className="w-4 h-4 rounded text-[#EA580C] focus:ring-[#EA580C] border-slate-300 cursor-pointer"
                          />
                        </td>

                        {/* Name & Phone */}
                        <td className="py-3.5 px-2.5 lg:px-3 font-bold text-slate-900 max-w-[220px]">
                          <div className="flex items-center gap-2.5">
                            <div
                              className={`w-8 h-8 rounded-xl flex items-center justify-center font-black text-[11px] shrink-0 ${
                                hasDue
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : isAdvance
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-100 text-slate-600 border border-slate-200'
                              }`}
                            >
                              {initials}
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 group-hover:text-[#EA580C] transition-colors truncate">
                                {c.name}
                              </div>
                              <div className="text-[11px] text-slate-500 font-medium flex items-center gap-1 mt-0.5">
                                <span className="shrink-0">{c.phone}</span>
                                {c.address && (
                                  <>
                                    <span>&bull;</span>
                                    <span className="truncate max-w-[90px]">{c.address}</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Last Activity */}
                        <td className="py-3.5 px-2 lg:px-3 text-slate-500 whitespace-nowrap">
                          <div className="flex items-center gap-1 text-[11px]">
                            <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>{lastDateStr}</span>
                          </div>
                        </td>

                        {/* Total Given */}
                        <td className="py-3.5 px-2 lg:px-3 text-right font-bold text-rose-600 whitespace-nowrap tabular-nums">
                          {formatCurrency(c.totalGave || 0)}
                        </td>

                        {/* Total Got */}
                        <td className="py-3.5 px-2 lg:px-3 text-right font-bold text-emerald-700 whitespace-nowrap tabular-nums">
                          {formatCurrency(c.totalGot || 0)}
                        </td>

                        {/* Net Balance Pill */}
                        <td className="py-3.5 px-2 lg:px-3 text-center whitespace-nowrap">
                          {hasDue ? (
                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 font-black text-[11px] tabular-nums">
                              <span>Due: {formatCurrency(c.netBalance)}</span>
                            </span>
                          ) : isAdvance ? (
                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-black text-[11px] tabular-nums">
                              <span>Adv: {formatCurrency(Math.abs(c.netBalance))}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-slate-100 text-slate-600 font-bold text-[11px]">
                              <span>Settled (₹0)</span>
                            </span>
                          )}
                        </td>

                        {/* Actions */}
                        <td
                          className="py-3.5 px-2.5 lg:px-3 text-right whitespace-nowrap"
                          onClick={e => e.stopPropagation()}
                        >
                          <div className="flex items-center justify-end gap-1">
                            {/* Passbook Button */}
                            <button
                              type="button"
                              onClick={() => {
                                setActiveDrawerCustomer(c);
                                onSelectCustomer(c);
                              }}
                              className="px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-orange-50 hover:border-orange-300 text-slate-700 hover:text-[#EA580C] font-bold text-[11px] flex items-center gap-1 active:scale-95 transition-all cursor-pointer shadow-2xs"
                              title="Open Customer Passbook & Full Ledger"
                            >
                              <BookOpen className="w-3 h-3 text-[#EA580C]" />
                              <span>Passbook</span>
                            </button>

                            {/* + Give Button */}
                            <button
                              type="button"
                              onClick={() => onQuickTransactionClick(c, 'UDHAAR')}
                              className="px-2 py-1 rounded-lg border border-rose-200 bg-rose-50/50 hover:bg-rose-100 text-rose-700 font-bold text-[11px] flex items-center gap-0.5 active:scale-95 transition-all cursor-pointer"
                              title="You Gave (Credit)"
                            >
                              <ArrowUpRight className="w-3 h-3" />
                              <span>+ Give</span>
                            </button>

                            {/* + Got Button */}
                            <button
                              type="button"
                              onClick={() => onQuickTransactionClick(c, 'JAMA')}
                              className="px-2 py-1 rounded-lg border border-emerald-200 bg-emerald-50/50 hover:bg-emerald-100 text-emerald-700 font-bold text-[11px] flex items-center gap-0.5 active:scale-95 transition-all cursor-pointer"
                              title="You Got (Payment)"
                            >
                              <ArrowDownLeft className="w-3 h-3" />
                              <span>+ Got</span>
                            </button>

                            {/* WhatsApp Reminder Button */}
                            {hasDue && (
                              <button
                                type="button"
                                onClick={e => handleDirectWhatsApp(c, e)}
                                className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition-all active:scale-95 cursor-pointer"
                                title="Send WhatsApp Reminder"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {/* PDF Statement Button */}
                            <button
                              type="button"
                              onClick={e => handleExportCustomerPdf(c, e)}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-orange-50 hover:text-[#EA580C] text-slate-700 border border-slate-200 transition-all active:scale-95 cursor-pointer"
                              title="Download Statement PDF"
                            >
                              <FileText className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Infinite Scroll Sentinel & Footer */}
            <div ref={sentinelRef} className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <div>
                Showing <strong className="text-slate-800">{paginatedCustomers.length}</strong> of{' '}
                <strong className="text-slate-800">{dbTotalCustomers || filteredCustomers.length}</strong> customers
                {isLoadingCustomersPage && <span className="ml-2 text-[#EA580C] font-semibold">Loading...</span>}
              </div>

              {hasMoreCustomers && (
                <button
                  type="button"
                  onClick={() => void loadMoreCustomers()}
                  disabled={isLoadingCustomersPage}
                  className="px-3 py-1.5 rounded-lg border border-orange-200 bg-orange-50 text-[#EA580C] font-bold hover:bg-orange-100 disabled:opacity-50 cursor-pointer"
                >
                  {isLoadingCustomersPage ? 'Loading...' : 'Load Next 50'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ======================================================== */}
      {/* FLOATING BULK WHATSAPP BAR                               */}
      {/* ======================================================== */}
      {selectedCustomerIds.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-slate-900 text-white rounded-2xl px-5 py-3 shadow-2xl border border-slate-700 flex items-center gap-4 animate-in fade-in slide-in-from-bottom-3 duration-200">
          <div>
            <div className="text-xs font-extrabold flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>{selectedCustomerIds.size} Customers Selected</span>
            </div>
            <div className="text-[11px] text-slate-300">
              Total Dues: <strong className="text-white">{formatCurrency(totalSelectedDue)}</strong>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={clearSelection}
              className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => setShowBulkModal(true)}
              className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition-all active:scale-95 cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Bulk WhatsApp</span>
            </button>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* CENTERED DESKTOP MODAL FOR CUSTOMER LEDGER (max-w-4xl)   */}
      {/* ======================================================== */}
      {activeDrawerCustomer && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col animate-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-white shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-orange-100 text-[#EA580C] font-black text-sm flex items-center justify-center">
                  {activeDrawerCustomer.name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <h3 className="font-bold text-base sm:text-lg text-slate-900 leading-tight">
                    {activeDrawerCustomer.name}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">
                    {activeDrawerCustomer.phone} &bull; Customer Ledger Passbook
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveDrawerCustomer(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
                title="Close Passbook"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body (CustomerDetailView) */}
            <div className="flex-1 overflow-y-auto">
              <CustomerDetailView
                customer={activeDrawerCustomer}
                profile={profile}
                onBack={() => setActiveDrawerCustomer(null)}
                embedded={true}
                onRefresh={() => {
                  onRefresh?.();
                  const refreshed = LocalKhataStorage.getCustomersWithBalances().find(
                    cust => cust.id === activeDrawerCustomer.id
                  );
                  if (refreshed) setActiveDrawerCustomer(refreshed);
                }}
                onOpenTransactionModal={type =>
                  onQuickTransactionClick(activeDrawerCustomer, type)
                }
                onEditCustomer={cust => onEditCustomer?.(cust)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Bulk WhatsApp Modal */}
      {showBulkModal && (
        <BulkWhatsAppModal
          selectedCustomers={selectedDueList}
          profile={profile}
          onClose={() => setShowBulkModal(false)}
        />
      )}

      {/* Universal Export Modal */}
      <UniversalExportModal
        isOpen={isExportModalOpen}
        title="Export Customer Accounts"
        subtitle={`Exporting ${filteredCustomers.length} customer ledgers`}
        onClose={() => setIsExportModalOpen(false)}
        onConfirm={handleExportConfirm}
      />
    </div>
  );
};
