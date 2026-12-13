import { CustomerWithBalance, Product, Transaction } from '../types';
import { sanitizeCsvField } from './csvExport';
import { ExportService } from './exportService';

export function exportTransactionsToCsv(transactions: Transaction[], customersMap: Record<string, string>): void {
  const headers = ['Transaction ID', 'Customer Name', 'Type', 'Amount (INR)', 'Date', 'Notes', 'Bill Number', 'Payment Mode'];
  
  const rows = transactions.map(t => [
    sanitizeCsvField(t.id),
    sanitizeCsvField(customersMap[t.customerId] || 'Unknown'),
    sanitizeCsvField(t.type === 'UDHAAR' ? 'UDHAAR (YOU GAVE)' : 'JAMA (YOU GOT)'),
    sanitizeCsvField(t.amount, true),
    sanitizeCsvField(new Date(t.date).toLocaleString('en-IN')),
    sanitizeCsvField(t.note || '-'),
    sanitizeCsvField(t.billNumber || '-'),
    sanitizeCsvField(t.paymentMode || 'CASH'),
  ]);

  const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  downloadBlob(csvContent, `ApnaKhata_Transactions_${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8;');
}

export function exportCustomersToCsv(customers: CustomerWithBalance[]): void {
  const headers = ['Customer ID', 'Customer Name', 'Phone', 'Address', 'Total Udhaar Given', 'Total Jama Received', 'Net Balance', 'Status'];

  const rows = customers.map(c => [
    sanitizeCsvField(c.id),
    sanitizeCsvField(c.name),
    sanitizeCsvField(c.phone),
    sanitizeCsvField(c.address || '-'),
    sanitizeCsvField(c.totalGave, true),
    sanitizeCsvField(c.totalGot, true),
    sanitizeCsvField(c.netBalance, true),
    sanitizeCsvField(c.netBalance > 0 ? 'DUE (TO COLLECT)' : c.netBalance < 0 ? 'ADVANCE' : 'CLEARED'),
  ]);

  const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  downloadBlob(csvContent, `ApnaKhata_Customers_Dues_${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8;');
}

export function exportProductsToCsv(products: Product[]): void {
  const headers = ['Product ID', 'Item Name', 'Price (INR)', 'Stock Quantity', 'Unit', 'Stock Status'];

  const rows = products.map(p => [
    sanitizeCsvField(p.id),
    sanitizeCsvField(p.name),
    sanitizeCsvField(p.sellingPrice, true),
    sanitizeCsvField(p.stock, true),
    sanitizeCsvField(p.unit),
    sanitizeCsvField(p.stock <= p.minThreshold ? 'LOW STOCK' : 'IN STOCK'),
  ]);

  const csvContent = ['# CONFIDENTIAL — INTERNAL OWNER / CA COPY ONLY', headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  downloadBlob(csvContent, `ApnaKhata_Stock_Inventory_${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8;');
}

export function exportDuesToCsv(customers: CustomerWithBalance[]): void {
  const dueCustomers = customers.filter(c => c.netBalance > 0).sort((a, b) => b.netBalance - a.netBalance);
  const headers = ['Serial No', 'Customer Name', 'Phone', 'Address', 'Pricing Tier', 'Total Credit Given', 'Total Received', 'Net Balance Due (INR)', 'Overdue Status'];

  const rows = dueCustomers.map((c, idx) => [
    sanitizeCsvField(idx + 1),
    sanitizeCsvField(c.name),
    sanitizeCsvField(c.phone),
    sanitizeCsvField(c.address || '-'),
    sanitizeCsvField(c.pricingTier || 'STANDARD'),
    sanitizeCsvField(c.totalGave, true),
    sanitizeCsvField(c.totalGot, true),
    sanitizeCsvField(c.netBalance, true),
    sanitizeCsvField(c.isOverdue ? 'OVERDUE' : 'PENDING'),
  ]);

  const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  downloadBlob(csvContent, `ApnaKhata_Dues_Summary_${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8;');
}

export function exportCollectionsToCsv(
  transactions: Transaction[],
  customersMap: Record<string, string>,
  filterLabel: string
): void {
  const validTxs = transactions
    .filter(t => (t.type === 'JAMA' || t.is_counter_sale || t.isCounterSale) && t.status !== 'VOIDED' && t.status !== 'RETURNED')
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const headers = ['Serial No', 'Date & Time', 'Customer Name', 'Type', 'Payment Mode', 'Amount Received (INR)', 'Bill Number', 'Notes'];

  const rows = validTxs.map((t, idx) => [
    sanitizeCsvField(idx + 1),
    sanitizeCsvField(new Date(t.date).toLocaleString('en-IN')),
    sanitizeCsvField(t.is_counter_sale || t.isCounterSale ? 'Walk-in Counter Sale' : customersMap[t.customerId] || 'Customer'),
    sanitizeCsvField(t.is_counter_sale || t.isCounterSale ? 'COUNTER_CASH' : 'CUSTOMER_JAMA'),
    sanitizeCsvField(t.paymentMode || 'CASH'),
    sanitizeCsvField(t.amount, true),
    sanitizeCsvField(t.billNumber || '-'),
    sanitizeCsvField(t.note || '-'),
  ]);

  const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  downloadBlob(csvContent, `ApnaKhata_Collections_${filterLabel.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8;');
}

function downloadBlob(content: string, filename: string, mimeType: string): void {
  ExportService.exportFile({
    filename,
    mimeType,
    data: '\uFEFF' + content,
    isBase64: false,
    title: filename,
  });
}
