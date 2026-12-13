/**
 * ApnaKhataPrimaryDB — High-Scale IndexedDB Storage Engine
 * Designed to scale from 1 Lakh (100,000) to 1 Crore (10,000,000+) records with:
 * - Zero localStorage QuotaExceededError (heavy collections live strictly in IndexedDB)
 * - O(1) cached paise counters per Customer & Supplier updated inside atomic readwrite transactions
 * - Compound IndexedDB cursor pagination (limit = 50)
 * - Chunked cursor streaming (1,000 records/batch) for backups, vault, and exports
 */

import {
  Customer,
  CustomerWithBalance,
  DashboardSummary,
  PageResult,
  Product,
  RecycleBinItem,
  Supplier,
  SupplierTransaction,
  SupplierWithBalance,
  Transaction,
  TransactionProofImage,
} from '../types';
import { addPaise, fromPaise, multiplyPaise, subtractPaise, toPaise } from '../utils/currencyMath';

export const PRIMARY_DB_NAME = 'ApnaKhataPrimaryDB';
export const PRIMARY_DB_VERSION = 1;
export const MIGRATION_FLAG_KEY = 'ak_idb_migrated_v4';

export const STORE_NAMES = {
  CUSTOMERS: 'customers',
  TRANSACTIONS: 'transactions',
  PRODUCTS: 'products',
  SUPPLIERS: 'suppliers',
  SUPPLIER_TRANSACTIONS: 'supplierTransactions',
  TRANSACTION_IMAGES: 'transactionImages',
  RECYCLE_BIN: 'recycleBin',
} as const;

export const LEGACY_KEYS = {
  CUSTOMERS: 'apna_khata_customers_v3',
  TRANSACTIONS: 'apna_khata_transactions_v3',
  PRODUCTS: 'apna_khata_products_v3',
  SUPPLIERS: 'apna_khata_suppliers_v3',
  SUPPLIER_TRANSACTIONS: 'apna_khata_supplier_transactions_v3',
  TRANSACTION_IMAGES: 'apna_khata_transaction_images_v3',
  RECYCLE_BIN: 'apna_khata_recycle_bin_v3',
} as const;

export const SYS_WALKIN_ID = 'SYS_WALKIN_CASH';

class PrimaryDatabaseEngine {
  private dbPromise: Promise<IDBDatabase> | null = null;
  private writeQueue: Promise<unknown> = Promise.resolve();

  private enqueueWrite<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.writeQueue.then(fn, fn);
    this.writeQueue = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  async flushWrites(): Promise<void> {
    try {
      await this.writeQueue;
    } catch {
      // Individual callers handle write errors
    }
  }

  openDB(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise((resolve, reject) => {
      if (typeof window === 'undefined' || !window.indexedDB) {
        return reject(new Error('IndexedDB is unavailable in this environment'));
      }

      const request = window.indexedDB.open(PRIMARY_DB_NAME, PRIMARY_DB_VERSION);

      request.onupgradeneeded = event => {
        const db = (event.target as IDBOpenDBRequest).result;

        if (!db.objectStoreNames.contains(STORE_NAMES.CUSTOMERS)) {
          const store = db.createObjectStore(STORE_NAMES.CUSTOMERS, { keyPath: 'id' });
          store.createIndex('by_name', 'name', { unique: false });
          store.createIndex('by_phone', 'phone', { unique: false });
          store.createIndex('by_balance', 'currentBalancePaise', { unique: false });
          store.createIndex('by_updatedAt', 'updatedAt', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORE_NAMES.TRANSACTIONS)) {
          const store = db.createObjectStore(STORE_NAMES.TRANSACTIONS, { keyPath: 'id' });
          store.createIndex('by_customerId', 'customerId', { unique: false });
          store.createIndex('by_date', 'date', { unique: false });
          store.createIndex('by_customer_date', ['customerId', 'date'], { unique: false });
          store.createIndex('by_invoiceNumber', 'billNumber', { unique: false });
          store.createIndex('by_status', 'status', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORE_NAMES.PRODUCTS)) {
          const store = db.createObjectStore(STORE_NAMES.PRODUCTS, { keyPath: 'id' });
          store.createIndex('by_name', 'name', { unique: false });
          store.createIndex('by_barcode', 'barcode', { unique: false });
          store.createIndex('by_stock', 'stock', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORE_NAMES.SUPPLIERS)) {
          const store = db.createObjectStore(STORE_NAMES.SUPPLIERS, { keyPath: 'id' });
          store.createIndex('by_name', 'name', { unique: false });
          store.createIndex('by_phone', 'phone', { unique: false });
          store.createIndex('by_payable', 'netPayablePaise', { unique: false });
          store.createIndex('by_updatedAt', 'updatedAt', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORE_NAMES.SUPPLIER_TRANSACTIONS)) {
          const store = db.createObjectStore(STORE_NAMES.SUPPLIER_TRANSACTIONS, { keyPath: 'id' });
          store.createIndex('by_supplierId', 'supplierId', { unique: false });
          store.createIndex('by_date', 'date', { unique: false });
          store.createIndex('by_supplier_date', ['supplierId', 'date'], { unique: false });
        }

        if (!db.objectStoreNames.contains(STORE_NAMES.TRANSACTION_IMAGES)) {
          const store = db.createObjectStore(STORE_NAMES.TRANSACTION_IMAGES, { keyPath: 'id' });
          store.createIndex('by_transactionId', 'transactionId', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORE_NAMES.RECYCLE_BIN)) {
          const store = db.createObjectStore(STORE_NAMES.RECYCLE_BIN, { keyPath: 'id' });
          store.createIndex('by_deletedAt', 'deletedAt', { unique: false });
        }
      };

      request.onsuccess = () => {
        const db = request.result;
        db.onclose = () => {
          this.dbPromise = null;
        };
        resolve(db);
      };
      request.onerror = () => {
        this.dbPromise = null;
        reject(request.error);
      };
    });

    return this.dbPromise;
  }

  private parseLegacyArray<T>(key: string): T[] {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async getStoreCount(storeName: string): Promise<number> {
    const db = await this.openDB();
    const tx = db.transaction(storeName, 'readonly');
    return this.reqToPromise(tx.objectStore(storeName).count());
  }

  async getAllFromStore<T>(storeName: string): Promise<T[]> {
    const db = await this.openDB();
    const tx = db.transaction(storeName, 'readonly');
    return this.reqToPromise(tx.objectStore(storeName).getAll());
  }

  async getRecentFromDateIndex<T>(
    storeName: string,
    indexName: string,
    limit: number
  ): Promise<T[]> {
    const db = await this.openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const index = tx.objectStore(storeName).index(indexName);
      const items: T[] = [];
      const req = index.openCursor(null, 'prev');
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor || items.length >= limit) {
          resolve(items);
          return;
        }
        items.push(cursor.value as T);
        cursor.continue();
      };
      req.onerror = () => reject(req.error);
    });
  }

  async putMany(storeName: string, records: any[]): Promise<void> {
    if (!records.length) return;
    return this.enqueueWrite(async () => {
      const db = await this.openDB();
      return new Promise<void>((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        for (let i = 0; i < records.length; i++) {
          store.put(records[i]);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
      });
    });
  }

  async clearAndPutAll(data: {
    customers?: Customer[];
    transactions?: Transaction[];
    products?: Product[];
    suppliers?: Supplier[];
    supplierTransactions?: SupplierTransaction[];
    transactionImages?: TransactionProofImage[];
    recycleBin?: RecycleBinItem[];
  }): Promise<void> {
    return this.enqueueWrite(async () => {
      const db = await this.openDB();
      const storesToTouch: string[] = [];
      if (data.customers) storesToTouch.push(STORE_NAMES.CUSTOMERS);
      if (data.transactions) storesToTouch.push(STORE_NAMES.TRANSACTIONS);
      if (data.products) storesToTouch.push(STORE_NAMES.PRODUCTS);
      if (data.suppliers) storesToTouch.push(STORE_NAMES.SUPPLIERS);
      if (data.supplierTransactions) storesToTouch.push(STORE_NAMES.SUPPLIER_TRANSACTIONS);
      if (data.transactionImages) storesToTouch.push(STORE_NAMES.TRANSACTION_IMAGES);
      if (data.recycleBin) storesToTouch.push(STORE_NAMES.RECYCLE_BIN);

      if (storesToTouch.length === 0) return;

      return new Promise<void>((resolve, reject) => {
        const tx = db.transaction(storesToTouch, 'readwrite');
        if (data.customers) {
          const s = tx.objectStore(STORE_NAMES.CUSTOMERS);
          s.clear();
          data.customers.forEach(c => s.put(c));
        }
        if (data.transactions) {
          const s = tx.objectStore(STORE_NAMES.TRANSACTIONS);
          s.clear();
          data.transactions.forEach(t => s.put(t));
        }
        if (data.products) {
          const s = tx.objectStore(STORE_NAMES.PRODUCTS);
          s.clear();
          data.products.forEach(p => s.put(p));
        }
        if (data.suppliers) {
          const s = tx.objectStore(STORE_NAMES.SUPPLIERS);
          s.clear();
          data.suppliers.forEach(sup => s.put(sup));
        }
        if (data.supplierTransactions) {
          const s = tx.objectStore(STORE_NAMES.SUPPLIER_TRANSACTIONS);
          s.clear();
          data.supplierTransactions.forEach(st => s.put(st));
        }
        if (data.transactionImages) {
          const s = tx.objectStore(STORE_NAMES.TRANSACTION_IMAGES);
          s.clear();
          data.transactionImages.forEach(img => s.put(img));
        }
        if (data.recycleBin) {
          const s = tx.objectStore(STORE_NAMES.RECYCLE_BIN);
          s.clear();
          data.recycleBin.forEach(rb => s.put(rb));
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error('clearAndPutAll aborted'));
      });
    });
  }

  /**
   * Automatic One-Time Legacy Migration from localStorage -> ApnaKhataPrimaryDB.
   * Executes inside a single atomic readwrite IndexedDB transaction, verifies counts,
   * and frees the 7 heavy localStorage keys only after verification succeeds.
   */
  async migrateLegacyLocalStorage(): Promise<boolean> {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    if (localStorage.getItem(MIGRATION_FLAG_KEY) === 'true') {
      await this.openDB();
      return false;
    }

    const rawCustomers = this.parseLegacyArray<Customer>(LEGACY_KEYS.CUSTOMERS);
    const rawTransactions = this.parseLegacyArray<Transaction>(LEGACY_KEYS.TRANSACTIONS);
    const rawProducts = this.parseLegacyArray<Product>(LEGACY_KEYS.PRODUCTS);
    const rawSuppliers = this.parseLegacyArray<Supplier>(LEGACY_KEYS.SUPPLIERS);
    const rawSupplierTxs = this.parseLegacyArray<SupplierTransaction>(LEGACY_KEYS.SUPPLIER_TRANSACTIONS);
    const rawImages = this.parseLegacyArray<TransactionProofImage>(LEGACY_KEYS.TRANSACTION_IMAGES);
    const rawRecycleBin = this.parseLegacyArray<RecycleBinItem>(LEGACY_KEYS.RECYCLE_BIN);

    const db = await this.openDB();

    // Check if IndexedDB already holds data (e.g. if flag was cleared manually)
    const existingCustCount = await this.getStoreCount(STORE_NAMES.CUSTOMERS);
    const hasLegacyData =
      rawCustomers.length > 0 ||
      rawTransactions.length > 0 ||
      rawProducts.length > 0 ||
      rawSuppliers.length > 0 ||
      rawSupplierTxs.length > 0;

    if (!hasLegacyData && existingCustCount > 0) {
      localStorage.setItem(MIGRATION_FLAG_KEY, 'true');
      return false;
    }

    // Pre-aggregate customer and supplier balances in exact integer paise
    const custAgg = new Map<string, { udhaar: number; jama: number; count: number; lastDate?: string }>();
    const migratedTransactions: Transaction[] = rawTransactions.map(tx => {
      const amountPaise = tx.amountPaise !== undefined ? Math.round(tx.amountPaise) : toPaise(tx.amount);
      const isActive = tx.status !== 'VOIDED' && tx.status !== 'RETURNED';
      const entry = custAgg.get(tx.customerId) || { udhaar: 0, jama: 0, count: 0 };
      entry.count += 1;
      if (isActive) {
        if (tx.type === 'UDHAAR') entry.udhaar = addPaise(entry.udhaar, amountPaise);
        else if (tx.type === 'JAMA') entry.jama = addPaise(entry.jama, amountPaise);
      }
      if (!entry.lastDate || tx.date > entry.lastDate) {
        entry.lastDate = tx.date;
      }
      custAgg.set(tx.customerId, entry);

      return {
        ...tx,
        amountPaise,
        amount: fromPaise(amountPaise),
      };
    });

    const migratedCustomers: Customer[] = rawCustomers.map(c => {
      const agg = custAgg.get(c.id) || { udhaar: 0, jama: 0, count: 0 };
      const net = subtractPaise(agg.udhaar, agg.jama);
      return {
        ...c,
        totalUdhaarPaise: agg.udhaar,
        totalJamaPaise: agg.jama,
        currentBalancePaise: net,
        transactionCount: agg.count,
        balance: fromPaise(net),
      };
    });

    const migratedProducts: Product[] = rawProducts.map(p => {
      const sellingPricePaise = p.sellingPricePaise !== undefined ? Math.round(p.sellingPricePaise) : toPaise(p.sellingPrice);
      const costPricePaise = p.costPricePaise !== undefined ? Math.round(p.costPricePaise) : toPaise(p.costPrice);
      return {
        ...p,
        sellingPricePaise,
        costPricePaise,
        sellingPrice: fromPaise(sellingPricePaise),
        costPrice: fromPaise(costPricePaise),
      };
    });

    const suppAgg = new Map<string, { purchases: number; paid: number; count: number }>();
    const migratedSupplierTxs: SupplierTransaction[] = rawSupplierTxs.map(st => {
      const amountPaise = st.amountPaise !== undefined ? Math.round(st.amountPaise) : toPaise(st.amount);
      const entry = suppAgg.get(st.supplierId) || { purchases: 0, paid: 0, count: 0 };
      entry.count += 1;
      if (st.type === 'PURCHASE') entry.purchases = addPaise(entry.purchases, amountPaise);
      else entry.paid = addPaise(entry.paid, amountPaise);
      suppAgg.set(st.supplierId, entry);

      return {
        ...st,
        amountPaise,
        amount: fromPaise(amountPaise),
      };
    });

    const migratedSuppliers: Supplier[] = rawSuppliers.map(s => {
      const agg = suppAgg.get(s.id) || { purchases: 0, paid: 0, count: 0 };
      return {
        ...s,
        totalPurchasesPaise: agg.purchases,
        totalPaidPaise: agg.paid,
        netPayablePaise: subtractPaise(agg.purchases, agg.paid),
        transactionCount: agg.count,
      };
    });

    // Write all 7 collections inside a single atomic readwrite IndexedDB transaction
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(
        [
          STORE_NAMES.CUSTOMERS,
          STORE_NAMES.TRANSACTIONS,
          STORE_NAMES.PRODUCTS,
          STORE_NAMES.SUPPLIERS,
          STORE_NAMES.SUPPLIER_TRANSACTIONS,
          STORE_NAMES.TRANSACTION_IMAGES,
          STORE_NAMES.RECYCLE_BIN,
        ],
        'readwrite'
      );

      const cStore = tx.objectStore(STORE_NAMES.CUSTOMERS);
      migratedCustomers.forEach(item => cStore.put(item));

      const tStore = tx.objectStore(STORE_NAMES.TRANSACTIONS);
      migratedTransactions.forEach(item => tStore.put(item));

      const pStore = tx.objectStore(STORE_NAMES.PRODUCTS);
      migratedProducts.forEach(item => pStore.put(item));

      const sStore = tx.objectStore(STORE_NAMES.SUPPLIERS);
      migratedSuppliers.forEach(item => sStore.put(item));

      const stStore = tx.objectStore(STORE_NAMES.SUPPLIER_TRANSACTIONS);
      migratedSupplierTxs.forEach(item => stStore.put(item));

      const imgStore = tx.objectStore(STORE_NAMES.TRANSACTION_IMAGES);
      rawImages.forEach(item => imgStore.put(item));

      const rbStore = tx.objectStore(STORE_NAMES.RECYCLE_BIN);
      rawRecycleBin.forEach(item => rbStore.put(item));

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Migration transaction aborted'));
    });

    // Verify record counts in IndexedDB match parsed legacy counts before removing localStorage arrays
    const [cCount, tCount, pCount, sCount, stCount, imgCount, rbCount] = await Promise.all([
      this.getStoreCount(STORE_NAMES.CUSTOMERS),
      this.getStoreCount(STORE_NAMES.TRANSACTIONS),
      this.getStoreCount(STORE_NAMES.PRODUCTS),
      this.getStoreCount(STORE_NAMES.SUPPLIERS),
      this.getStoreCount(STORE_NAMES.SUPPLIER_TRANSACTIONS),
      this.getStoreCount(STORE_NAMES.TRANSACTION_IMAGES),
      this.getStoreCount(STORE_NAMES.RECYCLE_BIN),
    ]);

    if (
      cCount >= migratedCustomers.length &&
      tCount >= migratedTransactions.length &&
      pCount >= migratedProducts.length &&
      sCount >= migratedSuppliers.length &&
      stCount >= migratedSupplierTxs.length &&
      imgCount >= rawImages.length &&
      rbCount >= rawRecycleBin.length
    ) {
      localStorage.setItem(MIGRATION_FLAG_KEY, 'true');
      Object.values(LEGACY_KEYS).forEach(k => localStorage.removeItem(k));
      return true;
    }

    throw new Error('Legacy migration count verification failed');
  }

  /**
   * O(1) Atomic Customer Transaction Insert (updates customer paise balance + product stock in 1 tx)
   */
  async addTransactionAtomic(newTx: Transaction): Promise<void> {
    return this.enqueueWrite(async () => {
      const db = await this.openDB();
      const amountPaise = newTx.amountPaise !== undefined ? Math.round(newTx.amountPaise) : toPaise(newTx.amount);
      const txRecord: Transaction = {
        ...newTx,
        amountPaise,
        amount: fromPaise(amountPaise),
      };

      const stores = [STORE_NAMES.TRANSACTIONS, STORE_NAMES.CUSTOMERS, STORE_NAMES.PRODUCTS];
      return new Promise<void>((resolve, reject) => {
        const idbTx = db.transaction(stores, 'readwrite');
        const tStore = idbTx.objectStore(STORE_NAMES.TRANSACTIONS);
        const cStore = idbTx.objectStore(STORE_NAMES.CUSTOMERS);
        const pStore = idbTx.objectStore(STORE_NAMES.PRODUCTS);

        tStore.put(txRecord);

        if (txRecord.customerId) {
          const cReq = cStore.get(txRecord.customerId);
          cReq.onsuccess = () => {
            const cust = cReq.result as Customer | undefined;
            if (cust) {
              const isActive = txRecord.status !== 'VOIDED' && txRecord.status !== 'RETURNED';
              let udhaar = cust.totalUdhaarPaise ?? 0;
              let jama = cust.totalJamaPaise ?? 0;
              if (isActive) {
                if (txRecord.type === 'UDHAAR') udhaar = addPaise(udhaar, amountPaise);
                else if (txRecord.type === 'JAMA') jama = addPaise(jama, amountPaise);
              }
              const net = subtractPaise(udhaar, jama);
              cStore.put({
                ...cust,
                totalUdhaarPaise: udhaar,
                totalJamaPaise: jama,
                currentBalancePaise: net,
                balance: fromPaise(net),
                transactionCount: (cust.transactionCount ?? 0) + 1,
                updatedAt: new Date().toISOString(),
              });
            }
          };
        }

        const deductStock = (productId: string, qty: number) => {
          if (!productId || qty <= 0) return;
          const pReq = pStore.get(productId);
          pReq.onsuccess = () => {
            const prod = pReq.result as Product | undefined;
            if (prod) {
              prod.stock = Math.max(0, Number(((Number(prod.stock) || 0) - qty).toFixed(3)));
              prod.updatedAt = new Date().toISOString();
              pStore.put(prod);
            }
          };
        };

        if (Array.isArray(txRecord.cartItems) && txRecord.cartItems.length > 0) {
          txRecord.cartItems.forEach((item: any) => {
            deductStock(item.productId || item.id, Number(item.quantity) || 0);
          });
        } else if (txRecord.productId && txRecord.productQuantity && txRecord.productQuantity > 0) {
          deductStock(txRecord.productId, Number(txRecord.productQuantity) || 0);
        }

        idbTx.oncomplete = () => resolve();
        idbTx.onerror = () => reject(idbTx.error);
        idbTx.onabort = () => reject(idbTx.error || new Error('addTransactionAtomic aborted'));
      });
    });
  }

  /**
   * O(1) Atomic Void / Return Transaction (updates customer paise balance + restores product stock)
   */
  async voidOrReturnTransactionAtomic(
    txId: string,
    reason: 'CUSTOMER_RETURN' | 'WRONG_ENTRY' | 'OTHER',
    note?: string
  ): Promise<boolean> {
    return this.enqueueWrite(async () => {
      const db = await this.openDB();
      const stores = [STORE_NAMES.TRANSACTIONS, STORE_NAMES.CUSTOMERS, STORE_NAMES.PRODUCTS];

      return new Promise<boolean>((resolve, reject) => {
      let didUpdate = false;
      const idbTx = db.transaction(stores, 'readwrite');
      const tStore = idbTx.objectStore(STORE_NAMES.TRANSACTIONS);
      const cStore = idbTx.objectStore(STORE_NAMES.CUSTOMERS);
      const pStore = idbTx.objectStore(STORE_NAMES.PRODUCTS);

      const tReq = tStore.get(txId);
      tReq.onsuccess = () => {
        const tx = tReq.result as Transaction | undefined;
        if (!tx || tx.status === 'VOIDED' || tx.status === 'RETURNED') {
          return;
        }
        didUpdate = true;
        const amountPaise = tx.amountPaise !== undefined ? Math.round(tx.amountPaise) : toPaise(tx.amount);

        tx.status = reason === 'CUSTOMER_RETURN' ? 'RETURNED' : 'VOIDED';
        tx.voidReason = `${reason}: ${note || 'Correction by merchant'}`;
        tx.reversedAt = new Date().toISOString();
        tStore.put(tx);

        if (tx.customerId) {
          const cReq = cStore.get(tx.customerId);
          cReq.onsuccess = () => {
            const cust = cReq.result as Customer | undefined;
            if (cust) {
              let udhaar = cust.totalUdhaarPaise ?? 0;
              let jama = cust.totalJamaPaise ?? 0;
              if (tx.type === 'UDHAAR') udhaar = subtractPaise(udhaar, amountPaise);
              else if (tx.type === 'JAMA') jama = subtractPaise(jama, amountPaise);
              const net = subtractPaise(udhaar, jama);
              cStore.put({
                ...cust,
                totalUdhaarPaise: udhaar,
                totalJamaPaise: jama,
                currentBalancePaise: net,
                balance: fromPaise(net),
                updatedAt: new Date().toISOString(),
              });
            }
          };
        }

        const restoreStock = (productId: string, qty: number) => {
          if (!productId || qty <= 0) return;
          const pReq = pStore.get(productId);
          pReq.onsuccess = () => {
            const prod = pReq.result as Product | undefined;
            if (prod) {
              prod.stock = Number(((Number(prod.stock) || 0) + qty).toFixed(3));
              prod.updatedAt = new Date().toISOString();
              pStore.put(prod);
            }
          };
        };

        if (Array.isArray(tx.cartItems) && tx.cartItems.length > 0) {
          tx.cartItems.forEach((item: any) => {
            restoreStock(item.productId || item.id, Number(item.quantity) || 0);
          });
        } else if (tx.productId && tx.productQuantity && (tx.type === 'UDHAAR' || tx.is_counter_sale || tx.isCounterSale)) {
          restoreStock(tx.productId, Number(tx.productQuantity) || 0);
        }
      };

      idbTx.oncomplete = () => resolve(didUpdate);
      idbTx.onerror = () => reject(idbTx.error);
    });
    });
  }

  /**
   * O(1) Atomic Delete Customer Transaction
   */
  async deleteTransactionAtomic(
    txId: string,
    recycleItem?: RecycleBinItem
  ): Promise<boolean> {
    return this.enqueueWrite(async () => {
      const db = await this.openDB();
    const stores = [
      STORE_NAMES.TRANSACTIONS,
      STORE_NAMES.CUSTOMERS,
      STORE_NAMES.PRODUCTS,
      STORE_NAMES.TRANSACTION_IMAGES,
      STORE_NAMES.RECYCLE_BIN,
    ];

    return new Promise((resolve, reject) => {
      let deleted = false;
      const idbTx = db.transaction(stores, 'readwrite');
      const tStore = idbTx.objectStore(STORE_NAMES.TRANSACTIONS);
      const cStore = idbTx.objectStore(STORE_NAMES.CUSTOMERS);
      const pStore = idbTx.objectStore(STORE_NAMES.PRODUCTS);
      const imgStore = idbTx.objectStore(STORE_NAMES.TRANSACTION_IMAGES);
      const rbStore = idbTx.objectStore(STORE_NAMES.RECYCLE_BIN);

      const tReq = tStore.get(txId);
      tReq.onsuccess = () => {
        const txToDelete = tReq.result as Transaction | undefined;
        if (!txToDelete) return;
        deleted = true;

        const isAlreadyReversed = txToDelete.status === 'VOIDED' || txToDelete.status === 'RETURNED';
        const amountPaise = txToDelete.amountPaise !== undefined ? Math.round(txToDelete.amountPaise) : toPaise(txToDelete.amount);

        if (recycleItem) {
          rbStore.put(recycleItem);
        }

        tStore.delete(txId);

        // Cascade delete linked proof images via index
        const imgIndex = imgStore.index('by_transactionId');
        const imgCursorReq = imgIndex.openCursor(IDBKeyRange.only(txId));
        imgCursorReq.onsuccess = () => {
          const cursor = imgCursorReq.result;
          if (cursor) {
            cursor.delete();
            cursor.continue();
          }
        };

        if (txToDelete.customerId) {
          const cReq = cStore.get(txToDelete.customerId);
          cReq.onsuccess = () => {
            const cust = cReq.result as Customer | undefined;
            if (cust) {
              let udhaar = cust.totalUdhaarPaise ?? 0;
              let jama = cust.totalJamaPaise ?? 0;
              if (!isAlreadyReversed) {
                if (txToDelete.type === 'UDHAAR') udhaar = subtractPaise(udhaar, amountPaise);
                else if (txToDelete.type === 'JAMA') jama = subtractPaise(jama, amountPaise);
              }
              const net = subtractPaise(udhaar, jama);
              cStore.put({
                ...cust,
                totalUdhaarPaise: udhaar,
                totalJamaPaise: jama,
                currentBalancePaise: net,
                balance: fromPaise(net),
                transactionCount: Math.max(0, (cust.transactionCount ?? 1) - 1),
                updatedAt: new Date().toISOString(),
              });
            }
          };
        }

        if (!isAlreadyReversed) {
          const restoreStock = (productId: string, qty: number) => {
            if (!productId || qty <= 0) return;
            const pReq = pStore.get(productId);
            pReq.onsuccess = () => {
              const prod = pReq.result as Product | undefined;
              if (prod) {
                prod.stock = Number(((Number(prod.stock) || 0) + qty).toFixed(3));
                prod.updatedAt = new Date().toISOString();
                pStore.put(prod);
              }
            };
          };

          if (Array.isArray(txToDelete.cartItems) && txToDelete.cartItems.length > 0) {
            txToDelete.cartItems.forEach((item: any) => {
              restoreStock(item.productId || item.id, Number(item.quantity) || 0);
            });
          } else if (txToDelete.productId && txToDelete.productQuantity) {
            restoreStock(txToDelete.productId, Number(txToDelete.productQuantity) || 0);
          }
        }
      };

      idbTx.oncomplete = () => resolve(deleted);
      idbTx.onerror = () => reject(idbTx.error);
    });
    });
  }

  /**
   * O(1) Atomic Supplier Transaction Insert
   */
  async addSupplierTransactionAtomic(newStx: SupplierTransaction): Promise<void> {
    return this.enqueueWrite(async () => {
      const db = await this.openDB();
    const amountPaise = newStx.amountPaise !== undefined ? Math.round(newStx.amountPaise) : toPaise(newStx.amount);
    const record: SupplierTransaction = {
      ...newStx,
      amountPaise,
      amount: fromPaise(amountPaise),
    };

    return new Promise((resolve, reject) => {
      const idbTx = db.transaction(
        [STORE_NAMES.SUPPLIER_TRANSACTIONS, STORE_NAMES.SUPPLIERS],
        'readwrite'
      );
      const stStore = idbTx.objectStore(STORE_NAMES.SUPPLIER_TRANSACTIONS);
      const sStore = idbTx.objectStore(STORE_NAMES.SUPPLIERS);

      stStore.put(record);

      const sReq = sStore.get(record.supplierId);
      sReq.onsuccess = () => {
        const supp = sReq.result as Supplier | undefined;
        if (supp) {
          let purchases = supp.totalPurchasesPaise ?? 0;
          let paid = supp.totalPaidPaise ?? 0;
          if (record.type === 'PURCHASE') purchases = addPaise(purchases, amountPaise);
          else paid = addPaise(paid, amountPaise);
          sStore.put({
            ...supp,
            totalPurchasesPaise: purchases,
            totalPaidPaise: paid,
            netPayablePaise: subtractPaise(purchases, paid),
            transactionCount: (supp.transactionCount ?? 0) + 1,
            updatedAt: new Date().toISOString(),
          });
        }
      };

      idbTx.oncomplete = () => resolve();
      idbTx.onerror = () => reject(idbTx.error);
    });
    });
  }

  /**
   * O(1) Atomic Delete Supplier Transaction (recalculates supplier payable + reverts stock)
   */
  async deleteSupplierTransactionAtomic(stxId: string): Promise<boolean> {
    return this.enqueueWrite(async () => {
      const db = await this.openDB();
    const stores = [
      STORE_NAMES.SUPPLIER_TRANSACTIONS,
      STORE_NAMES.SUPPLIERS,
      STORE_NAMES.PRODUCTS,
    ];

    return new Promise((resolve, reject) => {
      let deleted = false;
      const idbTx = db.transaction(stores, 'readwrite');
      const stStore = idbTx.objectStore(STORE_NAMES.SUPPLIER_TRANSACTIONS);
      const sStore = idbTx.objectStore(STORE_NAMES.SUPPLIERS);
      const pStore = idbTx.objectStore(STORE_NAMES.PRODUCTS);

      const stReq = stStore.get(stxId);
      stReq.onsuccess = () => {
        const txToDelete = stReq.result as SupplierTransaction | undefined;
        if (!txToDelete) return;
        deleted = true;
        const amountPaise = txToDelete.amountPaise !== undefined ? Math.round(txToDelete.amountPaise) : toPaise(txToDelete.amount);

        stStore.delete(stxId);

        const sReq = sStore.get(txToDelete.supplierId);
        sReq.onsuccess = () => {
          const supp = sReq.result as Supplier | undefined;
          if (supp) {
            let purchases = supp.totalPurchasesPaise ?? 0;
            let paid = supp.totalPaidPaise ?? 0;
            if (txToDelete.type === 'PURCHASE') purchases = subtractPaise(purchases, amountPaise);
            else paid = subtractPaise(paid, amountPaise);
            sStore.put({
              ...supp,
              totalPurchasesPaise: purchases,
              totalPaidPaise: paid,
              netPayablePaise: subtractPaise(purchases, paid),
              transactionCount: Math.max(0, (supp.transactionCount ?? 1) - 1),
              updatedAt: new Date().toISOString(),
            });
          }
        };

        if (txToDelete.type === 'PURCHASE' && Array.isArray(txToDelete.items) && txToDelete.items.length > 0) {
          txToDelete.items.forEach(item => {
            const qty = Number(item.quantity) || 0;
            if (qty <= 0) return;

            const applyDecrement = (prod: Product) => {
              prod.stock = Math.max(0, Number(((Number(prod.stock) || 0) - qty).toFixed(3)));
              prod.updatedAt = new Date().toISOString();
              pStore.put(prod);
            };

            if (item.productId) {
              const pReq = pStore.get(item.productId);
              pReq.onsuccess = () => {
                if (pReq.result) applyDecrement(pReq.result as Product);
              };
            } else if (item.productName) {
              const targetName = item.productName.trim().toLowerCase();
              const pCursorReq = pStore.openCursor();
              pCursorReq.onsuccess = () => {
                const cursor = pCursorReq.result;
                if (!cursor) return;
                const prod = cursor.value as Product;
                if (prod.name.trim().toLowerCase() === targetName) {
                  applyDecrement(prod);
                  return;
                }
                cursor.continue();
              };
            }
          });
        }
      };

      idbTx.oncomplete = () => resolve(deleted);
      idbTx.onerror = () => reject(idbTx.error);
    });
    });
  }

  /**
   * Cursor-based Paginated Queries (limit = 50 default)
   */
  async getCustomersPage(options: {
    offset?: number;
    limit?: number;
    searchQuery?: string;
    sortBy?: 'name' | 'balance' | 'updatedAt';
    includeWalkin?: boolean;
  } = {}): Promise<PageResult<CustomerWithBalance>> {
    const { offset = 0, limit = 50, searchQuery = '', sortBy = 'updatedAt', includeWalkin = false } = options;
    await this.flushWrites();
    const db = await this.openDB();
    const q = searchQuery.trim().toLowerCase();

    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAMES.CUSTOMERS, 'readonly');
      const store = tx.objectStore(STORE_NAMES.CUSTOMERS);
      const indexName = sortBy === 'balance' ? 'by_balance' : sortBy === 'name' ? 'by_name' : 'by_updatedAt';
      const direction: IDBCursorDirection = sortBy === 'name' ? 'next' : 'prev';
      const source = store.index(indexName);

      const items: CustomerWithBalance[] = [];
      let matched = 0;
      let hasMore = false;

      const req = source.openCursor(null, direction);
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) {
          resolve({ items, hasMore, totalMatched: matched });
          return;
        }
        const c = cursor.value as Customer;
        if (!includeWalkin && (c.is_system_walkin || c.id === SYS_WALKIN_ID)) {
          cursor.continue();
          return;
        }

        if (q) {
          const match =
            c.name.toLowerCase().includes(q) ||
            (c.phone && c.phone.toLowerCase().includes(q)) ||
            (c.address && c.address.toLowerCase().includes(q));
          if (!match) {
            cursor.continue();
            return;
          }
        }

        if (matched >= offset && items.length < limit) {
          const udhaarPaise = c.totalUdhaarPaise ?? 0;
          const jamaPaise = c.totalJamaPaise ?? 0;
          const netPaise = c.currentBalancePaise ?? subtractPaise(udhaarPaise, jamaPaise);
          items.push({
            ...c,
            totalGave: fromPaise(udhaarPaise),
            totalGot: fromPaise(jamaPaise),
            netBalance: fromPaise(netPaise),
            lastTransactionDate: c.updatedAt,
            transactionCount: c.transactionCount ?? 0,
            isOverdue: false,
            overdueDays: 0,
          });
        } else if (items.length >= limit) {
          hasMore = true;
          resolve({ items, hasMore, totalMatched: matched + 1 });
          return;
        }
        matched++;
        cursor.continue();
      };
      req.onerror = () => reject(req.error);
    });
  }

  async getCustomerTransactionsPage(options: {
    customerId: string;
    cursorDate?: string;
    offset?: number;
    limit?: number;
    filterType?: 'ALL' | 'UDHAAR' | 'JAMA';
  }): Promise<PageResult<Transaction>> {
    const { customerId, cursorDate, offset = 0, limit = 50, filterType = 'ALL' } = options;
    await this.flushWrites();
    const db = await this.openDB();

    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAMES.TRANSACTIONS, 'readonly');
      const index = tx.objectStore(STORE_NAMES.TRANSACTIONS).index('by_customer_date');
      const upperBound = cursorDate ? [customerId, cursorDate] : [customerId, '\uffff'];
      const range = IDBKeyRange.bound([customerId, ''], upperBound, false, Boolean(cursorDate));

      const items: Transaction[] = [];
      let skipped = 0;
      let hasMore = false;

      const req = index.openCursor(range, 'prev');
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) {
          resolve({
            items,
            hasMore,
            nextCursorDate: items.length > 0 ? items[items.length - 1].date : undefined,
          });
          return;
        }

        const record = cursor.value as Transaction;
        if (filterType !== 'ALL' && record.type !== filterType) {
          cursor.continue();
          return;
        }

        if (!cursorDate && skipped < offset) {
          skipped++;
          cursor.continue();
          return;
        }

        if (items.length < limit) {
          items.push(record);
          cursor.continue();
        } else {
          hasMore = true;
          resolve({
            items,
            hasMore,
            nextCursorDate: items.length > 0 ? items[items.length - 1].date : undefined,
          });
        }
      };
      req.onerror = () => reject(req.error);
    });
  }

  async getSuppliersPage(options: {
    offset?: number;
    limit?: number;
    searchQuery?: string;
  } = {}): Promise<PageResult<SupplierWithBalance>> {
    const { offset = 0, limit = 50, searchQuery = '' } = options;
    const db = await this.openDB();
    const q = searchQuery.trim().toLowerCase();

    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAMES.SUPPLIERS, 'readonly');
      const index = tx.objectStore(STORE_NAMES.SUPPLIERS).index('by_payable');

      const items: SupplierWithBalance[] = [];
      let matched = 0;
      let hasMore = false;

      const req = index.openCursor(null, 'prev');
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) {
          resolve({ items, hasMore, totalMatched: matched });
          return;
        }
        const s = cursor.value as Supplier;
        if (q) {
          const match =
            s.name.toLowerCase().includes(q) ||
            (s.companyName && s.companyName.toLowerCase().includes(q)) ||
            (s.phone && s.phone.toLowerCase().includes(q)) ||
            (s.gstNumber && s.gstNumber.toLowerCase().includes(q));
          if (!match) {
            cursor.continue();
            return;
          }
        }

        if (matched >= offset && items.length < limit) {
          const purchasesPaise = s.totalPurchasesPaise ?? 0;
          const paidPaise = s.totalPaidPaise ?? 0;
          const duePaise = s.netPayablePaise ?? subtractPaise(purchasesPaise, paidPaise);
          items.push({
            ...s,
            totalPurchases: fromPaise(purchasesPaise),
            totalPaid: fromPaise(paidPaise),
            balanceDue: fromPaise(duePaise),
            lastTransactionDate: s.updatedAt,
            transactionCount: s.transactionCount ?? 0,
          });
        } else if (items.length >= limit) {
          hasMore = true;
          resolve({ items, hasMore, totalMatched: matched + 1 });
          return;
        }
        matched++;
        cursor.continue();
      };
      req.onerror = () => reject(req.error);
    });
  }

  async getSupplierTransactionsPage(options: {
    supplierId: string;
    cursorDate?: string;
    offset?: number;
    limit?: number;
    filterType?: 'ALL' | 'PURCHASE' | 'PAYMENT';
  }): Promise<PageResult<SupplierTransaction>> {
    const { supplierId, cursorDate, offset = 0, limit = 50, filterType = 'ALL' } = options;
    const db = await this.openDB();

    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAMES.SUPPLIER_TRANSACTIONS, 'readonly');
      const index = tx.objectStore(STORE_NAMES.SUPPLIER_TRANSACTIONS).index('by_supplier_date');
      const upperBound = cursorDate ? [supplierId, cursorDate] : [supplierId, '\uffff'];
      const range = IDBKeyRange.bound([supplierId, ''], upperBound, false, Boolean(cursorDate));

      const items: SupplierTransaction[] = [];
      let skipped = 0;
      let hasMore = false;

      const req = index.openCursor(range, 'prev');
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) {
          resolve({
            items,
            hasMore,
            nextCursorDate: items.length > 0 ? items[items.length - 1].date : undefined,
          });
          return;
        }
        const record = cursor.value as SupplierTransaction;
        if (filterType !== 'ALL' && record.type !== filterType) {
          cursor.continue();
          return;
        }
        if (!cursorDate && skipped < offset) {
          skipped++;
          cursor.continue();
          return;
        }
        if (items.length < limit) {
          items.push(record);
          cursor.continue();
        } else {
          hasMore = true;
          resolve({
            items,
            hasMore,
            nextCursorDate: items.length > 0 ? items[items.length - 1].date : undefined,
          });
        }
      };
      req.onerror = () => reject(req.error);
    });
  }

  async getProductsPage(options: {
    offset?: number;
    limit?: number;
    searchQuery?: string;
    lowStockOnly?: boolean;
  } = {}): Promise<PageResult<Product>> {
    const { offset = 0, limit = 50, searchQuery = '', lowStockOnly = false } = options;
    await this.flushWrites();
    const db = await this.openDB();
    const q = searchQuery.trim().toLowerCase();

    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAMES.PRODUCTS, 'readonly');
      const index = tx.objectStore(STORE_NAMES.PRODUCTS).index('by_name');

      const items: Product[] = [];
      let matched = 0;
      let hasMore = false;

      const req = index.openCursor(null, 'next');
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) {
          resolve({ items, hasMore, totalMatched: matched });
          return;
        }
        const p = cursor.value as Product;
        if (lowStockOnly && p.stock > (p.minThreshold ?? 5)) {
          cursor.continue();
          return;
        }
        if (q) {
          const match =
            p.name.toLowerCase().includes(q) ||
            (p.barcode && p.barcode.toLowerCase().includes(q)) ||
            p.unit.toLowerCase().includes(q);
          if (!match) {
            cursor.continue();
            return;
          }
        }
        if (matched >= offset && items.length < limit) {
          items.push(p);
        } else if (items.length >= limit) {
          hasMore = true;
          resolve({ items, hasMore, totalMatched: matched + 1 });
          return;
        }
        matched++;
        cursor.continue();
      };
      req.onerror = () => reject(req.error);
    });
  }

  /**
   * Indexed O(1)-style Dashboard Summary:
   * Scans cached customer/supplier/product records and bounds transactions strictly
   * to today's ISO range via `by_date` index (never loading all historical transactions into RAM).
   */
  async getDashboardSummary(): Promise<DashboardSummary> {
    await this.flushWrites();
    const db = await this.openDB();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);
    const startIso = startOfToday.toISOString();
    const endIso = endOfToday.toISOString();

    return new Promise((resolve, reject) => {
      const tx = db.transaction(
        [STORE_NAMES.CUSTOMERS, STORE_NAMES.SUPPLIERS, STORE_NAMES.PRODUCTS, STORE_NAMES.TRANSACTIONS],
        'readonly'
      );

      let customersList: Customer[] = [];
      let suppliersList: Supplier[] = [];
      let productsList: Product[] = [];
      let todayTxs: Transaction[] = [];

      const cReq = tx.objectStore(STORE_NAMES.CUSTOMERS).getAll();
      cReq.onsuccess = () => {
        customersList = (cReq.result as Customer[]) || [];
      };

      const sReq = tx.objectStore(STORE_NAMES.SUPPLIERS).getAll();
      sReq.onsuccess = () => {
        suppliersList = (sReq.result as Supplier[]) || [];
      };

      const pReq = tx.objectStore(STORE_NAMES.PRODUCTS).getAll();
      pReq.onsuccess = () => {
        productsList = (pReq.result as Product[]) || [];
      };

      const tIndex = tx.objectStore(STORE_NAMES.TRANSACTIONS).index('by_date');
      const tRange = IDBKeyRange.bound(startIso, endIso, false, false);
      const tReq = tIndex.getAll(tRange);
      tReq.onsuccess = () => {
        todayTxs = (tReq.result as Transaction[]) || [];
      };

      tx.oncomplete = () => {
        let totalReceivablePaise = 0;
        let totalAdvancePaise = 0;
        let customersWithDueCount = 0;
        let totalCustomersCount = 0;
        for (const c of customersList) {
          if (!c.is_system_walkin && c.id !== SYS_WALKIN_ID) {
            totalCustomersCount++;
            const net = c.currentBalancePaise ?? subtractPaise(c.totalUdhaarPaise, c.totalJamaPaise);
            if (net > 0) {
              totalReceivablePaise = addPaise(totalReceivablePaise, net);
              customersWithDueCount++;
            } else if (net < 0) {
              totalAdvancePaise = addPaise(totalAdvancePaise, Math.abs(net));
            }
          }
        }

        let totalPayablePaise = 0;
        for (const s of suppliersList) {
          const due = s.netPayablePaise ?? subtractPaise(s.totalPurchasesPaise, s.totalPaidPaise);
          if (due > 0) {
            totalPayablePaise = addPaise(totalPayablePaise, due);
          }
        }

        let totalStockValuePaise = 0;
        let lowStockProductsCount = 0;
        for (const p of productsList) {
          const costPaise = p.costPricePaise ?? toPaise(p.costPrice || p.sellingPrice);
          totalStockValuePaise = addPaise(totalStockValuePaise, multiplyPaise(costPaise, Number(p.stock) || 0));
          if ((Number(p.stock) || 0) <= (p.minThreshold ?? 5)) {
            lowStockProductsCount++;
          }
        }

        let todayCashInPaise = 0;
        let todayCashOutPaise = 0;
        for (const t of todayTxs) {
          if (t.status === 'VOIDED' || t.status === 'RETURNED') continue;
          const amtPaise = t.amountPaise !== undefined ? Math.round(t.amountPaise) : toPaise(t.amount);
          if (t.type === 'JAMA') {
            todayCashInPaise = addPaise(todayCashInPaise, amtPaise);
          } else if (t.type === 'UDHAAR') {
            todayCashOutPaise = addPaise(todayCashOutPaise, amtPaise);
          }
        }

        resolve({
          totalReceivablePaise,
          totalAdvancePaise,
          totalPayablePaise,
          totalStockValuePaise,
          todayCashInPaise,
          todayCashOutPaise,
          customersWithDueCount,
          totalCustomersCount,
          lowStockProductsCount,
        });
      };
      tx.onerror = () => reject(tx.error);
    });
  }

  /**
   * Chunked Cursor Streaming Helper (1,000 records per batch by default)
   */
  async streamStoreInBatches<T>(
    storeName: string,
    batchSize: number = 1000,
    onBatch: (batch: T[]) => Promise<void> | void
  ): Promise<number> {
    const db = await this.openDB();
    let totalCount = 0;
    let lastKey: IDBValidKey | undefined = undefined;

    while (true) {
      const batch: { key: IDBValidKey; value: T }[] = await new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const range = lastKey !== undefined ? IDBKeyRange.lowerBound(lastKey, true) : null;
        const items: { key: IDBValidKey; value: T }[] = [];
        const req = store.openCursor(range);
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor || items.length >= batchSize) {
            resolve(items);
            return;
          }
          items.push({ key: cursor.primaryKey, value: cursor.value as T });
          cursor.continue();
        };
        req.onerror = () => reject(req.error);
      });

      if (batch.length === 0) break;
      lastKey = batch[batch.length - 1].key;
      totalCount += batch.length;
      await onBatch(batch.map(b => b.value));
      if (batch.length < batchSize) break;
    }

    return totalCount;
  }

  /**
   * Self-Healing Audit Helper:
   * Streams transactions and supplierTransactions in chunks of 2,000 records
   * to verify and repair any cached customer/supplier paise counters.
   */
  async reconcileAllBalances(): Promise<{
    customersChecked: number;
    customersRepaired: number;
    suppliersChecked: number;
    suppliersRepaired: number;
  }> {
    await this.flushWrites();
    const custMap = new Map<string, { udhaar: number; jama: number; count: number }>();
    const suppMap = new Map<string, { purchases: number; paid: number; count: number }>();

    await this.streamStoreInBatches<Transaction>(STORE_NAMES.TRANSACTIONS, 2000, batch => {
      for (const t of batch) {
        const entry = custMap.get(t.customerId) || { udhaar: 0, jama: 0, count: 0 };
        entry.count++;
        if (t.status !== 'VOIDED' && t.status !== 'RETURNED') {
          const paise = t.amountPaise !== undefined ? Math.round(t.amountPaise) : toPaise(t.amount);
          if (t.type === 'UDHAAR') entry.udhaar = addPaise(entry.udhaar, paise);
          else if (t.type === 'JAMA') entry.jama = addPaise(entry.jama, paise);
        }
        custMap.set(t.customerId, entry);
      }
    });

    await this.streamStoreInBatches<SupplierTransaction>(STORE_NAMES.SUPPLIER_TRANSACTIONS, 2000, batch => {
      for (const st of batch) {
        const entry = suppMap.get(st.supplierId) || { purchases: 0, paid: 0, count: 0 };
        entry.count++;
        const paise = st.amountPaise !== undefined ? Math.round(st.amountPaise) : toPaise(st.amount);
        if (st.type === 'PURCHASE') entry.purchases = addPaise(entry.purchases, paise);
        else entry.paid = addPaise(entry.paid, paise);
        suppMap.set(st.supplierId, entry);
      }
    });

    const db = await this.openDB();
    let customersChecked = 0;
    let customersRepaired = 0;
    let suppliersChecked = 0;
    let suppliersRepaired = 0;

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_NAMES.CUSTOMERS, STORE_NAMES.SUPPLIERS], 'readwrite');
      const cStore = tx.objectStore(STORE_NAMES.CUSTOMERS);
      const sStore = tx.objectStore(STORE_NAMES.SUPPLIERS);

      const cReq = cStore.openCursor();
      cReq.onsuccess = () => {
        const cursor = cReq.result;
        if (!cursor) return;
        const c = cursor.value as Customer;
        customersChecked++;
        const agg = custMap.get(c.id) || { udhaar: 0, jama: 0, count: 0 };
        const net = subtractPaise(agg.udhaar, agg.jama);
        if (
          c.totalUdhaarPaise !== agg.udhaar ||
          c.totalJamaPaise !== agg.jama ||
          c.currentBalancePaise !== net ||
          c.transactionCount !== agg.count
        ) {
          customersRepaired++;
          cursor.update({
            ...c,
            totalUdhaarPaise: agg.udhaar,
            totalJamaPaise: agg.jama,
            currentBalancePaise: net,
            balance: fromPaise(net),
            transactionCount: agg.count,
          });
        }
        cursor.continue();
      };

      const sReq = sStore.openCursor();
      sReq.onsuccess = () => {
        const cursor = sReq.result;
        if (!cursor) return;
        const s = cursor.value as Supplier;
        suppliersChecked++;
        const agg = suppMap.get(s.id) || { purchases: 0, paid: 0, count: 0 };
        const due = subtractPaise(agg.purchases, agg.paid);
        if (
          s.totalPurchasesPaise !== agg.purchases ||
          s.totalPaidPaise !== agg.paid ||
          s.netPayablePaise !== due ||
          s.transactionCount !== agg.count
        ) {
          suppliersRepaired++;
          cursor.update({
            ...s,
            totalPurchasesPaise: agg.purchases,
            totalPaidPaise: agg.paid,
            netPayablePaise: due,
            transactionCount: agg.count,
          });
        }
        cursor.continue();
      };

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    return { customersChecked, customersRepaired, suppliersChecked, suppliersRepaired };
  }
}

export const primaryDb = new PrimaryDatabaseEngine();
