import React, { useState } from 'react';
import {
  Search,
  X,
  UserPlus,
  Phone,
  MessageCircle,
  Clock,
  ArrowUpRight,
  ArrowDownLeft,
  CheckCircle2,
  AlertTriangle,
  Users,
  FileSpreadsheet,
  Download,
} from 'lucide-react';
import { CustomerWithBalance, BusinessProfile } from '../types';
import { LocalKhataStorage } from '../services/storage';
import { BulkWhatsAppModal } from './BulkWhatsAppModal';
import { i18n } from '../services/i18n';
import { exportCustomersToCsv } from '../services/csvReport';
import { generateDuesSummaryPdf, formatBankDetailsForWhatsApp } from '../services/pdfReport';
import { UniversalExportModal, ExportPeriodType, ExportFormatType } from './UniversalExportModal';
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
}

export type CustomerFilterChip = 'ALL' | 'OVERDUE' | 'HIGHEST_BALANCE' | 'SETTLED';

export const CustomersScreen: React.FC<CustomersScreenProps> = ({
  customers,
  onSelectCustomer,
  onAddCustomerClick,
  onQuickTransactionClick,
  profile,
  isSplitView = false,
  selectedCustomerId,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebouncedValue(searchQuery, 250);
  const [filterChip, setFilterChip] = useState<CustomerFilterChip>('ALL');
  const [selectedCustomerIds, setSelectedCustomerIds] = useState<Set<string>>(new Set());
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);

  const {
    items: pagedDbCustomers,
    totalCount: dbTotalCustomers,
    hasMore: hasMoreCustomers,
    isLoading: isLoadingCustomers,
    loadMore: loadMoreCustomers,
    sentinelRef,
  } = useScalablePagedList<CustomerWithBalance>(
    async (offset, limit) => {
      return LocalKhataStorage.getCustomersPage({
        offset,
        limit,
        searchQuery: debouncedSearch,
        sortBy: filterChip === 'HIGHEST_BALANCE' ? 'balance' : 'updatedAt',
      });
    },
    [debouncedSearch, filterChip, customers.length],
    50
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

  const countAll = customers.filter(c => !c.is_system_walkin && c.id !== 'SYS_WALKIN_CASH').length;
  const countOverdue = customers.filter(c => !c.is_system_walkin && c.id !== 'SYS_WALKIN_CASH' && isDueOrOverdue(c)).length;
  const countHighest = customers.filter(c => !c.is_system_walkin && c.id !== 'SYS_WALKIN_CASH' && c.netBalance > 0).length;
  const countSettled = customers.filter(c => !c.is_system_walkin && c.id !== 'SYS_WALKIN_CASH' && c.netBalance === 0).length;

  // Filter & Sort Logic (indexed 50-item cursor windowing + 250ms debounced search)
  const filteredCustomers = (pagedDbCustomers.length > 0 || debouncedSearch ? pagedDbCustomers : customers)
    .filter(c => {
      // Exclude dedicated walk-in cash customer
      if (c.is_system_walkin || c.id === 'SYS_WALKIN_CASH') return false;
      // Filter chip
      if (filterChip === 'OVERDUE' && !isDueOrOverdue(c)) return false;
      if (filterChip === 'HIGHEST_BALANCE' && c.netBalance <= 0) return false;
      if (filterChip === 'SETTLED' && c.netBalance !== 0) return false;
      // Search
      const q = debouncedSearch.toLowerCase().trim();
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        (c.address && c.address.toLowerCase().includes(q))
      );
    })
    .sort((a, b) => {
      if (filterChip === 'HIGHEST_BALANCE') {
        return b.netBalance - a.netBalance;
      }
      if (filterChip === 'OVERDUE') {
        const dueA = a.earliestDueDate ? new Date(a.earliestDueDate).getTime() : 0;
        const dueB = b.earliestDueDate ? new Date(b.earliestDueDate).getTime() : 0;
        return dueA - dueB || b.netBalance - a.netBalance;
      }
      return b.netBalance - a.netBalance;
    });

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

  const selectAllDue = () => {
    const dueIds = new Set(customers.filter(c => c.netBalance > 0).map(c => c.id));
    setSelectedCustomerIds(dueIds);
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
    const msg = `Hello ${c.name}, your pending balance at ${profile.businessName} is ${amountStr}, due by ${dueDateStr}. Please clear it at your earliest convenience.${bankBlock ? `\n\n${bankBlock}` : ''}`;
    const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank');
  };

  const handleCall = (phone: string, e: React.MouseEvent) => {
    e.stopPropagation();
    window.location.href = `tel:${phone}`;
  };

  const handleExportConfirm = async (config: {
    period: ExportPeriodType;
    format: ExportFormatType;
    startDate?: string;
    endDate?: string;
  }) => {
    if (config.format === 'PDF') {
      await generateDuesSummaryPdf(filteredCustomers, profile);
    } else {
      await exportCustomersToCsv(filteredCustomers);
    }
  };

  return (
    <div className="space-y-4 pb-28">
      {/* Full-Width Search Header */}
      <div className="bg-white rounded-2xl p-3 border border-[#E2E8F0] shadow-[0_4px_12px_rgba(0,0,0,0.03)] space-y-3">
        <div className="relative flex items-center">
          <Search className="w-5 h-5 text-[#64748B] absolute left-3.5 pointer-events-none" />
          <input
            id="customer-search-input"
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search by name, phone or locality (Press / or Ctrl+K)"
            className="w-full pl-11 pr-10 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-[15px] text-[#0F172A] placeholder-[#64748B] font-medium focus:outline-none focus:ring-2 focus:ring-[#EA580C] focus:bg-white transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 p-1 rounded-full text-[#64748B] hover:text-[#0F172A] hover:bg-slate-200 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Horizontal Filter Chips */}
        <div className="flex items-center justify-between gap-2 overflow-x-auto pb-0.5 no-scrollbar">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setFilterChip('ALL')}
              className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap active:scale-95 transition-all cursor-pointer ${
                filterChip === 'ALL'
                  ? 'bg-[#EA580C] text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              All ({countAll})
            </button>
            <button
              type="button"
              onClick={() => setFilterChip('OVERDUE')}
              className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap active:scale-95 transition-all cursor-pointer flex items-center gap-1.5 ${
                filterChip === 'OVERDUE'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : countOverdue > 0
                  ? 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <span>Due / Overdue</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${filterChip === 'OVERDUE' ? 'bg-white/20 text-white' : 'bg-rose-100 text-rose-800'}`}>
                {countOverdue}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setFilterChip('HIGHEST_BALANCE')}
              className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap active:scale-95 transition-all cursor-pointer ${
                filterChip === 'HIGHEST_BALANCE'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Highest Balance ({countHighest})
            </button>
            <button
              type="button"
              onClick={() => setFilterChip('SETTLED')}
              className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap active:scale-95 transition-all cursor-pointer ${
                filterChip === 'SETTLED'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Settled (₹0) ({countSettled})
            </button>
          </div>

          <button
            onClick={onAddCustomerClick}
            className="px-3.5 py-1.5 rounded-full bg-[#EA580C] hover:bg-[#C2410C] text-white font-extrabold text-xs flex items-center gap-1.5 shadow-xs shrink-0 active:scale-95 transition-all cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>+ Customer</span>
          </button>
        </div>
      </div>

      {/* Bulk Selection Header Bar (if dues present) */}
      <div className="flex items-center justify-between px-1 text-xs font-semibold text-[#64748B]">
        <span>
          Showing {filteredCustomers.length} of {dbTotalCustomers || countAll} ledger accounts
        </span>
        <div className="flex items-center gap-2">
          {/* Combined Export Trigger */}
          <button
            type="button"
            onClick={() => setIsExportModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-orange-50 text-[#EA580C] border border-orange-200 text-xs font-bold hover:bg-orange-100 active:scale-95 transition-all"
            title="Export Customer Accounts to PDF or CSV"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{i18n.t('export_pdf_csv')}</span>
          </button>
          <span className="text-slate-300">|</span>
          <button
            onClick={selectAllDue}
            className="text-[#EA580C] hover:underline font-bold active:scale-95 transition-all"
          >
            {i18n.t('select_all_due')}
          </button>
          {selectedCustomerIds.size > 0 && (
            <button
              onClick={clearSelection}
              className="text-[#64748B] hover:text-[#0F172A] active:scale-95 transition-all"
            >
              Clear ({selectedCustomerIds.size})
            </button>
          )}
        </div>
      </div>

      {/* Customer Cards List with Staggered Slide Entry Animation */}
      {filteredCustomers.length === 0 ? (
        <div className="bg-white rounded-xl p-8 text-center border border-[#E2E8F0] shadow-xs space-y-2">
          <Users className="w-12 h-12 text-[#94A3B8] mx-auto mb-1" />
          <h3 className="font-extrabold text-base text-[#0F172A]">
            {customers.length === 0 ? "No customers yet" : i18n.t('no_customers')}
          </h3>
          <p className="text-xs text-[#64748B] max-w-sm mx-auto">
            {searchQuery
              ? `No customer accounts matching "${searchQuery}".`
              : 'No customers yet. Add your first customer to start tracking udhaar.'}
          </p>
          <button
            onClick={onAddCustomerClick}
            className="mt-3 px-5 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-bold text-xs shadow-md shadow-orange-500/20 active:scale-95 transition-all inline-flex items-center gap-1.5"
          >
            <UserPlus className="w-4 h-4" />
            <span>{customers.length === 0 ? "+ Add First Customer" : "+ Add New Customer"}</span>
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredCustomers.map((c, index) => {
            const hasDue = c.netBalance > 0;
            const isAdvance = c.netBalance < 0;
            const isSelected = selectedCustomerIds.has(c.id);

            // Customer initials for circular avatar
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
                  animationDelay: `${Math.min(index * 35, 350)}ms`,
                }}
                onClick={() => onSelectCustomer(c)}
                className={`bg-white rounded-xl p-4 border transition-all duration-200 cursor-pointer shadow-xs hover:shadow-md animate-slide-fade-up ${
                  selectedCustomerId === c.id
                    ? 'border-[#EA580C] ring-2 ring-orange-500/30 bg-orange-50/30'
                    : isSelected
                    ? 'border-[#EA580C] ring-2 ring-orange-500/20 bg-orange-50/20'
                    : 'border-[#E2E8F0] hover:border-slate-300'
                }`}
              >
                {/* Top Row: Checkbox, Avatar, Details, Balance */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {/* Checkbox for Bulk WhatsApp Selection */}
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={e => toggleSelect(c.id, e as any)}
                      onClick={e => e.stopPropagation()}
                      className="w-4 h-4 rounded text-[#EA580C] focus:ring-[#EA580C] border-[#CBD5E1] cursor-pointer shrink-0"
                    />

                    {/* Circular Avatar */}
                    <div
                      className={`w-11 h-11 rounded-full flex items-center justify-center font-black text-sm shrink-0 border ${
                        hasDue
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : isAdvance
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      {initials}
                    </div>

                    {/* Name, Phone, Last Transaction */}
                    <div className="min-w-0">
                      <h4 className="font-extrabold text-[15px] text-[#0F172A] truncate">
                        {c.name}
                      </h4>
                      <p className="text-xs text-[#64748B] flex items-center gap-1.5 mt-0.5">
                        <span className="font-mono">{c.phone}</span>
                        {c.lastTransactionDate && (
                          <>
                            <span>•</span>
                            <span className="flex items-center gap-0.5 text-[11px] text-[#94A3B8]">
                              <Clock className="w-3 h-3" />
                              {new Date(c.lastTransactionDate).toLocaleDateString('en-US', {
                                month: 'short',
                                day: 'numeric',
                              })}
                            </span>
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Due Balance Status */}
                  <div className="text-right shrink-0">
                    <div
                      className={`text-base font-black ${
                        hasDue
                          ? 'text-[#EF4444]'
                          : isAdvance
                          ? 'text-[#10B981]'
                          : 'text-[#64748B]'
                      }`}
                    >
                      {hasDue
                        ? formatCurrency(c.netBalance)
                        : isAdvance
                        ? formatCurrency(c.netBalance)
                        : 'Settled'}
                    </div>

                    <div className="mt-0.5">
                      {hasDue ? (
                        <span className="inline-block text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#FEF2F2] text-[#991B1B] border border-red-200">
                          Due
                        </span>
                      ) : isAdvance ? (
                        <span className="inline-block text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#065F46] border border-emerald-200">
                          Advance
                        </span>
                      ) : (
                        <span className="inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                          Clean
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Bottom Direct Action Row: [+ Gave], [- Got], WhatsApp */}
                <div className="mt-3 pt-3 border-t border-[#F1F5F9] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={e => handleCall(c.phone, e)}
                      title="Call customer"
                      className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100 transition-colors"
                    >
                      <Phone className="w-4 h-4" />
                    </button>

                    {hasDue && (
                      <button
                        onClick={e => handleDirectWhatsApp(c, e)}
                        title="Send WhatsApp payment reminder"
                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold border border-emerald-200 active:scale-95 transition-all"
                      >
                        <MessageCircle className="w-3.5 h-3.5 fill-emerald-600" />
                        <span>WhatsApp</span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {/* [+ Gave] Button (Red Outline) */}
                    <button
                      onClick={e => {
                        e.stopPropagation();
                        onQuickTransactionClick(c, 'UDHAAR');
                      }}
                      className="px-3 py-1 rounded-xl border border-rose-300 text-rose-700 bg-rose-50/50 hover:bg-rose-100 text-xs font-extrabold flex items-center gap-1 active:scale-95 transition-all"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      <span>+ Gave</span>
                    </button>

                    {/* [- Got] Button (Green Outline) */}
                    <button
                      onClick={e => {
                        e.stopPropagation();
                        onQuickTransactionClick(c, 'JAMA');
                      }}
                      className="px-3 py-1 rounded-xl border border-emerald-300 text-emerald-700 bg-emerald-50/50 hover:bg-emerald-100 text-xs font-extrabold flex items-center gap-1 active:scale-95 transition-all"
                    >
                      <ArrowDownLeft className="w-3.5 h-3.5" />
                      <span>- Got</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
          <div ref={sentinelRef} className="py-2 flex items-center justify-center">
            {hasMoreCustomers && (
              <button
                type="button"
                disabled={isLoadingCustomers}
                onClick={() => void loadMoreCustomers()}
                className="px-4 py-1.5 rounded-xl bg-orange-50 text-[#EA580C] border border-orange-200 text-xs font-bold"
              >
                {isLoadingCustomers ? 'Loading...' : 'Load Next 50 Customers'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Floating Sticky Bulk WhatsApp Action Bar */}
      {selectedCustomerIds.size > 0 && (
        <div className="fixed bottom-18 left-0 right-0 z-40 max-w-[480px] mx-auto px-4 pointer-events-none animate-in slide-in-from-bottom-4 duration-200">
          <div className="pointer-events-auto bg-[#0F172A] text-white rounded-2xl p-3.5 shadow-2xl border border-slate-700 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>{selectedCustomerIds.size} Customers Selected</span>
              </div>
              <div className="text-[11px] text-slate-300 mt-0.5">
                Total Due: <strong className="text-white">{formatCurrency(totalSelectedDue)}</strong>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={clearSelection}
                className="px-2.5 py-1.5 rounded-xl text-xs font-bold text-slate-400 hover:text-white transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => setShowBulkModal(true)}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center gap-1.5 shadow-md shadow-emerald-500/20 active:scale-95 transition-all"
              >
                <MessageCircle className="w-4 h-4 fill-white" />
                <span>Send Bulk Reminders</span>
              </button>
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
