import React, { useState } from 'react';
import {
  ArrowLeft,
  Package,
  Plus,
  Minus,
  Search,
  AlertTriangle,
  Download,
  Trash2,
  Edit2,
  ScanBarcode,
  Barcode,
  Building2,
  BarChart3,
  X,
  Eye,
  EyeOff,
  MessageCircle,
} from 'lucide-react';
import { Product } from '../types';
import { LocalKhataStorage } from '../services/storage';
import { useDebouncedValue, useScalablePagedList } from '../hooks/useScalableList';
import { toPaise, fromPaise, subtractPaise } from '../utils/currencyMath';
import { exportProductsToCsv } from '../services/csvReport';
import { SupplierKhataScreen } from './SupplierKhataScreen';
import { ExportFormatModal } from './ExportFormatModal';
import { CsvExportService } from '../services/csvExport';
import { generateInventoryPdf } from '../services/pdfReport';
import { UnifiedSegmentedTabBar } from './UnifiedSegmentedTabBar';
import { ConfirmActionModal } from './ConfirmActionModal';
import { i18n } from '../services/i18n';

interface StockScreenProps {
  products: Product[];
  onBack: () => void;
  onRefresh: () => void;
  currencySymbol: string;
}

export const StockScreen: React.FC<StockScreenProps> = ({
  products,
  onBack,
  onRefresh,
  currencySymbol,
}) => {
  // Navigation sub-tab: Store Inventory vs Supplier Khata
  const [activeSubTab, setActiveSubTab] = useState<'PRODUCTS' | 'SUPPLIERS'>('PRODUCTS');
  const [isCounterPrivacyOn, setIsCounterPrivacyOn] = useState(() => LocalKhataStorage.getCounterPrivacyMode());

  React.useEffect(() => {
    const handlePrivacyChange = () => {
      setIsCounterPrivacyOn(LocalKhataStorage.getCounterPrivacyMode());
    };
    window.addEventListener('khata-privacy-mode-changed', handlePrivacyChange);
    return () => window.removeEventListener('khata-privacy-mode-changed', handlePrivacyChange);
  }, []);

  const toggleCounterPrivacy = () => {
    const nextVal = !isCounterPrivacyOn;
    setIsCounterPrivacyOn(nextVal);
    LocalKhataStorage.setCounterPrivacyMode(nextVal);
  };

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 250);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [confirmModalConfig, setConfirmModalConfig] = useState<{
    isOpen: boolean;
    title: string;
    description: string;
    confirmLabel?: string;
    isDestructive?: boolean;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    description: '',
    onConfirm: () => {},
  });
  const [showBarcodeScanner, setShowBarcodeScanner] = useState(false);
  const [barcodeInput, setBarcodeInput] = useState('');

  // Form states
  const [name, setName] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [stock, setStock] = useState('');
  const [minThreshold, setMinThreshold] = useState('5');
  const [unit, setUnit] = useState('pkt');
  const [barcode, setBarcode] = useState('');

  const {
    items: pagedDbProducts,
    hasMore: hasMoreProducts,
    isLoading: isLoadingProducts,
    loadMore: loadMoreProducts,
    sentinelRef: productSentinelRef,
  } = useScalablePagedList<Product>(
    async (offset, limit) => {
      return LocalKhataStorage.getProductsPage({
        offset,
        limit,
        searchQuery: debouncedSearch,
      });
    },
    [debouncedSearch, products.length],
    50
  );

  const filteredProducts = (pagedDbProducts.length > 0 || debouncedSearch ? pagedDbProducts : products).filter(
    p =>
      p.name.toLowerCase().includes(debouncedSearch.toLowerCase().trim()) ||
      (p.barcode && p.barcode.includes(debouncedSearch.trim()))
  );

  const handleAdjustStock = (prodId: string, delta: number) => {
    LocalKhataStorage.adjustProductStock(prodId, delta);
    onRefresh();
  };

  const handleDeleteProduct = (prodId: string) => {
    setConfirmModalConfig({
      isOpen: true,
      title: 'Delete Stock Item?',
      description: 'Are you sure you want to delete this item from your stock inventory? This action cannot be undone.',
      confirmLabel: 'Delete',
      isDestructive: true,
      onConfirm: () => {
        LocalKhataStorage.deleteProduct(prodId);
        onRefresh();
      },
    });
  };

  const handleOpenAdd = () => {
    setEditingProduct(null);
    setName('');
    setSellingPrice('');
    setCostPrice('');
    setStock('');
    setMinThreshold('5');
    setUnit('pkt');
    setBarcode('');
    setShowAddModal(true);
  };

  const handleOpenEdit = (p: Product) => {
    setEditingProduct(p);
    setName(p.name);
    setSellingPrice(p.sellingPrice.toString());
    setCostPrice(p.costPrice ? p.costPrice.toString() : '');
    setStock(p.stock.toString());
    setMinThreshold(
      p.minStockAlert ? p.minStockAlert.toString() : p.minThreshold ? p.minThreshold.toString() : '5'
    );
    setUnit(p.unit);
    setBarcode(p.barcode || '');
    setShowAddModal(true);
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const sPrice = parseFloat(sellingPrice) || 0;
    const cPrice = parseFloat(costPrice) || 0;
    const pStock = parseInt(stock) || 0;
    const mThreshold = parseInt(minThreshold) || 5;

    if (!name.trim()) return;

    if (editingProduct) {
      LocalKhataStorage.updateProduct(editingProduct.id, {
        name: name.trim(),
        sellingPrice: sPrice,
        costPrice: cPrice,
        stock: pStock,
        minThreshold: mThreshold,
        minStockAlert: mThreshold,
        unit,
        barcode: barcode.trim() || undefined,
      });
    } else {
      LocalKhataStorage.addProduct({
        name: name.trim(),
        sellingPrice: sPrice,
        costPrice: cPrice,
        stock: pStock,
        minThreshold: mThreshold,
        minStockAlert: mThreshold,
        unit,
        barcode: barcode.trim() || undefined,
      });
    }

    setShowAddModal(false);
    onRefresh();
  };

  const handleBarcodeSearch = (scannedCode: string) => {
    setSearch(scannedCode);
    setShowBarcodeScanner(false);
  };

  const getProductThreshold = (p: Product) => p.minStockAlert ?? p.minThreshold ?? 5;
  const lowStockCount = products.filter(
    p => p.stock > 0 && p.stock <= getProductThreshold(p)
  ).length;
  const outOfStockCount = products.filter(p => p.stock === 0).length;
  const suppliersCount = LocalKhataStorage.getSuppliers().length;

  const handleSendReorderWhatsApp = () => {
    const lowItems = products.filter(
      p => p.stock === 0 || p.stock <= getProductThreshold(p)
    );
    if (lowItems.length === 0) return;

    const profile = LocalKhataStorage.getBusinessProfile();
    const dateStr = new Date().toLocaleDateString('en-IN');
    const lines = lowItems.map((p, i) => {
      const status = p.stock === 0 ? 'OUT OF STOCK' : 'LOW STOCK';
      return `${i + 1}. *${p.name}* — Remaining: ${p.stock} ${p.unit} [${status}] (Alert limit: ${getProductThreshold(p)})`;
    });

    const message = `*📦 STOCK REORDER LIST - ${profile.businessName || 'Store'}*\nDate: ${dateStr}\n\nThe following ${lowItems.length} items are low or out of stock:\n\n${lines.join('\n')}\n\nPlease confirm availability and dispatch schedule. Thank you!`;

    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank');
  };

  // If user selected Supplier Khata tab, show dedicated module with clean standard scaffold
  if (activeSubTab === 'SUPPLIERS') {
    return (
      <SupplierKhataScreen
        onBack={() => setActiveSubTab('PRODUCTS')}
        profile={LocalKhataStorage.getBusinessProfile()}
        currencySymbol={currencySymbol}
      />
    );
  }

  return (
    <div className="flex flex-col h-full bg-[#F8FAFC] min-h-[calc(100vh-140px)] pb-32 relative">
      {/* ======================================================== */}
      {/* 1. REFACTORED CLEAN 2-TIER TOP APP BAR (NO OVERFLOW)     */}
      {/* ======================================================== */}
      <div className="bg-white border-b border-[#E2E8F0] sticky top-0 z-30 shadow-[0_2px_8px_rgba(0,0,0,0.02)]">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          {/* Leading Back button and Screen Title Column */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0F172A] transition-colors"
              title="Back"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="flex flex-col">
              <h2 className="font-bold text-lg text-[#0F172A] leading-tight">
                {i18n.t('inventory_title')}
              </h2>
              <p className="text-xs text-[#64748B]">
                {products.length} items listed
                {lowStockCount > 0 && (
                  <span className="text-rose-700 font-bold ml-1.5">
                    • {lowStockCount} low stock
                  </span>
                )}
              </p>
        </div>
      </div>

          {/* Action Icons (Scan Barcode & Export CSV & Privacy Toggle & WhatsApp) */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Privacy Toggle */}
            <button
              type="button"
              onClick={toggleCounterPrivacy}
              className={`p-2 rounded-xl border text-xs font-semibold transition-all ${
                isCounterPrivacyOn
                  ? 'bg-amber-50 border-amber-300 text-amber-800'
                  : 'bg-[#F8FAFC] hover:bg-slate-100 text-[#0F172A] border-[#CBD5E1]'
              }`}
              title={isCounterPrivacyOn ? 'Counter Safe Mode (Profits Hidden)' : 'Hide Profit Margins'}
            >
              {isCounterPrivacyOn ? (
                <EyeOff className="w-4 h-4 text-amber-600" />
              ) : (
                <Eye className="w-4 h-4 text-[#0F172A]" />
              )}
            </button>

            {/* WhatsApp Reorder Button */}
            {(lowStockCount + outOfStockCount) > 0 && (
              <button
                type="button"
                onClick={handleSendReorderWhatsApp}
                title="Send Reorder List on WhatsApp"
                className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white transition-all flex items-center gap-1 text-xs font-bold active:scale-95 shadow-xs"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Reorder ({lowStockCount + outOfStockCount})</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowBarcodeScanner(true)}
              title="Scan Barcode"
              className="p-2 rounded-xl bg-[#F8FAFC] hover:bg-slate-100 text-[#0F172A] border border-[#CBD5E1] transition-all flex items-center gap-1.5 text-xs font-semibold active:scale-95"
            >
              <ScanBarcode className="w-4 h-4 text-[#0F172A]" />
              <span className="hidden sm:inline text-xs font-bold text-[#334155]">Scan</span>
            </button>

            <button
              type="button"
              onClick={() => setShowExportModal(true)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 shadow-xs active:scale-95 transition-all"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>{i18n.t('export_inventory')}</span>
            </button>
      </div>
    </div>
  </div>

      <div className="max-w-4xl mx-auto w-full px-4 pt-3.5 pb-6 space-y-3.5">
        {/* UnifiedSegmentedTabBar: guaranteed 14px clearance from AppBar divider */}
        <UnifiedSegmentedTabBar
          activeTabId={activeSubTab}
          onTabChange={id => setActiveSubTab(id as 'PRODUCTS' | 'SUPPLIERS')}
          tabs={[
            {
              id: 'PRODUCTS',
              label: `${i18n.t('store_products')} (${products.length})`,
              icon: <Package className="w-4 h-4" />,
            },
            {
              id: 'SUPPLIERS',
              label: `${i18n.t('vendor_dues')} (${suppliersCount})`,
              icon: <Building2 className="w-4 h-4" />,
            },
          ]}
        />

        {/* Search Bar */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search product name, unit, or barcode..."
            className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl bg-white border border-[#CBD5E1] shadow-xs focus:outline-none focus:ring-2 focus:ring-[#EA580C] font-medium text-[#0F172A] placeholder-[#64748B]"
          />
    </div>

        {/* ======================================================== */}
        {/* 2. PREMIUM FULL-WIDTH HORIZONTAL CARD LIST               */}
        {/* ======================================================== */}
        {filteredProducts.length === 0 ? (
          <div className="bg-white rounded-xl p-8 text-center border border-[#E2E8F0] shadow-xs">
            <Package className="w-12 h-12 text-[#94A3B8] mx-auto mb-2" />
            <h4 className="font-extrabold text-base text-[#0F172A]">
              {search ? 'No products match your search' : i18n.t('no_inventory')}
            </h4>
            <p className="text-xs text-[#64748B] mt-1">
              {search
                ? 'Try adjusting your search terms.'
                : 'Add items with selling prices, costs, and minimum stock alerts.'}
            </p>
            <button
              type="button"
              onClick={handleOpenAdd}
              className="mt-4 px-5 py-2.5 bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-extrabold rounded-xl shadow-md shadow-orange-500/20 active:scale-95 transition-all"
            >
              {i18n.t('add_product')}
            </button>
      </div>
        ) : (
          <div className="space-y-3">
            {filteredProducts.map((p, idx) => {
              const threshold = p.minStockAlert ?? p.minThreshold ?? 5;
              const isLowStock = p.stock <= threshold;
              const profitMargin = fromPaise(subtractPaise(toPaise(p.sellingPrice), toPaise(p.costPrice || 0)));
              const marginPercent =
                p.costPrice > 0 ? Math.round((profitMargin / p.costPrice) * 100) : 100;

              return (
                <div
                  key={p.id}
                  style={{ animationDelay: `${Math.min(idx * 30, 300)}ms` }}
                  className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E2E8F0] shadow-[0_2px_8px_rgba(0,0,0,0.02)] hover:border-[#CBD5E1] transition-all animate-slide-fade-up"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    {/* LEFT COLUMN: Product Meta, Pricing, Margin, SKU, Low Stock Pill */}
                    <div className="flex-1 min-w-0 space-y-1.5">
                      {/* Line 1: Full Product Title without premature ellipsis */}
                      <h3
                        className="font-bold text-base text-[#0F172A] leading-snug break-words"
                        title={p.name}
                      >
                        {p.name}
                      </h3>

                      {/* Line 2: Selling Price in bold Emerald paired with Cost Price and Margin */}
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-black text-[#10B981] bg-emerald-50 px-2.5 py-0.5 rounded-lg border border-emerald-200">
                          {currencySymbol}{p.sellingPrice} / {p.unit}
                        </span>
                        {p.costPrice > 0 && (
                          <span className="text-[#64748B] font-medium text-[11px]">
                            Cost: {isCounterPrivacyOn ? '••••' : `${currencySymbol}${p.costPrice}`} •{' '}
                            <strong className="text-emerald-700 font-bold">
                              Margin: {isCounterPrivacyOn ? '••••' : `+${currencySymbol}${profitMargin} (${marginPercent}%)`}
                            </strong>
                          </span>
                        )}
                  </div>

                      {/* Line 3: SKU barcode label (subtle muted slate #94A3B8) */}
                      {p.barcode && (
                        <div className="flex items-center gap-1.5 text-[11px] text-[#94A3B8] font-mono">
                          <Barcode className="w-3.5 h-3.5" />
                          <span>SKU: {p.barcode}</span>
                    </div>
                      )}

                      {/* Line 4 (Conditional): Clean pill badge for Low Stock */}
                      {isLowStock && (
                        <div className="pt-0.5">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#FEE2E2] text-[#991B1B] border border-red-200">
                            <span>⚠️ Low Stock: &le; {threshold} {p.unit}</span>
                          </span>
                    </div>
                      )}
                </div>

                    {/* RIGHT COLUMN: Symmetrical Action Stepper & Edit/Delete Buttons */}
                    <div className="flex flex-row sm:flex-col items-center sm:items-end justify-between gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                      {/* Edit and Delete Icons */}
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(p)}
                          className="p-1.5 text-[#64748B] hover:text-[#EA580C] hover:bg-orange-50 rounded-lg transition-colors"
                          title="Edit Product"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteProduct(p.id)}
                          className="p-1.5 text-[#64748B] hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          title="Delete Product"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                  </div>

                      {/* Symmetrical Horizontal Stepper (36x36 dp buttons) */}
                      <div className="flex items-center">
                        {/* Decrement Button */}
                        <button
                          type="button"
                          onClick={() => handleAdjustStock(p.id, -1)}
                          className="w-9 h-9 min-w-[36px] min-h-[36px] rounded-xl bg-[#F1F5F9] hover:bg-slate-200 active:scale-95 text-[#334155] flex items-center justify-center font-black transition-all"
                          title="Decrease Stock"
                        >
                          <Minus className="w-4 h-4 stroke-[2.5]" />
                        </button>

                        {/* Stock Count Pill */}
                        <div
                          className={`mx-2 px-3 py-1.5 rounded-xl border font-bold text-xs sm:text-sm text-center min-w-[68px] ${
                            isLowStock
                              ? 'bg-[#FEF2F2] border-[#FCA5A5] text-[#991B1B]'
                              : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#0F172A]'
                          }`}
                        >
                          {p.stock} {p.unit}
                    </div>

                        {/* Increment Button (+) */}
                        <button
                          type="button"
                          onClick={() => handleAdjustStock(p.id, 1)}
                          className="w-9 h-9 min-w-[36px] min-h-[36px] rounded-xl bg-[#ECFDF5] hover:bg-emerald-100 active:scale-95 text-[#059669] flex items-center justify-center font-black transition-all"
                          title="Increase Stock"
                        >
                          <Plus className="w-4 h-4 stroke-[2.5]" />
                        </button>
                  </div>
                </div>
              </div>
            </div>
              );
            })}
            <div ref={productSentinelRef} className="py-2 flex items-center justify-center">
              {hasMoreProducts && (
                <button
                  type="button"
                  disabled={isLoadingProducts}
                  onClick={() => void loadMoreProducts()}
                  className="px-4 py-1.5 rounded-xl bg-orange-50 text-[#EA580C] border border-orange-200 text-xs font-bold"
                >
                  {isLoadingProducts ? 'Loading...' : 'Load Next 50 Products'}
                </button>
              )}
            </div>
      </div>
        )}
  </div>

      {/* ======================================================== */}
      {/* 3. FLOATING ACTION BUTTON: ANCHORED INSIDE MAX-W-MD FRAME */}
      {/* ======================================================== */}
      <div className="fixed bottom-20 inset-x-0 z-30 flex justify-center pointer-events-none">
        <div className="w-full max-w-md relative flex justify-end px-4 pointer-events-none">
          <button
            type="button"
            onClick={handleOpenAdd}
            className="pointer-events-auto h-12 px-5 bg-[#EA580C] hover:bg-[#F97316] text-white text-xs font-black rounded-2xl shadow-lg shadow-orange-500/30 active:scale-95 transition-all flex items-center gap-2 border border-orange-400/30 cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>{i18n.t('add_product').replace(/^\+\s*/, '')}</span>
          </button>
        </div>
      </div>

      {/* Offline Barcode Scanner Modal */}
      {showBarcodeScanner && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-sm w-full p-6 text-slate-900 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                <ScanBarcode className="w-4 h-4 text-[#EA580C]" />
                Barcode Scanner
              </span>
              <button
                type="button"
                onClick={() => setShowBarcodeScanner(false)}
                className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center text-xs font-bold"
              >
                ✕
              </button>
        </div>

            <div className="p-4 bg-slate-50 border-2 border-dashed border-slate-300 rounded-2xl text-center space-y-2">
              <ScanBarcode className="w-12 h-12 text-[#EA580C] mx-auto animate-pulse" />
              <p className="text-xs text-slate-600 font-medium">
                Simulating camera viewfinder for 1D/2D EAN, UPC, and Code128 barcodes.
              </p>
        </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700">
                Or Enter Barcode / SKU Manually
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={barcodeInput}
                  onChange={e => setBarcodeInput(e.target.value)}
                  placeholder="e.g. 8901234567890"
                  className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (barcodeInput.trim()) {
                      handleBarcodeSearch(barcodeInput.trim());
                    }
                  }}
                  className="px-3 py-2 bg-[#EA580C] hover:bg-[#C2410C] text-white font-bold text-xs rounded-xl"
                >
                  Find
                </button>
          </div>
        </div>

            <div className="pt-2 border-t border-slate-100">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                Quick Sample Barcodes:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {products
                  .filter(p => p.barcode)
                  .slice(0, 3)
                  .map(p => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleBarcodeSearch(p.barcode!)}
                      className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[10px] font-mono text-slate-700"
                    >
                      {p.name.split(' ')[0]} ({p.barcode})
                    </button>
                  ))}
          </div>
        </div>
      </div>
    </div>
      )}

      {/* Add / Edit Product Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 text-[#0F172A] shadow-2xl space-y-4 animate-slide-fade-up">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-extrabold text-base text-[#0F172A]">
                {editingProduct ? 'Edit Stock Item' : 'Add New Stock Item'}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center text-xs font-bold"
              >
                ✕
              </button>
        </div>

            <form onSubmit={handleSaveProduct} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">
                  Product Name *
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="e.g. Whole Wheat Flour 5kg"
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#CBD5E1] font-semibold text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                />
          </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">
                    Selling Price ({currencySymbol}) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={sellingPrice}
                    onChange={e => setSellingPrice(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 text-sm rounded-xl border border-[#CBD5E1] text-[#0F172A] font-bold focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                  />
            </div>

                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">
                    Cost Price ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={costPrice}
                    onChange={e => setCostPrice(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 text-sm rounded-xl border border-[#CBD5E1] text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                  />
            </div>
          </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">
                    Initial Stock *
                  </label>
                  <input
                    type="number"
                    required
                    value={stock}
                    onChange={e => setStock(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 text-sm rounded-xl border border-[#CBD5E1] text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                  />
            </div>

                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">
                    Low Stock Alert Limit &le;
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={minThreshold}
                    onChange={e => setMinThreshold(e.target.value)}
                    placeholder="5"
                    className="w-full px-3 py-2 text-sm rounded-xl border border-[#CBD5E1] text-[#0F172A] font-bold focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">
                    Alerts at &le; this limit (Default: 5)
                  </span>
            </div>

                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">
                    Unit
                  </label>
                  <select
                    value={unit}
                    onChange={e => setUnit(e.target.value)}
                    className="w-full px-2 py-2 text-sm rounded-xl border border-[#CBD5E1] text-[#0F172A] bg-white focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                  >
                    <option value="pkt">pkt</option>
                    <option value="pcs">pcs</option>
                    <option value="kg">kg</option>
                    <option value="ltr">ltr</option>
                    <option value="bag">bag</option>
                    <option value="box">box</option>
                  </select>
            </div>
          </div>

              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">
                  Barcode / SKU (Optional)
                </label>
                <input
                  type="text"
                  value={barcode}
                  onChange={e => setBarcode(e.target.value)}
                  placeholder="e.g. 8901234567890"
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#CBD5E1] font-mono text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                />
          </div>

              <div className="pt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0F172A] font-bold text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-extrabold text-xs shadow-md shadow-orange-500/20 active:scale-95 transition-all"
                >
                  Save Product
                </button>
          </div>
            </form>
      </div>
    </div>
      )}

      {/* Universal Export Selection Modal (PDF vs CSV) */}
      {showExportModal && (
        <ExportFormatModal
          entityName="Store Inventory"
          entityType="INVENTORY"
          title="Export & Share Records"
          subtitle="Choose your preferred export format for Store Inventory"
          onSelectPdf={() => {
            const profile = LocalKhataStorage.getBusinessProfile();
            generateInventoryPdf(products, profile);
          }}
          onSelectCsv={() => {
            const profile = LocalKhataStorage.getBusinessProfile();
            CsvExportService.exportInventoryCsv(products, profile.businessName);
          }}
          onClose={() => setShowExportModal(false)}
        />
      )}

      {/* Stock Delete Confirmation Modal */}
      <ConfirmActionModal
        isOpen={confirmModalConfig.isOpen}
        title={confirmModalConfig.title}
        description={confirmModalConfig.description}
        confirmLabel={confirmModalConfig.confirmLabel}
        isDestructive={confirmModalConfig.isDestructive}
        onConfirm={confirmModalConfig.onConfirm}
        onClose={() => setConfirmModalConfig(prev => ({ ...prev, isOpen: false }))}
      />
</div>
  );
};
