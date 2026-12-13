import React, { useState } from 'react';
import {
  MessageCircle,
  Copy,
  Check,
  ExternalLink,
  Users,
  AlertTriangle,
  X,
  Send,
  Phone,
} from 'lucide-react';
import { BusinessProfile, CustomerWithBalance } from '../types';
import { formatBankDetailsForWhatsApp } from '../services/pdfReport';

interface BulkWhatsAppModalProps {
  selectedCustomers: CustomerWithBalance[];
  profile: BusinessProfile;
  onClose: () => void;
}

export const BulkWhatsAppModal: React.FC<BulkWhatsAppModalProps> = ({
  selectedCustomers,
  profile,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  // Only customers with pending dues > 0
  const customersWithDue = selectedCustomers.filter(c => c.netBalance > 0);
  const totalDueSum = customersWithDue.reduce((sum, c) => sum + c.netBalance, 0);

  const currencySymbol = profile.currencySymbol || '₹';
  const formatCurrency = (amt: number) => {
    return `${currencySymbol}${Math.abs(amt).toLocaleString('en-IN')}`;
  };

  const currentDateStr = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  // Generate combined single summary WhatsApp message
  const combinedMessage = [
    `*PENDING DUES SUMMARY - ${profile.businessName.toUpperCase()}*`,
    `Date: ${currentDateStr}`,
    `Total Outstanding: ${formatCurrency(totalDueSum)}`,
    ``,
    `*Selected Customer Accounts:*`,
    ...customersWithDue.map((c, idx) => {
      const dueText = c.earliestDueDate
        ? ` (Due by ${new Date(c.earliestDueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })})`
        : '';
      return `${idx + 1}. ${c.name} (${c.phone}): ${formatCurrency(c.netBalance)}${dueText}`;
    }),
    ``,
    `Kindly arrange to clear your pending balances at your earliest convenience.`,
    profile.upiId ? `Pay via UPI ID: ${profile.upiId}` : '',
    formatBankDetailsForWhatsApp(profile),
    `Proprietor: ${profile.ownerName} (${profile.phone})`,
    `"${profile.billFooterNote || 'Thank you for your business!'}"`,
  ]
    .filter(line => line !== null && line !== undefined)
    .join('\n');

  const handleCopy = () => {
    navigator.clipboard.writeText(combinedMessage);
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  };

  const handleOpenWhatsAppGeneral = () => {
    const url = `https://wa.me/?text=${encodeURIComponent(combinedMessage)}`;
    window.open(url, '_blank');
  };

  const handleSendIndividual = (c: CustomerWithBalance) => {
    const rawPhone = c.phone.replace(/[^0-9]/g, '');
    const cleanPhone = rawPhone.length === 10 ? `91${rawPhone}` : rawPhone;
    const dueDateStr = c.earliestDueDate
      ? new Date(c.earliestDueDate).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        })
      : 'the earliest';
    const bankBlock = formatBankDetailsForWhatsApp(profile);
    const singleMsg = `Hello ${c.name}, your pending balance at ${profile.businessName} is ${formatCurrency(c.netBalance)}, due by ${dueDateStr}. Please clear it at your earliest convenience.${bankBlock ? `\n\n${bankBlock}` : ''} Thank you!`;
    const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(singleMsg)}`;
    window.open(url, '_blank');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-[#0B132B] text-slate-100 rounded-xl max-w-xl w-full p-5 sm:p-6 shadow-2xl border border-slate-700/80 space-y-4 animate-in fade-in zoom-in-95 duration-150 max-h-[92vh] flex flex-col">
        {/* Modal Header */}
        <div className="flex items-start justify-between border-b border-slate-800 pb-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center border border-emerald-500/30">
              <MessageCircle className="w-5 h-5 fill-emerald-400/30" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-base sm:text-lg text-white">
                  Bulk WhatsApp Reminder
                </h3>
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-900/60 text-emerald-300 border border-emerald-700">
                  {customersWithDue.length} with Dues
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Single combined summary message for all selected accounts
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Total Outstanding Metric Banner */}
        <div className="p-3.5 rounded-2xl bg-gradient-to-r from-[#1C2541] to-[#0B132B] border border-amber-500/30 flex items-center justify-between shrink-0">
          <div>
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#D4AF37]">
              Total Selected Outstanding
            </span>
            <div className="text-2xl font-black text-rose-400 tracking-tight">
              {formatCurrency(totalDueSum)}
            </div>
          </div>
          <div className="text-right text-xs text-slate-400">
            <div>{customersWithDue.length} accounts</div>
            <div className="text-[11px] text-[#D4AF37] font-semibold">{profile.businessName}</div>
          </div>
        </div>

        {/* Selected Customers Pill List */}
        <div className="overflow-y-auto max-h-36 divide-y divide-slate-800/80 bg-slate-900/70 rounded-xl p-2 border border-slate-800 shrink-0">
          {customersWithDue.map(c => (
            <div key={c.id} className="py-2 px-2 flex items-center justify-between text-xs">
              <div className="min-w-0">
                <span className="font-bold text-white truncate block">{c.name}</span>
                <span className="text-[11px] text-slate-400 font-mono">{c.phone}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-black text-rose-400">{formatCurrency(c.netBalance)}</span>
                <button
                  onClick={() => handleSendIndividual(c)}
                  title="Send 1-on-1 WhatsApp reminder"
                  className="p-1 rounded-lg bg-emerald-950 text-emerald-400 hover:bg-emerald-900 border border-emerald-800 transition-colors"
                >
                  <Send className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Combined Message Textarea Preview */}
        <div className="space-y-1.5 flex-1 min-h-[140px] flex flex-col">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-400">
            <span>COMBINED WHATSAPP SUMMARY PREVIEW</span>
            <button
              onClick={handleCopy}
              className="text-emerald-400 hover:text-emerald-300 flex items-center gap-1 active:scale-95 transition-all"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied!' : 'Copy Text'}</span>
            </button>
          </div>
          <textarea
            readOnly
            value={combinedMessage}
            rows={6}
            className="w-full flex-1 p-3 rounded-xl bg-slate-950/90 border border-slate-800 text-xs text-slate-200 font-mono focus:outline-none resize-none leading-relaxed select-all"
          />
        </div>

        {/* Bottom Actions */}
        <div className="grid grid-cols-2 gap-3 pt-2 shrink-0">
          <button
            onClick={handleCopy}
            className="flex items-center justify-center gap-2 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs border border-slate-700 active:scale-95 transition-all"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Copied Summary' : 'Copy Combined'}</span>
          </button>

          <button
            onClick={handleOpenWhatsAppGeneral}
            className="flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs shadow-lg shadow-emerald-600/30 active:scale-95 transition-all"
          >
            <MessageCircle className="w-4 h-4 fill-white" />
            <span>Open WhatsApp Share</span>
          </button>
        </div>
      </div>
    </div>
  );
};
