import { Product } from '../types';
import { generateSecureId } from '../utils/security';

export interface LocalNotificationItem {
  id: string;
  title: string;
  body: string;
  timestamp: string;
  productId: string;
  productName: string;
  currentStock: number;
  minThreshold: number;
  unit: string;
}

const NOTIFICATIONS_STORAGE_KEY = 'apna_khata_local_notifications_v3';

export class LocalNotificationService {
  // Request system notification permission on user gesture
  static async requestPermission(): Promise<boolean> {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      try {
        if (Notification.permission === 'granted') return true;
        if (Notification.permission !== 'denied') {
          const res = await Notification.requestPermission();
          return res === 'granted';
        }
      } catch (e) {
        console.warn('System Notification permission request failed', e);
      }
    }
    return false;
  }

  // Trigger Local System Notification for Low Stock Threshold
  static triggerLowStockAlert(product: Product, newStock: number): void {
    const threshold = product.minThreshold ?? 5;
    const title = `⚠️ Low Stock Warning: ${product.name}`;
    const body = `Only ${newStock} ${product.unit} left (Threshold: ${threshold} ${product.unit}). Please restock!`;

    // 1. Native / System Notification (if browser supports it)
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'granted') {
        try {
          new Notification(title, {
            body,
            badge: '/favicon.ico',
            icon: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="%23f59e0b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
            tag: `stock_${product.id}_${Date.now()}`,
          });
        } catch (e) {
          console.warn('Native notification spawn failed, using in-app notification', e);
        }
      } else if (Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {});
      }
    }

    // 2. Save to local notification log
    const notificationItem: LocalNotificationItem = {
      id: generateSecureId('notif'),
      title,
      body,
      timestamp: new Date().toISOString(),
      productId: product.id,
      productName: product.name,
      currentStock: newStock,
      minThreshold: threshold,
      unit: product.unit,
    };

    const existing = this.getNotificationHistory();
    existing.unshift(notificationItem);
    if (existing.length > 20) existing.pop();
    try {
      localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(existing));
    } catch (_) {}

    // 4. Dispatch in-app broadcast event for live UI toast banner
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('low-stock-system-notification', {
          detail: notificationItem,
        })
      );
    }
  }

  static getNotificationHistory(): LocalNotificationItem[] {
    try {
      const raw = localStorage.getItem(NOTIFICATIONS_STORAGE_KEY);
      if (!raw) return [];
      return JSON.parse(raw);
    } catch {
      return [];
    }
  }

  static clearHistory(): void {
    try {
      localStorage.removeItem(NOTIFICATIONS_STORAGE_KEY);
    } catch (_) {}
  }
}
