import { Customer, Transaction, Supplier, SupplierTransaction, Product, ComprehensiveAuditReportData } from '../types';
import { ExportService } from './exportService';

/**
 * Standardized, Identifiable File Naming Engine
 * Enforces explicit entity naming, dates, and extensions with sanitization.
 */
export class FileNameFormatter {
  static sanitize(str: string): string {
    if (!str) return 'Record';
    return str
      .trim()
      .replace(/[\/\\:*?"<>|]/g, '')
      .replace(/\s+/g, '_')
      .replace(/_+/g, '_');
  }

  static getCompactDate(d: Date = new Date()): string {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}${mm}${dd}`;
  }

  static getTimestamp(d: Date = new Date()): string {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${yyyy}${mm}${dd}_${hh}${min}`;
  }

  // 1. Customer: Customer_[CustomerName]_[PhoneLast4]_[DateRange]_[YYYYMMDD].[ext]
  static customerStatement(customerName: string, phone: string, dateRange: string, ext: 'pdf' | 'csv'): string {
    const name = this.sanitize(customerName);
    const phoneClean = (phone || '').replace(/\D/g, '');
    const phoneLast4 = phoneClean.length >= 4 ? phoneClean.slice(-4) : (phoneClean || '0000');
    const range = this.sanitize(dateRange || 'All_Transactions');
    const yyyymmdd = this.getCompactDate();
    return `Customer_${name}_${phoneLast4}_${range}_${yyyymmdd}.${ext}`;
  }

  // 2. Supplier: Supplier_[VendorName]_[DateRange]_[YYYYMMDD].[ext]
  static supplierStatement(vendorName: string, dateRange: string, ext: 'pdf' | 'csv'): string {
    const name = this.sanitize(vendorName);
    const range = this.sanitize(dateRange || 'All_Transactions');
    const yyyymmdd = this.getCompactDate();
    return `Supplier_${name}_${range}_${yyyymmdd}.${ext}`;
  }

  // 3. Inventory: Inventory_Stock_Report_[ShopName]_[YYYYMMDD_HHmm].[ext]
  static inventoryReport(shopName: string, ext: 'pdf' | 'csv'): string {
    const shop = this.sanitize(shopName || 'Store');
    const timestamp = this.getTimestamp();
    return `Inventory_Stock_Report_${shop}_${timestamp}.${ext}`;
  }

  // 4. Business Report: Business_Report_[Interval]_[ShopName]_[YYYYMMDD].[ext]
  static businessReport(interval: string, shopName: string, ext: 'pdf' | 'csv'): string {
    const intvl = this.sanitize(interval || 'Annual');
    const shop = this.sanitize(shopName || 'Store');
    const yyyymmdd = this.getCompactDate();
    return `Business_Report_${intvl}_${shop}_${yyyymmdd}.${ext}`;
  }

  // 5. Category Purchases / Expenses: Expense_Breakdown_[CategoryName]_[YYYYMMDD].[ext]
  static expenseBreakdown(categoryName: string, ext: 'pdf' | 'csv'): string {
    const cat = this.sanitize(categoryName || 'General');
    const yyyymmdd = this.getCompactDate();
    return `Expense_Breakdown_${cat}_${yyyymmdd}.${ext}`;
  }
}

/**
 * RFC 4180 Compliant CSV field escaper with Formula Injection Defense.
 * If a text cell begins with formula triggers ('=', '+', '-', '@', '\t', '\r'),
 * it is safely prefixed with a single apostrophe (') to neutralize execution in Excel/LibreOffice.
 */
export function sanitizeCsvField(val: unknown, isNumeric = false): string {
  if (val === null || val === undefined) return '';
  let str = String(val);

  // CSV Formula Injection Shield for non-numeric text cells
  if (!isNumeric && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }

  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function escapeCsvField(val: unknown, isNumeric = false): string {
  return sanitizeCsvField(val, isNumeric);
}

/**
 * Downloads raw string content as a CSV file using universal ExportService
 */
export function downloadCsvFile(content: string, filename: string): void {
  ExportService.exportFile({
    filename,
    mimeType: 'text/csv;charset=utf-8;',
    data: content,
    isBase64: false,
    title: filename,
  });
}

/**
 * 100% Offline RFC 4180 CsvExportService Class
 * Provides full export workflows for Customers, Suppliers, Inventory, Business Reports & Expense Categories
 */
export class CsvExportService {
  /**
   * Customer Ledger CSV Export
   * Headers: Date, Transaction ID, Type (Gave/Got), Amount, Running Balance, Status, Notes
   */
  static exportCustomerCsv(
    customer: Customer,
    transactions: (Transaction & { runningBalance?: number })[],
    dateRangeLabel?: string
  ): string {
    const headers = ['Date', 'Transaction ID', 'Type (Gave/Got)', 'Amount', 'Running Balance', 'Status', 'Payment Mode', 'Notes'];
    
    // Sort chronologically
    const sorted = [...transactions].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );

    let runningBal = 0;
    const rows = sorted.map(t => {
      const isUdhaar = t.type === 'UDHAAR';
      const amt = Number(t.amount) || 0;
      const isInactive = t.status === 'VOIDED' || t.status === 'RETURNED';
      if (!isInactive) {
        if (isUdhaar) {
          runningBal += amt;
        } else {
          runningBal -= amt;
        }
      }

      const dateStr = new Date(t.date).toISOString().slice(0, 10);
      const typeStr = isUdhaar ? 'GAVE' : 'GOT';
      const statusStr = t.status || 'ACTIVE';
      const modeStr = t.paymentMode || (isUdhaar ? 'CREDIT' : 'CASH');
      const noteStr = t.note || (t.billNumber ? `Bill #${t.billNumber}` : '-');

      return [
        sanitizeCsvField(dateStr),
        sanitizeCsvField(t.id),
        sanitizeCsvField(typeStr),
        sanitizeCsvField(amt.toFixed(2), true),
        sanitizeCsvField(runningBal.toFixed(2), true),
        sanitizeCsvField(statusStr),
        sanitizeCsvField(modeStr),
        sanitizeCsvField(noteStr),
      ].join(',');
    });

    const csvContent = [headers.join(','), ...rows].join('\r\n');
    const rangeClean = FileNameFormatter.sanitize(dateRangeLabel || 'All_Transactions');
    const custClean = FileNameFormatter.sanitize(customer.name);
    const filename = `Statements/${custClean}_${rangeClean}.csv`;

    downloadCsvFile(csvContent, filename);
    return filename;
  }

  /**
   * Supplier Account CSV Export
   * Headers: Date,Bill Number,Purchase Amount (INR),Payment Made (INR),Net Payable
   */
  static exportSupplierCsv(
    supplier: Supplier,
    transactions: SupplierTransaction[],
    dateRangeLabel?: string
  ): string {
    const headers = [
      'Date',
      'Bill Number',
      'Purchase Amount (INR)',
      'Payment Made (INR)',
      'Net Payable',
    ];

    const sorted = [...transactions].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );

    let netPayable = 0;
    const rows = sorted.map(t => {
      const isPurchase = t.type === 'PURCHASE';
      const amt = Number(t.amount) || 0;
      let purchaseAmt = 0;
      let paymentAmt = 0;

      if (isPurchase) {
        purchaseAmt = amt;
        netPayable += amt;
      } else {
        paymentAmt = amt;
        netPayable -= amt;
      }

      const dateStr = new Date(t.date).toISOString().slice(0, 10);
      const billNum = t.invoiceNumber || '-';

      return [
        sanitizeCsvField(dateStr),
        sanitizeCsvField(billNum),
        sanitizeCsvField(purchaseAmt > 0 ? purchaseAmt.toFixed(2) : '0.00', true),
        sanitizeCsvField(paymentAmt > 0 ? paymentAmt.toFixed(2) : '0.00', true),
        sanitizeCsvField(netPayable.toFixed(2), true),
      ].join(',');
    });

    const csvContent = [headers.join(','), ...rows].join('\r\n');
    const filename = FileNameFormatter.supplierStatement(
      supplier.name,
      dateRangeLabel || 'All_Transactions',
      'csv'
    );

    downloadCsvFile(csvContent, filename);
    return filename;
  }

  /**
   * Full Inventory Stock Audit CSV Export
   * Headers: Product ID,Item Name,Selling Price (INR),Cost Price (INR),Stock Quantity,Unit,Status,Min Threshold,Barcode
   */
  static exportInventoryCsv(products: Product[], shopName = 'Store'): string {
    const headers = [
      'Product ID',
      'Item Name',
      'Selling Price (INR)',
      'Cost Price (INR)',
      'Stock Quantity',
      'Unit',
      'Stock Status',
      'Min Threshold',
      'Barcode',
    ];

    const rows = products.map(p => [
      sanitizeCsvField(p.id),
      sanitizeCsvField(p.name),
      sanitizeCsvField(p.sellingPrice.toFixed(2), true),
      sanitizeCsvField((p.costPrice || 0).toFixed(2), true),
      sanitizeCsvField(p.stock, true),
      sanitizeCsvField(p.unit),
      sanitizeCsvField(p.stock <= p.minThreshold ? 'LOW STOCK' : 'IN STOCK'),
      sanitizeCsvField(p.minThreshold, true),
      sanitizeCsvField(p.barcode || '-'),
    ].join(','));

    const csvContent = [headers.join(','), ...rows].join('\r\n');
    const filename = FileNameFormatter.inventoryReport(shopName, 'csv');

    downloadCsvFile(csvContent, filename);
    return filename;
  }

  /**
   * Business Analytics & Financial Audit Report CSV Export
   */
  static exportBusinessReportCsv(
    auditData: ComprehensiveAuditReportData,
    shopName = 'Store',
    intervalLabel = 'Annual'
  ): string {
    const lines: string[] = [];

    // Header Meta
    lines.push(`Business Report - ${auditData.periodLabel}`);
    lines.push(`Shop: ${shopName}`);
    lines.push(`Generated: ${new Date().toLocaleString('en-IN')}`);
    lines.push('');

    // Section 1: Store Summary
    lines.push('--- STORE SUMMARY ---');
    lines.push('Metric,Amount (INR)');
    lines.push(`Total Udhaar Given (Credit),${(auditData.executiveSummary.totalGrossSalesRevenue || 0).toFixed(2)}`);
    lines.push(`Total Jama Collected (Cash In),${(auditData.executiveSummary.totalCashCollected || 0).toFixed(2)}`);
    lines.push(`Net Outstanding Customer Receivables,${(auditData.executiveSummary.totalOutstandingDue || 0).toFixed(2)}`);
    lines.push(`Total Cost of Goods Sold,${(auditData.executiveSummary.totalCostOfGoodsSold || 0).toFixed(2)}`);
    lines.push(`Net Estimated Earnings,${(auditData.executiveSummary.netEstimatedEarnings || 0).toFixed(2)}`);
    lines.push(`Total Transactions Count,${auditData.executiveSummary.transactionCount || auditData.transactionsLog?.length || 0}`);
    lines.push('');

    // Section 2: Customer Audit / Outstanding Dues
    lines.push('--- CUSTOMER AUDIT & OUTSTANDING DUES ---');
    lines.push('Customer Name,Phone,Total Purchased (INR),Cash Cleared (INR),Balance Due (INR)');
    (auditData.customerAudit || []).forEach(c => {
      lines.push(`${sanitizeCsvField(c.customerName)},${sanitizeCsvField(c.phone)},${c.totalPurchased.toFixed(2)},${c.cashCleared.toFixed(2)},${c.balanceDue.toFixed(2)}`);
    });
    lines.push('');

    // Section 3: Inventory Performance & Stock Audit
    lines.push('--- INVENTORY PERFORMANCE & STOCK AUDIT ---');
    lines.push('Product Name,Units Sold,Selling Price (INR),Cost Price (INR),Sales Volume (INR),Remaining Stock');
    (auditData.inventoryPerformance || []).forEach(p => {
      lines.push(`${sanitizeCsvField(p.productName)},${p.unitsSold},${p.sellingPrice.toFixed(2)},${p.costPrice.toFixed(2)},${p.totalSalesVolume.toFixed(2)},${p.remainingStock}`);
    });

    const csvContent = lines.join('\r\n');
    const filename = FileNameFormatter.businessReport(intervalLabel, shopName, 'csv');

    downloadCsvFile(csvContent, filename);
    return filename;
  }

  /**
   * Category Purchases / Expense Breakdown CSV Export
   */
  static exportCategoryExpenseCsv(
    categoryName: string,
    transactions: SupplierTransaction[]
  ): string {
    const headers = ['Date', 'Invoice Number', 'Amount (INR)', 'Note'];
    const rows = transactions.map(t => [
      sanitizeCsvField(new Date(t.date).toISOString().slice(0, 10)),
      sanitizeCsvField(t.invoiceNumber || '-'),
      sanitizeCsvField(t.amount.toFixed(2), true),
      sanitizeCsvField(t.note || '-'),
    ].join(','));

    const csvContent = [headers.join(','), ...rows].join('\r\n');
    const filename = FileNameFormatter.expenseBreakdown(categoryName, 'csv');

    downloadCsvFile(csvContent, filename);
    return filename;
  }
}

// Backwards compatibility aliases
export const exportCustomerCsv = CsvExportService.exportCustomerCsv;
export const exportSupplierCsv = CsvExportService.exportSupplierCsv;
export const exportInventoryCsv = CsvExportService.exportInventoryCsv;
export const exportBusinessReportCsv = CsvExportService.exportBusinessReportCsv;
export const exportCategoryExpenseCsv = CsvExportService.exportCategoryExpenseCsv;
