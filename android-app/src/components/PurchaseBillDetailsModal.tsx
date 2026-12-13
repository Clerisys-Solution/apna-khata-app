import React, { useMemo, useState } from 'react';
import {
  X,
  Printer,
  CreditCard,
  Building2,
  Calendar,
  Receipt,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Phone,
  FileCheck,
  Download,
} from 'lucide-react';
import { SupplierTransaction, SupplierWithBalance, BusinessProfile } from '../types';
import { LocalKhataStorage } from '../services/storage';
import { ModalHeader } from './ModalHeader';
import { i18n } from '../services/i18n';
import { generatePurchaseBillPdf } from '../services/pdfReport';

interface PurchaseBillDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  transaction: SupplierTransaction | null;
  supplier: SupplierWithBalance | null;
  currencySymbol?: string;
  profile?: BusinessProfile;
  onRecordPayment?: (supplier: SupplierWithBalance, billNumber?: string, defaultAmount?: number) => void;
}

export const PurchaseBillDetailsModal: React.FC<PurchaseBillDetailsModalProps> = ({
  isOpen,
  onClose,
  transaction,
  supplier,
  currencySymbol = '₹',
  profile,
  onRecordPayment,
}) => {
  if (!isOpen || !transaction) return null;

  const storeProfile = profile || LocalKhataStorage.getBusinessProfile();
  const billNumber = transaction.invoiceNumber || `PO-${transaction.id.slice(-6).toUpperCase()}`;
  const isPaidDirectly = transaction.paymentMode && transaction.paymentMode !== 'OTHER';

  // Find linked payments for this specific invoice if any
  const allSupplierTxs = useMemo(() => {
    return LocalKhataStorage.getSupplierTransactions().filter(
      t => t.supplierId === transaction.supplierId
    );
  }, [transaction.supplierId]);

  const linkedPayments = useMemo(() => {
    if (!transaction.invoiceNumber) return [];
    return allSupplierTxs.filter(
      t => t.type === 'PAYMENT' && t.invoiceNumber === transaction.invoiceNumber
    );
  }, [allSupplierTxs, transaction.invoiceNumber]);

  const totalPaidForBill = useMemo(() => {
    if (isPaidDirectly) return transaction.amount;
    const fromLinked = linkedPayments.reduce((sum, p) => sum + (p.amount || 0), 0);
    return Math.min(transaction.amount, fromLinked);
  }, [isPaidDirectly, transaction.amount, linkedPayments]);

  const balanceDueOnBill = Math.max(0, transaction.amount - totalPaidForBill);
  const isSettled = balanceDueOnBill === 0;

  const formatCurrency = (val: number) => {
    return `₹${Math.round(val || 0).toLocaleString('en-IN')}`;
  };

  // Structured items list with safe fallback parser & proportional rate calculator
  const parsedItems = useMemo(() => {
    let items: Array<{
      name: string;
      qty: number;
      unit: string;
      rate: number;
      total: number;
    }> = [];

    if (transaction.items && transaction.items.length > 0) {
      items = transaction.items.map(it => ({
        name: it.productName,
        qty: Number(it.quantity) || 1,
        unit: it.unit || 'pcs',
        rate: Number(it.rate) || 0,
        total: Number(it.total) || 0,
      }));
    } else if (transaction.itemsSummary) {
      const parts = transaction.itemsSummary.split(/[,;]+/).map(p => p.trim()).filter(Boolean);
      if (parts.length > 0) {
        items = parts.map(part => {
          const match = part.match(/^(.*?)\s*\((\d+(?:\.\d+)?)\s*([a-zA-Z]+)\)$/);
          if (match) {
            const qty = parseFloat(match[2]) || 1;
            const unit = match[3] || 'pcs';
            return {
              name: match[1].trim(),
              qty,
              unit,
              rate: 0,
              total: 0,
            };
          }
          return {
            name: part,
            qty: 1,
            unit: 'unit',
            rate: 0,
            total: 0,
          };
        });
      }
    }

    if (items.length === 0) {
      items = [
        {
          name: transaction.note || 'Inward Stock Goods',
          qty: 1,
          unit: 'lot',
          rate: transaction.amount,
          total: transaction.amount,
        },
      ];
    }

    // Proportional rate calculation if rate is 0 or total is 0 while transaction.amount > 0
    const hasZeroRates = items.some(it => !it.rate || it.rate <= 0 || !it.total || it.total <= 0);
    if (hasZeroRates && transaction.amount > 0) {
      const totalUnits = items.reduce((sum, it) => sum + (Number(it.qty) || 1), 0);
      if (items.length === 1) {
        const q = items[0].qty > 0 ? items[0].qty : 1;
        items[0].rate = Math.round(transaction.amount / q);
        items[0].total = transaction.amount;
      } else {
        const computedUnitRate = totalUnits > 0 ? Math.round(transaction.amount / totalUnits) : transaction.amount;
        let runningTotal = 0;
        items.forEach((it, idx) => {
          if (!it.rate || it.rate <= 0) {
            it.rate = computedUnitRate;
          }
          if (!it.total || it.total <= 0) {
            if (idx === items.length - 1) {
              it.total = Math.max(0, transaction.amount - runningTotal);
              it.rate = it.qty > 0 ? Math.round(it.total / it.qty) : it.total;
            } else {
              it.total = Math.round(it.qty * it.rate);
              runningTotal += it.total;
            }
          } else {
            runningTotal += it.total;
          }
        });
      }
    }

    return items;
  }, [transaction]);

  const [isExporting, setIsExporting] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  const handleDownloadPdf = async () => {
    try {
      setIsExporting(true);
      await generatePurchaseBillPdf(
        transaction,
        supplier,
        storeProfile,
        parsedItems,
        totalPaidForBill,
        balanceDueOnBill
      );
      showToast('Purchase Bill PDF downloaded');
    } catch (err) {
      console.error('Failed to generate PDF, falling back to print window:', err);
      handlePrint();
    } finally {
      setIsExporting(false);
    }
  };

  const handlePrint = () => {
    const printWindow = window.open('', '_blank', 'width=800,height=900');
    if (!printWindow) return;

    const dateStr = new Date(transaction.date).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });

    const rowsHtml = parsedItems
      .map(
        (it, idx) => `
        <tr>
          <td style="padding: 10px 12px; border-bottom: 1px solid #E2E8F0; text-align: center;">${idx + 1}</td>
          <td style="padding: 10px 12px; border-bottom: 1px solid #E2E8F0; font-weight: 600;">${it.name}</td>
          <td style="padding: 10px 12px; border-bottom: 1px solid #E2E8F0; text-align: center;">${it.qty} ${it.unit}</td>
          <td style="padding: 10px 12px; border-bottom: 1px solid #E2E8F0; text-align: right;">₹${it.rate ? Number(it.rate).toLocaleString('en-IN') : '—'}</td>
          <td style="padding: 10px 12px; border-bottom: 1px solid #E2E8F0; text-align: right; font-weight: bold;">₹${it.total ? Number(it.total).toLocaleString('en-IN') : '—'}</td>
        </tr>
      `
      )
      .join('');

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Purchase Bill - ${billNumber}</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0F172A; margin: 0; padding: 32px; background: #fff; }
            .header { display: flex; justify-content: space-between; border-bottom: 2px solid #EA580C; padding-bottom: 16px; margin-bottom: 24px; }
            .title { font-size: 20px; font-weight: 800; color: #EA580C; margin: 0; }
            .badge { display: inline-block; padding: 4px 10px; border-radius: 9999px; font-size: 11px; font-weight: bold; background: ${isSettled ? '#ECFDF5' : '#FFFBEB'}; color: ${isSettled ? '#047857' : '#B45309'}; border: 1px solid ${isSettled ? '#A7F3D0' : '#FDE68A'}; }
            .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-bottom: 24px; }
            .card { background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 12px; padding: 14px 18px; }
            .card-title { font-size: 11px; text-transform: uppercase; font-weight: 800; color: #64748B; margin-bottom: 8px; letter-spacing: 0.5px; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 24px; font-size: 13px; }
            th { background: #F1F5F9; padding: 10px 12px; text-align: left; font-size: 11px; text-transform: uppercase; color: #475569; font-weight: 700; border-bottom: 1px solid #CBD5E1; }
            .summary-box { background: #FFF7ED; border: 1.5px solid #FFEDD5; border-radius: 12px; padding: 16px; margin-top: 20px; }
            .summary-row { display: flex; justify-content: space-between; padding: 4px 0; font-size: 13px; }
            .summary-row.total { font-size: 16px; font-weight: 800; border-top: 1px solid #FED7AA; padding-top: 8px; margin-top: 8px; color: #9A3412; }
            .footer-sign { display: flex; justify-content: space-between; margin-top: 48px; padding-top: 24px; border-top: 1px dashed #CBD5E1; font-size: 12px; color: #64748B; }
            .print-btn { padding: 10px 20px; background: #EA580C; color: #fff; border: none; border-radius: 8px; font-weight: bold; cursor: pointer; margin-bottom: 16px; }
            @media print { .no-print { display: none; } }
          </style>
        </head>
        <body>
          <div class="no-print" style="text-align: right;">
            <button class="print-btn" onclick="window.print()">Print / Save PDF</button>
          </div>
          <div class="header">
            <div>
              <h1 class="title">${storeProfile.businessName || 'Store'}</h1>
              <div style="font-size: 12px; color: #64748B; margin-top: 4px;">
                ${storeProfile.address || 'Inward Stock Purchase Voucher'} &bull; Phone: ${storeProfile.phone || '—'}
              </div>
            </div>
            <div style="text-align: right;">
              <div style="font-size: 14px; font-weight: 800; color: #0F172A;">INWARD PURCHASE BILL</div>
              <div style="font-family: monospace; font-size: 13px; font-weight: bold; margin-top: 2px;">#${billNumber}</div>
              <div style="margin-top: 6px;"><span class="badge">${isSettled ? 'PAID IN FULL' : 'CREDIT DUE'}</span></div>
            </div>
          </div>

          <div class="meta-grid">
            <div class="card">
              <div class="card-title">Vendor / Supplier Details</div>
              <div style="font-size: 15px; font-weight: 800;">${supplier?.name || 'Supplier'}</div>
              ${supplier?.companyName ? `<div style="font-size: 12px; color: #475569; margin-top: 2px;">${supplier.companyName}</div>` : ''}
              ${supplier?.phone ? `<div style="font-size: 12px; color: #64748B; margin-top: 4px;">Phone: ${supplier.phone}</div>` : ''}
              ${supplier?.gstNumber ? `<div style="font-size: 11px; color: #64748B; margin-top: 2px;">GSTIN: ${supplier.gstNumber}</div>` : ''}
            </div>

            <div class="card">
              <div class="card-title">Bill & Settlement Info</div>
              <div style="font-size: 13px; margin-bottom: 4px;"><strong>Bill Date:</strong> ${dateStr}</div>
              <div style="font-size: 13px; margin-bottom: 4px;"><strong>Payment Mode:</strong> ${transaction.paymentMode || 'OTHER'}</div>
              ${transaction.dueDate ? `<div style="font-size: 13px;"><strong>Due Date:</strong> ${new Date(transaction.dueDate).toLocaleDateString('en-IN')}</div>` : ''}
            </div>
          </div>

          <table>
            <thead>
              <tr>
                <th style="text-align: center; width: 40px;">#</th>
                <th>Item / Product Name</th>
                <th style="text-align: center; width: 110px;">Qty & Unit</th>
                <th style="text-align: right; width: 110px;">Cost Rate (₹)</th>
                <th style="text-align: right; width: 130px;">Line Total (₹)</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>

          <div class="summary-box">
            <div class="summary-row">
              <span>Total Inward Bill Value:</span>
              <span style="font-weight: bold;">₹${Math.round(transaction.amount).toLocaleString('en-IN')}</span>
            </div>
            <div class="summary-row" style="color: #047857;">
              <span>Amount Cleared / Paid:</span>
              <span style="font-weight: bold;">₹${Math.round(totalPaidForBill).toLocaleString('en-IN')}</span>
            </div>
            <div class="summary-row total">
              <span>Balance Udhaar Due on Bill:</span>
              <span>₹${Math.round(balanceDueOnBill).toLocaleString('en-IN')}</span>
            </div>
          </div>

          ${transaction.note ? `<div style="margin-top: 16px; font-size: 12px; color: #64748B; font-style: italic;">Remarks: ${transaction.note}</div>` : ''}

          <div class="footer-sign">
            <div>
              <div>Goods Received &amp; Verified By</div>
              <div style="margin-top: 36px; font-weight: bold; color: #0F172A;">Store Manager / Receiver</div>
            </div>
            <div style="text-align: right;">
              <div>For ${storeProfile.businessName || 'Store'}</div>
              <div style="margin-top: 36px; font-weight: bold; color: #0F172A;">Authorized Signatory</div>
            </div>
          </div>
          <script>setTimeout(() => window.print(), 350);</script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const handlePay = () => {
    if (supplier && onRecordPayment) {
      onClose();
      onRecordPayment(supplier, billNumber, balanceDueOnBill);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150 font-['Inter',sans-serif]">
      <div className="bg-white w-full max-w-2xl rounded-2xl border border-slate-200/80 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <ModalHeader
          title="Purchase Bill / Inward Invoice Details"
          subtitle={`Invoice #${billNumber} • ${supplier?.name || 'Vendor'}`}
          onBack={onClose}
          onClose={onClose}
        />

        {/* Modal Body */}
        <div className="overflow-y-auto flex-1 p-5 sm:p-6 space-y-5">
          {/* Top Status & Vendor Card */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200/70">
              <div className="flex items-center gap-2">
                <Receipt className="w-5 h-5 text-[#EA580C]" />
                <div>
                  <div className="text-sm font-black text-slate-900 font-mono tracking-tight">
                    {billNumber}
                  </div>
                  <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    <span>
                      {new Date(transaction.date).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                  </div>
                </div>
              </div>

              {/* Status Badge */}
              <div>
                {isSettled ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Paid in Full</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-amber-50 text-amber-800 border border-amber-200">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Credit Due: {formatCurrency(balanceDueOnBill)}</span>
                  </span>
                )}
              </div>
            </div>

            {/* Vendor Firm & Contacts */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                  Supplier / Wholesaler
                </span>
                <div className="font-bold text-slate-900">{supplier?.name || 'Unknown Vendor'}</div>
                {supplier?.companyName && (
                  <div className="text-slate-600 font-medium">{supplier.companyName}</div>
                )}
                {supplier?.address && (
                  <div className="text-slate-400 text-[11px] truncate mt-0.5">{supplier.address}</div>
                )}
              </div>

              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                  Contact & Tax Registration
                </span>
                <div className="text-slate-700 font-semibold flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  <span>{supplier?.phone || 'No phone recorded'}</span>
                </div>
                {supplier?.gstNumber ? (
                  <div className="text-slate-500 font-mono text-[11px] mt-0.5">
                    GSTIN: {supplier.gstNumber}
                  </div>
                ) : (
                  <div className="text-slate-400 text-[11px] mt-0.5">Unregistered / Regular Vendor</div>
                )}
              </div>
            </div>
          </div>

          {/* Itemized Purchase Table */}
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <FileCheck className="w-4 h-4 text-[#EA580C]" />
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-700">
                Itemized Purchase Goods
              </h4>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[11px]">
                  <tr>
                    <th className="py-2.5 px-3.5">#</th>
                    <th className="py-2.5 px-3.5">Item / Product Name</th>
                    <th className="py-2.5 px-3.5 text-center">Qty &amp; Unit</th>
                    <th className="py-2.5 px-3.5 text-right">Purchase Rate (₹)</th>
                    <th className="py-2.5 px-3.5 text-right">Line Total (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                  {parsedItems.map((item, idx) => (
                    <tr key={idx} className="hover:bg-orange-50/20 transition-colors">
                      <td className="py-2.5 px-3.5 text-slate-400 text-[11px]">{idx + 1}</td>
                      <td className="py-2.5 px-3.5 font-bold text-slate-900">{item.name}</td>
                      <td className="py-2.5 px-3.5 text-center">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 font-semibold text-slate-700 text-[11px]">
                          {item.qty} {item.unit}
                        </span>
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono text-slate-700">
                        {item.rate ? formatCurrency(Number(item.rate)) : '—'}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-black text-slate-900 font-mono">
                        {item.total ? formatCurrency(Number(item.total)) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Bill Summary Box (3 KPI cards) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-xl border border-slate-200 bg-white shadow-2xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                Total Bill Amount (₹)
              </span>
              <span className="text-base font-black text-slate-900">
                {formatCurrency(transaction.amount)}
              </span>
            </div>

            <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/50 shadow-2xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 block mb-1">
                Amount Paid (₹)
              </span>
              <span className="text-base font-black text-emerald-800">
                {formatCurrency(totalPaidForBill)}
              </span>
            </div>

            <div
              className={`p-3.5 rounded-xl border shadow-2xs ${
                balanceDueOnBill > 0
                  ? 'border-amber-200 bg-amber-50/50 text-amber-900'
                  : 'border-slate-200 bg-slate-50 text-slate-800'
              }`}
            >
              <span
                className={`text-[10px] font-bold uppercase tracking-wider block mb-1 ${
                  balanceDueOnBill > 0 ? 'text-amber-800' : 'text-slate-500'
                }`}
              >
                Balance Due on Bill (₹)
              </span>
              <span
                className={`text-base font-black ${
                  balanceDueOnBill > 0 ? 'text-amber-900' : 'text-emerald-700'
                }`}
              >
                {balanceDueOnBill > 0 ? formatCurrency(balanceDueOnBill) : '₹0 (Settled)'}
              </span>
            </div>
          </div>

          {/* Purchase Notes / Remarks */}
          {transaction.note && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                Purchase Notes / Remarks
              </span>
              <p className="text-slate-700 font-medium italic">"{transaction.note}"</p>
            </div>
          )}
        </div>

        {/* Toast Notification */}
        {toastMessage && (
          <div className="absolute top-4 right-4 z-50 bg-slate-900 text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-2 animate-in fade-in slide-in-from-top-2 border border-slate-700">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Footer Actions */}
        <div className="p-4 border-t border-slate-200 bg-slate-50/80 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              disabled={isExporting}
              onClick={handleDownloadPdf}
              className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl border border-orange-200 bg-orange-50 hover:bg-orange-100 text-[#EA580C] font-bold text-xs flex items-center justify-center gap-2 shadow-2xs transition-all active:scale-95 cursor-pointer disabled:opacity-50"
              title="Generate and download vector PDF invoice"
            >
              <Download className="w-4 h-4 text-[#EA580C]" />
              <span>{isExporting ? 'Generating PDF...' : 'Print / Download Bill PDF'}</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="p-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer"
              title="Open Browser Print Preview"
            >
              <Printer className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            {balanceDueOnBill > 0 && onRecordPayment && supplier && (
              <button
                type="button"
                onClick={handlePay}
                className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-all active:scale-95 cursor-pointer"
              >
                <CreditCard className="w-4 h-4" />
                <span>Record Payment for This Bill</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-xs transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
