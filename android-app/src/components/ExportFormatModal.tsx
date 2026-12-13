import React from 'react';
import { X, FileText, Table, ArrowRight, ShieldCheck, Printer, FileSpreadsheet } from 'lucide-react';
import { Customer, Supplier } from '../types';

export interface ExportFormatModalProps {
  entityName?: string;
  entityType?: 'CUSTOMER' | 'SUPPLIER' | 'INVENTORY' | 'BUSINESS_REPORT' | 'EXPENSE_CATEGORY' | string;
  title?: string;
  subtitle?: string;
  // Optional backwards-compat props:
  party?: Customer | Supplier;
  partyType?: 'CUSTOMER' | 'SUPPLIER';
  onSelectPdf: () => void;
  onSelectCsv: () => void;
  onClose: () => void;
}

export const ExportFormatModal: React.FC<ExportFormatModalProps> = ({
  entityName,
  entityType,
  title = 'Export & Share Records',
  subtitle,
  party,
  partyType,
  onSelectPdf,
  onSelectCsv,
  onClose,
}) => {
  // Determine display label
  const displayName = entityName || party?.name || 'Records';
  const displaySubtitle =
    subtitle || `Choose your preferred export format for ${displayName}`;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150">
      <div className="bg-white w-full sm:max-w-lg rounded-t-xl sm:rounded-xl border border-[#E2E8F0] shadow-2xl p-5 sm:p-6 space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <span className="text-[10px] font-black uppercase text-[#EA580C] bg-orange-50 px-2.5 py-0.5 rounded-full border border-orange-200">
              Universal Export Interceptor
            </span>
            <h3 className="font-extrabold text-lg text-[#0F172A] mt-1">
              {title}
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              {displaySubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-slate-100 text-[#64748B] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 2 High-Contrast Interactive Cards */}
        <div className="grid grid-cols-1 gap-3 pt-1">
          {/* Card 1: PDF Document */}
          <button
            type="button"
            onClick={() => {
              onClose();
              onSelectPdf();
            }}
            className="p-4 rounded-2xl bg-white hover:bg-rose-50/40 border-2 border-[#CBD5E1] hover:border-rose-400 text-left transition-all group flex items-start gap-3.5 active:scale-[0.99] shadow-2xs"
          >
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-[#EF4444] shrink-0 group-hover:bg-[#EF4444] group-hover:text-white transition-colors">
              <FileText className="w-6 h-6" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-black text-sm text-[#0F172A] group-hover:text-rose-900">
                    PDF Document (.pdf)
                  </span>
                  <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 border border-rose-200">
                    Print & WhatsApp Ready
                  </span>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-rose-600 group-hover:translate-x-0.5 transition-all shrink-0" />
              </div>
              <p className="text-xs text-[#64748B] mt-1 leading-snug">
                Clean formatted statement with store branding, UPI QR, table borders, and running balance.
              </p>
            </div>
          </button>

          {/* Card 2: Excel / CSV Spreadsheet */}
          <button
            type="button"
            onClick={() => {
              onClose();
              onSelectCsv();
            }}
            className="p-4 rounded-2xl bg-white hover:bg-emerald-50/40 border-2 border-[#CBD5E1] hover:border-emerald-400 text-left transition-all group flex items-start gap-3.5 active:scale-[0.99] shadow-2xs"
          >
            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-[#10B981] shrink-0 group-hover:bg-[#10B981] group-hover:text-white transition-colors">
              <Table className="w-6 h-6" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-black text-sm text-[#0F172A] group-hover:text-emerald-900">
                    Excel / CSV Spreadsheet (.csv)
                  </span>
                  <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-200">
                    Excel / Tally Compatible
                  </span>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 group-hover:translate-x-0.5 transition-all shrink-0" />
              </div>
              <p className="text-xs text-[#64748B] mt-1 leading-snug">
                Raw spreadsheet rows structured with headers. Ideal for accounting software, Google Sheets, and Excel.
              </p>
            </div>
          </button>
        </div>

        {/* Footer info tag */}
        <div className="pt-2 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-[#64748B]">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <span>100% Offline & Private • Zero Cloud Transmission • RFC 4180 Sanitized</span>
        </div>
      </div>
    </div>
  );
};
