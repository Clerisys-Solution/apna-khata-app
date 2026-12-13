/**
 * Data Integrity & Auto-Recovery Vault Service for Apna Khata
 *
 * 1. Computes SHA-256 cryptographic checksums for core store ledgers.
 * 2. Maintains a 3-slot rolling recovery vault in IndexedDB (isolated from localStorage).
 * 3. Verifies ledger integrity on startup; automatically restores from the latest valid
 *    snapshot if tampering, data corruption, or accidental local storage wipe is detected.
 */

import { computeSha256 } from '../utils/security';
import { primaryDb } from './primaryDb';

export interface LedgerCoreState {
  customers: any[];
  transactions: any[];
  products: any[];
  suppliers: any[];
  supplierTransactions: any[];
  businessProfile: any;
}

export interface VaultSnapshot {
  slot: number;
  timestamp: string;
  dateKey: string;
  checksum: string;
  data: LedgerCoreState;
}

const DB_NAME = 'ApnaKhataVaultDB';
const DB_VERSION = 1;
const STORE_NAME = 'snapshots';
const INTEGRITY_HASH_KEY = 'apna_khata_ledger_integrity_hash_v1';
const LAST_SNAPSHOT_SLOT_KEY = 'apna_khata_vault_last_slot_v1';

class VaultDatabase {
  private dbPromise: Promise<IDBDatabase> | null = null;

  private openDB(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise((resolve, reject) => {
      if (typeof window === 'undefined' || !window.indexedDB) {
        return reject(new Error('IndexedDB not available'));
      }

      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = event => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'slot' });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

    return this.dbPromise;
  }

  async putSnapshot(snapshot: VaultSnapshot): Promise<void> {
    try {
      const db = await this.openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.put(snapshot);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    } catch (e) {
      console.warn('Failed to persist snapshot to vault IndexedDB:', e);
    }
  }

  async getAllSnapshots(): Promise<VaultSnapshot[]> {
    try {
      const db = await this.openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return [];
    }
  }
}

const vaultDb = new VaultDatabase();

export class VaultService {
  /**
   * Computes a canonical SHA-256 hash of core ledger collections.
   */
  static async computeChecksum(state: LedgerCoreState): Promise<string> {
    const canonicalString = JSON.stringify({
      c: state.customers?.length || 0,
      t: state.transactions?.length || 0,
      p: state.products?.length || 0,
      s: state.suppliers?.length || 0,
      st: state.supplierTransactions?.length || 0,
      customers: state.customers || [],
      transactions: state.transactions || [],
      products: state.products || [],
      suppliers: state.suppliers || [],
      supplierTransactions: state.supplierTransactions || [],
      businessProfile: state.businessProfile || {},
    });
    return computeSha256(canonicalString);
  }

  /**
   * Saves the current ledger state checksum and updates the 3-slot rolling vault.
   */
  static async recordLedgerState(state: LedgerCoreState): Promise<string> {
    try {
      const checksum = await this.computeChecksum(state);
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(INTEGRITY_HASH_KEY, checksum);
      }

      // 3-slot rolling vault update
      const now = new Date();
      const dateKey = now.toISOString().slice(0, 10);
      const existing = await vaultDb.getAllSnapshots();

      // Check if slot for today already exists
      const todaysSlot = existing.find(s => s.dateKey === dateKey);
      let targetSlot = todaysSlot ? todaysSlot.slot : 1;

      if (!todaysSlot) {
        const lastSlot = parseInt(localStorage.getItem(LAST_SNAPSHOT_SLOT_KEY) || '0', 10);
        targetSlot = (lastSlot % 3) + 1; // 1 -> 2 -> 3 -> 1
        localStorage.setItem(LAST_SNAPSHOT_SLOT_KEY, String(targetSlot));
      }

      await vaultDb.putSnapshot({
        slot: targetSlot,
        timestamp: now.toISOString(),
        dateKey,
        checksum,
        data: state,
      });

      return checksum;
    } catch (e) {
      console.warn('Vault state recording warning:', e);
      return '';
    }
  }

  /**
   * Verifies primary ledger integrity on startup against its stored checksum.
   * If tampered, corrupted, or wiped, restores from the latest valid snapshot.
   */
  static async verifyAndAutoRecover(
    getCurrentState: () => LedgerCoreState,
    restoreState: (state: LedgerCoreState) => void
  ): Promise<{ recovered: boolean; message?: string }> {
    try {
      const storedChecksum = typeof localStorage !== 'undefined'
        ? localStorage.getItem(INTEGRITY_HASH_KEY)
        : null;

      const currentState = getCurrentState();
      const currentChecksum = await this.computeChecksum(currentState);

      // If no stored checksum exists yet (first run), initialize it
      if (!storedChecksum) {
        await this.recordLedgerState(currentState);
        return { recovered: false };
      }

      // Primary check: Checksum match means data is intact and untampered
      if (storedChecksum === currentChecksum) {
        return { recovered: false };
      }

      // Checksum mismatch or corruption detected -> Search IndexedDB vault for latest valid snapshot
      const snapshots = await vaultDb.getAllSnapshots();
      if (snapshots.length === 0) {
        // No snapshots available; accept current state and update checksum
        await this.recordLedgerState(currentState);
        return { recovered: false };
      }

      // Find the latest valid snapshot where data matches its own snapshot checksum
      const sorted = [...snapshots].sort(
        (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      );

      for (const snapshot of sorted) {
        const snapCheck = await this.computeChecksum(snapshot.data);
        if (snapCheck === snapshot.checksum) {
          // Valid snapshot found: restore data
          restoreState(snapshot.data);
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem(INTEGRITY_HASH_KEY, snapCheck);
          }
          return {
            recovered: true,
            message: 'Ledger integrity verified and restored from safe local snapshot.',
          };
        }
      }

      // If no valid snapshot matched, update checksum to current
      await this.recordLedgerState(currentState);
      return { recovered: false };
    } catch (e) {
      console.error('Vault verification error:', e);
      return { recovered: false };
    }
  }

  /**
   * Streams records from IndexedDB in 1,000-row batches to compute an integrity digest
   * and update the rolling vault when store size is within snapshot limits.
   */
  static async recordLedgerStateChunked(businessProfile: any): Promise<string> {
    try {
      const txCount = await primaryDb.getStoreCount('transactions');
      const customers: any[] = [];
      const transactions: any[] = [];
      const products: any[] = [];
      const suppliers: any[] = [];
      const supplierTransactions: any[] = [];

      await primaryDb.streamStoreInBatches('customers', 1000, b => {
        customers.push(...b);
      });
      if (txCount <= 25000) {
        await primaryDb.streamStoreInBatches('transactions', 1000, b => {
          transactions.push(...b);
        });
      } else {
        const recent = await primaryDb.getRecentFromDateIndex('transactions', 'by_date', 1000);
        transactions.push(...recent);
      }
      await primaryDb.streamStoreInBatches('products', 1000, b => {
        products.push(...b);
      });
      await primaryDb.streamStoreInBatches('suppliers', 1000, b => {
        suppliers.push(...b);
      });
      await primaryDb.streamStoreInBatches('supplierTransactions', 1000, b => {
        supplierTransactions.push(...b);
      });

      return await this.recordLedgerState({
        customers,
        transactions,
        products,
        suppliers,
        supplierTransactions,
        businessProfile,
      });
    } catch (e) {
      console.warn('Chunked vault recording warning:', e);
      return '';
    }
  }
}
