import React, { useState, useMemo } from 'react';
import {
  Package,
  Plus,
  Minus,
  Search,
  AlertTriangle,
  Download,
  Trash2,
  Edit2,
  ScanBarcode,
  Building2,
  Table,
  LayoutGrid,
  CheckCircle2,
  TrendingUp,
  X,
  SlidersHorizontal,
  Eye,
  EyeOff,
  MessageCircle,
  Printer,
  Receipt,
} from 'lucide-react';
import { Product } from '../types';
import { LocalKhataStorage } from '../services/storage';
import { useDebouncedValue, useScalablePagedList } from '../hooks/useScalableList';
import { toPaise, fromPaise, subtractPaise } from '../utils/currencyMath';
import { SupplierKhataScreen } from './SupplierKhataScreen';
import { RecordPurchaseModal } from './RecordPurchaseModal';
import { CsvExportService } from '../services/csvExport';
import { generateInventoryPdf, generateMasterInventoryValuationPdf } from '../services/pdfReport';
import { ConfirmActionModal } from './ConfirmActionModal';
import { i18n } from '../services/i18n';

interface StockScreenProps {
  products: Product[];
  onBack: () => void;
  onRefresh: () => void;
  currencySymbol: string;
}

type StockFilterTab = 'ALL' | 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';
type SortOption = 'name' | 'stockAsc' | 'stockDesc' | 'margin';

export const StockScreen: React.FC<StockScreenProps> = ({
  products,
  onRefresh,
  currencySymbol,
}) => {
  // Navigation: Store Products vs Vendor Dues
  const [activeSubTab, setActiveSubTab] = useState<'PRODUCTS' | 'SUPPLIERS'>('PRODUCTS');
  const [showStats, setShowStats] = useState(true);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [filterTab, setFilterTab] = useState<StockFilterTab>('ALL');
  const [sortBy, setSortBy] = useState<SortOption>('name');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 250);
  const [isCounterPrivacyOn, setIsCounterPrivacyOn] = useState(() => LocalKhataStorage.getCounterPrivacyMode());
  const pageSize = 50;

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

  // Add/Edit Product Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  // Dedicated Record Stock Purchase Modal
  const [showRecordPurchaseModal, setShowRecordPurchaseModal] = useState(false);

  // Barcode Scanner Modal
  const [showBarcodeScanner, setShowBarcodeScanner] = useState(false);
  const [barcodeInput, setBarcodeInput] = useState('');

  // Confirmation Modal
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
    onConfirm: () => { },
  });

  // Form states
  const [name, setName] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [stock, setStock] = useState('');
  const [minThreshold, setMinThreshold] = useState('5');
  const [unit, setUnit] = useState('pkt');
  const [barcode, setBarcode] = useState('');

  const formatCurrency = (val: number) => {
    return i18n.formatAmount(val, currencySymbol);
  };

  // KPIs
  const totalProductsCount = products.length;
  const stockValuation = products.reduce(
    (acc, p) => acc + (p.stock || 0) * (p.costPrice || p.sellingPrice || 0),
    0
  );
  const totalUnitsInStock = products.reduce((acc, p) => acc + (p.stock || 0), 0);
  const estStockProfit = products.reduce((acc, p) => {
    const margin = Math.max(0, (p.sellingPrice || 0) - (p.costPrice || 0));
    return acc + (p.stock || 0) * margin;
  }, 0);

  // Counts for tabs (using custom minStockAlert limit)
  const getProductThreshold = (p: Product) => p.minStockAlert ?? p.minThreshold ?? 5;
  const inStockCount = products.filter(p => p.stock > getProductThreshold(p)).length;
  const lowStockCount = products.filter(p => p.stock > 0 && p.stock <= getProductThreshold(p)).length;
  const outOfStockCount = products.filter(p => p.stock === 0).length;
  const suppliersCount = LocalKhataStorage.getSuppliers().length;

  // Filtered & Sorted Products
  const {
    items: pagedDbProducts,
    totalCount: dbTotalProducts,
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
        lowStockOnly: filterTab === 'LOW_STOCK',
      });
    },
    [debouncedSearch, filterTab, products.length],
    pageSize
  );

  const filteredProducts = useMemo(() => {
    const source = pagedDbProducts.length > 0 || debouncedSearch ? pagedDbProducts : products;
    return source
      .filter(p => {
        const threshold = getProductThreshold(p);
        if (filterTab === 'IN_STOCK' && p.stock <= threshold) return false;
        if (filterTab === 'LOW_STOCK' && (p.stock <= 0 || p.stock > threshold)) return false;
        if (filterTab === 'OUT_OF_STOCK' && p.stock !== 0) return false;

        const q = debouncedSearch.toLowerCase().trim();
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.unit.toLowerCase().includes(q) ||
          (p.barcode && p.barcode.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (sortBy === 'stockAsc') return a.stock - b.stock;
        if (sortBy === 'stockDesc') return b.stock - a.stock;
        if (sortBy === 'margin') {
          const marginA = subtractPaise(toPaise(a.sellingPrice), toPaise(a.costPrice));
          const marginB = subtractPaise(toPaise(b.sellingPrice), toPaise(b.costPrice));
          return marginB - marginA;
        }
        return a.name.localeCompare(b.name);
      });
  }, [pagedDbProducts, products, filterTab, debouncedSearch, sortBy]);

  const paginatedProducts = filteredProducts;

  const handleAdjustStock = (prodId: string, delta: number) => {
    LocalKhataStorage.adjustProductStock(prodId, delta);
    onRefresh();
  };

  const handleDeleteProduct = (prodId: string) => {
    setConfirmModalConfig({
      isOpen: true,
      title: 'Delete Stock Item?',
      description: 'Are you sure you want to delete this item? It will be moved to the 30-day Recycle Bin.',
      confirmLabel: 'Delete Item',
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

  const handlePrintBarcode = (prod: Product) => {
    const printWindow = window.open('', '_blank', 'width=420,height=440');
    if (!printWindow) return;
    const storeProfile = LocalKhataStorage.getBusinessProfile();
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Barcode Label - ${prod.name}</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, monospace; text-align: center; padding: 24px 16px; margin: 0; color: #0F172A; }
            .name { font-size: 15px; font-weight: 800; margin-bottom: 6px; }
            .barcode-box { font-size: 26px; letter-spacing: 5px; font-family: monospace; border: 1.5px dashed #CBD5E1; border-radius: 8px; padding: 14px; margin: 12px auto; max-width: 280px; background: #F8FAFC; font-weight: bold; }
            .price { font-size: 16px; font-weight: 800; color: #EA580C; margin-top: 6px; }
            .store { font-size: 11px; color: #64748B; margin-top: 4px; font-weight: 600; }
            .print-btn { margin-top: 18px; padding: 8px 18px; background: #EA580C; color: #fff; border: none; border-radius: 8px; font-weight: bold; cursor: pointer; }
            @media print { .print-btn { display: none; } }
          </style>
        </head>
        <body>
          <div class="name">${prod.name}</div>
          <div class="barcode-box">||||| ${prod.barcode || prod.id.slice(-8).toUpperCase()} |||||</div>
          <div class="price">MRP: ₹${prod.sellingPrice} / ${prod.unit}</div>
          <div class="store">${storeProfile.businessName || 'Apna Khata Store'}</div>
          <button class="print-btn" onclick="window.print()">Print Label</button>
          <script>setTimeout(() => window.print(), 350);</script>
        </body>
      </html>
    `);
    printWindow.document.close();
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

  const handleSendReorderWhatsApp = () => {
    const lowItems = products.filter(
      p => p.stock === 0 || p.stock <= (p.minStockAlert ?? p.minThreshold ?? 5)
    );
    if (lowItems.length === 0) return;

    const profile = LocalKhataStorage.getBusinessProfile();
    const dateStr = new Date().toLocaleDateString('en-IN');
    const lines = lowItems.map((p, i) => {
      const status = p.stock === 0 ? 'OUT OF STOCK' : 'LOW STOCK';
      return `${i + 1}. *${p.name}* — Remaining: ${p.stock} ${p.unit} [${status}] (Alert limit: ${p.minStockAlert ?? p.minThreshold ?? 5})`;
    });

    const message = `*📦 STOCK REORDER LIST - ${profile.businessName || 'Store'}*\nDate: ${dateStr}\n\nThe following ${lowItems.length} items are low or out of stock:\n\n${lines.join('\n')}\n\nPlease confirm availability and dispatch schedule. Thank you!`;

    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank');
  };

  const handleExportCsv = () => {
    const profile = LocalKhataStorage.getBusinessProfile();
    CsvExportService.exportInventoryCsv(products, profile.businessName);
  };

  const handleExportPdf = async () => {
    const profile = LocalKhataStorage.getBusinessProfile();
    await generateInventoryPdf(products, profile);
  };

  const handleExportValuationPdf = async () => {
    const profile = LocalKhataStorage.getBusinessProfile();
    await generateMasterInventoryValuationPdf(products, profile);
  };

  // If user selected Vendor Dues tab, show SupplierKhataScreen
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
    <div className="w-full space-y-6 pb-16 font-['Inter',sans-serif]">
      {/* ======================================================== */}
      {/* 1. TOP HEADER BAR                                        */}
      {/* ======================================================== */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        {/* Left: Title + Subtitle + Segmented View Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-bold text-slate-900 tracking-tight">Stock &amp; Inventory</h1>
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-orange-100 text-[#EA580C]">
                {products.length} Items Listed
              </span>
            </div>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              Real-time stock valuation, unit pricing, margins &amp; alerts
            </p>
          </div>

          {/* Segmented View Switcher */}
          <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 self-start sm:self-center">
            <button
              type="button"
              onClick={() => setActiveSubTab('PRODUCTS')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${activeSubTab === 'PRODUCTS'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
                }`}
            >
              <Package className="w-3.5 h-3.5 text-[#EA580C]" />
              <span>Store Products ({products.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('SUPPLIERS')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${(activeSubTab as string) === 'SUPPLIERS'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
                }`}
            >
              <Building2 className="w-3.5 h-3.5 text-blue-600" />
              <span>Vendor Dues ({suppliersCount})</span>
            </button>
          </div>
        </div>

        {/* Right Controls: Toolbar + WhatsApp Reorder + Add Product */}
        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Counter Safe Privacy Toggle */}
          <button
            type="button"
            onClick={toggleCounterPrivacy}
            className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${isCounterPrivacyOn
                ? 'bg-amber-50 border-amber-300 text-amber-800 shadow-2xs'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            title={
              isCounterPrivacyOn
                ? 'Counter Safe Mode (Profits Hidden) - Tap to reveal'
                : 'Counter Privacy: Hide Purchase Costs & Profit Margins from customer sight'
            }
          >
            {isCounterPrivacyOn ? (
              <>
                <EyeOff className="w-3.5 h-3.5 text-amber-600" />
                <span>Profits Hidden</span>
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5 text-slate-500" />
                <span>Hide Profits</span>
              </>
            )}
          </button>

          {/* Export Stock Audit PDF */}
          <button
            type="button"
            onClick={handleExportPdf}
            className="px-3 py-2 rounded-xl border border-orange-200 bg-orange-50/70 hover:bg-orange-100 text-[#EA580C] text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer"
            title="Export Stock Status Audit PDF"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Stock PDF</span>
          </button>

          {/* Export Master Valuation PDF */}
          <button
            type="button"
            onClick={handleExportValuationPdf}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer"
            title="Export Master Product Valuation PDF"
          >
            <Download className="w-3.5 h-3.5 text-[#EA580C]" />
            <span>Valuation PDF</span>
          </button>

          {/* Export CSV */}
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer"
            title="Export Inventory as CSV"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>Export CSV</span>
          </button>

          {/* 1-Click WhatsApp Reorder List (Visible if low or out of stock items exist) */}
          {(lowStockCount + outOfStockCount) > 0 && (
            <button
              type="button"
              onClick={handleSendReorderWhatsApp}
              className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-all active:scale-95 cursor-pointer"
              title="Send stock reorder list to supplier via WhatsApp"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp Reorder ({lowStockCount + outOfStockCount})</span>
            </button>
          )}

          {/* Record Stock Purchase (Inward Bill) */}
          <button
            type="button"
            onClick={() => setShowRecordPurchaseModal(true)}
            className="px-3.5 py-2 rounded-xl border border-orange-200 bg-orange-50/70 hover:bg-orange-100/90 text-[#EA580C] text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-all active:scale-95 cursor-pointer"
            title="Record Stock Purchase from Wholesaler (Inward Bill)"
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>+ Record Stock Purchase</span>
          </button>

          {/* Primary + Add New Product */}
          <button
            type="button"
            onClick={handleOpenAdd}
            className="px-4 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-bold flex items-center gap-1.5 shadow-xs shadow-orange-500/20 active:scale-95 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>+ Add New Product</span>
          </button>
        </div>
      </div>

      {/* ======================================================== */}
      {/* 2. 4-COLUMN KPI SUMMARY CARDS (Collapsible)              */}
      {/* ======================================================== */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Inventory Health Overview
          </span>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-500 cursor-pointer select-none">
            <span>Show Statistics</span>
            <input
              type="checkbox"
              checked={showStats}
              onChange={e => setShowStats(e.target.checked)}
              className="sr-only"
            />
            <div
              className={`w-9 h-5 rounded-full transition-colors relative ${showStats ? 'bg-[#EA580C]' : 'bg-slate-300'
                }`}
            >
              <div
                className={`w-4 h-4 rounded-full bg-white absolute top-0.5 transition-transform ${showStats ? 'left-4.5' : 'left-0.5'
                  }`}
              />
            </div>
          </label>
        </div>

        {showStats && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-in fade-in duration-200">
            {/* Card 1: Total Products */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                  Total Products
                </span>
                <div className="text-2xl font-black text-slate-900 mt-1">
                  {totalProductsCount}
                </div>
                <span className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1 mt-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" />
                  Cataloged & Active
                </span>
              </div>
              <div className="w-11 h-11 rounded-xl bg-orange-50 text-[#EA580C] flex items-center justify-center">
                <Package className="w-5 h-5" />
              </div>
            </div>

            {/* Card 2: Stock Valuation */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                  Stock Valuation
                </span>
                <div className="text-2xl font-black text-slate-900 mt-1">
                  {formatCurrency(stockValuation)}
                </div>
                <span className="text-[11px] text-slate-500 font-medium mt-1 block">
                  Based on cost & selling price
                </span>
              </div>
              <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            </div>

            {/* Card 3: Units in Stock */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                  Units in Stock
                </span>
                <div className="text-2xl font-black text-slate-900 mt-1">
                  {totalUnitsInStock}
                </div>
                <span className="text-[11px] text-slate-500 font-medium mt-1 block">
                  Across all units & categories
                </span>
              </div>
              <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <SlidersHorizontal className="w-5 h-5" />
              </div>
            </div>

            {/* Card 4: Est. Stock Profit */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                  Est. Stock Profit
                </span>
                <div className="text-2xl font-black text-emerald-700 mt-1">
                  {isCounterPrivacyOn ? '••••' : formatCurrency(estStockProfit)}
                </div>
                <span className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1 mt-1">
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span>Potential gross margin</span>
                </span>
              </div>
              <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <TrendingUp className="w-5 h-5" />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ======================================================== */}
      {/* 3. FILTER TABS & TABLE CONTROLS TOOLBAR                  */}
      {/* ======================================================== */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Left Status Filter Tabs with Live Counts */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {[
              { id: 'ALL' as const, label: 'All Products', count: totalProductsCount, dotColor: 'bg-slate-400' },
              { id: 'IN_STOCK' as const, label: 'In Stock', count: inStockCount, dotColor: 'bg-emerald-500' },
              { id: 'LOW_STOCK' as const, label: 'Low Stock', count: lowStockCount, dotColor: 'bg-amber-500' },
              { id: 'OUT_OF_STOCK' as const, label: 'Out of Stock', count: outOfStockCount, dotColor: 'bg-rose-500' },
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${filterTab === tab.id
                    ? 'bg-orange-50 text-[#EA580C] border border-orange-200 shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-100'
                  }`}
              >
                <span className={`w-2 h-2 rounded-full ${tab.dotColor}`} />
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${filterTab === tab.id
                      ? 'bg-orange-200/60 text-[#EA580C]'
                      : 'bg-slate-200 text-slate-600'
                    }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          {/* Right Controls: Search, View Mode, Sort By */}
          <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
            {/* Search */}
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search name, unit, or SKU..."
                className="w-full pl-9 pr-8 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-900 placeholder-slate-400 focus:bg-white focus:border-[#EA580C] outline-hidden transition-all"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-slate-400 hover:text-slate-700"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Sort Dropdown */}
            <select
              value={sortBy}
              onChange={e => setSortBy(e.target.value as SortOption)}
              className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 focus:bg-white focus:border-[#EA580C] outline-hidden cursor-pointer"
            >
              <option value="name">Sort: Name (A–Z)</option>
              <option value="stockAsc">Sort: Stock (Low to High)</option>
              <option value="stockDesc">Sort: Stock (High to Low)</option>
              <option value="margin">Sort: Highest Margin</option>
            </select>

            {/* View Mode Toggle */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${viewMode === 'table' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-900'
                  }`}
                title="Table View"
              >
                <Table className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${viewMode === 'cards' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-900'
                  }`}
                title="Cards View"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ======================================================== */}
      {/* 4. FULL-WIDTH PRODUCT DATA TABLE / CARD VIEW             */}
      {/* ======================================================== */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {filteredProducts.length === 0 ? (
          <div className="p-16 text-center text-slate-400 space-y-3">
            <Package className="w-12 h-12 mx-auto text-slate-300" />
            <h3 className="font-extrabold text-sm text-slate-800">
              {products.length === 0 ? 'No products in inventory' : 'No matching products found'}
            </h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              {products.length === 0
                ? 'Add your first inventory item with cost, selling price, and stock alerts.'
                : `No items matching "${search}". Try adjusting search terms or filters.`}
            </p>
            <button
              type="button"
              onClick={handleOpenAdd}
              className="mt-2 px-4 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer active:scale-95 transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>+ Add First Product</span>
            </button>
          </div>
        ) : viewMode === 'table' ? (
          <div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 font-semibold uppercase text-[11px] border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Product Name & Unit</th>
                    <th className="py-3 px-4">SKU / Code</th>
                    <th className="py-3 px-4 text-right">Selling Price</th>
                    <th className="py-3 px-4 text-right">Cost & Margin</th>
                    <th className="py-3 px-4 text-center">Current Stock</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedProducts.map(p => {
                    const threshold = p.minStockAlert ?? p.minThreshold ?? 5;
                    const isOutOfStock = p.stock === 0;
                    const isLowStock = p.stock > 0 && p.stock <= threshold;
                    const profitMargin = (p.sellingPrice || 0) - (p.costPrice || 0);
                    const marginPercent =
                      p.costPrice && p.costPrice > 0
                        ? Math.round((profitMargin / p.costPrice) * 100)
                        : 100;

                    const initial = p.name ? p.name.charAt(0).toUpperCase() : 'P';

                    return (
                      <tr key={p.id} className="hover:bg-orange-50/40 transition-colors group">
                        {/* Product Name & Unit */}
                        <td className="py-3.5 px-4 font-bold text-slate-900">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-orange-50 text-[#EA580C] font-black text-xs flex items-center justify-center shrink-0 border border-orange-100">
                              {initial}
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 truncate">
                                {p.name}
                              </div>
                              <span className="text-[11px] text-slate-400 font-medium">
                                Unit: {p.unit}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* SKU / Code */}
                        <td className="py-3.5 px-4 text-slate-600 font-mono text-[11px] whitespace-nowrap">
                          {p.barcode || '—'}
                        </td>

                        {/* Selling Price */}
                        <td className="py-3.5 px-4 text-right font-black text-slate-900 whitespace-nowrap">
                          {formatCurrency(p.sellingPrice)}
                          <span className="text-[10px] text-slate-400 font-normal ml-0.5">/{p.unit}</span>
                        </td>

                        {/* Cost & Margin */}
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="text-slate-500 font-medium text-[11px]">
                            Cost: {isCounterPrivacyOn ? '••••' : formatCurrency(p.costPrice || 0)}
                          </div>
                          <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {isCounterPrivacyOn ? '••••' : `+${formatCurrency(profitMargin)} (${marginPercent}%)`}
                          </span>
                        </td>

                        {/* Current Stock with Quick Inline +/- */}
                        <td className="py-3.5 px-4 text-center whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5 bg-slate-50 p-1 rounded-xl border border-slate-200">
                            <button
                              type="button"
                              onClick={() => handleAdjustStock(p.id, -1)}
                              disabled={p.stock <= 0}
                              className="w-6 h-6 rounded-lg bg-white hover:bg-slate-200 text-slate-700 flex items-center justify-center disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
                              title="Decrease stock by 1"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="px-2 font-black text-xs min-w-[32px] text-slate-900">
                              {p.stock}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleAdjustStock(p.id, 1)}
                              className="w-6 h-6 rounded-lg bg-white hover:bg-orange-50 text-[#EA580C] flex items-center justify-center cursor-pointer transition-colors shadow-2xs"
                              title="Increase stock by 1"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </td>

                        {/* Status Pill */}
                        <td className="py-3.5 px-4 text-center whitespace-nowrap">
                          {isOutOfStock ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 font-bold text-[11px]">
                              <span>Out of Stock</span>
                            </span>
                          ) : isLowStock ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-bold text-[11px]">
                              <span>Low Stock ({p.stock})</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-[11px]">
                              <span>In Stock</span>
                            </span>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleAdjustStock(p.id, 1)}
                              className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer shadow-2xs"
                              title="Quick Restock +1"
                            >
                              <Plus className="w-3 h-3 text-emerald-600" />
                              <span>+ Stock</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePrintBarcode(p)}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-all cursor-pointer"
                              title="Print Barcode Label"
                            >
                              <Printer className="w-3.5 h-3.5 text-slate-600" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(p)}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-orange-50 hover:text-[#EA580C] text-slate-700 border border-slate-200 transition-all cursor-pointer"
                              title="Edit Product"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteProduct(p.id)}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-rose-50 hover:text-rose-600 text-slate-700 border border-slate-200 transition-all cursor-pointer"
                              title="Delete Product"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Infinite Scroll Sentinel Footer */}
            <div ref={productSentinelRef} className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <div>
                Showing <strong className="text-slate-800">{paginatedProducts.length}</strong> of{' '}
                <strong className="text-slate-800">{dbTotalProducts || filteredProducts.length}</strong> products
                {isLoadingProducts && <span className="ml-2 text-[#EA580C] font-bold">Loading...</span>}
              </div>

              {hasMoreProducts && (
                <button
                  type="button"
                  disabled={isLoadingProducts}
                  onClick={() => void loadMoreProducts()}
                  className="px-3 py-1.5 rounded-lg border border-orange-200 bg-orange-50 text-[#EA580C] font-bold hover:bg-orange-100 disabled:opacity-40 cursor-pointer"
                >
                  {isLoadingProducts ? 'Loading...' : 'Load Next 50'}
                </button>
              )}
            </div>
          </div>
        ) : (
          /* Cards View */
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {paginatedProducts.map(p => {
              const threshold = p.minStockAlert ?? p.minThreshold ?? 5;
              const isOutOfStock = p.stock === 0;
              const isLowStock = p.stock > 0 && p.stock <= threshold;
              const profitMargin = fromPaise(subtractPaise(toPaise(p.sellingPrice), toPaise(p.costPrice)));

              return (
                <div
                  key={p.id}
                  className="p-4 rounded-xl border border-slate-200 hover:border-orange-200 hover:shadow-xs transition-all space-y-3 bg-white"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="font-bold text-sm text-slate-900 leading-tight">{p.name}</h4>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        SKU: {p.barcode || '—'} &bull; Unit: {p.unit}
                      </p>
                    </div>
                    {isOutOfStock ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                        Out
                      </span>
                    ) : isLowStock ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                        Low
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        In Stock
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-slate-100">
                    <div>
                      <span className="text-slate-400 text-[10px] block">Selling Price</span>
                      <strong className="text-slate-900">{formatCurrency(p.sellingPrice)}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[10px] block">Margin</span>
                      <strong className="text-emerald-700">
                        {isCounterPrivacyOn ? '••••' : `+${formatCurrency(profitMargin)}`}
                      </strong>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    <div className="inline-flex items-center gap-1.5 bg-slate-50 p-1 rounded-xl border border-slate-200">
                      <button
                        type="button"
                        onClick={() => handleAdjustStock(p.id, -1)}
                        disabled={p.stock <= 0}
                        className="w-6 h-6 rounded-lg bg-white text-slate-700 flex items-center justify-center disabled:opacity-30 cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="px-2 font-bold text-xs">{p.stock}</span>
                      <button
                        type="button"
                        onClick={() => handleAdjustStock(p.id, 1)}
                        className="w-6 h-6 rounded-lg bg-white text-[#EA580C] flex items-center justify-center cursor-pointer shadow-2xs"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleAdjustStock(p.id, 1)}
                        className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[10px] font-bold flex items-center gap-0.5 cursor-pointer"
                        title="Quick Restock +1"
                      >
                        <Plus className="w-3 h-3 text-emerald-600" />
                        <span>+ Stock</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePrintBarcode(p)}
                        className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
                        title="Print Barcode Label"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(p)}
                        className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
                        title="Edit Product"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(p.id)}
                        className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-600 cursor-pointer"
                        title="Delete Product"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ======================================================== */}
      {/* 5. ADD / EDIT PRODUCT MODAL (Unified SaaS Modal)         */}
      {/* ======================================================== */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-lg w-full text-slate-900 shadow-2xl border border-slate-200/80 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-white shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-orange-100 text-[#EA580C] flex items-center justify-center font-bold">
                  <Package className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-semibold text-lg text-slate-900 leading-tight">
                    {editingProduct ? 'Edit Stock Item' : 'Add New Stock Item'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {editingProduct ? `Updating SKU: ${editingProduct.name}` : 'Catalog a new retail item'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="p-6 space-y-4 overflow-y-auto flex-1">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Product Name *
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="e.g. Whole Wheat Flour 5kg"
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 font-semibold text-slate-900 focus:bg-white focus:border-[#EA580C] focus:ring-2 focus:ring-orange-500/15 outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Selling Price ({currencySymbol}) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={sellingPrice}
                    onChange={e => setSellingPrice(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 font-bold text-slate-900 focus:bg-white focus:border-[#EA580C] focus:ring-2 focus:ring-orange-500/15 outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Cost Price ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={costPrice}
                    onChange={e => setCostPrice(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 font-semibold text-slate-900 focus:bg-white focus:border-[#EA580C] focus:ring-2 focus:ring-orange-500/15 outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Initial Stock *
                  </label>
                  <input
                    type="number"
                    required
                    value={stock}
                    onChange={e => setStock(e.target.value)}
                    placeholder="0"
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 font-bold text-slate-900 focus:bg-white focus:border-[#EA580C] focus:ring-2 focus:ring-orange-500/15 outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Low Stock Alert Limit &le;
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={minThreshold}
                    onChange={e => setMinThreshold(e.target.value)}
                    placeholder="5"
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 text-slate-900 font-bold focus:bg-white focus:border-[#EA580C] focus:ring-2 focus:ring-orange-500/15 outline-hidden"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">
                    Alerts at &le; this limit (Default: 5)
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Unit
                  </label>
                  <select
                    value={unit}
                    onChange={e => setUnit(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs rounded-xl border border-slate-200 text-slate-900 bg-white font-semibold focus:border-[#EA580C] outline-hidden cursor-pointer"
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
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Barcode / SKU (Optional)
                </label>
                <input
                  type="text"
                  value={barcode}
                  onChange={e => setBarcode(e.target.value)}
                  placeholder="e.g. 8901234567890"
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 font-mono text-slate-900 focus:bg-white focus:border-[#EA580C] focus:ring-2 focus:ring-orange-500/15 outline-hidden"
                />
              </div>

              <div className="pt-4 border-t border-slate-100 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="py-2.5 px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium text-xs transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="py-2.5 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-medium text-xs shadow-xs transition-all active:scale-95 cursor-pointer text-center"
                >
                  {editingProduct ? 'Save Changes' : 'Save Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Dedicated Record Stock Purchase Modal */}
      {showRecordPurchaseModal && (
        <RecordPurchaseModal
          isOpen={showRecordPurchaseModal}
          currencySymbol={currencySymbol}
          onClose={() => setShowRecordPurchaseModal(false)}
          onSuccess={() => onRefresh()}
        />
      )}

      {/* Confirmation Modal */}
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
