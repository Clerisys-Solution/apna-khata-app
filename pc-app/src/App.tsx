import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Dashboard } from './components/Dashboard';
import { CustomerDetailView } from './components/CustomerDetailView';
import { StockScreen } from './components/StockScreen';
import { ReportsBackupScreen } from './components/ReportsBackupScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { GlobalSearchScreen } from './components/GlobalSearchScreen';
import { TransactionModal } from './components/TransactionModal';
import { CustomerModal } from './components/CustomerModal';
import { SupplierModal } from './components/SupplierModal';
import { UpiPaymentQrModal } from './components/UpiPaymentQrModal';
import { SplashOverlay } from './components/SplashOverlay';
import { NotificationToast } from './components/NotificationToast';
import { CustomersScreen } from './components/CustomersScreen';
import { StoreOnboardingModal } from './components/StoreOnboardingModal';
import { DemoModeBanner } from './components/DemoModeBanner';
import { LocalKhataStorage } from './services/storage';
import {
  BusinessProfile,
  CustomerWithBalance,
  DateFilter,
  Product,
  SupplierWithBalance,
  Transaction,
  TransactionType,
} from './types';
import {
  BookOpen,
  Search,
  Building2,
  ShieldCheck,
  Database,
  Download,
  Lock,
  AlertCircle,
  Settings,
  Delete,
  Home,
  Users,
  Package,
  FileBarChart,
  LogOut,
} from 'lucide-react';
import { AuthService } from './services/authService';
import { PinRecoveryModal } from './components/PinRecoveryModal';
import { VaultService } from './services/vaultService';

export default function App() {
  const [currentView, setCurrentView] = useState<
    'dashboard' | 'customers' | 'customer-detail' | 'stock' | 'reports' | 'business-settings' | 'settings' | 'global-search'
  >('dashboard');

  // Security & Splash Screen
  const [showSplashScreen, setShowSplashScreen] = useState<boolean>(true);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => !AuthService.isLockEnabled());
  const [authError, setAuthError] = useState<string | null>(null);
  const [enteredPin, setEnteredPin] = useState<string>('');
  const [showRecoveryModal, setShowRecoveryModal] = useState<boolean>(false);
  const [failedAttempts, setFailedAttempts] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('ak_pin_failed_attempts');
      return saved ? Math.max(0, parseInt(saved, 10) || 0) : 0;
    } catch {
      return 0;
    }
  });
  const [cooldownSeconds, setCooldownSeconds] = useState<number>(() => {
    try {
      const until = Number(localStorage.getItem('ak_pin_cooldown_until') || '0');
      return Math.max(0, Math.ceil((until - Date.now()) / 1000));
    } catch {
      return 0;
    }
  });
  const [vaultToast, setVaultToast] = useState<string | null>(null);
  const isAuthenticatingRef = useRef<boolean>(false);

  // Core Data States
  const [profile, setProfile] = useState<BusinessProfile>(() => LocalKhataStorage.getBusinessProfile());
  const [customers, setCustomers] = useState<CustomerWithBalance[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerWithBalance | null>(null);
  const [activeFilter, setActiveFilter] = useState<DateFilter>('TODAY');

  // System Prompts & Modals
  const [showAutoBackupPrompt, setShowAutoBackupPrompt] = useState<boolean>(false);
  const [showStoreQrModal, setShowStoreQrModal] = useState<boolean>(false);
  const [showStoreOnboarding, setShowStoreOnboarding] = useState<boolean>(() => !LocalKhataStorage.isStoreSetupCompleted());

  // Customer Modal
  const [customerModalState, setCustomerModalState] = useState<{
    isOpen: boolean;
    customerToEdit: CustomerWithBalance | null;
  }>({
    isOpen: false,
    customerToEdit: null,
  });

  // Supplier Modal
  const [supplierModalState, setSupplierModalState] = useState<{
    isOpen: boolean;
    supplierToEdit: SupplierWithBalance | null;
  }>({
    isOpen: false,
    supplierToEdit: null,
  });

  // Transaction Modal
  const [txModalState, setTxModalState] = useState<{
    isOpen: boolean;
    customer: CustomerWithBalance | null;
    type: TransactionType;
  }>({
    isOpen: false,
    customer: null,
    type: 'UDHAAR',
  });

  const reloadData = useCallback(() => {
    LocalKhataStorage.init();
    const updatedProfile = LocalKhataStorage.getBusinessProfile();
    const allCustomers = LocalKhataStorage.getCustomersWithBalances();
    const allProducts = LocalKhataStorage.getProducts();
    const allTransactions = LocalKhataStorage.getTransactions();

    setProfile(updatedProfile);
    setCustomers(allCustomers);
    setProducts(allProducts);
    setTransactions(allTransactions);

    setSelectedCustomer(prev => {
      if (!prev) return prev;
      const refreshedCust = allCustomers.find(c => c.id === prev.id);
      return refreshedCust || (allCustomers.length > 0 ? allCustomers[0] : null);
    });
  }, []);

  useEffect(() => {
    document.documentElement.classList.remove('dark');
    let cancelled = false;

    const bootstrapStorage = async () => {
      await LocalKhataStorage.initStorage();
      if (cancelled) return;
      reloadData();

      if (!LocalKhataStorage.isDemoMode() && LocalKhataStorage.checkAutoBackupNeeded()) {
        setShowAutoBackupPrompt(true);
      }

      const res = await VaultService.verifyAndAutoRecover(
        () => ({
          customers: LocalKhataStorage.getCustomers(true),
          transactions: LocalKhataStorage.getTransactions(),
          products: LocalKhataStorage.getProducts(),
          suppliers: LocalKhataStorage.getSuppliers(),
          supplierTransactions: LocalKhataStorage.getSupplierTransactions(),
          businessProfile: LocalKhataStorage.getBusinessProfile(),
        }),
        state => {
          if (Array.isArray(state.customers)) LocalKhataStorage.saveCustomers(state.customers);
          if (Array.isArray(state.transactions)) LocalKhataStorage.saveTransactions(state.transactions);
          if (Array.isArray(state.products)) LocalKhataStorage.saveProducts(state.products);
          if (Array.isArray(state.suppliers)) LocalKhataStorage.saveSuppliers(state.suppliers);
          if (Array.isArray(state.supplierTransactions)) LocalKhataStorage.saveSupplierTransactions(state.supplierTransactions);
          if (state.businessProfile) LocalKhataStorage.saveBusinessProfile(state.businessProfile);
          reloadData();
        }
      );

      if (!cancelled && res.recovered && res.message) {
        setVaultToast(res.message);
        setTimeout(() => setVaultToast(null), 5000);
      }
    };

    void bootstrapStorage();
    return () => {
      cancelled = true;
    };
  }, [reloadData]);

  // Global Cross-Component State Synchronization
  useEffect(() => {
    const handleDataChange = () => {
      reloadData();
    };
    window.addEventListener('khata-data-changed', handleDataChange);
    return () => window.removeEventListener('khata-data-changed', handleDataChange);
  }, [reloadData]);

  // Live Cooldown Timer for Lock Screen Anti-Guessing (persisted across reloads)
  useEffect(() => {
    const syncCooldown = () => {
      try {
        const until = Number(localStorage.getItem('ak_pin_cooldown_until') || '0');
        const remaining = Math.max(0, Math.ceil((until - Date.now()) / 1000));
        setCooldownSeconds(remaining);
        if (remaining > 0) {
          setAuthError(`Too many attempts. Try again in ${remaining}s`);
        } else if (until > 0) {
          localStorage.removeItem('ak_pin_cooldown_until');
          setAuthError(null);
        }
      } catch {
        setCooldownSeconds(0);
      }
    };

    syncCooldown();
    if (cooldownSeconds <= 0) return;
    const timer = setInterval(syncCooldown, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  // App Lock & Biometric Deadlock Prevention Lifecycle
  const handleAuthenticate = useCallback(async () => {
    // Prevent duplicate concurrent prompt triggers
    if (isAuthenticatingRef.current) return;
    isAuthenticatingRef.current = true;
    setAuthError(null);

    try {
      const success = await AuthService.authenticate();
      if (success) {
        setIsAuthenticated(true);
        setAuthError(null);
      } else {
        setAuthError('Authentication canceled or not recognized. Tap below to retry.');
      }
    } catch (err) {
      console.warn('Authentication prompt error:', err);
      setAuthError('Unable to verify device security. Tap below to retry.');
    } finally {
      isAuthenticatingRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (AuthService.isLockEnabled() && !isAuthenticated) {
      handleAuthenticate();
    }

    const handleLockToggle = (e: any) => {
      const enabled = Boolean(e?.detail?.enabled);
      if (!enabled) {
        setIsAuthenticated(true);
      }
    };
    window.addEventListener('khata-auth-lock-changed', handleLockToggle);

    return () => {
      window.removeEventListener('khata-auth-lock-changed', handleLockToggle);
    };
  }, [isAuthenticated, handleAuthenticate]);

  // Emergency bypass to disable lock without data loss if hardware fails
  const handleEmergencyBypass = () => {
    AuthService.setLockEnabled(false);
    setIsAuthenticated(true);
  };

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  }, []);

  const handleLockScreen = useCallback(() => {
    if (AuthService.isPinLockActive()) {
      setIsAuthenticated(false);
      setEnteredPin('');
      setAuthError(null);
    } else {
      setCurrentView('settings');
      showToast('Set a 4-digit PIN first to lock your screen.');
    }
  }, [showToast]);

  const handleExitApp = () => {
    if (typeof window !== 'undefined' && window.desktopAPI?.exitApp) {
      window.desktopAPI.exitApp();
    } else if (typeof window !== 'undefined') {
      window.close();
    }
  };

  // Keyboard shortcut Ctrl + L to lock screen
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        handleLockScreen();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleLockScreen]);

  // Browser PopState & Modal Navigation
  useEffect(() => {
    const handleNavigationBack = (): boolean => {
      if (txModalState.isOpen) {
        setTxModalState({ isOpen: false, customer: null, type: 'UDHAAR' });
        return true;
      }
      if (customerModalState.isOpen) {
        setCustomerModalState({ isOpen: false, customerToEdit: null });
        return true;
      }
      if (supplierModalState.isOpen) {
        setSupplierModalState({ isOpen: false, supplierToEdit: null });
        return true;
      }
      if (showStoreQrModal) {
        setShowStoreQrModal(false);
        return true;
      }
      if (showAutoBackupPrompt) {
        setShowAutoBackupPrompt(false);
        return true;
      }
      if (showStoreOnboarding) {
        setShowStoreOnboarding(false);
        return true;
      }
      if (currentView === 'customer-detail') {
        setCurrentView('customers');
        return true;
      }
      if (currentView !== 'dashboard') {
        setCurrentView('dashboard');
        return true;
      }
      return false;
    };

    const onPopState = () => {
      handleNavigationBack();
    };

    window.addEventListener('popstate', onPopState);

    return () => {
      window.removeEventListener('popstate', onPopState);
    };
  }, [
    txModalState.isOpen,
    customerModalState.isOpen,
    supplierModalState.isOpen,
    showStoreQrModal,
    showAutoBackupPrompt,
    showStoreOnboarding,
    currentView,
  ]);

  const stats = LocalKhataStorage.getDashboardStats(activeFilter);

  const handleSelectCustomer = (customer: CustomerWithBalance) => {
    setSelectedCustomer(customer);
    setCurrentView('customer-detail');
  };

  const handleOpenTransactionModal = useCallback((type: TransactionType, customer?: CustomerWithBalance) => {
    const target = customer || selectedCustomer;
    if (!target) return;
    try {
      window.history.pushState({ modal: 'transaction' }, '');
    } catch {}
    setTxModalState({
      isOpen: true,
      customer: target,
      type,
    });
  }, [selectedCustomer]);

  // Global PC Counter Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Escape closes modals
      if (e.key === 'Escape') {
        if (txModalState.isOpen) {
          setTxModalState({ isOpen: false, customer: null, type: 'UDHAAR' });
          return;
        }
        if (customerModalState.isOpen) {
          setCustomerModalState({ isOpen: false, customerToEdit: null });
          return;
        }
        if (supplierModalState.isOpen) {
          setSupplierModalState({ isOpen: false, supplierToEdit: null });
          return;
        }
        if (showStoreQrModal) {
          setShowStoreQrModal(false);
          return;
        }
      }

      const target = e.target as HTMLElement | null;
      const isTyping = Boolean(target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable));

      // / or Ctrl+K: Focus customer search bar immediately
      if ((e.key === '/' && !isTyping) || ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K'))) {
        e.preventDefault();
        setCurrentView('customers');
        setTimeout(() => {
          const searchInput = document.getElementById('customer-search-input') as HTMLInputElement | null;
          if (searchInput) {
            searchInput.focus();
            searchInput.select();
          }
        }, 50);
        return;
      }

      if (isTyping) return;

      // Alt + G: Open "You Gave (Credit)" entry for active/selected customer
      if (e.altKey && (e.key === 'g' || e.key === 'G')) {
        e.preventDefault();
        const activeCust = selectedCustomer || (customers.length > 0 ? customers[0] : null);
        if (activeCust) {
          handleOpenTransactionModal('UDHAAR', activeCust);
        }
        return;
      }

      // Alt + R: Open "You Got (Payment)" entry for active/selected customer
      if (e.altKey && (e.key === 'r' || e.key === 'R')) {
        e.preventDefault();
        const activeCust = selectedCustomer || (customers.length > 0 ? customers[0] : null);
        if (activeCust) {
          handleOpenTransactionModal('JAMA', activeCust);
        }
        return;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    txModalState.isOpen,
    customerModalState.isOpen,
    supplierModalState.isOpen,
    showStoreQrModal,
    selectedCustomer,
    customers,
    handleOpenTransactionModal,
  ]);

  const handleOpenCustomerModal = (customerToEdit: CustomerWithBalance | null = null) => {
    try {
      window.history.pushState({ modal: 'customer' }, '');
    } catch {}
    setCustomerModalState({ isOpen: true, customerToEdit });
  };

  const handleOpenSupplierModal = (supplierToEdit: SupplierWithBalance | null = null) => {
    try {
      window.history.pushState({ modal: 'supplier' }, '');
    } catch {}
    setSupplierModalState({ isOpen: true, supplierToEdit });
  };

  const handleOpenUpiModal = () => {
    try {
      window.history.pushState({ modal: 'upi' }, '');
    } catch {}
    setShowStoreQrModal(true);
  };

  const handleTransactionSuccess = () => {
    setTxModalState({ isOpen: false, customer: null, type: 'UDHAAR' });
    reloadData();
  };

  const handleCustomerSuccess = () => {
    setCustomerModalState({ isOpen: false, customerToEdit: null });
    reloadData();
  };

  const handleSupplierSuccess = () => {
    setSupplierModalState({ isOpen: false, supplierToEdit: null });
    reloadData();
  };

  const handleExecuteAutoBackup = async () => {
    try {
      const jsonBackup = await LocalKhataStorage.exportDatabaseBackup();
      const blob = new Blob([jsonBackup], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `apna_khata_backup_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setShowAutoBackupPrompt(false);
      reloadData();
    } catch (e) {
      console.error(e);
    }
  };

  const handlePinDigitPress = async (digit: string) => {
    if (cooldownSeconds > 0) return;
    if (enteredPin.length >= 4) return;
    const nextPin = enteredPin + digit;
    setEnteredPin(nextPin);
    setAuthError(null);

    if (nextPin.length === 4) {
      const isMatch = await AuthService.verifyStorePin(nextPin);
      if (isMatch) {
        setIsAuthenticated(true);
        setAuthError(null);
        setEnteredPin('');
        setFailedAttempts(0);
        setCooldownSeconds(0);
        try {
          localStorage.removeItem('ak_pin_failed_attempts');
          localStorage.removeItem('ak_pin_cooldown_until');
        } catch {
          // Ignore storage errors
        }
      } else {
        const nextFail = failedAttempts + 1;
        if (nextFail >= 5) {
          const cooldownUntil = Date.now() + 30_000;
          try {
            localStorage.setItem('ak_pin_cooldown_until', String(cooldownUntil));
            localStorage.setItem('ak_pin_failed_attempts', '0');
          } catch {
            // Ignore storage errors
          }
          setCooldownSeconds(30);
          setAuthError('Too many attempts. Try again in 30s');
          setFailedAttempts(0);
        } else {
          try {
            localStorage.setItem('ak_pin_failed_attempts', String(nextFail));
          } catch {
            // Ignore storage errors
          }
          setFailedAttempts(nextFail);
          const remaining = 5 - nextFail;
          setAuthError(`Incorrect PIN. ${remaining} ${remaining === 1 ? 'attempt' : 'attempts'} remaining.`);
        }
        setTimeout(() => setEnteredPin(''), 450);
      }
    }
  };

  const handlePinBackspace = () => {
    if (cooldownSeconds > 0) return;
    setEnteredPin(prev => prev.slice(0, -1));
    setAuthError(null);
  };

  // RENDER SECURE LOCK SCREEN (PIN Pad or Device Biometrics)
  if (!isAuthenticated && AuthService.isLockEnabled()) {
    const isPinActive = AuthService.isPinLockActive();

    return (
      <>
        {/* Cold Session Splash Overlay */}
        <SplashOverlay />

        <div className="fixed inset-0 z-50 bg-[#0F172A] flex flex-col items-center justify-between p-6 select-none font-['Inter',sans-serif]">
        <div className="w-full flex justify-end pt-2">
          {/* Safe recovery button if system biometrics are unresponsive */}
          <button
            type="button"
            onClick={handleEmergencyBypass}
            className="text-[11px] text-slate-500 hover:text-slate-300 underline underline-offset-4 cursor-pointer"
          >
            Bypass Lock
          </button>
        </div>

        <div className="flex flex-col items-center text-center max-w-xs w-full">
          <div className="w-16 h-16 rounded-2xl bg-[#EA580C] flex items-center justify-center shadow-lg shadow-orange-500/30 mb-4">
            <Lock className="w-8 h-8 text-white"/>
          </div>
          <h2 className="text-xl font-black text-white">
            {profile.businessName || 'Apna Khata'}
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            {isPinActive ? 'Enter 4-Digit Store PIN' : 'Verify Device Security'}
          </p>

          {/* 4-PIN Indicators */}
          {isPinActive && (
            <div className="flex items-center justify-center gap-3 my-5">
              {[0, 1, 2, 3].map(i => (
                <div
                  key={i}
                  className={`w-3.5 h-3.5 rounded-full border-2 transition-all duration-150 ${
                    enteredPin.length > i
                      ? 'bg-[#EA580C] border-[#EA580C] scale-110 shadow-xs shadow-orange-500/50'
                      : 'border-slate-600 bg-slate-800'
                  }`}
                />
              ))}
            </div>
          )}

          {authError && (
            <div className="mb-4 p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/25 text-rose-300 text-xs flex items-center justify-center gap-1.5 w-full">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400"/>
              <span>{authError}</span>
            </div>
          )}

          {/* 3x4 Numeric Keypad for PIN */}
          {isPinActive ? (
            <>
              <div className={`grid grid-cols-3 gap-2.5 w-full max-w-[240px] mx-auto mt-1 ${cooldownSeconds > 0 ? 'opacity-40 pointer-events-none' : ''}`}>
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(num => (
                  <button
                    key={num}
                    type="button"
                    disabled={cooldownSeconds > 0}
                    onClick={() => handlePinDigitPress(num)}
                    className="h-13 rounded-2xl bg-slate-800/80 hover:bg-slate-700 active:scale-95 text-white font-bold text-xl shadow-xs border border-slate-700/60 flex items-center justify-center transition-all cursor-pointer"
                  >
                    {num}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={cooldownSeconds > 0}
                  onClick={() => setEnteredPin('')}
                  className="h-13 rounded-2xl bg-slate-900/60 hover:bg-slate-800 text-slate-400 text-xs font-bold flex items-center justify-center cursor-pointer transition-all"
                >
                  Clear
                </button>
                <button
                  type="button"
                  disabled={cooldownSeconds > 0}
                  onClick={() => handlePinDigitPress('0')}
                  className="h-13 rounded-2xl bg-slate-800/80 hover:bg-slate-700 active:scale-95 text-white font-bold text-xl shadow-xs border border-slate-700/60 flex items-center justify-center transition-all cursor-pointer"
                >
                  0
                </button>
                <button
                  type="button"
                  disabled={cooldownSeconds > 0}
                  onClick={handlePinBackspace}
                  className="h-13 rounded-2xl bg-slate-900/60 hover:bg-slate-800 text-slate-300 flex items-center justify-center cursor-pointer transition-all active:scale-95"
                  aria-label="Backspace"
                >
                  <Delete className="w-5 h-5 text-slate-400" />
                </button>
              </div>

              {/* Forgot PIN Recovery Link */}
              <button
                type="button"
                onClick={() => setShowRecoveryModal(true)}
                className="mt-4 text-xs font-bold text-orange-400 hover:text-orange-300 underline underline-offset-4 cursor-pointer transition-colors"
              >
                Forgot PIN?
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleAuthenticate}
              className="mt-6 w-full py-3.5 bg-[#EA580C] hover:bg-[#F97316] text-white text-sm font-black rounded-xl active:scale-95 transition-all shadow-lg shadow-orange-500/25 flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4"/>
              <span>Unlock Apna Khata</span>
            </button>
          )}
        </div>

        <div className="text-[10px] text-slate-500 font-medium pb-2">
          Protected by Store Security &bull; Offline Storage
        </div>

        {/* PIN Recovery Modal */}
        {showRecoveryModal && (
          <PinRecoveryModal
            isOpen={showRecoveryModal}
            onClose={() => setShowRecoveryModal(false)}
            onSuccess={() => {
              setShowRecoveryModal(false);
              setIsAuthenticated(true);
              setCooldownSeconds(0);
              setFailedAttempts(0);
              setAuthError(null);
              try {
                localStorage.removeItem('ak_pin_failed_attempts');
                localStorage.removeItem('ak_pin_cooldown_until');
              } catch {
                // Ignore storage errors
              }
              reloadData();
            }}
          />
        )}
      </div>
      </>
    );
  }

  const activeCustomer = selectedCustomer || customers.find(c => !c.is_system_walkin && c.id !== 'SYS_WALKIN_CASH') || customers[0] || null;

  return (
    <div className="min-h-screen w-full bg-[#F8FAFC] text-[#0F172A] flex font-['Inter',sans-serif] select-none antialiased">
      {/* Cold Session Splash Overlay */}
      <SplashOverlay />

      {/* System Low Stock Toast */}
      <NotificationToast onNavigateToStock={() => setCurrentView('stock')} />

      {/* ======================================================== */}
      {/* DESKTOP PERSISTENT LEFT SIDEBAR                          */}
      {/* ======================================================== */}
      <aside className="flex w-64 flex-col fixed inset-y-0 z-30 bg-white border-r border-[#E2E8F0] shadow-xs">
        {/* Store Brand Header */}
        <div className="p-5 border-b border-slate-100 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#EA580C] flex items-center justify-center text-white font-black shrink-0 shadow-sm shadow-orange-500/30">
            <BookOpen className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="font-extrabold text-base tracking-tight text-[#0F172A] truncate">
              {profile.businessName || 'Apna Khata'}
            </h1>
            <p className="text-[11px] text-[#64748B] truncate">
              {profile.ownerName ? `Prop: ${profile.ownerName}` : 'Digital Ledger'}
            </p>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 p-3.5 space-y-1">
          {[
            { id: 'dashboard', label: 'Dashboard', icon: Home, badge: 0 },
            { id: 'customers', label: 'Customers', icon: Users, badge: customers.filter(c => c.netBalance > 0).length, badgeColor: 'bg-rose-500 text-white' },
            { id: 'stock', label: 'Stock / Inventory', icon: Package, badge: products.filter(p => p.stock <= (p.minStockAlert ?? p.minThreshold ?? 5)).length, badgeColor: 'bg-amber-500 text-white' },
            { id: 'reports', label: 'Reports & Tax', icon: FileBarChart, badge: LocalKhataStorage.checkAutoBackupNeeded() ? '!' : 0, badgeColor: 'bg-amber-500 text-white' },
            { id: 'settings', label: 'Store Settings', icon: Settings, badge: 0 },
          ].map(item => {
            const Icon = item.icon;
            const isActive = currentView === item.id || (item.id === 'customers' && currentView === 'customer-detail');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'customers') {
                    setCurrentView('customers');
                  } else {
                    setCurrentView(item.id as any);
                  }
                }}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                  isActive
                    ? 'bg-orange-50 text-[#EA580C] shadow-xs'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Icon className={`w-4 h-4 ${isActive ? 'text-[#EA580C]' : 'text-slate-400'}`} />
                  <span>{item.label}</span>
                </div>
                {item.badge !== 0 && (
                  <span className={`text-[10px] font-black px-1.5 py-0.2 rounded-full ${item.badgeColor || 'bg-slate-200 text-slate-700'}`}>
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Footer / Lock & Exit App Buttons */}
        <div className="p-3 border-t border-slate-200/80 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleLockScreen}
              className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-slate-700 hover:text-slate-900 bg-slate-50 hover:bg-orange-50 hover:border-orange-200 border border-slate-200/80 text-xs font-bold transition-all cursor-pointer shadow-2xs"
              title="Lock Screen (Ctrl+L)"
            >
              <Lock className="w-3.5 h-3.5 text-slate-500" />
              <span>Lock</span>
            </button>
            <button
              type="button"
              onClick={handleExitApp}
              className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-rose-600 hover:text-rose-700 bg-rose-50/60 hover:bg-rose-100/70 border border-rose-200/60 text-xs font-bold transition-all cursor-pointer shadow-2xs"
              title="Exit Application"
            >
              <LogOut className="w-3.5 h-3.5 text-rose-500" />
              <span>Exit</span>
            </button>
          </div>
          <div className="px-2 pt-0.5 text-[10px] text-slate-400 font-medium flex items-center justify-between">
            <span>100% Offline Ledger</span>
            <span className="text-emerald-600 font-semibold flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block"></span>
              Protected
            </span>
          </div>
        </div>
      </aside>

      {/* ======================================================== */}
      {/* MAIN CONTENT AREA (Full Desktop Width with pl-64)        */}
      {/* ======================================================== */}
      <div className="flex-1 pl-64 flex flex-col min-w-0 min-h-screen">
        {/* Main Screen Router */}
        <main className="flex-1 w-full flex flex-col pb-12 bg-[#F8FAFC]">
          {LocalKhataStorage.isDemoMode() && (
            <DemoModeBanner onWipeComplete={reloadData} />
          )}

          {currentView === 'dashboard' && (
            <div className="w-full flex-1 p-6">
              <Dashboard
                customers={customers}
                totalDue={stats.totalPendingDue}
                totalReceived={stats.totalReceivedToday}
                activeFilter={activeFilter}
                onFilterChange={setActiveFilter}
                onSelectCustomer={handleSelectCustomer}
                onAddCustomerClick={() => handleOpenCustomerModal(null)}
                onQuickTransactionClick={(cust, type) =>
                  handleOpenTransactionModal(type, cust)
                }
                onNavigateToStock={() => setCurrentView('stock')}
                onNavigateToReports={() => setCurrentView('reports')}
                onNavigateToBusinessSettings={() => setCurrentView('business-settings')}
                onOpenGlobalSearch={() => setCurrentView('global-search')}
                onOpenUpiQr={handleOpenUpiModal}
                onNavigateToCustomers={() => setCurrentView('customers')}
                onRefreshData={reloadData}
                profile={profile}
              />
            </div>
          )}

          {currentView === 'customers' && (
            <div className="w-full flex-1 p-6">
              <CustomersScreen
                customers={customers}
                onSelectCustomer={cust => setSelectedCustomer(cust)}
                onAddCustomerClick={() => handleOpenCustomerModal(null)}
                onQuickTransactionClick={(cust, type) =>
                  handleOpenTransactionModal(type, cust)
                }
                profile={profile}
                onRefresh={reloadData}
                onEditCustomer={cust => handleOpenCustomerModal(cust)}
              />
            </div>
          )}

          {currentView === 'customer-detail' && selectedCustomer && (
            <div className="w-full flex-1 p-6">
              <CustomerDetailView
                customer={selectedCustomer}
                profile={profile}
                onBack={() => setCurrentView('customers')}
                onRefresh={reloadData}
                onOpenTransactionModal={type => handleOpenTransactionModal(type)}
                onEditCustomer={cust => handleOpenCustomerModal(cust)}
              />
            </div>
          )}

          {currentView === 'stock' && (
            <div className="w-full flex-1 p-6">
              <StockScreen
                products={products}
                onBack={() => setCurrentView('dashboard')}
                onRefresh={reloadData}
                currencySymbol={profile.currencySymbol || '₹'}
              />
            </div>
          )}

          {currentView === 'reports' && (
            <div className="w-full flex-1">
              <ReportsBackupScreen
                customers={customers}
                transactions={transactions}
                products={products}
                profile={profile}
                onBack={() => setCurrentView('dashboard')}
                onRefresh={reloadData}
              />
            </div>
          )}

          {(currentView === 'settings' || currentView === 'business-settings') && (
            <div className="w-full flex-1">
              <SettingsScreen
                profile={profile}
                onProfileUpdated={updated => {
                  setProfile(updated);
                  reloadData();
                }}
                onRefreshAllData={reloadData}
                onBack={() => setCurrentView('dashboard')}
              />
            </div>
          )}

          {currentView === 'global-search' && (
            <div className="w-full flex-1 p-6 max-w-4xl mx-auto">
              <GlobalSearchScreen
                onBack={() => setCurrentView('dashboard')}
                onSelectCustomer={handleSelectCustomer}
                onSelectProduct={() => setCurrentView('stock')}
                currencySymbol={profile.currencySymbol || '₹'}
              />
            </div>
          )}
        </main>
      </div>

      {/* ----------------- MODALS & POPUPS ----------------- */}

      {/* Customer Add / Edit Modal */}
      {customerModalState.isOpen && (
        <CustomerModal
          customerToEdit={customerModalState.customerToEdit}
          onClose={() => setCustomerModalState({ isOpen: false, customerToEdit: null })}
          onSuccess={handleCustomerSuccess}
        />
      )}

      {/* Seller / Supplier Add / Edit Modal */}
      {supplierModalState.isOpen && (
        <SupplierModal
          supplierToEdit={supplierModalState.supplierToEdit}
          onClose={() => setSupplierModalState({ isOpen: false, supplierToEdit: null })}
          onSuccess={handleSupplierSuccess}
        />
      )}

      {/* Transaction Modal (Gave / Got) */}
      {txModalState.isOpen && txModalState.customer && (
        <TransactionModal
          customer={txModalState.customer}
          type={txModalState.type}
          products={products}
          onClose={() => setTxModalState({ isOpen: false, customer: null, type: 'UDHAAR' })}
          onSuccess={handleTransactionSuccess}
        />
      )}

      {/* Store UPI QR Modal */}
      {showStoreQrModal && (
        <UpiPaymentQrModal
          profile={profile}
          onClose={() => setShowStoreQrModal(false)}
        />
      )}

      {/* 7-Day Auto-Backup Reminder */}
      {showAutoBackupPrompt && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-overlay">
          <div className="bg-white rounded-xl max-w-sm w-full p-6 text-slate-900 shadow-2xl space-y-4 border border-slate-200 animate-sheet-up">
            <div className="w-12 h-12 rounded-2xl bg-amber-100 border border-amber-300 text-amber-700 flex items-center justify-center mx-auto">
              <Database className="w-6 h-6" />
            </div>
            <div className="text-center">
              <h3 className="text-lg font-black text-slate-900">7-Day Backup Reminder</h3>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                Save an encrypted backup copy now to preserve customer passbooks and inventory records.
              </p>
            </div>
            <div className="space-y-2 pt-2">
              <button
                onClick={handleExecuteAutoBackup}
                className="w-full py-3 rounded-xl bg-[#EA580C] hover:bg-[#F97316] text-white font-black text-xs flex items-center justify-center gap-2 shadow-md shadow-orange-500/20 active:scale-98 transition-all"
              >
                <Download className="w-4 h-4" />
                <span>Save Backup File Now</span>
              </button>
              <button
                onClick={() => setShowAutoBackupPrompt(false)}
                className="w-full py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:text-slate-900 text-xs font-bold transition-colors"
              >
                Remind Me Later
              </button>
            </div>
          </div>
        </div>
      )}

      {/* First-Run Store Onboarding Modal */}
      {showStoreOnboarding && (
        <StoreOnboardingModal
          onComplete={() => {
            setShowStoreOnboarding(false);
            reloadData();
          }}
        />
      )}

      {/* Vault Auto-Recovery Notification */}
      {vaultToast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-emerald-700 text-white px-4 py-2.5 rounded-2xl shadow-xl text-xs font-bold flex items-center gap-2 border border-emerald-500 animate-in fade-in duration-200">
          <ShieldCheck className="w-4 h-4 text-emerald-200 shrink-0" />
          <span>{vaultToast}</span>
        </div>
      )}

      {/* General Floating Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-[#0F172A] text-white px-4 py-2.5 rounded-2xl shadow-xl text-xs font-bold flex items-center gap-2 border border-slate-700 animate-in fade-in duration-200">
          <AlertCircle className="w-4 h-4 text-orange-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
