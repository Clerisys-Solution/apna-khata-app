import React, { useState } from 'react';
import { Calendar, FileText, Table, X, Download } from 'lucide-react';
import { useModalScrollLock } from '../hooks/useModalScrollLock';

export type ExportPeriodType = 
  | 'TODAY' 
  | 'YESTERDAY' 
  | 'THIS_WEEK' 
  | 'THIS_MONTH' 
  | 'LAST_MONTH' 
  | 'CUSTOM' 
  | 'ALL_TIME';

export type ExportFormatType = 'PDF' | 'CSV';

export function getDateRangeFromPeriod(
  period: ExportPeriodType,
  customStart?: string,
  customEnd?: string
): { start: Date; end: Date } {
  const now = new Date();
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
  const endOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);

  switch (period) {
    case 'TODAY':
      return { start: startOfDay(now), end: endOfDay(now) };
    case 'YESTERDAY': {
      const y = new Date(now);
      y.setDate(y.getDate() - 1);
      return { start: startOfDay(y), end: endOfDay(y) };
    }
    case 'THIS_WEEK': {
      const d = new Date(now);
      const day = d.getDay();
      const diff = d.getDate() - day + (day === 0 ? -6 : 1); // Monday
      const monday = new Date(d.setDate(diff));
      return { start: startOfDay(monday), end: endOfDay(now) };
    }
    case 'THIS_MONTH': {
      const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      return { start, end: endOfDay(now) };
    }
    case 'LAST_MONTH': {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
      const end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
      return { start, end };
    }
    case 'CUSTOM': {
      const s = customStart ? startOfDay(new Date(customStart)) : startOfDay(now);
      const e = customEnd ? endOfDay(new Date(customEnd)) : endOfDay(now);
      return { start: s, end: e };
    }
    case 'ALL_TIME':
    default:
      return { start: new Date(0), end: endOfDay(now) };
  }
}

interface UniversalExportModalProps {
  isOpen: boolean;
  title: string;
  subtitle?: string;
  initialFormat?: ExportFormatType;
  onClose: () => void;
  onConfirm: (config: {
    period: ExportPeriodType;
    format: ExportFormatType;
    startDate?: string;
    endDate?: string;
  }) => Promise<void> | void;
}

export const UniversalExportModal: React.FC<UniversalExportModalProps> = ({
  isOpen,
  title,
  subtitle,
  initialFormat = 'PDF',
  onClose,
  onConfirm,
}) => {
  useModalScrollLock(isOpen);
  const [period, setPeriod] = useState<ExportPeriodType>('THIS_MONTH');
  const [format, setFormat] = useState<ExportFormatType>(initialFormat);
  const [startDate, setStartDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(false);

  // Sync initialFormat if it changes when modal opens
  React.useEffect(() => {
    if (isOpen) {
      setFormat(initialFormat);
    }
  }, [isOpen, initialFormat]);

  if (!isOpen) return null;

  const handleExport = async () => {
    setLoading(true);
    try {
      await onConfirm({ period, format, startDate, endDate });
      onClose();
    } finally {
      setLoading(false);
    }
  };

  const PERIOD_OPTIONS: { id: ExportPeriodType; label: string }[] = [
    { id: 'TODAY', label: 'Today' },
    { id: 'YESTERDAY', label: 'Yesterday' },
    { id: 'THIS_WEEK', label: 'This Week' },
    { id: 'THIS_MONTH', label: 'This Month' },
    { id: 'LAST_MONTH', label: 'Last Month' },
    { id: 'ALL_TIME', label: 'All Records' },
    { id: 'CUSTOM', label: 'Custom Date' },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="bg-white w-full max-w-md rounded-2xl border border-slate-200/80 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-white shrink-0">
          <div>
            <h3 className="text-base font-bold text-slate-900 leading-tight">{title}</h3>
            <p className="text-xs text-slate-500 mt-0.5">{subtitle || 'Select date duration and export format'}</p>
          </div>
          <button 
            type="button" 
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4"/>
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-5 overflow-y-auto">
          {/* Format Selector */}
          <div>
            <label className="text-xs font-black uppercase tracking-wider text-slate-600 block mb-2">
              1. Choose File Format
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setFormat('PDF')}
                className={`p-3 rounded-2xl border flex items-center gap-3 transition-all ${
                  format === 'PDF'
                    ? 'border-rose-600 bg-rose-50 text-rose-700 font-black shadow-xs'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                  format === 'PDF' ? 'bg-rose-600 text-white' : 'bg-rose-100 text-rose-600'
                }`}>
                  <FileText className="w-4 h-4"/>
                </div>
                <div className="text-left">
                  <div className="text-xs">PDF Document</div>
                  <div className="text-[10px] opacity-75">Print & WhatsApp</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setFormat('CSV')}
                className={`p-3 rounded-2xl border flex items-center gap-3 transition-all ${
                  format === 'CSV'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-700 font-black shadow-xs'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                  format === 'CSV' ? 'bg-emerald-600 text-white' : 'bg-emerald-100 text-emerald-600'
                }`}>
                  <Table className="w-4 h-4"/>
                </div>
                <div className="text-left">
                  <div className="text-xs">Excel / CSV</div>
                  <div className="text-[10px] opacity-75">Accounting sheets</div>
                </div>
              </button>
            </div>
          </div>

          {/* Period Selector */}
          <div>
            <label className="text-xs font-black uppercase tracking-wider text-slate-600 block mb-2">
              2. Select Time Period
            </label>
            <div className="flex flex-wrap gap-1.5">
              {PERIOD_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPeriod(opt.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    period === opt.id
                      ? 'bg-[#EA580C] text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Custom Date Range Picker */}
          {period === 'CUSTOM' && (
            <div className="p-3.5 bg-orange-50/60 border border-orange-200 rounded-2xl space-y-3 animate-in fade-in duration-100">
              <div className="flex items-center gap-2 text-xs font-bold text-orange-950">
                <Calendar className="w-3.5 h-3.5 text-[#EA580C]"/>
                <span>Specify Custom Date Range</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-bold text-slate-600 block mb-1">From Date</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full text-xs bg-white border border-slate-300 rounded-xl p-2 font-medium"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-600 block mb-1">To Date</label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full text-xs bg-white border border-slate-300 rounded-xl p-2 font-medium"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Action Button */}
        <div className="p-4 border-t border-slate-100 bg-white grid grid-cols-2 gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="py-2.5 px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium text-xs transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={handleExport}
            className="py-2.5 px-4 rounded-xl font-medium text-xs text-white bg-orange-600 hover:bg-orange-700 flex items-center justify-center gap-2 shadow-xs transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5"/>
            <span>{loading ? 'Generating...' : `Export ${format}`}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

