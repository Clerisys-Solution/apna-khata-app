import React, { useState } from 'react';
import { ModalHeader } from './ModalHeader';
import { 
  TrendingUp, 
  ArrowUpRight, 
  ArrowDownLeft, 
  Receipt, 
  ShieldCheck, 
  CheckCircle2,
  AlertCircle
} from 'lucide-react';

interface LedgerExplainerModalProps {
  onClose: () => void;
}

export const LedgerExplainerModal: React.FC<LedgerExplainerModalProps> = ({ onClose }) => {
  const [selectedTopic, setSelectedTopic] = useState<'profit' | 'udhaar' | 'closing' | 'audit'>('profit');

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex flex-col justify-end sm:justify-center items-center sm:p-4 animate-fade-overlay">
      <div className="bg-white w-full sm:max-w-lg sm:rounded-xl rounded-t-xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-sheet-up border border-slate-200">
        
        {/* Header with Back and Close */}
        <ModalHeader
          title="How Calculations Work"
          subtitle="Simple shopkeeper guide with zero jargon"
          onBack={onClose}
          onClose={onClose}
          variant="primary"
        />

        {/* Topic Quick Tabs */}
        <div className="p-3 bg-slate-50 border-b border-slate-200 flex gap-1.5 overflow-x-auto">
          <button
            onClick={() => setSelectedTopic('profit')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 transition-all ${
              selectedTopic === 'profit'
                ? 'bg-[#EA580C] text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200'
            }`}
          >
            📈 Estimated Profit
          </button>
          <button
            onClick={() => setSelectedTopic('udhaar')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 transition-all ${
              selectedTopic === 'udhaar'
                ? 'bg-[#EA580C] text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200'
            }`}
          >
            ⚖️ Gave vs Got
          </button>
          <button
            onClick={() => setSelectedTopic('closing')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 transition-all ${
              selectedTopic === 'closing'
                ? 'bg-[#EA580C] text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200'
            }`}
          >
            🧾 Daily Closing
          </button>
          <button
            onClick={() => setSelectedTopic('audit')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 transition-all ${
              selectedTopic === 'audit'
                ? 'bg-[#EA580C] text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200'
            }`}
          >
            🛡️ 8-Year Law & Backup
          </button>
        </div>

        {/* Scrollable Body with Left-Handed Scrollbar */}
        <div className="flex-1 overflow-y-auto scroll-left p-4 sm:p-5 space-y-4 text-slate-800 text-sm">
          
          {/* TOPIC 1: ESTIMATED PROFIT */}
          {selectedTopic === 'profit' && (
            <div className="space-y-3.5">
              <div className="p-3.5 bg-orange-50 border border-orange-200 rounded-2xl flex items-start gap-3">
                <TrendingUp className="w-6 h-6 text-[#EA580C] shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-black text-sm text-slate-900">Why doesn't Received Cash equal Profit?</h4>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    If a customer pays you ₹1,000 today for last month's groceries, that ₹1,000 is <strong>not</strong> all profit — most of it was your cost to buy wholesale items.
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                  How The App Calculates It in 3 Steps:
                </span>

                <div className="p-3 rounded-xl border border-slate-200 bg-white space-y-1">
                  <div className="flex items-center gap-2 font-bold text-xs text-slate-900">
                    <span className="w-5 h-5 rounded-full bg-slate-100 flex items-center justify-center text-[10px]">1</span>
                    <span>Today's Estimated Sales Volume</span>
                  </div>
                  <p className="text-xs text-slate-500 pl-7">
                    100% of new credit given today + 40% of cash collected today.
                  </p>
                </div>

                <div className="p-3 rounded-xl border border-slate-200 bg-white space-y-1">
                  <div className="flex items-center gap-2 font-bold text-xs text-slate-900">
                    <span className="w-5 h-5 rounded-full bg-slate-100 flex items-center justify-center text-[10px]">2</span>
                    <span>Remove Wholesale Cost (COGS)</span>
                  </div>
                  <p className="text-xs text-slate-500 pl-7">
                    Grocery stores spend about 78% on stock goods from wholesale mandi.
                  </p>
                </div>

                <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/60 space-y-1">
                  <div className="flex items-center gap-2 font-bold text-xs text-emerald-900">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Your Estimated Net Margin: 22%</span>
                  </div>
                  <p className="text-xs text-emerald-800 pl-6">
                    What remains is your real take-home grocery retail margin!
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TOPIC 2: UDHAAR VS JAMA */}
          {selectedTopic === 'udhaar' && (
            <div className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-2xl bg-red-50 border border-red-200">
                  <div className="flex items-center gap-1.5 text-red-700 font-black text-xs">
                    <ArrowUpRight className="w-4 h-4" />
                    <span>YOU GAVE (Udhaar)</span>
                  </div>
                  <p className="text-[11px] text-red-900 mt-1 font-semibold">
                    Customer took items without paying. Increases their pending due.
                  </p>
                </div>

                <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200">
                  <div className="flex items-center gap-1.5 text-emerald-700 font-black text-xs">
                    <ArrowDownLeft className="w-4 h-4" />
                    <span>YOU GOT (Jama)</span>
                  </div>
                  <p className="text-[11px] text-emerald-900 mt-1 font-semibold">
                    Customer paid cash or UPI. Decreases their balance due.
                  </p>
                </div>
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
                <h4 className="font-black text-xs text-slate-900 uppercase tracking-wider">
                  Net Balance Meaning:
                </h4>
                <ul className="text-xs space-y-1.5 text-slate-600">
                  <li className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-red-500"></span>
                    <span><strong>Red (+ ₹500):</strong> Customer owes you ₹500.</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                    <span><strong>Green (- ₹100):</strong> Advance deposit held for customer.</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-slate-400"></span>
                    <span><strong>Settled (₹0):</strong> Account fully clear. No pending dues.</span>
                  </li>
                </ul>
              </div>
            </div>
          )}

          {/* TOPIC 3: DAILY CLOSING SUMMARY */}
          {selectedTopic === 'closing' && (
            <div className="space-y-3.5">
              <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-2xl flex items-start gap-3">
                <Receipt className="w-6 h-6 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-black text-sm text-slate-900">How Galla / Daily Cash Reconciles</h4>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    The Daily Closing slip prevents money from going missing between store opening and night closing.
                  </p>
                </div>
              </div>

              <div className="p-3 rounded-2xl border border-slate-200 bg-white font-mono text-xs space-y-1.5">
                <div className="flex justify-between text-slate-500">
                  <span>Opening Cash (Galla):</span>
                  <span>₹ 1,000</span>
                </div>
                <div className="flex justify-between text-emerald-600 font-bold">
                  <span>+ Cash Received Today:</span>
                  <span>+ ₹ 3,400</span>
                </div>
                <div className="flex justify-between text-red-600 font-bold">
                  <span>- Store Expense / Paid Out:</span>
                  <span>- ₹ 400</span>
                </div>
                <div className="border-t border-slate-200 pt-1 flex justify-between font-black text-slate-900 text-sm">
                  <span>Expected In Counter:</span>
                  <span>= ₹ 4,000</span>
                </div>
              </div>
              <p className="text-[11px] text-slate-500 italic text-center">
                Count your physical notes at night. If it equals ₹4,000, your register is 100% matched.
              </p>
            </div>
          )}

          {/* TOPIC 4: AUDIT & 8-YEAR LAW */}
          {selectedTopic === 'audit' && (
            <div className="space-y-3.5">
              <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-2xl flex items-start gap-3">
                <ShieldCheck className="w-6 h-6 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-black text-sm text-slate-900">Why 8 Years Data Retention?</h4>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Under Section 36 of the Indian GST Act, every registered business must preserve records and invoices for at least 72 months (6 to 8 years).
                  </p>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-start gap-2.5 p-2.5 bg-slate-50 rounded-xl">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-slate-900">100% Offline & Private</strong>
                    <p className="text-slate-500 text-[11px]">Your data never leaves your Android phone. No cloud servers have access to your customer books.</p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2.5 bg-slate-50 rounded-xl">
                  <AlertCircle className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-slate-900">Take Weekly Backups</strong>
                    <p className="text-slate-500 text-[11px]">Save a backup file to your Downloads folder or WhatsApp every 7 days so you never lose accounts if you switch phones.</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Bottom Confirmation Button */}
          <div className="pt-2">
            <button
              onClick={onClose}
              className="w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs active:scale-95 transition-all shadow-md"
            >
              Got It, Back to Reports
            </button>
          </div>

        </div>
      </div>
    </div>
  );
};
