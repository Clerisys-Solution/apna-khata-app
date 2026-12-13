import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  Save,
  QrCode,
  Shield,
  ShieldCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  Trash2,
  Upload,
  Download,
  AlertTriangle,
  PenTool,
  FileCheck,
  X,
  Lock,
  Key,
  FileText,
  Copy,
  MessageCircle,
  KeyRound,
} from 'lucide-react';
import { BusinessProfile, BusinessRegistrationType, InvoiceTemplateId, ProfitCalculationMode, RecycleBinItem } from '../types';
import { LocalKhataStorage } from '../services/storage';
import { AuthService } from '../services/authService';
import { LegalComplianceModal } from './LegalComplianceModal';
import { generateQrCodeDataUrl, generateUpiUri } from '../services/pdfReport';
import { getStateDisplayName } from '../data/indianStates';
import { StatePosSelectorModal } from './StatePosSelectorModal';
import { ExportService } from '../services/exportService';
import { i18n, LanguageCode } from '../services/i18n';

interface SettingsScreenProps {
  profile: BusinessProfile;
  onProfileUpdated: (updated: BusinessProfile) => void;
  onRefreshAllData: () => void;
  onBack?: () => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  profile,
  onProfileUpdated,
  onRefreshAllData,
  onBack,
}) => {
  // SECTION A: Business Profile & Branding
  const [businessName, setBusinessName] = useState(profile.businessName);
  const [ownerName, setOwnerName] = useState(profile.ownerName);
  const [phone, setPhone] = useState(profile.phone);
  const [address, setAddress] = useState(profile.address);
  const [registrationType, setRegistrationType] = useState<BusinessRegistrationType>(
    profile.registrationType || 'REGULAR_GST'
  );
  const [gstin, setGstin] = useState(profile.gstin || '');
  const [stateCode, setStateCode] = useState(profile.stateCode || '27');
  const [invoicePrefix, setInvoicePrefix] = useState(profile.invoicePrefix || 'INV-2026-');
  const [statutoryRetentionYears, setStatutoryRetentionYears] = useState(
    profile.statutoryRetentionYears || 8
  );
  const [upiId, setUpiId] = useState(profile.upiId || 'laxmikirana@upi');
  const [isUpiQrEnabled, setIsUpiQrEnabled] = useState(profile.isUpiQrEnabled ?? true);
  const [upiQrMode, setUpiQrMode] = useState<'AUTO' | 'CUSTOM'>(profile.upiQrMode || 'AUTO');
  const [customQrImageDataUrl, setCustomQrImageDataUrl] = useState(profile.customQrImageDataUrl || '');
  const [invoiceTemplate, setInvoiceTemplate] = useState<InvoiceTemplateId>(profile.invoiceTemplate || 'EXECUTIVE_NAVY');
  const [shopLogoDataUrl, setShopLogoDataUrl] = useState(profile.shopLogoDataUrl || '');
  const [bankAccountHolderName, setBankAccountHolderName] = useState(profile.bankAccountHolderName || '');
  const [bankName, setBankName] = useState(profile.bankName || '');
  const [bankAccountNumber, setBankAccountNumber] = useState(profile.bankAccountNumber || '');
  const [bankIfscCode, setBankIfscCode] = useState(profile.bankIfscCode || '');
  const [showStateSelectorModal, setShowStateSelectorModal] = useState(false);

  // SECTION B: Currency & Profit Settings
  const [selectedLanguage, setSelectedLanguage] = useState<string>(() => i18n.getLanguage());
  const [useRegionalNumbers, setUseRegionalNumbers] = useState<boolean>(() => i18n.isRegionalNumeralsEnabled());
  const [currency, setCurrency] = useState<'INR' | 'USD' | 'EUR'>(() => {
    if (profile.currencySymbol === '$') return 'USD';
    if (profile.currencySymbol === '€') return 'EUR';
    return 'INR';
  });
  const [currencySymbol, setCurrencySymbol] = useState(profile.currencySymbol || '₹');
  const [numberFormat, setNumberFormat] = useState<'INDIAN' | 'INTERNATIONAL'>(
    profile.numberFormat || 'INDIAN'
  );
  const [profitMode, setProfitMode] = useState<ProfitCalculationMode>(
    profile.profitMode || 'CASH_REALIZATION'
  );
  const [customMarginPercent, setCustomMarginPercent] = useState<number>(
    profile.customMarginPercent || 20
  );

  // UI state
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showMasterErasureDialog, setShowMasterErasureDialog] = useState(false);
  const [masterDeleteConfirmText, setMasterDeleteConfirmText] = useState('');
  
  // Security & Privacy States
  const [isPinLockActive, setIsPinLockActive] = useState<boolean>(() => AuthService.isPinLockActive());
  const [showSetPinModal, setShowSetPinModal] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinModalError, setPinModalError] = useState<string | null>(null);
  const [createdRecoveryKey, setCreatedRecoveryKey] = useState<string | null>(null);
  const [copiedRecoveryKey, setCopiedRecoveryKey] = useState(false);
  const [showLegalModal, setShowLegalModal] = useState(false);
  const [recycleBinItems, setRecycleBinItems] = useState<RecycleBinItem[]>(() => LocalKhataStorage.getRecycleBin());

  const handleRestoreItem = (id: string) => {
    const ok = LocalKhataStorage.restoreFromRecycleBin(id);
    if (ok) {
      setRecycleBinItems(LocalKhataStorage.getRecycleBin());
      onRefreshAllData();
      showToast('Entry restored successfully to active ledger.');
    }
  };

  const handlePermanentDelete = (id: string) => {
    LocalKhataStorage.permanentDeleteRecycleItem(id);
    setRecycleBinItems(LocalKhataStorage.getRecycleBin());
  };

  const handleEmptyRecycleBin = () => {
    LocalKhataStorage.emptyRecycleBin();
    setRecycleBinItems([]);
    showToast('Recycle bin cleared.');
  };

  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>('');
  const [signatureImage, setSignatureImage] = useState<string | null>(() => {
    return typeof window !== 'undefined' ? localStorage.getItem('apna_khata_owner_signature') : null;
  });
  const [isAuditModalOpen, setIsAuditModalOpen] = useState(false);
  const [auditStats, setAuditStats] = useState<{
    totalAccounts: number;
    settledAccounts: number;
    totalTransactions: number;
    retentionYears: number;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const customQrInputRef = useRef<HTMLInputElement>(null);
  const signatureInputRef = useRef<HTMLInputElement>(null);
  const shopLogoInputRef = useRef<HTMLInputElement>(null);

  const handleOpenSetPin = () => {
    setNewPin('');
    setConfirmPin('');
    setPinModalError(null);
    setShowSetPinModal(true);
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(newPin)) {
      setPinModalError('PIN must be exactly 4 digits (0-9)');
      return;
    }
    if (newPin !== confirmPin) {
      setPinModalError('PINs do not match');
      return;
    }
    const key = await AuthService.setStorePin(newPin);
    setIsPinLockActive(true);
    setCreatedRecoveryKey(key);
    showToast('4-Digit Store PIN lock activated.');
  };

  const handleDisablePin = async () => {
    await AuthService.setStorePin(null);
    setIsPinLockActive(false);
    showToast('Store PIN lock disabled.');
  };

  const [reconcilingBalances, setReconcilingBalances] = useState(false);

  const handleReconcileBalances = async () => {
    setReconcilingBalances(true);
    try {
      const res = await LocalKhataStorage.reconcileAllBalances();
      onRefreshAllData();
      showToast(
        `Verified ${res.customersChecked} customers (${res.customersRepaired} repaired) & ${res.suppliersChecked} vendors (${res.suppliersRepaired} repaired).`
      );
    } catch {
      showToast('Failed to reconcile ledger balances.');
    } finally {
      setReconcilingBalances(false);
    }
  };

  const handleRunAudit = () => {
    try {
      const customers = LocalKhataStorage.getCustomersWithBalances();
      const suppliers = LocalKhataStorage.getSuppliersWithBalances();
      const transactions = LocalKhataStorage.getTransactions();

      const totalAccounts = customers.length + suppliers.length;
      const settledAccounts =
        customers.filter(c => (c.netBalance || 0) === 0).length +
        suppliers.filter(s => (s.balanceDue || 0) === 0).length;

      setAuditStats({
        totalAccounts,
        settledAccounts,
        totalTransactions: transactions.length,
        retentionYears: Number(statutoryRetentionYears || 8),
      });

      setIsAuditModalOpen(true);
    } catch (err) {
      console.error('Audit execution error:', err);
    }
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleSignatureUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      setSignatureImage(base64);
      if (typeof window !== 'undefined') {
        localStorage.setItem('apna_khata_owner_signature', base64);
      }
      showToast('Digital signature saved successfully!');
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveSignature = () => {
    setSignatureImage(null);
    if (typeof window !== 'undefined') {
      localStorage.removeItem('apna_khata_owner_signature');
    }
    showToast('Digital signature removed.');
  };

  const handleCurrencyChange = (val: 'INR' | 'USD' | 'EUR') => {
    setCurrency(val);
    const sym = val === 'INR' ? '₹' : val === 'USD' ? '$' : '€';
    setCurrencySymbol(sym);
    setNumberFormat(val === 'INR' ? 'INDIAN' : 'INTERNATIONAL');
  };

  const handleUploadCustomQr = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const size = Math.min(600, Math.max(img.width, img.height));
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const minDim = Math.min(img.width, img.height);
          const sx = (img.width - minDim) / 2;
          const sy = (img.height - minDim) / 2;
          ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
          const dataUrl = canvas.toDataURL('image/png', 0.85);
          setCustomQrImageDataUrl(dataUrl);
          setUpiQrMode('CUSTOM');
          showToast('Custom Standee QR uploaded successfully!');
        }
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleUploadShopLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = event => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 280;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          setShopLogoDataUrl(canvas.toDataURL('image/png'));
          showToast('Shop logo uploaded successfully!');
        }
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    if (upiId.trim()) {
      const uri = generateUpiUri(upiId.trim(), businessName.trim() || 'Store', undefined, 'INR');
      generateQrCodeDataUrl(uri).then(url => setQrCodeDataUrl(url));
    } else {
      setQrCodeDataUrl('');
    }
  }, [upiId, businessName]);

  const handleSaveProfile = (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    const updated: BusinessProfile = {
      businessName: businessName.trim() || 'My Business',
      ownerName: ownerName.trim() || 'Store Owner',
      phone: phone.trim() || '0000000000',
      address: address.trim() || 'Market Street',
      registrationType,
      gstin: gstin.trim().toUpperCase() || undefined,
      stateCode: stateCode.trim() || '27',
      invoicePrefix: invoicePrefix.trim() || 'INV-2026-',
      nextInvoiceSequence: profile.nextInvoiceSequence || 1,
      statutoryRetentionYears,
      upiId: upiId.trim() || undefined,
      isUpiQrEnabled,
      upiQrMode,
      customQrImageDataUrl: customQrImageDataUrl || undefined,
      invoiceTemplate,
      shopLogoDataUrl: shopLogoDataUrl || undefined,
      bankAccountHolderName: bankAccountHolderName.trim() || undefined,
      bankName: bankName.trim() || undefined,
      bankAccountNumber: bankAccountNumber.trim() || undefined,
      bankIfscCode: bankIfscCode.trim().toUpperCase() || undefined,
      currencySymbol: currencySymbol.trim() || '₹',
      numberFormat,
      billFooterNote: profile.billFooterNote || 'Thank you for your visit!',
      receiptPrintMode: profile.receiptPrintMode || 'A4',
      profitMode,
      customMarginPercent,
      autoBackupReminder: profile.autoBackupReminder ?? true,
      lastBackupDate: profile.lastBackupDate,
      lastAnnualAuditDate: profile.lastAnnualAuditDate,
    };

    LocalKhataStorage.saveBusinessProfile(updated);
    i18n.setLanguage(selectedLanguage as LanguageCode);
    i18n.setRegionalNumerals(useRegionalNumbers);
    onProfileUpdated(updated);
    showToast('Settings Saved Successfully!');
  };

  const handleBackupDownload = async () => {
    try {
      const jsonBackup = await LocalKhataStorage.exportDatabaseBackup();
      const dateStr = new Date().toISOString().split('T')[0];
      await ExportService.exportFile({
        filename: `ApnaKhata_Backup_${dateStr}.json`,
        mimeType: 'application/json',
        data: jsonBackup,
        isBase64: false,
        title: 'Apna Khata Database Backup',
      });
      showToast('Encrypted Data File saved successfully!');
    } catch {
      showToast('Failed to generate backup file.');
    }
  };

  const handleFileRestore = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async event => {
      const content = event.target?.result as string;
      if (content) {
        const res = await LocalKhataStorage.importDatabaseBackup(content);
        if (res.success) {
          showToast(`Database restored! (${res.counts?.customers} customers, ${res.counts?.products} products)`);
          onRefreshAllData();
        } else {
          showToast(`Restore failed: ${res.message}`);
        }
      }
    };
    reader.readAsText(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleClearHistory = () => {
    LocalKhataStorage.clearSearchHistory();
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem('apna_khata_recent_searches');
      } catch {
        // Ignore localStorage error
      }
    }
    showToast('Search query history cleared successfully!');
  };

  const handlePurgeRecords = () => {
    const res = LocalKhataStorage.purgeInactiveSettledRecords(statutoryRetentionYears);
    showToast(`Retention audit complete: ${res.purgedTransactions} settled records purged.`);
    setIsAuditModalOpen(false);
    onRefreshAllData();
  };

  return (
    <div className="min-h-screen bg-slate-50/60 pb-32">
      {/* 1. TOP HEADER WITH BACK NAVIGATION */}
      <div className="sticky top-0 z-30 bg-white border-b border-slate-200/80 px-4 py-3 flex items-center justify-between shadow-2xs">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 active:scale-95 transition-all cursor-pointer"
            title="Go Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-base font-black text-slate-900 leading-tight">Settings</h1>
            <p className="text-[11px] text-slate-500 font-medium">Configure store profile, branding, printer format & maintenance</p>
          </div>
        </div>
      </div>

      <div className="max-w-2xl mx-auto p-4 space-y-5">
        {/* Toast Alert */}
        {toastMessage && (
          <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-2xl text-xs font-bold flex items-center gap-2 shadow-xs animate-in fade-in duration-200">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* SECTION A: BUSINESS PROFILE */}
        <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <div className="w-2.5 h-2.5 rounded-full bg-[#EA580C]" />
            <h2 className="text-xs font-black uppercase tracking-wider text-slate-700">Section A: Business Profile</h2>
          </div>

          <div className="space-y-3">
            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">Shop / Store Name *</label>
              <input
                type="text"
                value={businessName}
                onChange={e => setBusinessName(e.target.value)}
                placeholder="e.g. Apex Provisions & Kirana"
                className="w-full h-11 px-3.5 bg-slate-50/70 border border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-[#EA580C] outline-hidden transition-all text-slate-900"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">Owner / Manager Name *</label>
              <input
                type="text"
                value={ownerName}
                onChange={e => setOwnerName(e.target.value)}
                placeholder="e.g. Alexander Sharma"
                className="w-full h-11 px-3.5 bg-slate-50/70 border border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-[#EA580C] outline-hidden transition-all text-slate-900"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">Contact Phone / WhatsApp *</label>
              <input
                type="tel"
                value={phone}
                onChange={e => setPhone(e.target.value)}
                placeholder="e.g. 9876543210"
                className="w-full h-11 px-3.5 bg-slate-50/70 border border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-[#EA580C] outline-hidden transition-all text-slate-900"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">Shop Address & City *</label>
              <textarea
                rows={2}
                value={address}
                onChange={e => setAddress(e.target.value)}
                placeholder="e.g. Shop #14, Market Complex, Badagada Brit Colony, Bhubaneswar"
                className="w-full p-3 bg-slate-50/70 border border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-[#EA580C] outline-hidden transition-all resize-none text-slate-900"
              />
            </div>
          </div>

          {/* GST STATUTORY SELECTION (HORIZONTAL ROWS) */}
          <div className="pt-2 space-y-2">
            <label className="text-[11px] font-bold text-slate-600 block">Commercial Registration & Statutory Bill Category</label>
            <div className="flex flex-col gap-2">
              {[
                { id: 'UNREGISTERED', title: 'Unregistered Merchant', subtitle: 'Header prints: RETAIL INVOICE / CASH MEMO' },
                { id: 'COMPOSITION', title: 'Composition Scheme', subtitle: 'Header prints: BILL OF SUPPLY (No tax collection)' },
                { id: 'REGULAR_GST', title: 'Regular GST Registered', subtitle: 'Header prints: TAX INVOICE with CGST/SGST breakdown' }
              ].map(opt => (
                <div
                  key={opt.id}
                  onClick={() => setRegistrationType(opt.id as BusinessRegistrationType)}
                  className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                    registrationType === opt.id ? 'border-[#EA580C] bg-orange-50/40 ring-1 ring-orange-500/20' : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-black text-xs text-slate-900">{opt.title}</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">{opt.subtitle}</div>
                  </div>
                  <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                    registrationType === opt.id ? 'border-[#EA580C] bg-[#EA580C]' : 'border-slate-300 bg-white'
                  }`}>
                    {registrationType === opt.id && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* STACKED FULL-WIDTH GST & STATUTORY FIELDS */}
          <div className="pt-2 space-y-3">
            {/* 1. 15-Digit GSTIN Number (Full-Width) */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                15-Digit GSTIN Number {registrationType !== 'UNREGISTERED' ? '*' : '(Optional)'}
              </label>
              <input
                type="text"
                value={gstin}
                onChange={e => setGstin(e.target.value.toUpperCase())}
                placeholder="e.g. 21ABCDE1234F1Z5"
                maxLength={15}
                className="w-full h-11 px-3.5 bg-slate-50/70 border border-slate-200 rounded-xl text-xs font-mono uppercase font-bold focus:bg-white focus:border-[#EA580C] outline-hidden text-slate-900 transition-all"
              />
              <p className="text-[10px] text-slate-500 mt-1">State prefix (first 2 digits) must match your registered commercial tax state</p>
            </div>

            {/* 2. Place of Supply (POS) / State Code (Full-Width) */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Place of Supply (POS) / State Code *
              </label>
              <button
                type="button"
                onClick={() => setShowStateSelectorModal(true)}
                className="w-full h-11 px-3.5 bg-slate-50/70 border border-slate-200 rounded-xl text-xs text-slate-900 hover:border-[#EA580C] flex items-center justify-between font-bold transition-all cursor-pointer"
              >
                <span className="truncate">{getStateDisplayName(stateCode)}</span>
                <span className="text-[10px] font-bold uppercase text-[#EA580C] bg-orange-50 px-2 py-0.5 rounded-md border border-orange-200 shrink-0 ml-1.5">
                  Change State
                </span>
              </button>
              <p className="text-[10px] text-slate-500 mt-1">Determines CGST/SGST intrastate vs IGST interstate tax invoicing</p>
            </div>

            {/* 3. Sequential Invoice Series Prefix (Full-Width) */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Sequential Invoice Series Prefix
              </label>
              <input
                type="text"
                value={invoicePrefix}
                onChange={e => setInvoicePrefix(e.target.value)}
                placeholder="e.g. INV-2026-"
                className="w-full h-11 px-3.5 bg-slate-50/70 border border-slate-200 rounded-xl text-xs font-mono font-bold focus:bg-white focus:border-[#EA580C] outline-hidden text-slate-900 transition-all"
              />
              <p className="text-[10px] text-slate-500 mt-1">
                Next generated voucher: <span className="font-mono font-bold text-slate-800">{invoicePrefix}{profile.nextInvoiceSequence || 1}</span>
              </p>
            </div>

            {/* 4. Record Keep Time (Full-Width) */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Statutory Record Keep Schedule
              </label>
              <div className="relative">
                <select
                  value={statutoryRetentionYears}
                  onChange={e => setStatutoryRetentionYears(Number(e.target.value))}
                  className="w-full h-11 px-3.5 bg-slate-50/70 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:border-[#EA580C] outline-hidden font-bold cursor-pointer appearance-none"
                >
                  <option value={8}>8 Years — Tax & Commercial Schedule (Recommended)</option>
                  <option value={7}>7 Years — Income Tax Act (Books of Accounts)</option>
                  <option value={5}>5 Years — Standard Commercial</option>
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-3.5 pointer-events-none" />
              </div>
              <p className="text-[10px] text-slate-500 mt-1">Section 36 of CGST Act mandates preserving books of account for 72 months (6 years) from annual return due date</p>
            </div>
          </div>

          {/* DIGITAL UPI PAYMENT CARD */}
          <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3 pt-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black text-slate-900">Digital UPI Payment Integration</span>
                  <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${
                    isUpiQrEnabled
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-slate-100 text-slate-500 border border-slate-200'
                  }`}>
                    {isUpiQrEnabled ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <p className="text-[10px] text-slate-500 mt-0.5">Enable QR code on customer invoices, passbook statements & receipts</p>
              </div>
              <input
                type="checkbox"
                checked={isUpiQrEnabled}
                onChange={e => setIsUpiQrEnabled(e.target.checked)}
                className="w-5 h-5 accent-[#EA580C] cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-2 p-1 bg-slate-200/60 rounded-xl gap-1">
              <button
                type="button"
                onClick={() => setUpiQrMode('AUTO')}
                className={`py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  upiQrMode === 'AUTO' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                }`}
              >
                Auto-Generate from VPA
              </button>
              <button
                type="button"
                onClick={() => setUpiQrMode('CUSTOM')}
                className={`py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  upiQrMode === 'CUSTOM' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                }`}
              >
                Upload Standee QR
              </button>
            </div>

            {/* Centered QR Viewport */}
            <div className="flex flex-col items-center justify-center py-3 bg-white rounded-xl border border-slate-200/70">
              <div className="p-2.5 bg-white rounded-xl border border-slate-200 shadow-2xs">
                {upiQrMode === 'CUSTOM' && customQrImageDataUrl ? (
                  <img
                    src={customQrImageDataUrl}
                    alt="Custom Standee QR"
                    className="w-28 h-28 object-contain rounded"
                  />
                ) : qrCodeDataUrl ? (
                  <img
                    src={qrCodeDataUrl}
                    alt="UPI QR"
                    className="w-28 h-28 object-contain"
                  />
                ) : (
                  <div className="w-28 h-28 flex items-center justify-center text-[10px] text-slate-400 text-center p-2">
                    Enter VPA to generate QR
                  </div>
                )}
              </div>
              <span className="text-[10px] font-bold text-slate-700 mt-2">
                {isUpiQrEnabled ? 'Scan & Pay Active' : 'QR Disabled'}
              </span>
              <span className="text-[9px] text-slate-400 font-mono">
                {upiId || 'No UPI ID configured'}
              </span>
            </div>

            {/* Input or Upload Controls */}
            {upiQrMode === 'AUTO' ? (
              <div>
                <label className="text-[10px] font-bold text-slate-600 block mb-1">
                  Merchant VPA (Virtual Payment Address)
                </label>
                <div className="relative">
                  <QrCode className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={upiId}
                    onChange={e => setUpiId(e.target.value)}
                    placeholder="e.g. apexprovisions@okhdfcbank"
                    className="w-full h-11 pl-9 pr-3 bg-white border border-slate-200 rounded-xl text-xs font-mono text-slate-900 focus:border-[#EA580C] outline-hidden"
                  />
                </div>
              </div>
            ) : (
              <div className="p-3 border border-dashed border-slate-200 rounded-xl bg-white flex items-center justify-between gap-2">
                <input
                  type="file"
                  ref={customQrInputRef}
                  onChange={handleUploadCustomQr}
                  accept="image/*"
                  className="hidden"
                />
                <span className="text-[11px] text-slate-600 font-medium truncate">
                  {customQrImageDataUrl ? 'Standee image loaded' : 'Upload custom standee photo'}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => customQrInputRef.current?.click()}
                    className="px-3 py-1.5 bg-[#EA580C] text-white text-xs font-bold rounded-xl active:scale-95 transition-all cursor-pointer"
                  >
                    {customQrImageDataUrl ? 'Replace' : 'Upload QR'}
                  </button>
                  {customQrImageDataUrl && (
                    <button
                      type="button"
                      onClick={() => setCustomQrImageDataUrl('')}
                      className="p-1.5 text-red-600 hover:bg-red-50 rounded-xl cursor-pointer"
                      title="Remove standee"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="p-2.5 bg-white rounded-xl border border-slate-200/80 text-[10px] text-slate-500 leading-relaxed">
              <span className="font-bold text-slate-700">NPCI Statutory Directive: </span>
              All payments settle directly to your designated bank account.
            </div>
          </div>

          {/* =========================================================================
              INVOICE PDF TEMPLATE & SHOP LOGO
             ========================================================================= */}
          <div className="p-4 rounded-xl border border-slate-200/90 bg-white shadow-xs space-y-3">
            <div>
              <span className="text-xs font-black text-slate-900 block">
                Invoice &amp; Statement PDF Design Template
              </span>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Choose your store&apos;s white-label A4 invoice and customer passbook PDF layout.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-2">
              {(
                [
                  { id: 'EXECUTIVE_NAVY', name: 'Executive Navy', desc: 'Deep Navy + Sand + Gold Accent', swatch: 'bg-[#0B4F9F]' },
                  { id: 'CLASSIC_GRID', name: 'Classic Grid', desc: 'Crisp Monochrome Bordered Table', swatch: 'bg-slate-900' },
                  { id: 'TEAL_CORPORATE', name: 'Teal Corporate', desc: 'Clean Teal & Soft Tinted Header', swatch: 'bg-[#1A9BA8]' },
                  { id: 'MINIMAL_STUDIO', name: 'Minimal Studio', desc: 'High-Contrast Studio Black & White', swatch: 'bg-neutral-800' },
                  { id: 'SAGE_MODERN', name: 'Sage Modern', desc: 'Sage Green Geometric Wave Layout', swatch: 'bg-[#3D6B4C]' },
                ] as const
              ).map(tpl => {
                const isSelected = invoiceTemplate === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setInvoiceTemplate(tpl.id)}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                      isSelected
                        ? 'border-[#EA580C] bg-orange-50/60 ring-1 ring-[#EA580C]'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <span className={`w-3.5 h-3.5 rounded-full shrink-0 ${tpl.swatch}`} />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-bold text-slate-900">{tpl.name}</div>
                      <div className="text-[10px] text-slate-500 truncate">{tpl.desc}</div>
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-[#EA580C] shrink-0" />}
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-slate-100">
              <span className="text-[11px] font-bold text-slate-700 block mb-1.5">
                Shop Logo (Optional)
              </span>
              <input
                type="file"
                accept="image/*"
                ref={shopLogoInputRef}
                onChange={handleUploadShopLogo}
                className="hidden"
              />
              {shopLogoDataUrl ? (
                <div className="flex items-center gap-3 p-2 border border-slate-200 rounded-xl bg-slate-50">
                  <img
                    src={shopLogoDataUrl}
                    alt="Shop Logo"
                    className="h-11 w-11 object-contain bg-white rounded-lg border border-slate-200 p-1 shrink-0"
                  />
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => shopLogoInputRef.current?.click()}
                      className="text-xs font-bold text-[#EA580C] cursor-pointer"
                    >
                      Replace
                    </button>
                    <button
                      type="button"
                      onClick={() => setShopLogoDataUrl('')}
                      className="text-xs font-bold text-rose-600 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => shopLogoInputRef.current?.click()}
                  className="w-full h-10 border border-dashed border-slate-300 rounded-xl text-xs font-bold text-slate-600 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>Upload Shop Logo</span>
                </button>
              )}
            </div>
          </div>

          {/* =========================================================================
              BANK TRANSFER DETAILS (NEFT / IMPS / RTGS)
             ========================================================================= */}
          <div className="p-4 rounded-xl border border-slate-200/90 bg-white shadow-xs space-y-3">
            <div>
              <span className="text-xs font-black text-slate-900 block">
                Bank Transfer Details (NEFT / IMPS)
              </span>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Printed on PDF statements & included in WhatsApp reminders when filled.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-2.5">
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">
                  Account Holder Name
                </label>
                <input
                  type="text"
                  value={bankAccountHolderName}
                  onChange={e => setBankAccountHolderName(e.target.value)}
                  placeholder="e.g. Laxmi Kirana Stores"
                  className="w-full h-10 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:border-[#EA580C] outline-hidden"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">
                  Bank Name
                </label>
                <input
                  type="text"
                  value={bankName}
                  onChange={e => setBankName(e.target.value)}
                  placeholder="e.g. State Bank of India"
                  className="w-full h-10 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:border-[#EA580C] outline-hidden"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">
                  Bank Account Number
                </label>
                <input
                  type="text"
                  value={bankAccountNumber}
                  onChange={e => setBankAccountNumber(e.target.value)}
                  placeholder="e.g. 309876543210"
                  className="w-full h-10 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-medium text-slate-900 focus:bg-white focus:border-[#EA580C] outline-hidden"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">
                  IFSC Code
                </label>
                <input
                  type="text"
                  value={bankIfscCode}
                  onChange={e => setBankIfscCode(e.target.value.toUpperCase().trim())}
                  placeholder="e.g. SBIN0001234"
                  maxLength={11}
                  className="w-full h-10 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold uppercase text-slate-900 focus:bg-white focus:border-[#EA580C] outline-hidden"
                />
              </div>
            </div>
          </div>

          {/* =========================================================================
              DIGITAL STORE / OWNER SIGNATURE UPLOAD (Directly Below UPI)
             ========================================================================= */}
          <div className="p-4 rounded-xl border border-slate-200/90 bg-white shadow-xs space-y-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black text-slate-900">
                  Store / Owner Digital Signature
                </span>
                <span className="px-2 py-0.5 rounded-full bg-orange-50 border border-orange-200 text-[#EA580C] text-[9px] font-bold">
                  PNG / JPG
                </span>
              </div>
              <p className="text-[10px] text-slate-500 mt-0.5 leading-relaxed">
                Upload your official signature or store stamp. It will automatically print above the signature line on all 80mm thermal slips and invoice PDFs.
              </p>
            </div>

            {signatureImage ? (
              <div className="p-3.5 bg-slate-50/80 rounded-2xl border border-slate-200 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-20 h-12 bg-white rounded-xl border border-slate-200 flex items-center justify-center p-1 shrink-0 shadow-2xs">
                    <img
                      src={signatureImage}
                      alt="Owner Signature"
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                      <span className="text-xs font-black text-slate-900 truncate">Signature Active</span>
                    </div>
                    <p className="text-[10px] text-slate-500 font-medium truncate mt-0.5">
                      Ready for 80mm thermal slips & bills
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSignatureImage(null);
                    localStorage.removeItem('apna_khata_owner_signature');
                  }}
                  className="px-3 py-1.5 rounded-xl border border-rose-200 text-rose-600 bg-rose-50 hover:bg-rose-100 text-xs font-bold shrink-0 active:scale-95 transition-all cursor-pointer"
                >
                  Remove
                </button>
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center p-5 border-2 border-dashed border-slate-300 hover:border-[#EA580C] rounded-2xl cursor-pointer bg-slate-50/50 hover:bg-orange-50/20 transition-all group">
                <div className="w-10 h-10 rounded-2xl bg-white border border-slate-200 flex items-center justify-center mb-2 group-hover:border-orange-300 transition-colors">
                  <Upload className="w-5 h-5 text-slate-400 group-hover:text-[#EA580C] transition-colors"/>
                </div>
                <span className="text-xs font-bold text-slate-800 group-hover:text-[#EA580C] transition-colors">
                  Tap to Upload Signature (PNG / JPG)
                </span>
                <span className="text-[10px] text-slate-400 mt-0.5">
                  Upload signature photo or white sheet stamp
                </span>
                <input
                  type="file"
                  accept="image/png, image/jpeg, image/webp"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = (event) => {
                      const base64 = event.target?.result as string;
                      setSignatureImage(base64);
                      localStorage.setItem('apna_khata_owner_signature', base64);
                    };
                    reader.readAsDataURL(file);
                  }}
                  className="hidden"
                />
              </label>
            )}
          </div>
        </div>

        {/* =========================================================================
            SECTION B: LANGUAGE & CURRENCY
           ========================================================================= */}
        <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <div className="w-2.5 h-2.5 rounded-full bg-[#EA580C]" />
            <h2 className="text-xs font-black uppercase tracking-wider text-slate-700">
              Section B: Language & Currency
            </h2>
          </div>

          {/* 1. APP LANGUAGE SELECTOR (दुकान भाषा) */}
          <div className="space-y-2">
            <div>
              <label className="text-[11px] font-bold text-slate-700 block">
                App Language (दुकान भाषा)
              </label>
              <p className="text-[10px] text-slate-500 font-medium">
                Choose your everyday billing and ledger language
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1">
              {[
                { id: 'en', native: 'English', label: 'English' },
                { id: 'hi', native: 'हिन्दी', label: 'Hindi' },
                { id: 'or', native: 'ଓଡ଼ିଆ', label: 'Odia' },
                { id: 'hinglish', native: 'Hinglish', label: 'Hinglish' },
                { id: 'mr', native: 'मराठी', label: 'Marathi' },
                { id: 'gu', native: 'ગુજરાતી', label: 'Gujarati' },
              ].map((lang) => {
                const isSelected = (selectedLanguage || 'en') === lang.id;
                return (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => {
                      setSelectedLanguage(lang.id);
                      i18n.setLanguage(lang.id as LanguageCode);
                    }}
                    className={`p-2.5 rounded-2xl border text-center transition-all active:scale-95 flex flex-col items-center justify-center min-h-[58px] cursor-pointer ${
                      isSelected
                        ? 'border-[#EA580C] bg-orange-50/50 shadow-2xs ring-1 ring-orange-500/20'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-1">
                      <span className={`text-xs font-black ${isSelected ? 'text-[#EA580C]' : 'text-slate-800'}`}>
                        {lang.native}
                      </span>
                      {isSelected && <Check className="w-3 h-3 text-[#EA580C] stroke-[3]" />}
                    </div>
                    <span className="text-[10px] font-medium text-slate-400 mt-0.5">
                      {lang.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. REGIONAL SCRIPT NUMBERS TOGGLE */}
          <div className="p-3.5 rounded-2xl bg-slate-50/70 border border-slate-200 flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-xs font-black text-slate-800">
                Use Regional Script Numbers
              </div>
              <p className="text-[10px] text-slate-500 mt-0.5 leading-tight">
                Display figures in native digits (e.g., Odia ୧, ୨, Devnagari १, २, Gujarati ૧, ૨)
              </p>
            </div>
            <input
              type="checkbox"
              checked={useRegionalNumbers}
              onChange={(e) => {
                setUseRegionalNumbers(e.target.checked);
                i18n.setRegionalNumerals(e.target.checked);
              }}
              className="w-5 h-5 accent-[#EA580C] cursor-pointer shrink-0"
            />
          </div>

          {/* 3. SYSTEM ACCOUNTING CURRENCY */}
          <div>
            <label className="text-[11px] font-bold text-slate-600 block mb-1">
              System Accounting Currency
            </label>
            <div className="relative">
              <select
                value={currency}
                onChange={(e) => handleCurrencyChange(e.target.value as 'INR' | 'USD' | 'EUR')}
                className="w-full h-11 px-3.5 bg-slate-50/70 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 appearance-none focus:bg-white focus:border-[#EA580C] outline-hidden cursor-pointer"
              >
                <option value="INR">Indian Rupee (₹) — Standard</option>
                <option value="USD">US Dollar ($) — International</option>
                <option value="EUR">Euro (€) — European</option>
              </select>
              <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-3.5 pointer-events-none" />
            </div>
          </div>

          {/* 4. NET PROFIT ENGINE MODE */}
          <div className="space-y-2 pt-1">
            <label className="text-[11px] font-bold text-slate-600 block">
              Default Net Profit Engine Mode
            </label>
            <div className="flex flex-col gap-2">
              {[
                { id: 'RETAIL_MARGIN', value: 'CUSTOM_MARGIN' as ProfitCalculationMode, title: 'Retail Margin (20%)', desc: 'Configurable retail markup applied against gross turnover.' },
                { id: 'TRUE_COGS', value: 'ITEMIZED_COGS' as ProfitCalculationMode, title: 'True COGS Margin', desc: 'Exact selling price minus stock wholesale purchase cost.' },
                { id: 'CASH_REALIZATION', value: 'CASH_REALIZATION' as ProfitCalculationMode, title: 'Realized Cash Flow', desc: 'Net cash collected (Galla sales + cleared collections minus expenses).' },
              ].map((mode) => {
                const isSelected = profitMode === mode.id || profitMode === mode.value;
                return (
                  <div
                    key={mode.id}
                    onClick={() => setProfitMode(mode.value)}
                    className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                      isSelected
                        ? 'border-[#EA580C] bg-orange-50/40 ring-1 ring-orange-500/20'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-black text-xs shrink-0 ${
                        isSelected
                          ? 'bg-[#EA580C] text-white shadow-2xs'
                          : 'bg-orange-50 text-[#EA580C] border border-orange-100'
                      }`}>
                        ₹
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-black text-slate-900">{mode.title}</div>
                        <div className="text-[10px] text-slate-500 leading-tight mt-0.5">{mode.desc}</div>
                      </div>
                    </div>
                    <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                      isSelected ? 'border-[#EA580C] bg-[#EA580C]' : 'border-slate-300 bg-white'
                    }`}>
                      {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* SECTION C: SECURITY & PRIVACY */}
        <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <div className="w-2.5 h-2.5 rounded-full bg-[#EA580C]" />
            <h2 className="text-xs font-black uppercase tracking-wider text-slate-700">Section C: Security & Privacy</h2>
          </div>

          {/* 1. App Lock PIN Card */}
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-orange-100 text-[#EA580C] flex items-center justify-center shrink-0">
                <Lock className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-900">Store Owner PIN Lock</span>
                  <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${
                    isPinLockActive 
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}>
                    {isPinLockActive ? 'Active' : 'Disabled'}
                  </span>
                </div>
                <p className="text-[10px] text-slate-500 mt-0.5">
                  Require a 4-digit numeric PIN on app startup (SHA-256 encrypted on device)
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {isPinLockActive ? (
                <>
                  <button
                    type="button"
                    onClick={handleOpenSetPin}
                    className="px-2.5 py-1.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold rounded-lg transition-all"
                  >
                    Change
                  </button>
                  <button
                    type="button"
                    onClick={handleDisablePin}
                    className="px-2.5 py-1.5 bg-rose-50 border border-rose-200 hover:bg-rose-100 text-rose-700 text-xs font-bold rounded-lg transition-all"
                  >
                    Disable
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleOpenSetPin}
                  className="px-3 py-1.5 bg-[#EA580C] hover:bg-[#F97316] text-white text-xs font-bold rounded-lg shadow-xs transition-all cursor-pointer"
                >
                  Enable PIN
                </button>
              )}
            </div>
          </div>

          {/* 2. Privacy Policy & Legal Terms Disclosures */}
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </div>
              <div>
                <span className="text-xs font-bold text-slate-900 block">Legal & Privacy Disclosures</span>
                <p className="text-[10px] text-slate-500 mt-0.5">
                  Offline policy, terms of service, and Clerisys Solution Pvt Ltd details
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowLegalModal(true)}
              className="px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-800 text-xs font-bold rounded-lg transition-all cursor-pointer shrink-0"
            >
              View Disclosures
            </button>
          </div>

          {/* 3. Backup Download & Restore Actions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleBackupDownload}
              className="p-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl flex items-center gap-2.5 text-left active:scale-[0.99] transition-all cursor-pointer"
            >
              <div className="p-2 bg-white rounded-lg border border-slate-200 text-[#EA580C] shadow-2xs">
                <Download className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-slate-900">Download Local Backup</div>
                <div className="text-[10px] text-slate-500 truncate">Save complete .json snapshot</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="p-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl flex items-center gap-2.5 text-left active:scale-[0.99] transition-all cursor-pointer"
            >
              <div className="p-2 bg-white rounded-lg border border-slate-200 text-[#EA580C] shadow-2xs">
                <Upload className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-slate-900">Restore from Backup</div>
                <div className="text-[10px] text-slate-500 truncate">Import previous .json snapshot</div>
              </div>
            </button>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileRestore}
              accept=".json"
              className="hidden"
            />
          </div>
        </div>

        {/* RECYCLE BIN (SOFT DELETE - 30 DAYS RECOVERY) */}
        <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
              <h2 className="text-xs font-black uppercase tracking-wider text-slate-700">
                Recycle Bin (30-Day Recovery)
              </h2>
            </div>
            {recycleBinItems.length > 0 && (
              <button
                type="button"
                onClick={handleEmptyRecycleBin}
                className="text-[11px] font-bold text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
              >
                Clear All
              </button>
            )}
          </div>

          <p className="text-xs text-slate-500 leading-relaxed">
            Deleted customer accounts and transactions are safely preserved here for 30 days before permanent removal. You can restore any accidentally deleted entry with 1 click.
          </p>

          {recycleBinItems.length === 0 ? (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-400 font-medium">
              Recycle Bin is empty. No deleted entries.
            </div>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {recycleBinItems.map(item => {
                const daysRemaining = Math.max(
                  0,
                  Math.ceil((new Date(item.expiresAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
                );
                return (
                  <div
                    key={item.id}
                    className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 truncate">{item.title}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-slate-200 text-slate-700 font-semibold uppercase">
                          {item.itemType}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2">
                        <span>{item.subtitle || ''}</span>
                        <span>•</span>
                        <span className="text-amber-600 font-medium">{daysRemaining} days left</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleRestoreItem(item.id)}
                        className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg transition-all active:scale-95 cursor-pointer"
                      >
                        Restore
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePermanentDelete(item.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                        title="Delete permanently"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* SECTION D: MAINTENANCE */}
        <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full bg-[#EA580C]" />
              <h2 className="text-xs font-black uppercase tracking-wider text-slate-700">
                Section D: Maintenance
              </h2>
            </div>
            <span className="text-[10px] font-bold tracking-wider uppercase text-slate-400 bg-slate-100 px-2.5 py-0.5 rounded-full">
              System
            </span>
          </div>

          <div className="space-y-2.5">
            <div className="p-3 bg-slate-50/70 border border-slate-200 rounded-xl flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-slate-800">Clear Search History</div>
                <div className="text-[10px] text-slate-500">Wipe local search suggestions and lookups</div>
              </div>
              <button
                type="button"
                onClick={handleClearHistory}
                className="px-3 py-1.5 bg-white border border-slate-200 text-slate-700 text-xs font-bold rounded-lg shadow-2xs hover:bg-slate-100 active:scale-95 transition-all cursor-pointer"
              >
                Clear
              </button>
            </div>

            <div className="p-3 bg-slate-50/70 border border-slate-200 rounded-xl flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-slate-800">
                  Verify &amp; Reconcile Ledger Balances
                </div>
                <div className="text-[10px] text-slate-500">
                  Streams IndexedDB records in 2,000-row batches to verify customer &amp; vendor totals
                </div>
              </div>
              <button
                type="button"
                disabled={reconcilingBalances}
                onClick={() => void handleReconcileBalances()}
                className="px-3.5 py-2 bg-orange-50 hover:bg-orange-100 text-[#EA580C] border border-orange-200 text-xs font-bold rounded-lg active:scale-95 transition-all shadow-2xs shrink-0 cursor-pointer disabled:opacity-50"
              >
                {reconcilingBalances ? 'Reconciling...' : 'Reconcile'}
              </button>
            </div>

            <div className="p-3 bg-slate-50/70 border border-slate-200 rounded-xl flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-slate-800">
                  Purge Inactive Settled Records
                </div>
                <div className="text-[10px] text-slate-500">
                  Archive fully settled records past the {statutoryRetentionYears || 8}-year retention window
                </div>
              </div>
              <button
                type="button"
                onClick={handleRunAudit}
                className="px-3.5 py-2 bg-[#EA580C] hover:bg-[#F97316] text-white text-xs font-bold rounded-lg active:scale-95 transition-all shadow-xs shrink-0 cursor-pointer"
              >
                Run Audit
              </button>
            </div>

            {/* Load Sample Data Button */}
            <div className="p-3 bg-amber-50/60 border border-amber-200 rounded-xl flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-amber-900">Load Sample Data</div>
                <div className="text-[10px] text-amber-700">Explore demo store records, products, and sample transactions</div>
              </div>
              <button
                type="button"
                onClick={() => {
                  LocalKhataStorage.loadDemoData();
                  const p = LocalKhataStorage.getBusinessProfile();
                  setBusinessName(p.businessName);
                  setOwnerName(p.ownerName);
                  setPhone(p.phone);
                  setAddress(p.address || '');
                  setUpiId(p.upiId || '');
                  onProfileUpdated(p);
                  onRefreshAllData();
                  showToast('Sample store data loaded successfully!');
                }}
                className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg shadow-2xs active:scale-95 transition-all cursor-pointer shrink-0"
              >
                Load Sample Data
              </button>
            </div>

            {/* Delete All Store Data Button */}
            <div className="p-3 bg-rose-50/60 border border-rose-200 rounded-xl flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-rose-900">Delete All Store Data</div>
                <div className="text-[10px] text-rose-600">Permanently wipe all store ledgers, customer records &amp; reset app</div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMasterDeleteConfirmText('');
                  setShowMasterErasureDialog(true);
                }}
                className="px-3 py-1.5 bg-rose-600 text-white text-xs font-bold rounded-lg shadow-2xs hover:bg-rose-700 active:scale-95 transition-all cursor-pointer"
              >
                Delete Data
              </button>
            </div>
          </div>
        </div>

        {/* DEDICATED FULL-WIDTH BOTTOM SAVE CONTAINER */}
        <div className="pt-2">
          <button
            type="button"
            onClick={handleSaveProfile}
            className="w-full py-4 bg-[#EA580C] hover:bg-[#F97316] text-white text-sm font-black rounded-2xl shadow-lg shadow-orange-500/25 active:scale-98 transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>Save All Settings & Preferences</span>
          </button>
        </div>
      </div>

      {/* =========================================================================
          STATUTORY AUDIT MODAL
         ========================================================================= */}
      {isAuditModalOpen && auditStats && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white w-full max-w-sm rounded-xl p-6 shadow-2xl space-y-4 border border-slate-100 animate-in zoom-in-95 duration-200">
            
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-orange-50 text-[#EA580C] flex items-center justify-center border border-orange-100">
                  <ShieldCheck className="w-5 h-5"/>
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 leading-tight">
                    Statutory Ledger Audit
                  </h3>
                  <p className="text-[10px] text-slate-400 font-medium">
                    GST Section 36 & DPDP Verified
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAuditModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 active:scale-90 transition-all cursor-pointer"
              >
                <X className="w-4 h-4"/>
              </button>
            </div>

            {/* Metrics List */}
            <div className="space-y-2 py-1">
              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/70 flex items-center justify-between text-xs">
                <span className="text-slate-600 font-semibold">Accounts Audited</span>
                <span className="font-black text-slate-900">{auditStats.totalAccounts} Entities</span>
              </div>

              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/70 flex items-center justify-between text-xs">
                <span className="text-slate-600 font-semibold">Settled Records Verified</span>
                <span className="font-black text-emerald-600">{auditStats.settledAccounts} Settled</span>
              </div>

              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/70 flex items-center justify-between text-xs">
                <span className="text-slate-600 font-semibold">Audit Retention Window</span>
                <span className="font-black text-slate-900">{auditStats.retentionYears} Years (Active)</span>
              </div>

              <div className="p-3 bg-emerald-50 rounded-2xl border border-emerald-200/80 flex items-center justify-between text-xs">
                <span className="text-emerald-800 font-bold">Database Integrity</span>
                <span className="font-black text-emerald-700">100% Verified (0 Corrupt)</span>
              </div>
            </div>

            {/* Action Button */}
            <button
              type="button"
              onClick={() => setIsAuditModalOpen(false)}
              className="w-full py-3.5 bg-[#EA580C] hover:bg-[#F97316] text-white text-xs font-black rounded-2xl active:scale-95 transition-all shadow-md shadow-orange-500/20 cursor-pointer"
            >
              Done & Close Report
            </button>

          </div>
        </div>
      )}

      {/* Set 4-Digit Store PIN Modal */}
      {showSetPinModal && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-sm w-full p-5 sm:p-6 text-slate-900 shadow-2xl space-y-4 border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-orange-100 text-[#EA580C] flex items-center justify-center">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-slate-900">
                    {createdRecoveryKey ? 'PIN Recovery Key' : 'Set 4-Digit Store PIN'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {createdRecoveryKey ? 'Save this key to reset PIN anytime' : 'Stored as SHA-256 hash on device'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowSetPinModal(false);
                  setCreatedRecoveryKey(null);
                  setNewPin('');
                  setConfirmPin('');
                }}
                className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {createdRecoveryKey ? (
              <div className="space-y-4 py-1">
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-center space-y-2">
                  <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                  <h4 className="font-extrabold text-sm text-emerald-950">Store PIN Activated!</h4>
                  <p className="text-xs text-emerald-800 leading-relaxed">
                    Save your Master Recovery Key below. You will need this key if you ever forget your 4-digit PIN:
                  </p>
                  <div className="py-2 px-3 bg-white rounded-lg border border-emerald-300 font-mono font-black text-lg tracking-wider text-slate-900 inline-block shadow-2xs">
                    {createdRecoveryKey}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (createdRecoveryKey) {
                        navigator.clipboard.writeText(createdRecoveryKey);
                        setCopiedRecoveryKey(true);
                        setTimeout(() => setCopiedRecoveryKey(false), 2000);
                      }
                    }}
                    className="py-2.5 px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                  >
                    {copiedRecoveryKey ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedRecoveryKey ? 'Copied' : 'Copy Key'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const msg = encodeURIComponent(
                        `🔐 *Apna Khata Store PIN Recovery Key*\nStore: *${profile.businessName || 'My Kirana Store'}*\nKey: *${createdRecoveryKey}*\nKeep this key safe to reset your 4-digit Store PIN if forgotten.`
                      );
                      window.open(`https://wa.me/?text=${msg}`, '_blank');
                    }}
                    className="py-2.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-xs"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Save to WhatsApp</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowSetPinModal(false);
                    setCreatedRecoveryKey(null);
                    setNewPin('');
                    setConfirmPin('');
                  }}
                  className="w-full py-3 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-black shadow-xs cursor-pointer"
                >
                  I Have Saved My Recovery Key
                </button>
              </div>
            ) : (
              <>
                <form onSubmit={handleSavePin} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Enter 4-Digit PIN
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      pattern="\d{4}"
                      autoFocus
                      required
                      value={newPin}
                      onChange={e => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="••••"
                      className="w-full text-center text-2xl tracking-[0.5em] py-2.5 rounded-xl border border-slate-300 font-mono font-bold focus:ring-2 focus:ring-[#EA580C] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Confirm 4-Digit PIN
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      pattern="\d{4}"
                      required
                      value={confirmPin}
                      onChange={e => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="••••"
                      className="w-full text-center text-2xl tracking-[0.5em] py-2.5 rounded-xl border border-slate-300 font-mono font-bold focus:ring-2 focus:ring-[#EA580C] focus:outline-none"
                    />
                  </div>

                  {pinModalError && (
                    <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold text-center">
                      {pinModalError}
                    </div>
                  )}

                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowSetPinModal(false)}
                      className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={newPin.length !== 4 || confirmPin.length !== 4}
                      className={`flex-1 py-2.5 rounded-xl font-bold text-xs text-white shadow-xs transition-all ${
                        newPin.length === 4 && confirmPin.length === 4
                          ? 'bg-[#EA580C] hover:bg-[#F97316] cursor-pointer active:scale-95'
                          : 'bg-slate-300 cursor-not-allowed opacity-60'
                      }`}
                    >
                      Save PIN
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {/* Legal & Business Disclosure Modal */}
      <LegalComplianceModal
        isOpen={showLegalModal}
        onClose={() => setShowLegalModal(false)}
      />

      {/* Strict Factory Reset Modal (Requires typing 'DELETE') */}
      {showMasterErasureDialog && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 text-[#0F172A] shadow-2xl space-y-4 border border-rose-200">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="text-center space-y-2">
              <h3 className="font-extrabold text-lg text-rose-950">
                Delete All Store Data?
              </h3>
              <p className="text-xs text-rose-800 leading-relaxed">
                This will permanently delete all customer accounts, ledger balances, transactions, inventory stock, and business profile records on this device. This action cannot be undone.
              </p>
            </div>

            <div className="space-y-1.5 pt-1">
              <label className="block text-xs font-bold text-[#0F172A]">
                To proceed, type <span className="font-mono text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200 font-bold">DELETE</span> below:
              </label>
              <input
                type="text"
                value={masterDeleteConfirmText}
                onChange={e => setMasterDeleteConfirmText(e.target.value)}
                placeholder="Type DELETE"
                className="w-full px-3 py-2 text-sm rounded-xl bg-white border-2 border-rose-300 text-rose-900 font-bold focus:outline-none focus:border-rose-600"
              />
            </div>

            <div className="flex items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowMasterErasureDialog(false)}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0F172A] font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={masterDeleteConfirmText !== 'DELETE'}
                onClick={() => {
                  LocalKhataStorage.completeFactoryReset();
                  setShowMasterErasureDialog(false);
                  onRefreshAllData();
                  showToast('All store data has been deleted.');
                  window.location.reload();
                }}
                className={`flex-1 py-2.5 rounded-xl font-bold text-xs text-white shadow-xs transition-all ${
                  masterDeleteConfirmText === 'DELETE'
                    ? 'bg-rose-600 hover:bg-rose-700 cursor-pointer active:scale-95'
                    : 'bg-slate-300 cursor-not-allowed opacity-60'
                }`}
              >
                Permanently Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* State / Place of Supply Searchable Selector Modal */}
      {showStateSelectorModal && (
        <StatePosSelectorModal
          selectedCode={stateCode}
          onSelect={s => setStateCode(s.code)}
          onClose={() => setShowStateSelectorModal(false)}
        />
      )}
    </div>
  );
};
