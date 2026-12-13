import React from 'react';
import { Phone, MapPin, MessageCircle, CheckCircle2, FileText } from 'lucide-react';
import { CustomerWithBalance } from '../types';

interface CustomerDetailsSubHeaderProps {
  customer: CustomerWithBalance;
  onSendWhatsApp: () => void;
  onExportStatement: () => void;
}

export const CustomerDetailsSubHeader: React.FC<CustomerDetailsSubHeaderProps> = ({
  customer,
  onSendWhatsApp,
  onExportStatement,
}) => {
  const hasDue = customer.netBalance > 0;

  return (
    <div className="bg-[#F8FAFC] border-b border-[#E2E8F0] px-4 py-3">
      <div className="max-w-4xl mx-auto space-y-2.5">
        {/* Line 1: Contact Metadata */}
        <div className="flex items-center gap-2 text-[13px] text-[#64748B] min-w-0">
          <div className="flex items-center gap-1.5 shrink-0 font-medium">
            <Phone className="w-3.5 h-3.5 text-[#64748B]" />
            <span className="font-mono">{customer.phone}</span>
          </div>

          {customer.address && (
            <>
              <span className="text-slate-300">•</span>
              <div className="flex items-center gap-1.5 min-w-0 truncate">
                <MapPin className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                <span className="truncate">{customer.address}</span>
              </div>
            </>
          )}
        </div>

        {/* Line 2: Conditional Smart Action Row */}
        <div className="flex items-center justify-between gap-3 pt-0.5">
          {hasDue ? (
            /* Collection reminder button only when balance is active due */
            <button
              type="button"
              onClick={onSendWhatsApp}
              className="px-3.5 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs active:scale-95 transition-all"
            >
              <MessageCircle className="w-3.5 h-3.5 fill-white" />
              <span>WhatsApp Reminder</span>
            </button>
          ) : (
            /* Soft settled chip when balance is 0 or advance */
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#ECFDF5] border border-emerald-200 text-[#047857] text-xs font-bold">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#047857]" />
              <span>Account Fully Settled</span>
            </div>
          )}

          <button
            type="button"
            onClick={onExportStatement}
            className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-[#CBD5E1] text-[#0F172A] text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 shadow-2xs"
          >
            <FileText className="w-3.5 h-3.5 text-[#0F172A]" />
            <span>Passbook Statement (PDF)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
