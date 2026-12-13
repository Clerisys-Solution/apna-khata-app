import React, { useState } from 'react';
import {
  X,
  Coins,
  Download,
  Calendar,
  Clock,
  Banknote,
  QrCode,
  Undo2,
  Trash2,
  FileText,
  FileSpreadsheet,
} from 'lucide-react';
import jsPDF from 'jspdf';
import { BusinessProfile, Transaction } from '../types';
import { LocalKhataStorage } from '../services/storage';
import { ExportService } from '../services/exportService';
import { sanitizeCsvField } from '../services/csvExport';
import { formatSafeCurrency, sanitizePdfString, generateDailyGallaReportPdf } from '../services/pdfReport';
import { ConfirmActionModal } from './ConfirmActionModal';
import { useModalScrollLock } from '../hooks/useModalScrollLock';

interface DailyCashSalesBreakdownModalProps {
  profile: BusinessProfile;
  onClose: () => void;
  onOpenNewSale: () => void;
  onRefresh?: () => void;
}

type PeriodFilter = 'TODAY' | 'THIS_WEEK' | 'THIS_MONTH' | 'CUSTOM';

export const DailyCashSalesBreakdownModal: React.FC<DailyCashSalesBreakdownModalProps> = ({
  profile,
  onClose,
  onOpenNewSale,
  onRefresh,
}) => {
  useModalScrollLock(true);
  const currencySymbol = profile.currencySymbol || '₹';
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('TODAY');
  const [customStartDate, setCustomStartDate] = useState(
    new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );
  const [customEndDate, setCustomEndDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [refreshTrigger, setRefreshTrigger] = useState(0);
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
    onConfirm: () => {},
  });

  // Compute time window
  const now = new Date();
  let startTime = 0;
  let endTime = now.getTime();
  let rangeLabel = "Today's Register";
  let rangeSlug = 'Today';

  if (periodFilter === 'TODAY') {
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    startTime = startOfToday.getTime();
    rangeLabel = "Today's Register";
    rangeSlug = 'Today';
  } else if (periodFilter === 'THIS_WEEK') {
    const day = now.getDay();
    const diff = now.getDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(now.getFullYear(), now.getMonth(), diff);
    monday.setHours(0, 0, 0, 0);
    startTime = monday.getTime();
    rangeLabel = 'This Week Register';
    rangeSlug = 'This_Week';
  } else if (periodFilter === 'THIS_MONTH') {
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    startTime = startOfMonth.getTime();
    rangeLabel = 'This Month Register';
    rangeSlug = 'This_Month';
  } else {
    startTime = new Date(customStartDate).getTime();
    const end = new Date(customEndDate);
    end.setHours(23, 59, 59, 999);
    endTime = end.getTime();
    rangeLabel = `${customStartDate} to ${customEndDate}`;
    rangeSlug = `${customStartDate}_to_${customEndDate}`.replace(/-/g, '');
  }

  // Get all counter transactions and filter
  const allCounterSales = LocalKhataStorage.getAllCounterSales();
  const sales = allCounterSales.filter(t => {
    const tTime = new Date(t.date).getTime();
    return tTime >= startTime && tTime <= endTime;
  });

  const activeSales = sales.filter(t => t.status !== 'VOIDED' && t.status !== 'RETURNED');
  const totalAmount = activeSales.reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

  const handleVoidOrReturn = (tx: Transaction, reason: 'CUSTOMER_RETURN' | 'WRONG_ENTRY') => {
    const actionLabel = reason === 'CUSTOMER_RETURN' ? 'Return / Refund' : 'Delete wrong entry';
    setConfirmConfig({
      isOpen: true,
      title: reason === 'CUSTOMER_RETURN' ? 'Process Customer Return?' : 'Delete Wrong Entry?',
      description: `Void this entry of ${currencySymbol}${tx.amount}? This will deduct the amount and restore the cash drawer balance.`,
      confirmLabel: 'Confirm Void',
      isDestructive: true,
      onConfirm: () => {
        LocalKhataStorage.voidOrReverseTransaction(tx.id, reason, `Merchant ${actionLabel}`);
        setRefreshTrigger(prev => prev + 1);
        onRefresh?.();
      },
    });
  };

  const handleExportPdf = async () => {
    const entries = sales.map(t => {
      const d = new Date(t.date);
      const dStr = `${d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })} ${d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`;
      const isVoided = t.status === 'VOIDED' || t.status === 'RETURNED';
      return {
        category: t.note || 'Counter Sale',
        openingOrPlanned: 0,
        cashIn: isVoided ? 0 : Number(t.amount) || 0,
        cashOut: isVoided ? Number(t.amount) || 0 : 0,
        notes: `${dStr} • ${t.paymentMode || 'CASH'} (${t.status || 'CLEARED'})`,
      };
    });

    await generateDailyGallaReportPdf(entries, rangeLabel, profile);
  };

  const handleExportCsv = async () => {
    const headers = ['Date', 'Time', 'Type', 'Amount (INR)', 'Payment Mode', 'Particulars', 'Status'];
    const rows = sales.map(s => {
      const d = new Date(s.date);
      const dStr = d.toISOString().slice(0, 10);
      const tStr = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
      return [
        sanitizeCsvField(dStr),
        sanitizeCsvField(tStr),
        sanitizeCsvField('GALLA_COUNTER_SALE'),
        sanitizeCsvField(Number(s.amount).toFixed(2), true),
        sanitizeCsvField(s.paymentMode || 'CASH'),
        sanitizeCsvField(s.note || 'Counter Sale'),
        sanitizeCsvField(s.status || 'ACTIVE'),
      ].join(',');
    });

    const csvString = [headers.join(','), ...rows].join('\r\n');
    await ExportService.exportFile({
      filename: `Galla_Report_${rangeSlug}.csv`,
      mimeType: 'text/csv',
      data: '\uFEFF' + csvString,
      isBase64: false,
      title: `Galla Report ${rangeSlug}`,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="bg-white w-full max-w-lg rounded-2xl border border-slate-200/80 shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-white shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center font-bold shrink-0">
              <Coins className="w-5 h-5 text-orange-600" />
            </div>
            <div>
              <h3 className="font-semibold text-lg text-slate-900 leading-tight">
                Counter Cash Register
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Today's Galla and counter cash transactions
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Filter Controls: Tabs */}
        <div className="p-3 border-b border-slate-100 bg-white shrink-0">
          <div className="flex items-center gap-1 bg-slate-50 p-1 rounded-xl border border-slate-200">
            {(
              [
                { id: 'TODAY', label: 'Today' },
                { id: 'THIS_WEEK', label: 'This Week' },
                { id: 'THIS_MONTH', label: 'This Month' },
                { id: 'CUSTOM', label: 'Custom' },
              ] as const
            ).map(tab => (
              <button
                key={tab.id}
                onClick={() => setPeriodFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex-1 text-center cursor-pointer ${
                  periodFilter === tab.id
                    ? 'bg-[#EA580C] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {periodFilter === 'CUSTOM' && (
            <div className="grid grid-cols-2 gap-2 mt-2 pt-2 border-t border-slate-100">
              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase">Start Date</label>
                <input
                  type="date"
                  value={customStartDate}
                  onChange={e => setCustomStartDate(e.target.value)}
                  className="w-full text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-slate-200 focus:border-orange-500 outline-hidden"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase">End Date</label>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={e => setCustomEndDate(e.target.value)}
                  className="w-full text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-slate-200 focus:border-orange-500 outline-hidden"
                />
              </div>
            </div>
          )}
        </div>

        {/* Clean Orange & White KPI Summary Bar */}
        <div className="mx-4 my-3 p-4 bg-gradient-to-r from-orange-50 via-amber-50 to-white rounded-xl border border-orange-100 text-slate-900 flex items-center justify-between gap-3 shrink-0">
          <div>
            <span className="text-[10px] font-black uppercase text-orange-700 tracking-wider">
              {rangeLabel} Total Cash
            </span>
            <div className="text-2xl font-black text-slate-900 mt-0.5">
              {currencySymbol}{totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
            <p className="text-xs text-slate-500 mt-0.5 font-medium">
              {activeSales.length} counter sales recorded
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleExportPdf}
              className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center gap-1 border border-slate-200 shadow-2xs transition-all cursor-pointer"
              title="Export PDF Statement"
            >
              <FileText className="w-3.5 h-3.5 text-rose-500" />
              <span>PDF</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center gap-1 border border-slate-200 shadow-2xs transition-all cursor-pointer"
              title="Export CSV Register"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>CSV</span>
            </button>
          </div>
        </div>

        {/* Scrollable list of sales with Return/Void Controls */}
        <div className="p-3 sm:p-4 overflow-y-auto space-y-2 flex-1">
          {sales.length === 0 ? (
            <div className="text-center py-10 space-y-2">
              <Coins className="w-10 h-10 text-slate-300 mx-auto" />
              <h4 className="font-extrabold text-sm text-[#0F172A]">
                No Counter Sales in this Period
              </h4>
              <p className="text-xs text-[#64748B]">
                Tap below to record a counter cash sale.
              </p>
            </div>
          ) : (
            sales.map(t => {
              const timeStr = new Date(t.date).toLocaleTimeString('en-IN', {
                hour: '2-digit',
                minute: '2-digit',
              });
              const isUpi = t.paymentMode === 'UPI';
              const isVoided = t.status === 'VOIDED' || t.status === 'RETURNED';

              return (
                <div
                  key={t.id}
                  className={`p-3 rounded-2xl border flex items-center justify-between gap-3 transition-colors ${
                    isVoided
                      ? 'bg-slate-50/80 border-slate-200 opacity-60'
                      : 'bg-[#F8FAFC] border-[#CBD5E1] hover:border-emerald-300'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                        isVoided
                          ? 'bg-slate-200 text-slate-500'
                          : isUpi
                          ? 'bg-blue-100 text-blue-800 border border-blue-200'
                          : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                      }`}
                    >
                      {isUpi ? <QrCode className="w-4 h-4" /> : <Banknote className="w-4 h-4" />}
                    </div>

                    <div className="min-w-0">
                      <div
                        className={`font-bold text-xs truncate ${
                          isVoided ? 'line-through text-slate-400' : 'text-[#0F172A]'
                        }`}
                      >
                        {t.note || 'Counter Cash Sale'}
                      </div>
                      <div className="text-[11px] text-[#64748B] flex items-center gap-1.5 mt-0.5">
                        <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                        <span>{timeStr}</span>
                        <span>•</span>
                        <span className="font-semibold">{t.paymentMode || 'CASH'}</span>
                        {isVoided && (
                          <span className="font-black text-[9px] uppercase px-1.5 py-0.2 rounded bg-rose-100 text-rose-700">
                            [{t.status}]
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right">
                      <span
                        className={`text-sm font-black block ${
                          isVoided ? 'line-through text-slate-400' : 'text-emerald-800'
                        }`}
                      >
                        +{currencySymbol}{Number(t.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </span>
                      <span
                        className={`text-[10px] block font-bold ${
                          isVoided ? 'text-slate-400' : 'text-emerald-600'
                        }`}
                      >
                        {isVoided ? t.status : 'Cleared'}
                      </span>
                    </div>

                    {!isVoided && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleVoidOrReturn(t, 'CUSTOMER_RETURN')}
                          title="Undo / Return Sale"
                          className="p-1.5 rounded-lg bg-orange-50 hover:bg-orange-100 text-orange-600 border border-orange-200 active:scale-95 transition-all text-[10px] font-bold flex items-center gap-1"
                        >
                          <Undo2 className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Return</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleVoidOrReturn(t, 'WRONG_ENTRY')}
                          title="Delete Wrong Entry"
                          className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 active:scale-95 transition-all"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-white border-t border-slate-100 grid grid-cols-2 gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="py-2.5 px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium text-xs transition-colors cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenNewSale();
            }}
            className="py-2.5 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-medium text-xs shadow-xs transition-all active:scale-95 cursor-pointer text-center"
          >
            + Quick Cash Sale
          </button>
        </div>
      </div>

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
