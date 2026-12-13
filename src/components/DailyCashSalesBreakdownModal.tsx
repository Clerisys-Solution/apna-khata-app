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
import { formatSafeCurrency, sanitizePdfString } from '../services/pdfReport';
import { ConfirmActionModal } from './ConfirmActionModal';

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
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    let y = 16;
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, 210, 32, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text(sanitizePdfString(profile.businessName, 'GALLA CASH REGISTER'), 14, 12);

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`Proprietor: ${sanitizePdfString(profile.ownerName)} | Phone: ${sanitizePdfString(profile.phone)}`, 14, 18);
    doc.text(`GALLA CASH COUNTER REGISTER • Period: ${rangeLabel}`, 14, 25);

    const genDate = `Generated: ${new Date().toLocaleDateString('en-IN')} ${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`;
    doc.text(genDate, 196 - doc.getTextWidth(genDate), 25);

    y = 42;

    // KPI Summary Box
    doc.setFillColor(240, 253, 244);
    doc.setDrawColor(167, 243, 208);
    doc.roundedRect(14, y, 182, 18, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(22, 101, 52);
    doc.text('TOTAL ACTIVE COUNTER CASH INFLOW', 20, y + 6);

    doc.setFontSize(13);
    doc.setTextColor(21, 128, 61);
    doc.text(formatSafeCurrency(totalAmount, currencySymbol), 20, y + 13);

    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(`Active Sales: ${activeSales.length} | Voided / Returned: ${sales.length - activeSales.length}`, 110, y + 10);

    y += 26;

    // Table Header
    doc.setFillColor(241, 245, 249);
    doc.rect(14, y, 182, 7, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.line(14, y + 7, 196, y + 7);

    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(51, 65, 85);
    doc.text('#', 16, y + 5);
    doc.text('DATE & TIME', 26, y + 5);
    doc.text('MODE', 62, y + 5);
    doc.text('PARTICULARS / ITEMS', 85, y + 5);
    doc.text('STATUS', 150, y + 5);
    doc.text('AMOUNT', 194, y + 5, { align: 'right' });
    y += 10;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);

    sales.forEach((t, idx) => {
      if (y > 275) {
        doc.addPage();
        y = 16;
      }

      const d = new Date(t.date);
      const dStr = `${d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })} ${d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`;
      const isVoided = t.status === 'VOIDED' || t.status === 'RETURNED';

      if (isVoided) {
        doc.setTextColor(148, 163, 184);
      } else {
        doc.setTextColor(15, 23, 42);
      }

      doc.text(String(idx + 1), 16, y);
      doc.text(dStr, 26, y);
      doc.text(t.paymentMode || 'CASH', 62, y);
      doc.text(sanitizePdfString((t.note || 'Counter Sale').slice(0, 36)), 85, y);

      if (t.status === 'VOIDED') {
        doc.setTextColor(220, 38, 38);
        doc.text('VOIDED', 150, y);
      } else if (t.status === 'RETURNED') {
        doc.setTextColor(234, 88, 12);
        doc.text('RETURNED', 150, y);
      } else {
        doc.setTextColor(22, 163, 74);
        doc.text('CLEARED', 150, y);
      }

      const amtStr = formatSafeCurrency(t.amount, currencySymbol);
      if (isVoided) {
        doc.setTextColor(148, 163, 184);
      } else {
        doc.setTextColor(15, 23, 42);
      }
      doc.text(amtStr, 194, y, { align: 'right' });

      doc.setDrawColor(241, 245, 249);
      doc.line(14, y + 2, 196, y + 2);
      y += 6;
    });

    const pdfBase64 = doc.output('datauristring');
    await ExportService.exportFile({
      filename: `Galla_Report_${rangeSlug}.pdf`,
      mimeType: 'application/pdf',
      data: pdfBase64,
      isBase64: true,
      title: `Galla Report ${rangeSlug}`,
    });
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
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200">
      <div className="bg-white w-full sm:max-w-lg rounded-t-xl sm:rounded-xl border border-[#E2E8F0] shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/80">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-black">
              <Coins className="w-5 h-5 text-emerald-600" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-black uppercase text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  Galla Cash Register
                </span>
              </div>
              <h3 className="font-extrabold text-base text-[#0F172A] leading-tight mt-0.5">
                Counter Cash Register
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-[#0F172A] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filter Controls: Tabs: Today | This Week | This Month | Custom Range */}
        <div className="p-3 border-b border-slate-100 bg-white">
          <div className="flex items-center gap-1 bg-[#F8FAFC] p-1 rounded-xl border border-[#E2E8F0] overflow-x-auto">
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
                className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap active:scale-95 transition-all flex-1 text-center ${
                  periodFilter === tab.id
                    ? 'bg-[#16A34A] text-white shadow-xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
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
                  className="w-full text-xs font-semibold px-2 py-1.5 rounded-lg border border-slate-200 focus:outline-hidden"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase">End Date</label>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={e => setCustomEndDate(e.target.value)}
                  className="w-full text-xs font-semibold px-2 py-1.5 rounded-lg border border-slate-200 focus:outline-hidden"
                />
              </div>
            </div>
          )}
        </div>

        {/* KPI Banner with Dual Export Actions */}
        <div className="p-4 bg-gradient-to-r from-emerald-900 to-slate-900 text-white flex items-center justify-between gap-3">
          <div>
            <span className="text-[10px] font-black uppercase text-emerald-300">
              {rangeLabel} Accumulated Cash
            </span>
            <div className="text-2xl sm:text-3xl font-black text-emerald-400 mt-0.5">
              {currencySymbol}{totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
            <p className="text-xs text-slate-300 mt-0.5">
              {activeSales.length} active counter sales
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleExportPdf}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold text-xs flex items-center gap-1 border border-white/20 active:scale-95 transition-all"
                title="Export PDF Statement"
              >
                <FileText className="w-3.5 h-3.5 text-rose-300" />
                <span>PDF</span>
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold text-xs flex items-center gap-1 border border-white/20 active:scale-95 transition-all"
                title="Export CSV Register"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-300" />
                <span>CSV</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenNewSale();
              }}
              className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs shadow-md active:scale-95 transition-all text-center"
            >
              + Quick Sale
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
        <div className="p-3 border-t border-slate-100 bg-slate-50 flex items-center justify-between text-[11px] font-semibold text-[#64748B]">
          <span>Saved to Documents/Apna Khata/</span>
          <span>Zero customer credit debt</span>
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
