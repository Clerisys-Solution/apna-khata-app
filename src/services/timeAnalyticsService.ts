import { LocalKhataStorage } from './storage';
import { Transaction, SupplierTransaction } from '../types';

export type TimeHorizon = 'TODAY' | 'TOMORROW' | 'THIS_MONTH' | 'THIS_YEAR' | 'CUSTOM';

export interface BarDataPoint {
  label: string;
  salesInflow: number;
  stockOutflow: number;
}

export interface PeriodSummary {
  totalSales: number;
  totalStockBuys: number;
  netMarginOrCash: number;
  clearedCash: number;
  pendingDues: number;
  chartBars: BarDataPoint[];
}

export class TimeAnalyticsService {
  /**
   * Evaluates date boundaries and generates aggregated metrics
   */
  static getMetrics(
    horizon: TimeHorizon, 
    customStart?: string, 
    customEnd?: string
  ): PeriodSummary {
    const transactions = LocalKhataStorage.getTransactions().filter(t => t.status !== 'VOIDED' && t.status !== 'RETURNED');
    const supplierTxs = LocalKhataStorage.getSupplierTransactions();
    const now = new Date();

    const start = new Date(now);
    const end = new Date(now);

    let isTomorrow = false;

    switch (horizon) {
      case 'TODAY':
        start.setHours(0, 0, 0, 0);
        end.setHours(23, 59, 59, 999);
        break;

      case 'TOMORROW':
        isTomorrow = true;
        start.setDate(now.getDate() + 1);
        start.setHours(0, 0, 0, 0);
        end.setDate(now.getDate() + 1);
        end.setHours(23, 59, 59, 999);
        break;

      case 'THIS_MONTH':
        start.setDate(1);
        start.setHours(0, 0, 0, 0);
        end.setMonth(now.getMonth() + 1, 0);
        end.setHours(23, 59, 59, 999);
        break;

      case 'THIS_YEAR':
        start.setMonth(0, 1);
        start.setHours(0, 0, 0, 0);
        end.setMonth(11, 31);
        end.setHours(23, 59, 59, 999);
        break;

      case 'CUSTOM':
        if (customStart) start.setTime(new Date(customStart).getTime());
        if (customEnd) {
          const e = new Date(customEnd);
          e.setHours(23, 59, 59, 999);
          end.setTime(e.getTime());
        }
        break;
    }

    // Filter relevant customer transactions
    const periodTxs = isTomorrow
      ? transactions.filter(t => t.dueDate && new Date(t.dueDate).toDateString() === start.toDateString())
      : transactions.filter(t => {
          const txTime = new Date(t.date).getTime();
          return txTime >= start.getTime() && txTime <= end.getTime();
        });

    // Filter supplier transactions
    const periodSuppTxs = isTomorrow
      ? supplierTxs.filter(t => t.dueDate && new Date(t.dueDate).toDateString() === start.toDateString())
      : supplierTxs.filter(t => {
          const txTime = new Date(t.date).getTime();
          return txTime >= start.getTime() && txTime <= end.getTime();
        });

    let totalSales = 0;
    let totalStockBuys = 0;
    let clearedCash = 0;
    let pendingDues = 0;

    periodTxs.forEach(t => {
      if (t.type === 'JAMA' || t.isCounterSale || t.is_counter_sale) {
        totalSales += t.amount;
        clearedCash += t.amount;
      } else if (t.type === 'UDHAAR') {
        pendingDues += t.amount;
      }
    });

    periodSuppTxs.forEach(st => {
      if (st.type === 'PURCHASE') {
        totalStockBuys += st.amount;
      }
    });

    const chartBars = this.generateChartBars(horizon, periodTxs, periodSuppTxs);

    return {
      totalSales,
      totalStockBuys,
      clearedCash,
      pendingDues,
      netMarginOrCash: Math.round((totalSales - totalStockBuys) * 100) / 100,
      chartBars,
    };
  }

  private static generateChartBars(
    horizon: TimeHorizon, 
    txs: Transaction[], 
    suppTxs: SupplierTransaction[]
  ): BarDataPoint[] {
    if (horizon === 'TODAY' || horizon === 'TOMORROW') {
      const slots = ['Morning', 'Afternoon', 'Evening', 'Night'];
      const slotSales = [0, 0, 0, 0];
      const slotBuys = [0, 0, 0, 0];

      txs.forEach(t => {
        if (t.type === 'JAMA' || t.isCounterSale || t.is_counter_sale) {
          const hour = new Date(t.date).getHours();
          const slotIdx = hour < 12 ? 0 : hour < 16 ? 1 : hour < 20 ? 2 : 3;
          slotSales[slotIdx] += t.amount;
        }
      });

      suppTxs.forEach(t => {
        if (t.type === 'PURCHASE') {
          const hour = new Date(t.date).getHours();
          const slotIdx = hour < 12 ? 0 : hour < 16 ? 1 : hour < 20 ? 2 : 3;
          slotBuys[slotIdx] += t.amount;
        }
      });

      return slots.map((label, i) => ({
        label,
        salesInflow: slotSales[i],
        stockOutflow: slotBuys[i],
      }));
    }

    if (horizon === 'THIS_MONTH') {
      const weeks = ['Week 1', 'Week 2', 'Week 3', 'Week 4'];
      const weekSales = [0, 0, 0, 0];
      const weekBuys = [0, 0, 0, 0];

      txs.forEach(t => {
        if (t.type === 'JAMA' || t.isCounterSale || t.is_counter_sale) {
          const day = new Date(t.date).getDate();
          const wIdx = Math.min(3, Math.floor((day - 1) / 7));
          weekSales[wIdx] += t.amount;
        }
      });

      suppTxs.forEach(t => {
        if (t.type === 'PURCHASE') {
          const day = new Date(t.date).getDate();
          const wIdx = Math.min(3, Math.floor((day - 1) / 7));
          weekBuys[wIdx] += t.amount;
        }
      });

      return weeks.map((label, i) => ({
        label,
        salesInflow: weekSales[i],
        stockOutflow: weekBuys[i],
      }));
    }

    if (horizon === 'THIS_YEAR') {
      const quarters = ['Q1', 'Q2', 'Q3', 'Q4'];
      const qSales = [0, 0, 0, 0];
      const qBuys = [0, 0, 0, 0];

      txs.forEach(t => {
        if (t.type === 'JAMA' || t.isCounterSale || t.is_counter_sale) {
          const month = new Date(t.date).getMonth();
          const qIdx = Math.floor(month / 3);
          qSales[qIdx] += t.amount;
        }
      });

      suppTxs.forEach(t => {
        if (t.type === 'PURCHASE') {
          const month = new Date(t.date).getMonth();
          const qIdx = Math.floor(month / 3);
          qBuys[qIdx] += t.amount;
        }
      });

      return quarters.map((label, i) => ({
        label,
        salesInflow: qSales[i],
        stockOutflow: qBuys[i],
      }));
    }

    // Default / Custom
    return [
      { label: 'Start', salesInflow: 0, stockOutflow: 0 },
      { label: 'Mid', salesInflow: 0, stockOutflow: 0 },
      { label: 'End', salesInflow: 0, stockOutflow: 0 },
    ];
  }
}

