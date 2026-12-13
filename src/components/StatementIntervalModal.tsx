import React, { useState } from 'react';
import {
  Calendar,
  FileText,
  Printer,
  Download,
  Share2,
  X,
  CheckCircle,
  Building2,
  User,
} from 'lucide-react';
import { BusinessProfile, CustomerWithBalance, SupplierWithBalance, StatementInterval } from '../types';
import { LocalKhataStorage } from '../services/storage';
import {
  generateCustomerPdfStatement,
  generateThermalReceiptPdf,
} from '../services/pdfReport';
import { ExportService } from '../services/exportService';

interface StatementIntervalModalProps {
  type: 'CUSTOMER' | 'SUPPLIER';
  target: CustomerWithBalance | SupplierWithBalance;
  profile: BusinessProfile;
  onClose: () => void;
}

export const StatementIntervalModal: React.FC<StatementIntervalModalProps> = ({
  type,
  target,
  profile,
  onClose,
}) => {
  const [selectedInterval, setSelectedInterval] = useState<StatementInterval>('THIS_MONTH');
  const [customStart, setCustomStart] = useState(
    new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );
  const [customEnd, setCustomEnd] = useState(new Date().toISOString().slice(0, 10));
  const [format, setFormat] = useState<'A4' | 'THERMAL'>('A4');
  const [isGenerating, setIsGenerating] = useState(false);

  // Compute date range
  const getDateRange = () => {
    const now = new Date();
    let start = new Date(now.getFullYear(), now.getMonth(), 1);
    let end = now;

    if (selectedInterval === 'LAST_MONTH') {
      start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59);
    } else if (selectedInterval === 'QUARTERLY') {
      start = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
      end = now;
    } else if (selectedInterval === 'ANNUAL') {
      start = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
      end = now;
    } else if (selectedInterval === 'ALL_TIME') {
      start = new Date(0);
      end = now;
    } else if (selectedInterval === 'CUSTOM') {
      start = new Date(customStart);
      end = new Date(new Date(customEnd).getTime() + 24 * 60 * 60 * 1000 - 1);
    }
    return { start, end };
  };

  const handleExportStatement = async (action: 'PRINT' | 'SHARE') => {
    setIsGenerating(true);
    const { start, end } = getDateRange();

    try {
      if (type === 'CUSTOMER') {
        const cust = target as CustomerWithBalance;
        const allTxs = LocalKhataStorage.getCustomerPassbook(cust.id)?.transactions || [];
        const filteredTxs = allTxs.filter(t => {
          const tTime = new Date(t.date).getTime();
          return tTime >= start.getTime() && tTime <= end.getTime();
        });

        if (format === 'THERMAL') {
          await generateThermalReceiptPdf(cust, filteredTxs, profile);
        } else {
          await generateCustomerPdfStatement(cust, filteredTxs, profile);
        }

        if (action === 'SHARE' && cust.phone) {
          const cleanPhone = cust.phone.replace(/[^0-9]/g, '');
          const phoneWithCountry = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
          const msg = encodeURIComponent(
            `🙏 *Statement from ${profile.businessName}*\n\n` +
            `Hello ${cust.name}, your account statement for period ${start.toLocaleDateString('en-IN')} to ${end.toLocaleDateString('en-IN')} has been generated.\n` +
            `Current Net Balance: ₹${Math.abs(cust.netBalance).toLocaleString('en-IN')} ${cust.netBalance > 0 ? '(Due)' : '(Cleared)'}\n\n` +
            `Please review your records. Thank you!`
          );
          window.open(`https://wa.me/${phoneWithCountry}?text=${msg}`, '_blank');
        }
      } else {
        // Supplier statement
        const s = target as SupplierWithBalance;
        const allTxs = LocalKhataStorage.getSupplierTransactions().filter(t => t.supplierId === s.id);
        const filteredTxs = allTxs.filter(t => {
          const tTime = new Date(t.date).getTime();
          return tTime >= start.getTime() && tTime <= end.getTime();
        });

        // Use custom statement text / print
        if (action === 'SHARE' && s.phone) {
          const cleanPhone = s.phone.replace(/[^0-9]/g, '');
          const phoneWithCountry = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
          const msg = encodeURIComponent(
            `🙏 *Vendor Statement from ${profile.businessName}*\n\n` +
            `Statement for ${s.name} (${s.companyName || 'Vendor'})\n` +
            `Period: ${start.toLocaleDateString('en-IN')} to ${end.toLocaleDateString('en-IN')}\n` +
            `Total Purchases: ₹${s.totalPurchases.toLocaleString('en-IN')}\n` +
            `Total Paid: ₹${s.totalPaid.toLocaleString('en-IN')}\n` +
            `*Balance Payable: ₹${Math.abs(s.balanceDue).toLocaleString('en-IN')}*\n\n` +
            `Generated locally via Apna Khata billing terminal.`
          );
          window.open(`https://wa.me/${phoneWithCountry}?text=${msg}`, '_blank');
        } else {
          // Trigger CSV or printable window
          const csv = [
            `Vendor Statement: ${s.name}`,
            `Period: ${start.toLocaleDateString('en-IN')} to ${end.toLocaleDateString('en-IN')}`,
            `Total Purchases,Total Paid,Balance Payable`,
            `${s.totalPurchases},${s.totalPaid},${s.balanceDue}`,
            '',
            'Date,Type,Amount,Invoice,Note',
            ...filteredTxs.map(t => `${t.date},${t.type},${t.amount},"${t.invoiceNumber || ''}","${t.note || ''}"`),
          ].join('\n');
          const filename = `SupplierStatement_${s.name.replace(/\s+/g, '_')}.csv`;
          await ExportService.exportFile({
            filename: `Statements/${filename}`,
            mimeType: 'text/csv;charset=utf-8;',
            data: '\uFEFF' + csv,
            isBase64: false,
            title: filename,
          });
        }
      }
    } finally {
      setIsGenerating(false);
      onClose();
    }
  };

  const intervals: { id: StatementInterval; label: string }[] = [
    { id: 'THIS_MONTH', label: 'This Month' },
    { id: 'LAST_MONTH', label: 'Last Month' },
    { id: 'QUARTERLY', label: 'Quarterly (3 Mos)' },
    { id: 'ANNUAL', label: 'Annual / FY (1 Yr)' },
    { id: 'ALL_TIME', label: 'All Time' },
    { id: 'CUSTOM', label: 'Custom Range' },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-xl max-w-md w-full p-6 text-[#0F172A] shadow-2xl space-y-4 border border-[#CBD5E1] animate-slide-fade-up">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-orange-50 border border-orange-200 text-[#EA580C] flex items-center justify-center font-black">
              {type === 'CUSTOMER' ? <User className="w-5 h-5" /> : <Building2 className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="font-extrabold text-base text-[#0F172A] leading-tight">
                Export {type === 'CUSTOMER' ? 'Passbook' : 'Vendor'} Statement
              </h3>
              <p className="text-xs text-[#64748B]">
                {target.name} {target.phone ? `• ${target.phone}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center text-xs font-bold"
          >
            ✕
          </button>
        </div>

        {/* 1. Interval Selection Chips */}
        <div>
          <label className="block text-xs font-bold text-[#334155] mb-2 flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-[#EA580C]" />
            <span>Select Statement Period</span>
          </label>
          <div className="grid grid-cols-3 gap-2">
            {intervals.map(chip => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setSelectedInterval(chip.id)}
                className={`py-2 px-2.5 rounded-xl text-xs font-bold transition-all text-center border ${
                  selectedInterval === chip.id
                    ? 'bg-[#EA580C] text-white border-[#EA580C] shadow-xs'
                    : 'bg-slate-50 hover:bg-slate-100 text-[#475569] border-slate-200'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        {/* Custom Date Range Picker */}
        {selectedInterval === 'CUSTOM' && (
          <div className="grid grid-cols-2 gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-200 animate-slide-fade-up text-xs">
            <div>
              <label className="block text-[10px] font-bold text-[#64748B] uppercase mb-1">
                Start Date
              </label>
              <input
                type="date"
                value={customStart}
                onChange={e => setCustomStart(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-[#0F172A] bg-white"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-[#64748B] uppercase mb-1">
                End Date
              </label>
              <input
                type="date"
                value={customEnd}
                onChange={e => setCustomEnd(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-[#0F172A] bg-white"
              />
            </div>
          </div>
        )}

        {/* 2. Format Selector */}
        <div>
          <label className="block text-xs font-bold text-[#334155] mb-2">
            Print / Output Layout Format
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setFormat('A4')}
              className={`p-3 rounded-2xl border text-left transition-all flex items-start gap-2.5 ${
                format === 'A4'
                  ? 'border-[#EA580C] bg-orange-50/60 shadow-xs'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <FileText className={`w-4 h-4 mt-0.5 ${format === 'A4' ? 'text-[#EA580C]' : 'text-slate-400'}`} />
              <div>
                <div className="font-bold text-xs text-[#0F172A]">Detailed A4 Statement</div>
                <div className="text-[10px] text-[#64748B] mt-0.5">Formal tax layout with UPI QR</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setFormat('THERMAL')}
              className={`p-3 rounded-2xl border text-left transition-all flex items-start gap-2.5 ${
                format === 'THERMAL'
                  ? 'border-[#EA580C] bg-orange-50/60 shadow-xs'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <Printer className={`w-4 h-4 mt-0.5 ${format === 'THERMAL' ? 'text-[#EA580C]' : 'text-slate-400'}`} />
              <div>
                <div className="font-bold text-xs text-[#0F172A]">58mm / 80mm Thermal</div>
                <div className="text-[10px] text-[#64748B] mt-0.5">Compact mini POS receipt slip</div>
              </div>
            </button>
          </div>
        </div>

        {/* 3. Dual Action Post-Generation: Print Preview & Direct WhatsApp Share */}
        <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
          <button
            type="button"
            disabled={isGenerating}
            onClick={() => handleExportStatement('PRINT')}
            className="py-3 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-md active:scale-95 transition-all"
          >
            <Download className="w-4 h-4" />
            <span>Generate &amp; Print</span>
          </button>

          <button
            type="button"
            disabled={isGenerating}
            onClick={() => handleExportStatement('SHARE')}
            className="py-3 px-3 rounded-xl bg-[#25D366] hover:bg-[#20bd5a] text-white font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-emerald-500/20 active:scale-95 transition-all"
          >
            <Share2 className="w-4 h-4" />
            <span>One-Tap WhatsApp</span>
          </button>
        </div>
      </div>
    </div>
  );
};
