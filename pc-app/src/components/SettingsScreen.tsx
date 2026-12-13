import React, { useState, useEffect, useRef } from 'react';
import {
  Save,
  QrCode,
  Check,
  Trash2,
  Upload,
  Download,
  AlertTriangle,
  X,
  Lock,
  Building2,
  Sliders,
  Database,
  Globe,
  RefreshCw,
  MapPin,
  CheckCircle2,
  Copy,
  MessageCircle,
  KeyRound,
  ShieldCheck,
} from 'lucide-react';
import { BusinessProfile, BusinessRegistrationType, InvoiceTemplateId, ProfitCalculationMode, RecycleBinItem } from '../types';
import { LocalKhataStorage } from '../services/storage';
import { AuthService } from '../services/authService';
import { generateQrCodeDataUrl, generateUpiUri } from '../services/pdfReport';
import { getStateDisplayName } from '../data/indianStates';
import { StatePosSelectorModal } from './StatePosSelectorModal';
import { ExportService } from '../services/exportService';
import { i18n, LanguageCode, SUPPORTED_LANGUAGES } from '../services/i18n';

interface SettingsScreenProps {
  profile: BusinessProfile;
  onProfileUpdated: (updated: BusinessProfile) => void;
  onRefreshAllData: () => void;
  onBack?: () => void;
}

type SettingsTab = 'profile' | 'billing' | 'preferences' | 'maintenance';

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  profile,
  onProfileUpdated,
  onRefreshAllData,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');

  // SECTION 1: Business Profile & Branding
  const [businessName, setBusinessName] = useState(profile.businessName || '');
  const [ownerName, setOwnerName] = useState(profile.ownerName || '');
  const [phone, setPhone] = useState(profile.phone || '');
  const [address, setAddress] = useState(profile.address || '');
  const [registrationType, setRegistrationType] = useState<BusinessRegistrationType>(
    profile.registrationType || 'REGULAR_GST'
  );
  const [gstin, setGstin] = useState(profile.gstin || '');
  const [stateCode, setStateCode] = useState(profile.stateCode || '27');
  const [showStateSelectorModal, setShowStateSelectorModal] = useState(false);

  // SECTION 2: Billing, UPI & Signature
  const [invoicePrefix, setInvoicePrefix] = useState(profile.invoicePrefix || 'INV-2026-');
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
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>('');
  const [signatureImage, setSignatureImage] = useState<string | null>(() => {
    return typeof window !== 'undefined' ? localStorage.getItem('apna_khata_owner_signature') : null;
  });

  // SECTION 3: Language & Preferences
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

  // SECTION 4: Backup & Maintenance
  const [statutoryRetentionYears, setStatutoryRetentionYears] = useState(
    profile.statutoryRetentionYears || 8
  );
  const [isPinLockActive, setIsPinLockActive] = useState<boolean>(() => AuthService.isPinLockActive());
  const [showSetPinModal, setShowSetPinModal] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinModalError, setPinModalError] = useState<string | null>(null);
  const [createdRecoveryKey, setCreatedRecoveryKey] = useState<string | null>(null);
  const [copiedRecoveryKey, setCopiedRecoveryKey] = useState(false);
  const [recycleBinItems, setRecycleBinItems] = useState<RecycleBinItem[]>(() => LocalKhataStorage.getRecycleBin());
  const [showMasterErasureDialog, setShowMasterErasureDialog] = useState(false);
  const [masterDeleteConfirmText, setMasterDeleteConfirmText] = useState('');
  const [isAuditModalOpen, setIsAuditModalOpen] = useState(false);
  const [showUninstallModal, setShowUninstallModal] = useState(false);
  const [uninstallError, setUninstallError] = useState<string | null>(null);
  const [auditStats, setAuditStats] = useState<{
    totalAccounts: number;
    settledAccounts: number;
    totalTransactions: number;
    retentionYears: number;
  } | null>(null);

  // Toast alert
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const customQrInputRef = useRef<HTMLInputElement>(null);
  const signatureInputRef = useRef<HTMLInputElement>(null);
  const shopLogoInputRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  useEffect(() => {
    if (upiId.trim()) {
      const uri = generateUpiUri(upiId.trim(), businessName.trim() || 'Store', undefined, 'INR');
      generateQrCodeDataUrl(uri).then(url => setQrCodeDataUrl(url));
    } else {
      setQrCodeDataUrl('');
    }
  }, [upiId, businessName]);

  const handleCurrencyChange = (val: 'INR' | 'USD' | 'EUR') => {
    setCurrency(val);
    const sym = val === 'INR' ? '₹' : val === 'USD' ? '$' : '€';
    setCurrencySymbol(sym);
    setNumberFormat(val === 'INR' ? 'INDIAN' : 'INTERNATIONAL');
  };

  const handleSignatureUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = event => {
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

  const handleUploadCustomQr = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = event => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 600;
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
          const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
          setCustomQrImageDataUrl(dataUrl);
          setUpiQrMode('CUSTOM');
          showToast('Custom Standee QR uploaded successfully!');
        }
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveCustomQr = () => {
    setCustomQrImageDataUrl('');
    if (customQrInputRef.current) {
      customQrInputRef.current.value = '';
    }
    showToast('Custom Standee QR removed.');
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

  const handleRefreshApp = () => {
    if (typeof window !== 'undefined' && window.desktopAPI?.reloadApp) {
      window.desktopAPI.reloadApp();
    } else if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  const handleProceedUninstall = async () => {
    try {
      if (typeof window !== 'undefined' && window.desktopAPI?.uninstallApp) {
        const res = await window.desktopAPI.uninstallApp();
        if (!res.ok) {
          setUninstallError(res.message || 'Open Windows Settings > Apps > Installed Apps to uninstall.');
        }
      } else {
        setUninstallError(
          'Desktop uninstaller is only available when running the installed Windows app. You can uninstall via Windows Settings > Apps > Installed Apps.'
        );
      }
    } catch (err: any) {
      setUninstallError(err?.message || 'Failed to trigger uninstaller. Please use Windows Control Panel.');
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

  const handlePurgeRecords = () => {
    const res = LocalKhataStorage.purgeInactiveSettledRecords(statutoryRetentionYears);
    showToast(`Retention audit complete: ${res.purgedTransactions} settled records purged.`);
    setIsAuditModalOpen(false);
    onRefreshAllData();
  };

  const handleRestoreRecycleItem = (id: string) => {
    const ok = LocalKhataStorage.restoreFromRecycleBin(id);
    if (ok) {
      setRecycleBinItems(LocalKhataStorage.getRecycleBin());
      onRefreshAllData();
      showToast('Entry restored successfully to active ledger.');
    }
  };

  const handleEmptyRecycleBin = () => {
    LocalKhataStorage.emptyRecycleBin();
    setRecycleBinItems([]);
    showToast('Recycle bin cleared.');
  };

  const handleLoadSampleData = () => {
    LocalKhataStorage.loadDemoData();
    onRefreshAllData();
    showToast('Sample retail store data loaded successfully!');
  };

  const handleConfirmMasterErasure = () => {
    if (masterDeleteConfirmText !== 'DELETE') {
      showToast('Please type DELETE to confirm master erasure.');
      return;
    }
    LocalKhataStorage.clearAllData();
    setShowMasterErasureDialog(false);
    setMasterDeleteConfirmText('');
    onRefreshAllData();
    showToast('All ledger data and history has been permanently wiped.');
  };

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
    showToast('Settings saved successfully!');
  };

  const navItems = [
    {
      id: 'profile' as const,
      label: 'Business Profile',
      desc: 'Store name, owner, phone & GST',
      icon: Building2,
    },
    {
      id: 'billing' as const,
      label: 'Billing, UPI & Signature',
      desc: 'Invoices, UPI QR & signature',
      icon: QrCode,
    },
    {
      id: 'preferences' as const,
      label: 'Language & Preferences',
      desc: 'Language, numerals & margins',
      icon: Globe,
    },
    {
      id: 'maintenance' as const,
      label: 'Backup & Maintenance',
      desc: 'Backups, PIN lock & reset',
      icon: Database,
    },
  ];

  return (
    <div className="w-full space-y-6 pb-12 font-['Inter',sans-serif]">
      {/* Toast Alert */}
      {toastMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs animate-in fade-in duration-200">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Main 2-Column Desktop SaaS Layout */}
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* ======================================================== */}
        {/* LEFT SUB-CATEGORY MENU (w-64 shrink-0)                   */}
        {/* ======================================================== */}
        <aside className="w-full lg:w-64 shrink-0 bg-white border border-slate-200 rounded-2xl p-3 shadow-xs space-y-1">
          <div className="px-3 py-2 text-[11px] font-black uppercase tracking-wider text-slate-400">
            Store Settings
          </div>
          {navItems.map(item => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-start gap-3 p-3 rounded-xl text-left transition-all cursor-pointer ${
                  isActive
                    ? 'bg-orange-50 text-[#EA580C] font-semibold border border-orange-100 shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${isActive ? 'text-[#EA580C]' : 'text-slate-400'}`} />
                <div className="min-w-0">
                  <div className="text-xs font-bold leading-tight truncate">{item.label}</div>
                  <div className="text-[11px] text-slate-400 font-normal leading-tight mt-0.5 truncate">
                    {item.desc}
                  </div>
                </div>
              </button>
            );
          })}
        </aside>

        {/* ======================================================== */}
        {/* RIGHT SETTINGS FORM PANEL (Clean White Card)             */}
        {/* ======================================================== */}
        <main className="flex-1 w-full bg-white border border-slate-200 rounded-2xl p-6 shadow-xs min-h-[580px] flex flex-col justify-between">
          <div className="space-y-6">
            {/* TAB 1: BUSINESS PROFILE */}
            {activeTab === 'profile' && (
              <div className="space-y-6">
                <div className="pb-4 border-b border-slate-100">
                  <h3 className="text-base font-extrabold text-slate-900">Business Profile & Branding</h3>
                  <p className="text-xs text-slate-500">
                    Store information printed on invoices, ledger statements, and formal receipts.
                  </p>
                </div>

                <div className="space-y-5">
                  {/* Shop / Store Name */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                    <div className="max-w-md">
                      <label className="text-xs font-bold text-slate-900 block">Shop / Store Name *</label>
                      <span className="text-[11px] text-slate-500">Primary business name displayed across reports.</span>
                    </div>
                    <input
                      type="text"
                      value={businessName}
                      onChange={e => setBusinessName(e.target.value)}
                      placeholder="e.g. Laxmi Kirana & General Store"
                      className="w-full sm:w-80 h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:bg-white focus:border-[#EA580C] outline-hidden text-slate-900"
                    />
                  </div>

                  {/* Proprietor / Owner Name */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                    <div className="max-w-md">
                      <label className="text-xs font-bold text-slate-900 block">Proprietor / Owner Name *</label>
                      <span className="text-[11px] text-slate-500">Name of the store proprietor for greeting and signatures.</span>
                    </div>
                    <input
                      type="text"
                      value={ownerName}
                      onChange={e => setOwnerName(e.target.value)}
                      placeholder="e.g. Rajesh Sahoo"
                      className="w-full sm:w-80 h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:bg-white focus:border-[#EA580C] outline-hidden text-slate-900"
                    />
                  </div>

                  {/* Primary Phone Number */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                    <div className="max-w-md">
                      <label className="text-xs font-bold text-slate-900 block">Store Contact Number *</label>
                      <span className="text-[11px] text-slate-500">Printed on customer receipts for UPI and WhatsApp follow-ups.</span>
                    </div>
                    <input
                      type="text"
                      value={phone}
                      onChange={e => setPhone(e.target.value)}
                      placeholder="e.g. 98610 12345"
                      className="w-full sm:w-80 h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:bg-white focus:border-[#EA580C] outline-hidden text-slate-900"
                    />
                  </div>

                  {/* Business Physical Address */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                    <div className="max-w-md">
                      <label className="text-xs font-bold text-slate-900 block">Business Address</label>
                      <span className="text-[11px] text-slate-500">Physical storefront or warehouse address.</span>
                    </div>
                    <input
                      type="text"
                      value={address}
                      onChange={e => setAddress(e.target.value)}
                      placeholder="e.g. Plot 42, Saheed Nagar, Bhubaneswar"
                      className="w-full sm:w-80 h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:bg-white focus:border-[#EA580C] outline-hidden text-slate-900"
                    />
                  </div>

                  {/* GST Registration Type */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                    <div className="max-w-md">
                      <label className="text-xs font-bold text-slate-900 block">GST Registration Type</label>
                      <span className="text-[11px] text-slate-500">Tax registration scheme for invoices.</span>
                    </div>
                    <select
                      value={registrationType}
                      onChange={e => setRegistrationType(e.target.value as BusinessRegistrationType)}
                      className="w-full sm:w-80 h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:bg-white focus:border-[#EA580C] outline-hidden text-slate-900"
                    >
                      <option value="REGULAR_GST">Regular GST Registered</option>
                      <option value="COMPOSITION_SCHEME">GST Composition Scheme</option>
                      <option value="UNREGISTERED">Unregistered / Small Retailer</option>
                    </select>
                  </div>

                  {/* GSTIN */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                    <div className="max-w-md">
                      <label className="text-xs font-bold text-slate-900 block">GST Identification Number (GSTIN)</label>
                      <span className="text-[11px] text-slate-500">Mandatory 15-character alphanumeric GST code.</span>
                    </div>
                    <input
                      type="text"
                      value={gstin}
                      onChange={e => setGstin(e.target.value.toUpperCase())}
                      placeholder="e.g. 21AAAAA0000A1Z5"
                      className="w-full sm:w-80 h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-bold focus:bg-white focus:border-[#EA580C] outline-hidden text-slate-900"
                    />
                  </div>

                  {/* Place of Supply (POS) / State */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="max-w-md">
                      <label className="text-xs font-bold text-slate-900 block">State of Operation (POS)</label>
                      <span className="text-[11px] text-slate-500">State code used for GST tax rates.</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowStateSelectorModal(true)}
                      className="w-full sm:w-80 h-9 px-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-xs font-semibold text-slate-900 flex items-center justify-between transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2 truncate">
                        <MapPin className="w-3.5 h-3.5 text-[#EA580C]" />
                        <span>{getStateDisplayName(stateCode)}</span>
                      </span>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">
                        Code {stateCode}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: BILLING, UPI & SIGNATURE */}
            {activeTab === 'billing' && (
              <div className="space-y-6">
                <div className="pb-4 border-b border-slate-100">
                  <h3 className="text-base font-extrabold text-slate-900">Billing, UPI & Digital Signature</h3>
                  <p className="text-xs text-slate-500">
                    Configure invoice serial numbers, customer payment QR codes, and proprietor signature.
                  </p>
                </div>

                <div className="space-y-5">
                  {/* Invoice Prefix */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                    <div className="max-w-md">
                      <label className="text-xs font-bold text-slate-900 block">Invoice Number Prefix</label>
                      <span className="text-[11px] text-slate-500">Prefix prepended to consecutive bill numbers.</span>
                    </div>
                    <input
                      type="text"
                      value={invoicePrefix}
                      onChange={e => setInvoicePrefix(e.target.value)}
                      placeholder="e.g. INV-2026-"
                      className="w-full sm:w-80 h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-bold focus:bg-white focus:border-[#EA580C] outline-hidden text-slate-900"
                    />
                  </div>

                  {/* Store UPI ID */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                    <div className="max-w-md">
                      <label className="text-xs font-bold text-slate-900 block">Store UPI VPA Address</label>
                      <span className="text-[11px] text-slate-500">UPI ID for generating instant customer payment QRs.</span>
                    </div>
                    <input
                      type="text"
                      value={upiId}
                      onChange={e => setUpiId(e.target.value)}
                      placeholder="e.g. rajesh@okicici"
                      className="w-full sm:w-80 h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-bold focus:bg-white focus:border-[#EA580C] outline-hidden text-slate-900"
                    />
                  </div>

                  {/* Show UPI QR Code on Receipts */}
                  <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                    <div className="max-w-md">
                      <label className="text-xs font-bold text-slate-900 block">Show UPI QR Code on Receipts</label>
                      <span className="text-[11px] text-slate-500">Embed a scan-to-pay QR code on PDF bills.</span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isUpiQrEnabled}
                      onClick={() => setIsUpiQrEnabled(!isUpiQrEnabled)}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                        isUpiQrEnabled ? 'bg-[#EA580C]' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                          isUpiQrEnabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* UPI QR Mode */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                    <div className="max-w-md">
                      <label className="text-xs font-bold text-slate-900 block">QR Code Generation Mode</label>
                      <span className="text-[11px] text-slate-500">Generate from UPI ID or upload physical standee QR.</span>
                    </div>
                    <select
                      value={upiQrMode}
                      onChange={e => setUpiQrMode(e.target.value as 'AUTO' | 'CUSTOM')}
                      className="w-full sm:w-80 h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:bg-white focus:border-[#EA580C] outline-hidden text-slate-900"
                    >
                      <option value="AUTO">Auto VPA QR (Real-time dynamic)</option>
                      <option value="CUSTOM">Custom Standee Image Upload</option>
                    </select>
                  </div>

                  {/* Custom Standee QR Image Upload */}
                  {upiQrMode === 'CUSTOM' && (
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-slate-100">
                      <div className="max-w-md">
                        <label className="text-xs font-bold text-slate-900 block">Custom UPI Standee QR Image</label>
                        <span className="text-[11px] text-slate-500">
                          Upload your PhonePe / GPay / Paytm / BharatPe QR standee photo (PNG/JPG).
                        </span>
                      </div>
                      <div className="w-full sm:w-80">
                        {customQrImageDataUrl ? (
                          <div className="p-3 border border-slate-200 rounded-xl bg-slate-50 space-y-2">
                            <img
                              src={customQrImageDataUrl}
                              alt="Custom Standee QR"
                              className="h-20 w-20 rounded-lg border border-slate-200 object-contain bg-white p-1 mx-auto"
                            />
                            <div className="flex items-center justify-between pt-1">
                              <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                Standee QR Loaded
                              </span>
                              <div className="flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => customQrInputRef.current?.click()}
                                  className="text-[11px] font-bold text-[#EA580C] hover:underline cursor-pointer"
                                >
                                  Replace
                                </button>
                                <button
                                  type="button"
                                  onClick={handleRemoveCustomQr}
                                  className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                                >
                                  Remove
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div>
                            <button
                              type="button"
                              onClick={() => customQrInputRef.current?.click()}
                              className="w-full h-11 border border-dashed border-slate-300 hover:border-orange-400 bg-slate-50 hover:bg-orange-50/50 rounded-xl text-xs font-bold text-slate-600 hover:text-[#EA580C] flex items-center justify-center gap-2 transition-all cursor-pointer"
                            >
                              <Upload className="w-4 h-4" />
                              <span>Upload QR Image</span>
                            </button>
                          </div>
                        )}
                        <input
                          type="file"
                          accept="image/*"
                          ref={customQrInputRef}
                          onChange={handleUploadCustomQr}
                          className="hidden"
                        />
                      </div>
                    </div>
                  )}

                  {/* Digital Signature */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="max-w-md">
                      <label className="text-xs font-bold text-slate-900 block">Proprietor Digital Signature</label>
                      <span className="text-[11px] text-slate-500">
                        Signature image stamped on customer statements and formal invoices.
                      </span>
                    </div>
                    <div className="w-full sm:w-80">
                      {signatureImage ? (
                        <div className="p-3 border border-slate-200 rounded-xl bg-slate-50 space-y-2">
                          <img
                            src={signatureImage}
                            alt="Proprietor Signature"
                            className="h-14 object-contain mx-auto bg-white p-1 rounded border border-slate-200"
                          />
                          <div className="flex items-center justify-between pt-1">
                            <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              Signature Loaded
                            </span>
                            <button
                              type="button"
                              onClick={handleRemoveSignature}
                              className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div>
                          <input
                            type="file"
                            accept="image/*"
                            ref={signatureInputRef}
                            onChange={handleSignatureUpload}
                            className="hidden"
                          />
                          <button
                            type="button"
                            onClick={() => signatureInputRef.current?.click()}
                            className="w-full h-11 border border-dashed border-slate-300 hover:border-orange-400 bg-slate-50 hover:bg-orange-50/50 rounded-xl text-xs font-bold text-slate-600 hover:text-[#EA580C] flex items-center justify-center gap-2 transition-all cursor-pointer"
                          >
                            <Upload className="w-4 h-4" />
                            <span>Upload Signature Stamp</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Invoice & PDF Template Selector */}
                  <div className="pt-4 border-t border-slate-100 space-y-3">
                    <div>
                      <label className="text-xs font-bold text-slate-900 block">
                        Invoice &amp; Statement PDF Design Template
                      </label>
                      <p className="text-[11px] text-slate-500">
                        Choose your store&apos;s white-label A4 invoice and customer passbook PDF layout.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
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
                            className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                              isSelected
                                ? 'border-[#EA580C] bg-orange-50/60 ring-1 ring-[#EA580C]'
                                : 'border-slate-200 bg-white hover:bg-slate-50'
                            }`}
                          >
                            <span className={`w-4 h-4 rounded-full mt-0.5 shrink-0 ${tpl.swatch}`} />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                                <span>{tpl.name}</span>
                                {isSelected && <Check className="w-3.5 h-3.5 text-[#EA580C]" />}
                              </div>
                              <div className="text-[10px] text-slate-500 truncate">{tpl.desc}</div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Optional Shop Logo Upload */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                    <div className="max-w-md">
                      <label className="text-xs font-bold text-slate-900 block">Shop Logo (Optional)</label>
                      <span className="text-[11px] text-slate-500">
                        Displayed in your white-label A4 invoice header (PNG/JPG).
                      </span>
                    </div>
                    <div className="w-full sm:w-80">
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
                            className="h-12 w-12 object-contain bg-white rounded-lg border border-slate-200 p-1 shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <span className="text-[11px] font-bold text-emerald-700 block">Logo Ready</span>
                            <div className="flex items-center gap-3 mt-1">
                              <button
                                type="button"
                                onClick={() => shopLogoInputRef.current?.click()}
                                className="text-[11px] font-bold text-[#EA580C] hover:underline cursor-pointer"
                              >
                                Replace
                              </button>
                              <button
                                type="button"
                                onClick={() => setShopLogoDataUrl('')}
                                className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => shopLogoInputRef.current?.click()}
                          className="w-full h-10 border border-dashed border-slate-300 hover:border-orange-400 bg-slate-50 hover:bg-orange-50/50 rounded-xl text-xs font-bold text-slate-600 hover:text-[#EA580C] flex items-center justify-center gap-2 transition-all cursor-pointer"
                        >
                          <Upload className="w-4 h-4" />
                          <span>Upload Shop Logo</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Bank Transfer Details */}
                  <div className="pt-4 border-t border-slate-100 space-y-3">
                    <div>
                      <label className="text-xs font-bold text-slate-900 block">
                        Bank Transfer Details (NEFT / IMPS / RTGS)
                      </label>
                      <p className="text-[11px] text-slate-500">
                        Printed on PDF statements & included in WhatsApp payment reminders when filled.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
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
                </div>
              </div>
            )}

            {/* TAB 3: LANGUAGE & PREFERENCES */}
            {activeTab === 'preferences' && (
              <div className="space-y-6">
                <div className="pb-4 border-b border-slate-100">
                  <h3 className="text-base font-extrabold text-slate-900">Language, Numerals & Margins</h3>
                  <p className="text-xs text-slate-500">
                    Interface display language, regional numeral system, and profit margin estimation.
                  </p>
                </div>

                <div className="space-y-5">
                  {/* Language Selector */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                    <div className="max-w-md">
                      <label className="text-xs font-bold text-slate-900 block">Application Display Language</label>
                      <span className="text-[11px] text-slate-500">Local language for menus, labels, and receipts.</span>
                    </div>
                    <select
                      value={selectedLanguage}
                      onChange={e => setSelectedLanguage(e.target.value)}
                      className="w-full sm:w-80 h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:bg-white focus:border-[#EA580C] outline-hidden text-slate-900"
                    >
                      {SUPPORTED_LANGUAGES.map(lang => (
                        <option key={lang.code} value={lang.code}>
                          {lang.nativeName} ({lang.label})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Regional Numerals */}
                  <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                    <div className="max-w-md">
                      <label className="text-xs font-bold text-slate-900 block">Regional Script Digits</label>
                      <span className="text-[11px] text-slate-500">Display currency amounts in regional numerals (१२३ / ୧୨୩).</span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={useRegionalNumbers}
                      onClick={() => setUseRegionalNumbers(!useRegionalNumbers)}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                        useRegionalNumbers ? 'bg-[#EA580C]' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                          useRegionalNumbers ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Currency Symbol & Formatting */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                    <div className="max-w-md">
                      <label className="text-xs font-bold text-slate-900 block">Currency & Number Formatting</label>
                      <span className="text-[11px] text-slate-500">Indian Lakhs/Crores system vs. International.</span>
                    </div>
                    <select
                      value={currency}
                      onChange={e => handleCurrencyChange(e.target.value as any)}
                      className="w-full sm:w-80 h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:bg-white focus:border-[#EA580C] outline-hidden text-slate-900"
                    >
                      <option value="INR">Indian Rupee (₹) - Indian Lakhs/Crores</option>
                      <option value="USD">US Dollar ($) - International Millions</option>
                      <option value="EUR">Euro (€) - International Millions</option>
                    </select>
                  </div>

                  {/* Profit Tracking Method */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                    <div className="max-w-md">
                      <label className="text-xs font-bold text-slate-900 block">Profit Tracking Method</label>
                      <span className="text-[11px] text-slate-500">Realized cash in hand vs. Estimated gross margin.</span>
                    </div>
                    <select
                      value={profitMode}
                      onChange={e => setProfitMode(e.target.value as ProfitCalculationMode)}
                      className="w-full sm:w-80 h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:bg-white focus:border-[#EA580C] outline-hidden text-slate-900"
                    >
                      <option value="CASH_REALIZATION">Realized Cash in Hand (Cash collections)</option>
                      <option value="CUSTOM_MARGIN">Estimated Gross Margin (Percentage of sales)</option>
                    </select>
                  </div>

                  {/* Default Margin Percentage */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="max-w-md">
                      <label className="text-xs font-bold text-slate-900 block">Default Gross Margin %</label>
                      <span className="text-[11px] text-slate-500">Percentage used for retail profit estimation.</span>
                    </div>
                    <div className="w-full sm:w-80 flex items-center gap-2">
                      <input
                        type="number"
                        min="1"
                        max="90"
                        value={customMarginPercent}
                        onChange={e => setCustomMarginPercent(Number(e.target.value) || 20)}
                        className="w-24 h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold focus:bg-white focus:border-[#EA580C] outline-hidden text-slate-900"
                      />
                      <span className="text-xs font-bold text-slate-500">% margin</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: BACKUP & MAINTENANCE */}
            {activeTab === 'maintenance' && (
              <div className="space-y-6">
                <div className="pb-4 border-b border-slate-100">
                  <h3 className="text-base font-extrabold text-slate-900">Database Backup & Security</h3>
                  <p className="text-xs text-slate-500">
                    Export offline database backups, configure 4-digit PIN lock, and manage store data.
                  </p>
                </div>

                <div className="space-y-5">
                  {/* Export Backup */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                    <div className="max-w-md">
                      <label className="text-xs font-bold text-slate-900 block">Encrypted Database Backup</label>
                      <span className="text-[11px] text-slate-500">Download complete ledger, customer and stock data.</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleBackupDownload}
                      className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold flex items-center gap-2 transition-all cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download Backup JSON</span>
                    </button>
                  </div>

                  {/* Restore from File */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                    <div className="max-w-md">
                      <label className="text-xs font-bold text-slate-900 block">Restore from Backup File</label>
                      <span className="text-[11px] text-slate-500">Restore ledger data from an existing Apna Khata JSON file.</span>
                    </div>
                    <div>
                      <input
                        type="file"
                        ref={fileInputRef}
                        onChange={handleFileRestore}
                        accept=".json"
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-bold flex items-center gap-2 transition-all cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Choose Backup File</span>
                      </button>
                    </div>
                  </div>

                  {/* 4-Digit PIN Lock Security */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                    <div className="max-w-md">
                      <label className="text-xs font-bold text-slate-900 block">4-Digit Counter PIN Lock</label>
                      <span className="text-[11px] text-slate-500">
                        {isPinLockActive
                          ? 'PIN Lock is currently ACTIVE. Required upon opening app.'
                          : 'Lock counter session with a 4-digit security PIN.'}
                      </span>
                    </div>
                    {isPinLockActive ? (
                      <button
                        type="button"
                        onClick={handleDisablePin}
                        className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-bold transition-all cursor-pointer"
                      >
                        Disable PIN Lock
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowSetPinModal(true)}
                        className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                      >
                        <Lock className="w-3.5 h-3.5 text-slate-500" />
                        <span>Set 4-Digit PIN</span>
                      </button>
                    )}
                  </div>

                  {/* Clear Search Cache */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                    <div className="max-w-md">
                      <label className="text-xs font-bold text-slate-900 block">Clear Search Query Cache</label>
                      <span className="text-[11px] text-slate-500">Remove cached customer and stock search suggestions.</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleClearHistory}
                      className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition-all cursor-pointer"
                    >
                      Clear Search Cache
                    </button>
                  </div>

                  {/* Statutory 8-Year Retention Audit */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                    <div className="max-w-md">
                      <label className="text-xs font-bold text-slate-900 block">8-Year Statutory Tax Audit</label>
                      <span className="text-[11px] text-slate-500">Purge settled records older than statutory retention limit.</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleRunAudit}
                      className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition-all cursor-pointer"
                    >
                      Run Retention Audit
                    </button>
                  </div>

                  {/* Recycle Bin */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                    <div className="max-w-md">
                      <label className="text-xs font-bold text-slate-900 block">Recycle Bin</label>
                      <span className="text-[11px] text-slate-500">
                        {recycleBinItems.length} deleted items stored safely for 30-day recovery.
                      </span>
                    </div>
                    {recycleBinItems.length > 0 && (
                      <button
                        type="button"
                        onClick={handleEmptyRecycleBin}
                        className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-bold transition-all cursor-pointer"
                      >
                        Empty Recycle Bin
                      </button>
                    )}
                  </div>

                  {/* Load Sample Data */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                    <div className="max-w-md">
                      <label className="text-xs font-bold text-slate-900 block">Sample Retail Store Data</label>
                      <span className="text-[11px] text-slate-500">Load sample customers and stock for evaluation and training.</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleLoadSampleData}
                      className="px-3.5 py-2 bg-orange-50 hover:bg-orange-100 text-[#EA580C] border border-orange-200 rounded-lg text-xs font-bold transition-all cursor-pointer"
                    >
                      Load Sample Data
                    </button>
                  </div>

                  {/* APP PERFORMANCE & MAINTENANCE */}
                  <div className="pt-2 pb-1 border-t border-slate-200">
                    <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                      App Performance &amp; Maintenance
                    </h4>
                  </div>

                  {/* Verify & Reconcile Cached Ledger Balances */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                    <div className="max-w-md">
                      <label className="text-xs font-bold text-slate-900 block">Verify &amp; Reconcile Ledger Balances</label>
                      <span className="text-[11px] text-slate-500">
                        Streams IndexedDB transactions in 2,000-row batches to verify and repair any cached customer or vendor balance totals.
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={reconcilingBalances}
                      onClick={() => void handleReconcileBalances()}
                      className="px-3.5 py-2 bg-orange-50 hover:bg-orange-100 text-[#EA580C] border border-orange-200 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs disabled:opacity-50"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>{reconcilingBalances ? 'Reconciling...' : 'Reconcile Now'}</span>
                    </button>
                  </div>

                  {/* Refresh / Reload Application */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                    <div className="max-w-md">
                      <label className="text-xs font-bold text-slate-900 block">Refresh / Reload Application</label>
                      <span className="text-[11px] text-slate-500">
                        Reloads the interface and clears temporary screen lag without deleting your khata or stock data.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleRefreshApp}
                      className="px-3.5 py-2 bg-slate-50 hover:bg-orange-50/70 text-slate-700 hover:text-[#EA580C] border border-slate-200 hover:border-orange-300 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Refresh Now</span>
                    </button>
                  </div>

                  {/* Uninstall Apna Khata */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                    <div className="max-w-md">
                      <label className="text-xs font-bold text-slate-900 block">Uninstall Apna Khata</label>
                      <span className="text-[11px] text-slate-500">
                        Remove Apna Khata from this Windows PC. Always export a backup file before uninstalling.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setUninstallError(null);
                        setShowUninstallModal(true);
                      }}
                      className="px-3.5 py-2 bg-white hover:bg-rose-50 text-rose-600 hover:text-rose-700 border border-rose-200 hover:border-rose-300 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                      <span>Uninstall App</span>
                    </button>
                  </div>

                  {/* Master Data Erasure */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="max-w-md">
                      <label className="text-xs font-bold text-rose-700 block">Master Data Reset (Danger Zone)</label>
                      <span className="text-[11px] text-slate-500">
                        Permanently erase all customers, transactions, stock, and start fresh.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowMasterErasureDialog(true)}
                      className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition-all cursor-pointer"
                    >
                      Erase All Store Data
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* ======================================================== */}
          {/* BOTTOM ACTION BAR (Save Changes Button)                  */}
          {/* ======================================================== */}
          <div className="pt-6 mt-6 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
            <span className="text-xs text-slate-500 font-medium">
              Changes are saved locally to encrypted browser storage.
            </span>
            <button
              type="button"
              onClick={handleSaveProfile}
              className="px-6 py-2.5 bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-bold rounded-lg shadow-sm transition-all active:scale-95 cursor-pointer flex items-center gap-2"
            >
              <Save className="w-4 h-4" />
              <span>Save Changes</span>
            </button>
          </div>
        </main>
      </div>

      {/* State / Place of Supply Modal */}
      {showStateSelectorModal && (
        <StatePosSelectorModal
          selectedCode={stateCode}
          onSelect={st => {
            setStateCode(st.code);
            setShowStateSelectorModal(false);
            showToast(`Place of Supply set to ${st.name} (${st.code})`);
          }}
          onClose={() => setShowStateSelectorModal(false)}
        />
      )}

      {/* Set PIN Modal */}
      {showSetPinModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#EA580C]" />
                <h3 className="font-extrabold text-sm text-slate-900">
                  {createdRecoveryKey ? 'PIN Recovery Key' : 'Set 4-Digit Store PIN'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowSetPinModal(false);
                  setCreatedRecoveryKey(null);
                  setNewPin('');
                  setConfirmPin('');
                }}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer"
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
                    className="py-2 px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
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
                    className="py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-xs"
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
                  className="w-full py-2.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-black shadow-xs cursor-pointer"
                >
                  I Have Saved My Recovery Key
                </button>
              </div>
            ) : (
              <>
                {pinModalError && (
                  <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                    {pinModalError}
                  </div>
                )}

                <form onSubmit={handleSavePin} className="space-y-3">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Enter 4-Digit PIN</label>
                    <input
                      type="password"
                      maxLength={4}
                      value={newPin}
                      onChange={e => setNewPin(e.target.value.replace(/\D/g, ''))}
                      placeholder="••••"
                      className="w-full h-10 px-3 bg-slate-50 border border-slate-200 rounded-lg text-center font-mono font-bold text-base tracking-widest focus:bg-white focus:border-[#EA580C] outline-hidden"
                      autoFocus
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Confirm PIN</label>
                    <input
                      type="password"
                      maxLength={4}
                      value={confirmPin}
                      onChange={e => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                      placeholder="••••"
                      className="w-full h-10 px-3 bg-slate-50 border border-slate-200 rounded-lg text-center font-mono font-bold text-base tracking-widest focus:bg-white focus:border-[#EA580C] outline-hidden"
                    />
                  </div>

                  <div className="pt-2 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowSetPinModal(false)}
                      className="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-bold shadow-xs cursor-pointer"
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

      {/* Master Data Erasure Dialog */}
      {showMasterErasureDialog && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-rose-200 space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="w-10 h-10 rounded-xl bg-rose-50 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-extrabold text-base text-slate-900">Erase All Store Data?</h3>
                <p className="text-xs text-rose-600 font-semibold">This action cannot be undone.</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              This will permanently delete all customer accounts, ledger transactions, cash counter records, and stock inventory.
              To confirm, type <strong className="font-mono text-rose-600">DELETE</strong> below:
            </p>

            <input
              type="text"
              value={masterDeleteConfirmText}
              onChange={e => setMasterDeleteConfirmText(e.target.value)}
              placeholder="Type DELETE"
              className="w-full h-10 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-bold focus:bg-white focus:border-rose-500 outline-hidden"
            />

            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowMasterErasureDialog(false);
                  setMasterDeleteConfirmText('');
                }}
                className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmMasterErasure}
                disabled={masterDeleteConfirmText !== 'DELETE'}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:bg-rose-300 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                Permanently Wipe All Data
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Retention Audit Modal */}
      {isAuditModalOpen && auditStats && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-extrabold text-base text-slate-900">Statutory Retention Audit</h3>
              <button
                type="button"
                onClick={() => setIsAuditModalOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Total Accounts:</span>
                <span className="font-bold text-slate-800">{auditStats.totalAccounts}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Settled Accounts:</span>
                <span className="font-bold text-slate-800">{auditStats.settledAccounts}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total Transactions:</span>
                <span className="font-bold text-slate-800">{auditStats.totalTransactions}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Statutory Limit:</span>
                <span className="font-bold text-slate-800">{auditStats.retentionYears} Years</span>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsAuditModalOpen(false)}
                className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handlePurgeRecords}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                Purge Old Settled Records
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Uninstall Confirmation Modal */}
      {showUninstallModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white w-full max-w-md rounded-2xl border border-slate-200 shadow-2xl overflow-hidden p-6 text-slate-900 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Uninstall Apna Khata</h3>
                <p className="text-xs text-slate-500">Remove application from this Windows PC</p>
              </div>
            </div>

            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 space-y-1.5">
              <p className="font-bold flex items-center gap-1.5 text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Have you downloaded your latest Backup (.json)?</span>
              </p>
              <p className="text-[11px] text-amber-800 leading-relaxed pl-5">
                Uninstalling removes the software from this computer. We strongly recommend downloading an encrypted backup so your ledger history and inventory records remain safe.
              </p>
            </div>

            {uninstallError && (
              <div className="p-3 bg-slate-100 border border-slate-200 rounded-xl text-xs text-slate-700">
                <p className="font-medium">{uninstallError}</p>
              </div>
            )}

            <div className="space-y-2 pt-2">
              <button
                type="button"
                onClick={handleBackupDownload}
                className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm"
              >
                <Download className="w-4 h-4" />
                <span>Download Backup First</span>
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowUninstallModal(false);
                    setUninstallError(null);
                  }}
                  className="flex-1 py-2.5 px-3 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleProceedUninstall}
                  className="flex-1 py-2.5 px-3 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-sm"
                >
                  Proceed to Uninstall
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
