import React, { useState } from 'react';
import {
  ShieldCheck,
  FileText,
  Building,
  Mail,
  MapPin,
  X,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';

interface LegalComplianceModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'privacy' | 'terms' | 'developer';
}

export const LegalComplianceModal: React.FC<LegalComplianceModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'privacy',
}) => {
  const [activeTab, setActiveTab] = useState<'privacy' | 'terms' | 'developer'>(initialTab);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl flex flex-col max-h-[90vh] border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50/80">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-orange-100 text-[#EA580C] flex items-center justify-center border border-orange-200">
              <ShieldCheck className="w-5 h-5 stroke-[2.2]" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 leading-tight">
                Legal & Business Disclosures
              </h2>
              <p className="text-[11px] text-slate-500 font-medium">
                Apna Khata Compliance &amp; Developer Details
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-200 bg-white px-4 pt-2 gap-2 text-xs font-bold">
          <button
            type="button"
            onClick={() => setActiveTab('privacy')}
            className={`pb-2.5 px-3 border-b-2 transition-all cursor-pointer flex items-center gap-1.5 ${activeTab === 'privacy'
                ? 'border-[#EA580C] text-[#EA580C]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Privacy Policy</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('terms')}
            className={`pb-2.5 px-3 border-b-2 transition-all cursor-pointer flex items-center gap-1.5 ${activeTab === 'terms'
                ? 'border-[#EA580C] text-[#EA580C]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Terms of Service</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('developer')}
            className={`pb-2.5 px-3 border-b-2 transition-all cursor-pointer flex items-center gap-1.5 ${activeTab === 'developer'
                ? 'border-[#EA580C] text-[#EA580C]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
          >
            <Building className="w-3.5 h-3.5" />
            <span>Developer Info</span>
          </button>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs text-slate-700 leading-relaxed">
          {/* TAB 1: PRIVACY POLICY */}
          {activeTab === 'privacy' && (
            <div className="space-y-3.5">
              <div className="p-3.5 bg-emerald-50/80 border border-emerald-200 rounded-xl text-emerald-950 flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="block font-bold mb-0.5">100% Offline-First Architecture</strong>
                  All customer contacts, transaction ledgers, inventory counts, and receipt images are stored strictly on your local device. Apna Khata maintains zero remote backend databases.
                </div>
              </div>

              <div>
                <h3 className="font-bold text-slate-900 text-sm mb-1">1. Information Collection &amp; Use</h3>
                <p>
                  Apna Khata does not transmit, collect, or monitor personal or financial records. All business profiles, GSTIN details, customer names, phone numbers, and udhaar balances entered into the application remain solely on your physical device storage (IndexedDB/localStorage).
                </p>
              </div>

              <div>
                <h3 className="font-bold text-slate-900 text-sm mb-1">2. Zero Third-Party Telemetry</h3>
                <p>
                  We do not use tracking SDKs, third-party analytics trackers, or targeted advertising cookies. We will never sell, rent, or monetize your retail store accounts or customer contact records.
                </p>
              </div>

              <div>
                <h3 className="font-bold text-slate-900 text-sm mb-1">3. Customer Consent &amp; Merchant Responsibility</h3>
                <p>
                  As the merchant and data controller of your local store records, you are responsible for obtaining your customers&apos; consent before recording their telephone numbers or sending them WhatsApp payment reminders.
                </p>
              </div>

              <div>
                <h3 className="font-bold text-slate-900 text-sm mb-1">4. Backups and Data Ownership</h3>
                <p>
                  You own 100% of your business data. You can export complete unencrypted or JSON backups at any time from the Reports screen. If you clear application data or uninstall the application without taking a backup, local records cannot be recovered remotely.
                </p>
              </div>
            </div>
          )}

          {/* TAB 2: TERMS OF SERVICE */}
          {activeTab === 'terms' && (
            <div className="space-y-3.5">
              <div className="p-3.5 bg-amber-50/80 border border-amber-200 rounded-xl text-amber-950 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="block font-bold mb-0.5">Statutory Accounting Disclaimer</strong>
                  PDF summaries and GST tax breakdowns are computational accounting aids. Merchants must verify statutory filings with a certified Chartered Accountant (CA) or tax professional.
                </div>
              </div>

              <div>
                <h3 className="font-bold text-slate-900 text-sm mb-1">1. License &amp; Use</h3>
                <p>
                  Apna Khata is granted as a standalone digital ledger and inventory management tool for single-store retail operations, kirana shops, and independent merchants.
                </p>
              </div>

              <div>
                <h3 className="font-bold text-slate-900 text-sm mb-1">2. Limitation of Liability</h3>
                <p>
                  The software is provided &quot;as is&quot; without warranty of any kind. Under no circumstances shall the developer or Clerisys Solution Private Limited be liable for business interruptions, loss of profits, device hardware malfunction, or data loss caused by failing to maintain regular local backups.
                </p>
              </div>

              <div>
                <h3 className="font-bold text-slate-900 text-sm mb-1">3. WhatsApp &amp; UPI Reminders</h3>
                <p>
                  Payment links and WhatsApp reminders use standard universal system URL schemes (wa.me and upi://pay). Apna Khata does not act as a payment gateway or intermediary, and charges 0% transaction commission.
                </p>
              </div>
            </div>
          )}

          {/* TAB 3: DEVELOPER & BUSINESS DETAILS */}
          {activeTab === 'developer' && (
            <div className="space-y-3.5">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-orange-100 text-[#EA580C] flex items-center justify-center shrink-0">
                    <Building className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm">
                      Clerisys Solution Private Limited
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Software Engineering &amp; Retail Systems
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200/80 space-y-2 text-xs">
                  <div className="flex items-center gap-2 text-slate-600">
                    <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>Bhubaneswar, Odisha, India</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-600">
                    <Mail className="w-4 h-4 text-[#EA580C] shrink-0" />
                    <a
                      href="mailto:clerisyssolutionofficial@gmail.com"
                      className="text-[#EA580C] hover:underline font-medium"
                    >
                      clerisyssolutionofficial@gmail.com
                    </a>
                  </div>
                </div>
              </div>

              <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-1.5">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500 font-medium">Application Name</span>
                  <span className="font-bold text-slate-800">Apna Khata - Digital Ledger</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500 font-medium">Version</span>
                  <span className="font-bold text-slate-800">3.2.0 (Offline Retail Edition)</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500 font-medium">Platform</span>
                  <span className="font-bold text-slate-800">Android &amp; Modern Web (PWA)</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3.5 bg-slate-50 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl active:scale-95 transition-all cursor-pointer"
          >
            Close Disclosures
          </button>
        </div>
      </div>
    </div>
  );
};

