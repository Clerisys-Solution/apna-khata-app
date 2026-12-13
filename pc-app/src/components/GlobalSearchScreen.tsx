import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Search,
  History,
  X,
  Trash2,
  Users,
  Package,
  Receipt,
  ChevronRight,
  TrendingDown,
  TrendingUp,
  Mic,
  MicOff,
  AlertTriangle,
  Clock,
} from 'lucide-react';
import { CustomerWithBalance, GlobalSearchResults, Product } from '../types';
import { LocalKhataStorage } from '../services/storage';

interface GlobalSearchScreenProps {
  onBack: () => void;
  onSelectCustomer: (customer: CustomerWithBalance) => void;
  onSelectProduct: (product: Product) => void;
  currencySymbol: string;
}

export const GlobalSearchScreen: React.FC<GlobalSearchScreenProps> = ({
  onBack,
  onSelectCustomer,
  onSelectProduct,
  currencySymbol,
}) => {
  const [query, setQuery] = useState('');
  const [history, setHistory] = useState(() => LocalKhataStorage.getSearchHistory());
  const [results, setResults] = useState<GlobalSearchResults>({
    customers: [],
    products: [],
    transactions: [],
  });
  const [activeTab, setActiveTab] = useState<'ALL' | 'CUSTOMERS' | 'PRODUCTS' | 'TRANSACTIONS'>('ALL');
  const [isListening, setIsListening] = useState(false);
  const [activeQuickFilter, setActiveQuickFilter] = useState<'NONE' | 'DEFAULTERS' | 'LOW_STOCK' | 'TODAY_TX'>('NONE');

  // Perform search / quick filter
  useEffect(() => {
    if (activeQuickFilter === 'DEFAULTERS') {
      const allCust = LocalKhataStorage.getCustomersWithBalances();
      setResults({
        customers: allCust.filter(c => c.netBalance > 0),
        products: [],
        transactions: [],
      });
      return;
    }

    if (activeQuickFilter === 'LOW_STOCK') {
      const allProd = LocalKhataStorage.getProducts();
      setResults({
        customers: [],
        products: allProd.filter(p => p.stock <= p.minThreshold),
        transactions: [],
      });
      return;
    }

    if (activeQuickFilter === 'TODAY_TX') {
      const todayStart = new Date().setHours(0, 0, 0, 0);
      const custMap: Record<string, string> = {};
      LocalKhataStorage.getCustomers().forEach(c => (custMap[c.id] = c.name));
      const todayTxs = LocalKhataStorage.getTransactions()
        .filter(t => new Date(t.date).getTime() >= todayStart)
        .map(t => ({ ...t, customerName: custMap[t.customerId] || 'Customer' }));
      setResults({
        customers: [],
        products: [],
        transactions: todayTxs,
      });
      return;
    }

    if (!query.trim()) {
      setResults({ customers: [], products: [], transactions: [] });
      return;
    }

    const res = LocalKhataStorage.globalSearch(query);
    setResults(res);
  }, [query, activeQuickFilter]);

  const handleSearchSubmit = (searchQuery: string) => {
    const q = searchQuery.trim();
    if (!q) return;
    setActiveQuickFilter('NONE');
    setQuery(q);
    LocalKhataStorage.addSearchQuery(q);
    setHistory(LocalKhataStorage.getSearchHistory());
  };

  const handleClearHistory = () => {
    LocalKhataStorage.clearSearchHistory();
    setHistory([]);
  };

  const handleRemoveHistoryItem = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    LocalKhataStorage.removeSearchHistoryItem(id);
    setHistory(LocalKhataStorage.getSearchHistory());
  };

  // Integrated Voice Search (Hands-free speech-to-text)
  const handleToggleVoiceSearch = () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      alert('Voice search is not supported by your current browser.');
      return;
    }

    if (isListening) {
      setIsListening(false);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = 'en-US';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onresult = (event: any) => {
        const spokenText = event.results[0][0].transcript;
        if (spokenText) {
          handleSearchSubmit(spokenText);
        }
        setIsListening(false);
      };

      recognition.onerror = () => {
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognition.start();
    } catch (e) {
      console.error(e);
      setIsListening(false);
    }
  };

  const totalResultsCount =
    results.customers.length + results.products.length + results.transactions.length;

  return (
    <div className="flex flex-col h-full bg-slate-100 min-h-[calc(100vh-140px)] pb-24">
      {/* Top Search Input Bar */}
      <div className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-xs">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center gap-2 sm:gap-3">
          <button
            onClick={onBack}
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={e => {
                setActiveQuickFilter('NONE');
                setQuery(e.target.value);
              }}
              onKeyDown={e => {
                if (e.key === 'Enter') handleSearchSubmit(query);
              }}
              placeholder="Search customers, products, notes, barcodes..."
              className="w-full pl-10 pr-20 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm font-semibold text-slate-900"
            />

            <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
              {query && (
                <button
                  onClick={() => {
                    setQuery('');
                    setActiveQuickFilter('NONE');
                  }}
                  className="text-slate-400 hover:text-slate-600 p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              )}

              {/* Integrated Voice Search Button */}
              <button
                type="button"
                onClick={handleToggleVoiceSearch}
                title="Voice Search (Speak)"
                className={`p-1.5 rounded-lg transition-colors ${
                  isListening
                    ? 'bg-red-500 text-white animate-pulse'
                    : 'text-slate-400 hover:text-blue-600 hover:bg-slate-100'
                }`}
              >
                {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        {/* Smart Quick-Filter Chips Directly Beneath Search */}
        <div className="max-w-4xl mx-auto px-4 pb-2.5 pt-0.5 flex items-center gap-2 overflow-x-auto no-scrollbar">
          <button
            onClick={() => {
              setQuery('');
              setActiveQuickFilter(activeQuickFilter === 'DEFAULTERS' ? 'NONE' : 'DEFAULTERS');
            }}
            className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1.5 border ${
              activeQuickFilter === 'DEFAULTERS'
                ? 'bg-red-600 text-white border-red-600 shadow-xs'
                : 'bg-white text-red-700 border-red-200 hover:bg-red-50'
            }`}
          >
            <TrendingDown className="w-3.5 h-3.5" />
            <span>Defaulters / Due &gt; 0</span>
          </button>

          <button
            onClick={() => {
              setQuery('');
              setActiveQuickFilter(activeQuickFilter === 'LOW_STOCK' ? 'NONE' : 'LOW_STOCK');
            }}
            className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1.5 border ${
              activeQuickFilter === 'LOW_STOCK'
                ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                : 'bg-white text-amber-800 border-amber-200 hover:bg-amber-50'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Low / Out of Stock</span>
          </button>

          <button
            onClick={() => {
              setQuery('');
              setActiveQuickFilter(activeQuickFilter === 'TODAY_TX' ? 'NONE' : 'TODAY_TX');
            }}
            className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1.5 border ${
              activeQuickFilter === 'TODAY_TX'
                ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                : 'bg-white text-blue-800 border-blue-200 hover:bg-blue-50'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Today's Transactions</span>
          </button>
        </div>
      </div>

      <div className="max-w-4xl mx-auto w-full px-4 py-4 space-y-4">
        {/* Voice Listening indicator */}
        {isListening && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 font-bold flex items-center gap-2">
            <Mic className="w-4 h-4 animate-bounce text-red-600" />
            <span>Listening... Speak a customer or product name clearly.</span>
          </div>
        )}

        {/* Recent Search History Section */}
        {!query && activeQuickFilter === 'NONE' && history.length > 0 && (
          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-500">
                <History className="w-4 h-4 text-blue-600" />
                <span>Recent Searches</span>
              </div>
              <button
                onClick={handleClearHistory}
                className="text-[11px] font-bold text-red-600 hover:text-red-700 flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear History</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {history.map(item => (
                <div
                  key={item.id}
                  onClick={() => handleSearchSubmit(item.query)}
                  className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer border border-slate-200/60 transition-colors group"
                >
                  <span>{item.query}</span>
                  <button
                    onClick={e => handleRemoveHistoryItem(item.id, e)}
                    className="text-slate-400 hover:text-slate-700 group-hover:opacity-100 opacity-60"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Search Results Display */}
        {(query || activeQuickFilter !== 'NONE') && (
          <div className="space-y-3">
            {/* Filter Tabs */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
              <button
                onClick={() => setActiveTab('ALL')}
                className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
                  activeTab === 'ALL'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                All ({totalResultsCount})
              </button>

              <button
                onClick={() => setActiveTab('CUSTOMERS')}
                className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
                  activeTab === 'CUSTOMERS'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                Customers ({results.customers.length})
              </button>

              <button
                onClick={() => setActiveTab('PRODUCTS')}
                className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
                  activeTab === 'PRODUCTS'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                Products ({results.products.length})
              </button>

              <button
                onClick={() => setActiveTab('TRANSACTIONS')}
                className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
                  activeTab === 'TRANSACTIONS'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                Transactions ({results.transactions.length})
              </button>
            </div>

            {totalResultsCount === 0 ? (
              <div className="bg-white rounded-2xl p-8 text-center border border-slate-200 shadow-xs">
                <Search className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                <h4 className="font-bold text-base text-slate-800">
                  No matching records found
                </h4>
                <p className="text-xs text-slate-500 mt-1">
                  Try searching by partial name, typo-friendly phrase, or phone number.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Customers Section */}
                {(activeTab === 'ALL' || activeTab === 'CUSTOMERS') && results.customers.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-500 uppercase px-1">
                      <Users className="w-4 h-4 text-blue-600" />
                      <span>Customers ({results.customers.length})</span>
                    </div>

                    <div className="space-y-2">
                      {results.customers.map(c => {
                        const hasDue = c.netBalance > 0;
                        return (
                          <div
                            key={c.id}
                            onClick={() => {
                              if (query) LocalKhataStorage.addSearchQuery(query);
                              onSelectCustomer(c);
                            }}
                            className="bg-white rounded-xl p-3 border border-slate-200 hover:border-blue-400 hover:shadow-xs transition-all cursor-pointer flex items-center justify-between"
                          >
                            <div className="flex items-center gap-3">
                              <div
                                className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs ${
                                  hasDue
                                    ? 'bg-red-100 text-red-700'
                                    : 'bg-emerald-100 text-emerald-800'
                                }`}
                              >
                                {c.name.slice(0, 2).toUpperCase()}
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <h4 className="font-bold text-sm text-slate-900">{c.name}</h4>
                                  {c.isOverdue && (
                                    <span className="text-[10px] font-black bg-amber-100 text-amber-800 px-2 py-0.2 rounded-full border border-amber-300">
                                      Overdue by {c.overdueDays}d
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-slate-500 flex items-center gap-2 font-mono">
                                  <span>{c.phone}</span>
                                  {c.address && <span className="text-slate-300">• {c.address}</span>}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-3">
                              <div className="text-right">
                                <div
                                  className={`text-sm font-black ${
                                    hasDue ? 'text-red-600' : 'text-emerald-600'
                                  }`}
                                >
                                  {currencySymbol}
                                  {Math.abs(c.netBalance).toLocaleString('en-IN')}
                                </div>
                                <span className="text-[10px] uppercase font-bold text-slate-400">
                                  {hasDue ? 'Due' : 'Cleared'}
                                </span>
                              </div>
                              <ChevronRight className="w-4 h-4 text-slate-400" />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Products Section */}
                {(activeTab === 'ALL' || activeTab === 'PRODUCTS') && results.products.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-500 uppercase px-1">
                      <Package className="w-4 h-4 text-amber-600" />
                      <span>Products & Stock ({results.products.length})</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {results.products.map(p => (
                        <div
                          key={p.id}
                          onClick={() => {
                            if (query) LocalKhataStorage.addSearchQuery(query);
                            onSelectProduct(p);
                          }}
                          className="bg-white rounded-xl p-3 border border-slate-200 hover:border-amber-400 transition-all cursor-pointer flex items-center justify-between"
                        >
                          <div>
                            <h4 className="font-bold text-sm text-slate-900">{p.name}</h4>
                            <div className="text-xs font-bold text-blue-600 mt-0.5">
                              {currencySymbol}
                              {p.sellingPrice} / {p.unit}
                            </div>
                          </div>
                          <span
                            className={`text-xs font-extrabold px-2 py-1 rounded-lg border ${
                              p.stock <= p.minThreshold
                                ? 'bg-red-50 text-red-600 border-red-200'
                                : 'bg-slate-50 text-slate-800 border-slate-200'
                            }`}
                          >
                            {p.stock} {p.unit} left
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Transactions Section */}
                {(activeTab === 'ALL' || activeTab === 'TRANSACTIONS') && results.transactions.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-500 uppercase px-1">
                      <Receipt className="w-4 h-4 text-emerald-600" />
                      <span>Past Transactions ({results.transactions.length})</span>
                    </div>

                    <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
                      {results.transactions.map(t => {
                        const isUdhaar = t.type === 'UDHAAR';
                        return (
                          <div key={t.id} className="p-3 flex items-center justify-between">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-xs text-slate-900">
                                  {t.customerName}
                                </span>
                                {t.billNumber && (
                                  <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-mono">
                                    #{t.billNumber}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-500 mt-0.5">
                                {t.note || (isUdhaar ? 'Credit Bill' : 'Cash Received')}
                              </p>
                              <div className="text-[10px] text-slate-400 mt-0.5">
                                {new Date(t.date).toLocaleString('en-US', {
                                  dateStyle: 'medium',
                                  timeStyle: 'short',
                                })}
                              </div>
                            </div>

                            <div className="text-right">
                              <div
                                className={`text-sm font-black flex items-center justify-end gap-1 ${
                                  isUdhaar ? 'text-red-600' : 'text-emerald-600'
                                }`}
                              >
                                {isUdhaar ? (
                                  <TrendingDown className="w-3.5 h-3.5" />
                                ) : (
                                  <TrendingUp className="w-3.5 h-3.5" />
                                )}
                                <span>
                                  {currencySymbol}
                                  {t.amount.toLocaleString('en-IN')}
                                </span>
                              </div>
                              <span className="text-[10px] uppercase font-bold text-slate-400">
                                {isUdhaar ? 'Gave (Due)' : 'Received'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
