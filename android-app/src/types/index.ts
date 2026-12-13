export type TransactionType = 'UDHAAR' | 'JAMA'; // UDHAAR = You Gave (Debit / Red / Due), JAMA = You Received (Credit / Green / Paid)

export type TransactionStatus = 'ACTIVE' | 'VOIDED' | 'RETURNED';

export type PricingTier = 'STANDARD' | 'PREFERRED' | 'WHOLESALE';

export type ProfitCalculationMode =
  | 'CUSTOM_MARGIN'
  | 'ITEMIZED_COGS'
  | 'CASH_REALIZATION'
  | 'ESTIMATED_MARGIN'
  | 'REALIZED_CASH';

export interface Customer {
  id: string;
  name: string;
  phone: string;
  address?: string;
  notes?: string;
  balance?: number;
  totalUdhaarPaise?: number;
  totalJamaPaise?: number;
  currentBalancePaise?: number;
  transactionCount?: number;
  pricingTier?: PricingTier; // Default 'STANDARD'
  customDiscountPercent?: number; // Optional customer-specific discount percentage
  createdAt: string;
  updatedAt: string;
  is_system_walkin?: boolean; // Dedicated walk-in customer for anonymous sales
}

export interface CartItemSale {
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
}

export interface Transaction {
  id: string;
  customerId: string;
  type: TransactionType;
  amount: number;
  amountPaise?: number;
  date: string; // ISO string
  dueDate?: string; // Optional expected due date (for credit entries)
  note?: string;
  billNumber?: string;
  paymentMode?: 'CASH' | 'UPI' | 'OTHER';
  photoProofUrl?: string; // Local storage path or data URI of bill photo
  productId?: string;
  productQuantity?: number;
  is_counter_sale?: boolean; // Quick walk-in cash / counter sale
  isCounterSale?: boolean; // For Galla quick sales alias
  cartItems?: CartItemSale[];
  status?: TransactionStatus; // Default 'ACTIVE'
  voidReason?: string;
  reversedAt?: string;
}

export interface TransactionProofImage {
  id: string;
  customerId: string;
  transactionId?: string;
  imagePath: string; // Base64 data URI or file path
  type: 'GAVE' | 'GOT'; // GAVE = You Gave / Due bill, GOT = You Received / Paid receipt
  amount?: number;
  timestamp: string; // ISO string
  notes?: string;
  sha256Hash?: string; // Tamper-evident local SHA-256 integrity hash
  watermarked?: boolean;
}

export interface Product {
  id: string;
  name: string;
  sellingPrice: number;
  sellingPricePaise?: number;
  costPrice: number;
  costPricePaise?: number;
  stock: number;
  minThreshold: number; // default: 5 units
  minStockAlert?: number; // Custom low stock threshold (defaults to minThreshold or 5)
  unit: string; // 'pkt', 'kg', 'pcs', 'ltr', 'bag', 'box'
  barcode?: string;
  updatedAt: string;
}

export type BusinessRegistrationType = 'UNREGISTERED' | 'COMPOSITION' | 'REGULAR_GST';

export type InvoiceTemplateId =
  | 'EXECUTIVE_NAVY'
  | 'CLASSIC_GRID'
  | 'TEAL_CORPORATE'
  | 'MINIMAL_STUDIO'
  | 'SAGE_MODERN';

export interface BusinessProfile {
  businessName: string;
  ownerName: string;
  phone: string;
  address: string;
  upiId?: string;
  currencySymbol: string; // '₹', '$', '€', '£'
  numberFormat: 'INDIAN' | 'INTERNATIONAL'; // Indian (Lakhs/Crores) vs International (Millions)
  billFooterNote: string;
  receiptPrintMode?: 'A4' | 'THERMAL';
  invoiceTemplate?: InvoiceTemplateId;
  shopLogoDataUrl?: string;
  autoBackupReminder?: boolean;
  lastBackupDate?: string;
  lastAnnualAuditDate?: string;
  registrationType?: BusinessRegistrationType;
  gstin?: string;
  stateCode?: string;
  invoicePrefix?: string;
  nextInvoiceSeq?: number;
  nextInvoiceSequence?: number;
  retentionYears?: number; // Statutory retention schedule (1, 3, or 8 years - default 8)
  statutoryRetentionYears?: number;
  isUpiQrEnabled?: boolean;
  upiQrMode?: 'AUTO' | 'CUSTOM';
  customQrImageDataUrl?: string;
  bankAccountHolderName?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankIfscCode?: string;
  profitMode?: ProfitCalculationMode;
  customMarginPercent?: number; // e.g. 8, 18, 20, 22, 35 (replaces locked 22%)
  tradeCategory?: 'GROCERY' | 'WHOLESALE' | 'ELECTRONICS' | 'APPAREL' | 'GENERAL';
}

export interface DpdpaConsentRecord {
  hasConsented: boolean;
  consentTimestamp: string;
  merchantName: string;
  deviceFingerprint: string;
}

export type StatementInterval =
  | 'THIS_MONTH'
  | 'LAST_MONTH'
  | 'QUARTERLY'
  | 'ANNUAL'
  | 'ALL_TIME'
  | 'CUSTOM';

export interface SearchHistoryItem {
  id: string;
  query: string;
  searchedAt: string;
}

export interface CustomerWithBalance extends Customer {
  totalGave: number;   // Total Credit Given
  totalGot: number;    // Total Cash/UPI Received
  netBalance: number;  // totalGave - totalGot (>0 = Customer owes store)
  lastTransactionDate?: string;
  transactionCount: number;
  isOverdue?: boolean;
  overdueDays?: number;
  earliestDueDate?: string;
}

export interface DashboardStats {
  totalPendingDue: number;
  totalReceivedToday: number;
  totalGaveToday: number;
  customersWithDueCount: number;
  totalCustomersCount: number;
  overdueCustomersCount: number;
  netEstimatedEarnings?: number;
  netProfitLabel?: string;
  netProfitMode?: ProfitCalculationMode;
  realizedCashInHand?: number;
  todayCounterCashSales?: number;
  todayCounterSalesCount?: number;
}

export type DateFilter = 'TODAY' | 'THIS_WEEK' | 'THIS_MONTH' | 'ALL_TIME';

export interface GlobalSearchResults {
  customers: CustomerWithBalance[];
  products: Product[];
  transactions: (Transaction & { customerName: string })[];
}

export type AuditReportInterval = 'MONTHLY' | 'QUARTERLY' | 'ANNUAL' | 'CUSTOM';

export interface ExecutiveFinancialSummary {
  totalGrossSalesRevenue: number;
  totalCashCollected: number;
  totalOutstandingDue: number;
  totalCostOfGoodsSold: number;
  netEstimatedEarnings: number;
  transactionCount: number;
}

export interface InventoryPerformanceItem {
  productName: string;
  unitsSold: number;
  sellingPrice: number;
  costPrice: number;
  totalSalesVolume: number;
  remainingStock: number;
}

export interface CustomerCreditAuditItem {
  customerName: string;
  phone: string;
  totalPurchased: number;
  cashCleared: number;
  balanceDue: number;
  lastPaymentDate?: string;
}

export interface ComprehensiveAuditReportData {
  interval: AuditReportInterval;
  periodLabel: string;
  startDate: string;
  endDate: string;
  generatedAt: string;
  executiveSummary: ExecutiveFinancialSummary;
  inventoryPerformance: InventoryPerformanceItem[];
  customerAudit: CustomerCreditAuditItem[];
  transactionsLog: (Transaction & { customerName: string })[];
}

// ==========================================
// SUPPLIER KHATA / VENDOR LEDGER MODELS
// ==========================================
export type SupplierTransactionType = 'PURCHASE' | 'PAYMENT'; // PURCHASE = Stock In / Credit (You Owe / Red), PAYMENT = Paid to Vendor (Green)

export interface Supplier {
  id: string;
  name: string;
  phone: string;
  companyName?: string;
  address?: string;
  gstNumber?: string;
  notes?: string;
  totalPurchasesPaise?: number;
  totalPaidPaise?: number;
  netPayablePaise?: number;
  transactionCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface PurchaseItemDetail {
  productId?: string;
  productName: string;
  quantity: number;
  unit: string;
  rate: number;
  total: number;
}

export interface SupplierTransaction {
  id: string;
  supplierId: string;
  type: SupplierTransactionType;
  amount: number;
  amountPaise?: number;
  date: string; // ISO string
  dueDate?: string;
  invoiceNumber?: string;
  paymentMode?: 'CASH' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE' | 'OTHER';
  note?: string;
  itemsSummary?: string;
  items?: PurchaseItemDetail[];
}

export interface SupplierWithBalance extends Supplier {
  totalPurchases: number; // Total purchases from vendor
  totalPaid: number;      // Total payments made to vendor
  balanceDue: number;     // totalPurchases - totalPaid (>0 means store owes vendor)
  lastTransactionDate?: string;
  transactionCount: number;
}

export interface DashboardSummary {
  totalReceivablePaise: number;
  totalAdvancePaise: number;
  totalPayablePaise: number;
  totalStockValuePaise: number;
  todayCashInPaise: number;
  todayCashOutPaise: number;
  customersWithDueCount: number;
  totalCustomersCount: number;
  lowStockProductsCount: number;
}

export interface PageResult<T> {
  items: T[];
  hasMore: boolean;
  nextCursorDate?: string;
  totalMatched?: number;
}

export interface RecycleBinItem {
  id: string;
  itemType: 'CUSTOMER' | 'TRANSACTION';
  originalId: string;
  title: string;
  subtitle?: string;
  amount?: number;
  data: any;
  deletedAt: string;
  expiresAt: string;
}

declare global {
  interface Window {
    desktopAPI?: {
      exitApp: () => void;
      reloadApp: () => void;
      uninstallApp: () => Promise<{ ok: boolean; message?: string }>;
    };
  }
}


