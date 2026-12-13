import jsPDF from 'jspdf';
import QRCode from 'qrcode';
import { Customer, CustomerWithBalance, Transaction, BusinessProfile, ComprehensiveAuditReportData, Product, Supplier, SupplierTransaction, SupplierWithBalance } from '../types';
import { FileNameFormatter } from './csvExport';
import { ExportService } from './exportService';

// Safe currency formatter: replaces Unicode Rupee ('₹') with universal 'Rs. ' to prevent font glyph breakage across standard PDF viewers
export function formatSafeCurrency(amount: number, symbol: string = 'Rs. '): string {
  const cleanSymbol = symbol.includes('₹') ? 'Rs. ' : symbol.endsWith(' ') ? symbol : `${symbol} `;
  const formattedNumber = Math.abs(amount).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${cleanSymbol}${formattedNumber}`;
}

/**
 * Strips emoji glyphs, unprintable Unicode, and controls that cause jsPDF Helvetica to throw or render square blocks.
 * Retains ASCII 0x20-0x7E and Rupee symbol.
 */
export function sanitizePdfString(input?: string | null, fallback: string = '-'): string {
  if (!input) return fallback;
  const cleaned = input.replace(/[^\x20-\x7E\u20B9]/g, '').trim();
  return cleaned || fallback;
}

// Generate dynamic UPI payment URI
export function generateUpiUri(
  upiId: string,
  businessName: string,
  amount?: number,
  currency: string = 'INR'
): string {
  const cleanId = upiId.trim();
  const cleanName = encodeURIComponent(businessName.trim());
  let uri = `upi://pay?pa=${cleanId}&pn=${cleanName}&cu=${currency}`;
  if (amount && amount > 0) {
    uri += `&am=${amount.toFixed(2)}`;
  }
  return uri;
}

// Generate base64 QR Code image data URL offline
export async function generateQrCodeDataUrl(data: string): Promise<string> {
  try {
    return await QRCode.toDataURL(data, {
      margin: 1,
      width: 180,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    });
  } catch (err) {
    console.error('Error generating QR code:', err);
    return '';
  }
}

// Determine statutory document title adhering to Indian GST and commercial laws
export function getStatutoryDocumentTitle(registrationType?: string): string {
  if (registrationType === 'REGULAR_GST') {
    return 'TAX INVOICE / STATEMENT';
  }
  if (registrationType === 'COMPOSITION') {
    return 'BILL OF SUPPLY';
  }
  return 'RETAIL INVOICE / CASH MEMO';
}

// 1. A4 Customer Statement with Clean Tables & Embedded UPI QR Code
export async function generateCustomerPdfStatement(
  customer: Customer,
  transactions: (Transaction & { runningBalance?: number })[],
  profile: BusinessProfile,
  returnBlob: boolean = false,
  dateRangeLabel?: string
): Promise<string | void> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const currencySymbol = profile.currencySymbol || 'Rs. ';
  let y = 20;

  // Header Banner with Business Branding & Statutory Classification
  doc.setFillColor(30, 41, 59);
  doc.rect(0, 0, 210, 38, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.text(sanitizePdfString(profile.businessName, 'BUSINESS ACCOUNT STATEMENT'), 14, 11);

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  const proprietorRow = `Proprietor: ${sanitizePdfString(profile.ownerName, 'Owner')} | Phone: ${sanitizePdfString(profile.phone, '9876543210')}${
    profile.gstin ? ` | GSTIN: ${sanitizePdfString(profile.gstin)}` : ''
  }${profile.stateCode ? ` | State: ${sanitizePdfString(profile.stateCode)}` : ''}`;
  doc.text(proprietorRow, 14, 17);
  doc.text(`Address: ${sanitizePdfString(profile.address, '-')}`, 14, 22);

  if (profile.upiId && profile.isUpiQrEnabled !== false) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(56, 189, 248);
    doc.text(`UPI ID: ${profile.upiId} (Scan & Pay)`, 14, 27);
  }

  // Right-aligned statutory document title & voucher sequence
  const statutoryTitle = getStatutoryDocumentTitle(profile.registrationType);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(statutoryTitle, 196 - doc.getTextWidth(statutoryTitle), 12);

  const voucherNum = `${profile.invoicePrefix || 'INV-2026-'}${String(profile.nextInvoiceSequence || 1).padStart(4, '0')}`;
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(203, 213, 225);
  const voucherText = `Voucher: ${voucherNum} | Date: ${new Date().toLocaleDateString('en-IN')}`;
  doc.text(voucherText, 196 - doc.getTextWidth(voucherText), 18);

  if (profile.registrationType === 'COMPOSITION') {
    doc.setFontSize(6.5);
    doc.setTextColor(254, 202, 202);
    const compText = 'Composition Taxable Person, Not Eligible To Collect Tax On Supplies';
    doc.text(compText, 196 - doc.getTextWidth(compText), 24);
  }

  y = 46;

  // Customer Card
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, y, 182, 26, 3, 3, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(sanitizePdfString(customer.name, 'Customer'), 20, y + 9);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text(`Contact: ${sanitizePdfString(customer.phone, '-')}`, 20, y + 16);
  if (customer.address) {
    doc.text(`Address: ${sanitizePdfString(customer.address, '-')}`, 20, y + 22);
  }

  // Calculate Net Due
  let totalGave = 0;
  let totalGot = 0;
  transactions.forEach(t => {
    if (t.type === 'UDHAAR') totalGave += Number(t.amount) || 0;
    else totalGot += Number(t.amount) || 0;
  });
  const netDue = totalGave - totalGot;

  const dueLabel =
    netDue > 0
      ? 'TOTAL DUE (TO COLLECT)'
      : netDue < 0
      ? 'ADVANCE PAYMENT'
      : 'ACCOUNT SETTLED';
  const dueColor: [number, number, number] =
    netDue > 0 ? [220, 38, 38] : [22, 163, 74];

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...dueColor);
  doc.text(dueLabel, 190 - doc.getTextWidth(dueLabel), y + 10);

  doc.setFontSize(15);
  const amountStr = formatSafeCurrency(netDue, currencySymbol);
  doc.text(amountStr, 190 - doc.getTextWidth(amountStr), y + 20);

  y += 34;

  // Structured Table Header with Explicit Margins
  doc.setFillColor(241, 245, 249);
  doc.rect(14, y, 182, 8, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.line(14, y + 8, 196, y + 8);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(51, 65, 85);
  doc.text('Date', 18, y + 5.5);
  doc.text('Particulars / Note', 48, y + 5.5);
  doc.text('Due Date', 110, y + 5.5);
  const gaveHeader = 'Gave (+)';
  const recHeader = 'Received (-)';
  doc.text(gaveHeader, 155 - doc.getTextWidth(gaveHeader), y + 5.5);
  doc.text(recHeader, 192 - doc.getTextWidth(recHeader), y + 5.5);

  y += 12;

  // Table Rows
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);

  if (transactions.length === 0) {
    doc.setTextColor(148, 163, 184);
    doc.text('No ledger transaction records found for this customer.', 18, y + 4);
    y += 10;
  } else {
    const sorted = [...transactions].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );

    sorted.forEach(t => {
      if (y > 230) {
        doc.addPage();
        y = 20;
      }

      const dateStr = new Date(t.date).toLocaleDateString('en-US', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });

      doc.setTextColor(71, 85, 105);
      doc.text(dateStr, 18, y);

      const noteText = t.note
        ? t.billNumber
          ? `[#${t.billNumber}] ${t.note}`
          : t.note
        : t.billNumber
        ? `Invoice #${t.billNumber}`
        : '-';
      const truncatedNote =
        noteText.length > 28 ? noteText.slice(0, 25) + '...' : noteText;
      doc.text(truncatedNote, 48, y);

      const dueDateStr = t.dueDate
        ? new Date(t.dueDate).toLocaleDateString('en-US', {
            day: '2-digit',
            month: 'short',
          })
        : '-';
      doc.text(dueDateStr, 110, y);

      if (t.type === 'UDHAAR') {
        doc.setTextColor(220, 38, 38);
        doc.setFont('helvetica', 'bold');
        const gaveText = formatSafeCurrency(t.amount, currencySymbol);
        doc.text(gaveText, 155 - doc.getTextWidth(gaveText), y);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(148, 163, 184);
        doc.text('-', 182, y);
      } else {
        doc.setTextColor(148, 163, 184);
        doc.text('-', 145, y);
        doc.setTextColor(22, 163, 74);
        doc.setFont('helvetica', 'bold');
        const recText = formatSafeCurrency(t.amount, currencySymbol);
        doc.text(recText, 192 - doc.getTextWidth(recText), y);
        doc.setFont('helvetica', 'normal');
      }

      doc.setDrawColor(241, 245, 249);
      doc.line(14, y + 3, 196, y + 3);
      y += 8;
    });
  }

  y += 6;
  if (y > 215) {
    doc.addPage();
    y = 24;
  }

  // Totals Summary
  doc.setDrawColor(203, 213, 225);
  doc.line(14, y, 196, y);
  y += 6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('TOTAL:', 48, y);

  doc.setTextColor(220, 38, 38);
  const totalGaveText = formatSafeCurrency(totalGave, currencySymbol);
  doc.text(totalGaveText, 155 - doc.getTextWidth(totalGaveText), y);

  doc.setTextColor(22, 163, 74);
  const totalGotText = formatSafeCurrency(totalGot, currencySymbol);
  doc.text(totalGotText, 192 - doc.getTextWidth(totalGotText), y);

  y += 14;

  // EMBED UPI QR CODE AT FOOTER (IF ENABLED BY MERCHANT)
  const isQrEnabled = profile.isUpiQrEnabled !== false;
  if (isQrEnabled && netDue > 0 && (profile.customQrImageDataUrl || profile.upiId)) {
    try {
      let qrImgData = profile.customQrImageDataUrl;
      const isCustom = profile.upiQrMode === 'CUSTOM' && !!qrImgData;

      if (!isCustom && profile.upiId) {
        const upiUri = generateUpiUri(profile.upiId, profile.businessName, netDue);
        qrImgData = await generateQrCodeDataUrl(upiUri);
      }

      if (qrImgData) {
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(14, y, 92, 34, 3, 3, 'FD');

        doc.addImage(qrImgData, 'PNG', 16, y + 2, 30, 30);

        doc.setFontSize(9);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(15, 23, 42);
        doc.text(isCustom ? 'Merchant UPI Standee' : 'Scan & Pay via UPI', 49, y + 8);

        doc.setFontSize(8);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(100, 116, 139);
        if (profile.upiId) {
          doc.text(`UPI: ${profile.upiId}`, 49, y + 14);
        }
        doc.text(`Payable: ${amountStr}`, 49, y + 20);
        doc.text('Google Pay, PhonePe, Paytm, BHIM', 49, y + 26);
      }
    } catch (e) {
      console.warn('Could not render QR code in PDF', e);
    }
  }

  // Custom Footer Note (Editable from Business Profile)
  y = Math.max(y + 38, 260);
  doc.setDrawColor(226, 232, 240);
  doc.line(14, y, 196, y);
  y += 6;

  doc.setFontSize(9);
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(71, 85, 105);
  doc.text(`"${profile.billFooterNote || 'Thank you for your business!'}"`, 105, y, { align: 'center' });

  y += 6;
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text(
    'This is a computer-generated local ledger voucher issued on the merchant\'s local billing terminal. Goods once sold are subject to store exchange policies.',
    105,
    y,
    { align: 'center', maxWidth: 175 }
  );

  y += 8;
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Apna Khata Standalone Offline Ledger | 100% Private Local Storage | DPDP & GST Compliant | Generated ${new Date().toLocaleDateString('en-IN')}`,
    105,
    y,
    { align: 'center' }
  );

  if (returnBlob) {
    return doc.output('bloburl').toString();
  }

  const custClean = FileNameFormatter.sanitize(customer.name);
  const rangeClean = FileNameFormatter.sanitize(dateRangeLabel || 'All_Transactions');
  const filename = `Statements/${custClean}_${rangeClean}.pdf`;
  await ExportService.exportFile({
    filename,
    mimeType: 'application/pdf',
    data: doc.output('datauristring'),
    isBase64: true,
    title: `${custClean} Statement`,
  });
}

// 2. 58mm/80mm Thermal Receipt Slip Generator (Structured Column Alignment, No Broken Glyphs, No Loose Spaces)
export async function generateThermalReceiptPdf(
  customer: Customer,
  transactions: Transaction[],
  profile: BusinessProfile,
  returnBlob: boolean = false
): Promise<string | void> {
  // 80mm width standard thermal roll: printable width 72mm (margins 4mm left, 76mm right)
  const height = Math.max(165, 105 + transactions.length * 10);
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [80, height],
  });

  const currencySymbol = profile.currencySymbol || 'Rs. ';
  let y = 8;

  // Centered Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(sanitizePdfString(profile.businessName, 'STORE').toUpperCase(), 40, y, { align: 'center' });
  y += 5;

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(sanitizePdfString(profile.address, '-'), 40, y, { align: 'center' });
  y += 4;
  doc.text(`Phone: ${sanitizePdfString(profile.phone, '-')}`, 40, y, { align: 'center' });
  y += 4.5;

  // Clean Dashed Divider
  doc.setDrawColor(203, 213, 225);
  doc.setLineDashPattern([1.5, 1.5], 0);
  doc.line(4, y, 76, y);
  doc.setLineDashPattern([], 0);
  y += 4.5;

  // Customer Details
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text(`Customer: ${sanitizePdfString(customer.name, 'Customer')}`, 4, y);
  y += 4;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Phone: ${sanitizePdfString(customer.phone, '-')}`, 4, y);
  y += 3.8;
  doc.text(
    `Date: ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
    4,
    y
  );
  y += 4.5;

  // Divider before table
  doc.setDrawColor(203, 213, 225);
  doc.setLineDashPattern([1.5, 1.5], 0);
  doc.line(4, y, 76, y);
  doc.setLineDashPattern([], 0);
  y += 4.5;

  // Structured Table Column Header (Clean, No Loose Spaces)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text('DESCRIPTION', 4, y);
  doc.text('TYPE', 44, y);
  const amtColTitle = 'AMOUNT';
  doc.text(amtColTitle, 76 - doc.getTextWidth(amtColTitle), y);
  y += 4;

  doc.setDrawColor(226, 232, 240);
  doc.line(4, y, 76, y);
  y += 4;

  let totalGave = 0;
  let totalGot = 0;

  // Structured Table Rows
  transactions.forEach(t => {
    const amt = Number(t.amount) || 0;
    if (t.type === 'UDHAAR') totalGave += amt;
    else totalGot += amt;

    const shortNote = (t.note || (t.type === 'UDHAAR' ? 'Credit Bill' : 'Cash Payment')).slice(0, 19);
    const isUdhaar = t.type === 'UDHAAR';
    const typeLabel = isUdhaar ? 'GAVE' : 'GOT';
    const formattedAmt = formatSafeCurrency(amt, currencySymbol);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(51, 65, 85);
    doc.text(shortNote, 4, y);

    // Type indicator
    doc.setFont('helvetica', 'bold');
    if (isUdhaar) {
      doc.setTextColor(220, 38, 38);
    } else {
      doc.setTextColor(22, 163, 74);
    }
    doc.text(typeLabel, 44, y);

    // Amount strictly right-aligned to edge
    doc.text(formattedAmt, 76 - doc.getTextWidth(formattedAmt), y);

    y += 4.5;
  });

  const netDue = totalGave - totalGot;

  // Divider before total
  y += 1;
  doc.setDrawColor(203, 213, 225);
  doc.setLineDashPattern([1.5, 1.5], 0);
  doc.line(4, y, 76, y);
  doc.setLineDashPattern([], 0);
  y += 5;

  // Total Due Highlighted Card
  doc.setFillColor(netDue > 0 ? 254 : 240, netDue > 0 ? 242 : 253, netDue > 0 ? 242 : 244);
  doc.setDrawColor(netDue > 0 ? 252 : 187, netDue > 0 ? 165 : 247, netDue > 0 ? 165 : 208);
  doc.roundedRect(4, y, 72, 11, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(netDue > 0 ? 185 : 21, netDue > 0 ? 28 : 128, netDue > 0 ? 28 : 61);
  doc.text(netDue > 0 ? 'NET DUE AMOUNT:' : 'BALANCE ADVANCE:', 7, y + 7);

  const netDueFormatted = formatSafeCurrency(netDue, currencySymbol);
  doc.setFontSize(9.5);
  doc.text(netDueFormatted, 73 - doc.getTextWidth(netDueFormatted), y + 7);

  y += 16;

  // Embedded UPI QR Code for Contactless Payment
  if (profile.upiId && netDue > 0) {
    try {
      const upiUri = generateUpiUri(profile.upiId, profile.businessName, netDue);
      const qrDataUrl = await generateQrCodeDataUrl(upiUri);
      if (qrDataUrl) {
        doc.addImage(qrDataUrl, 'PNG', 26, y, 28, 28);
        y += 31;
        doc.setFontSize(7.5);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(15, 23, 42);
        doc.text(`Scan to Pay via UPI: ${profile.upiId}`, 40, y, { align: 'center' });
        y += 4.5;
      }
    } catch (e) {
      console.warn('QR code generation failed for thermal slip', e);
    }
  }

  // Footer Note & Statutory Exchange Note
  doc.setFontSize(7);
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(100, 116, 139);
  doc.text(`"${profile.billFooterNote || 'Thank you for your visit!'}"`, 40, y, { align: 'center' });
  y += 3.5;
  doc.setFontSize(6);
  doc.setFont('helvetica', 'normal');
  doc.text('Goods once sold subject to store exchange terms.', 40, y, { align: 'center' });
  y += 3.5;
  doc.setFontSize(6.5);
  doc.setTextColor(148, 163, 184);
  doc.text('*** Powered by Apna Khata Offline • DPDP Compliant ***', 40, y, { align: 'center' });

  if (returnBlob) {
    return doc.output('bloburl').toString();
  }

  const cleanName = customer.name.replace(/[^a-zA-Z0-9]/g, '_');
  const filename = `Statements/Thermal_Receipt_${cleanName}.pdf`;
  await ExportService.exportFile({
    filename,
    mimeType: 'application/pdf',
    data: doc.output('datauristring'),
    isBase64: true,
    title: `Thermal Receipt ${cleanName}`,
  });
}

// 3. Clean Daily Closing Summary Slip Generator (80mm Thermal / Compact Slip)
export async function generateDailyClosingSlip(
  summary: {
    date: string;
    openingBalance: number;
    totalCashReceived: number;
    totalCreditGiven: number;
    netClosingBalance: number;
    transactionsCount: number;
  },
  profile: BusinessProfile
): Promise<void> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [80, 160],
  });

  const currencySymbol = profile.currencySymbol || 'Rs. ';
  let y = 10;

  // Header: Shop Name & Report Title (Centered, Bold)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(profile.businessName.toUpperCase(), 40, y, { align: 'center' });
  y += 5;

  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  doc.text('DAILY CLOSING SUMMARY', 40, y, { align: 'center' });
  y += 4;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Date: ${summary.date} • ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
    40,
    y,
    { align: 'center' }
  );
  y += 5;

  // Crisp Dashed Divider
  doc.setDrawColor(203, 213, 225);
  doc.setLineDashPattern([1.5, 1.5], 0);
  doc.line(6, y, 74, y);
  doc.setLineDashPattern([], 0);
  y += 6;

  // Structured Financial Metrics Table (No loose spaces, proper right alignment)
  const drawRow = (
    label: string,
    value: string,
    isBold: boolean = false,
    textColor: [number, number, number] = [15, 23, 42]
  ) => {
    doc.setFont('helvetica', isBold ? 'bold' : 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(label, 7, y);

    doc.setFont('helvetica', isBold ? 'bold' : 'normal');
    doc.setTextColor(...textColor);
    doc.text(value, 73 - doc.getTextWidth(value), y);
    y += 5.5;
  };

  drawRow('Opening Balance:', formatSafeCurrency(summary.openingBalance, currencySymbol));
  drawRow('Cash Received (+):', formatSafeCurrency(summary.totalCashReceived, currencySymbol), true, [22, 163, 74]);
  drawRow('Credit Given (-):', formatSafeCurrency(summary.totalCreditGiven, currencySymbol), true, [220, 38, 38]);
  drawRow('Transactions Count:', `${summary.transactionsCount} Entries`);

  y += 2;

  // Highlighted Closing Balance Box
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(6, y, 68, 14, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text('CLOSING BALANCE:', 10, y + 9);

  const closingFormatted = formatSafeCurrency(summary.netClosingBalance, currencySymbol);
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(closingFormatted, 70 - doc.getTextWidth(closingFormatted), y + 9);

  y += 20;

  // Dedicated Owner Signature Block (Right Aligned, Clean Signature Line, Owner Name)
  const savedSignature = typeof window !== 'undefined' ? localStorage.getItem('apna_khata_owner_signature') : null;
  if (savedSignature) {
    try {
      doc.addImage(savedSignature, 'PNG', 44, y, 30, 12);
      y += 13;
    } catch {
      y += 12;
    }
  } else {
    y += 12;
  }

  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.3);
  doc.line(36, y, 74, y);
  y += 4;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Owner / Authorized Signature', 74, y, { align: 'right' });
  y += 4;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(profile.ownerName || 'Store Manager', 74, y, { align: 'right' });
  y += 7;

  // Dashed Divider before footer
  doc.setDrawColor(226, 232, 240);
  doc.setLineDashPattern([1.5, 1.5], 0);
  doc.line(6, y, 74, y);
  doc.setLineDashPattern([], 0);
  y += 5;

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7);
  doc.setTextColor(148, 163, 184);
  doc.text(`"${profile.billFooterNote || 'Thank you for your visit!'}"`, 40, y, { align: 'center' });
  y += 4;
  doc.text('Verified offline on local SQLite storage.', 40, y, { align: 'center' });

  const filename = `Daily_Closing_${new Date().toISOString().slice(0, 10)}.pdf`;
  await ExportService.exportFile({
    filename,
    mimeType: 'application/pdf',
    data: doc.output('datauristring'),
    isBase64: true,
    title: filename,
  });
}

export const generateThermalDailyClosingHtml = (
  storeName: string,
  dateStr: string,
  openingBal: number,
  cashIn: number,
  creditOut: number,
  closingBal: number,
  ownerName: string
): string => {
  const savedSignature = typeof window !== 'undefined' ? localStorage.getItem('apna_khata_owner_signature') : null;
  return `
  <!DOCTYPE html>
  <html>
    <head>
      <meta charset="utf-8" />
      <style>
        body {
          margin: 0;
          padding: 10px;
          display: flex;
          justify-content: center; /* Center horizontally in PDF canvas */
          background-color: #F8FAFC;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        }
        .slip-container {
          width: 80mm;
          max-width: 80mm;
          background: white;
          padding: 12px;
          border: 1px dashed #CBD5E1;
          box-sizing: border-box;
        }
        .signature-zone {
          margin-top: 24px;
          padding-top: 8px;
          border-top: 1px dashed #94A3B8;
          text-align: right;
          font-size: 11px;
          font-weight: 700;
          color: #334155;
        }
      </style>
    </head>
    <body>
      <div class="slip-container">
        <!-- Header -->
        <div style="text-align: center; border-bottom: 1px solid #E2E8F0; padding-bottom: 8px;">
          <h2 style="margin: 0; font-size: 15px; font-weight: 900; color: #0F172A;">${storeName}</h2>
          <div style="font-size: 10px; color: #64748B; margin-top: 2px;">DAILY CLOSING SUMMARY</div>
          <div style="font-size: 9px; color: #94A3B8;">${dateStr}</div>
        </div>

        <!-- Metric Table -->
        <table style="width: 100%; font-size: 11px; margin-top: 10px; border-collapse: collapse;">
          <tr>
            <td style="padding: 3px 0; color: #64748B;">Opening Balance</td>
            <td style="text-align: right; font-weight: 700;">₹${openingBal.toLocaleString('en-IN')}</td>
          </tr>
          <tr>
            <td style="padding: 3px 0; color: #10B981;">Cash Received In (+)</td>
            <td style="text-align: right; font-weight: 900; color: #10B981;">₹${cashIn.toLocaleString('en-IN')}</td>
          </tr>
          <tr>
            <td style="padding: 3px 0; color: #F43F5E;">Credit Given Out (-)</td>
            <td style="text-align: right; font-weight: 900; color: #F43F5E;">₹${creditOut.toLocaleString('en-IN')}</td>
          </tr>
          <tr style="border-top: 1px solid #0F172A;">
            <td style="padding: 6px 0; font-weight: 900; font-size: 12px;">CLOSING BALANCE</td>
            <td style="text-align: right; font-weight: 900; font-size: 13px;">₹${closingBal.toLocaleString('en-IN')}</td>
          </tr>
        </table>

        <!-- Dedicated Owner Signature Block -->
        <div class="signature-zone">
          ${
            savedSignature
              ? `<div style="text-align: right; margin-bottom: 4px;">
                   <img src="${savedSignature}" alt="Signature" style="max-height: 40px; max-width: 120px; object-fit: contain; display: inline-block;" />
                 </div>`
              : `<div style="height: 28px;"></div>`
          }
          <div style="border-bottom: 1px solid #0F172A; width: 140px; margin-left: auto;"></div>
          <div style="font-size: 10px; color: #475569; margin-top: 3px; font-weight: 700;">Owner / Authorized Signature</div>
          <div style="font-size: 10px; font-weight: 900; color: #0F172A;">${ownerName || 'Store Manager'}</div>
        </div>
      </div>
    </body>
  </html>
`;
};

// 4. Comprehensive Multi-Tier PDF Audit Report Generator
export async function generateComprehensiveAuditPdf(
  audit: ComprehensiveAuditReportData,
  profile: BusinessProfile
): Promise<void> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const currencySymbol = profile.currencySymbol || 'Rs. ';
  let y = 14;

  const checkPageBreak = (neededHeight: number) => {
    if (y + neededHeight > 275) {
      doc.addPage();
      y = 16;
      drawSubHeader();
    }
  };

  const drawSubHeader = () => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`${profile.businessName.toUpperCase()} • ${audit.periodLabel}`, 14, 10);
    doc.setDrawColor(226, 232, 240);
    doc.line(14, 12, 196, 12);
  };

  // --- MAIN REPORT HEADER BANNER ---
  doc.setFillColor(11, 19, 43); // Royal Navy / Obsidian Base (#0B132B)
  doc.rect(0, 0, 210, 36, 'F');

  // Accent Gold Accent Strip (#D4AF37)
  doc.setFillColor(212, 175, 55);
  doc.rect(0, 35, 210, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text(profile.businessName.toUpperCase(), 14, 12);

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(203, 213, 225);
  doc.text(`Proprietor: ${profile.ownerName} | Contact: ${profile.phone}`, 14, 18);
  doc.text(`Business Address: ${profile.address}`, 14, 23);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(212, 175, 55); // Accent Gold
  const reportBadge = audit.periodLabel.toUpperCase();
  doc.text(reportBadge, 196 - doc.getTextWidth(reportBadge), 13);

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(148, 163, 184);
  const genDateStr = `Generated: ${new Date(audit.generatedAt).toLocaleDateString()} ${new Date(audit.generatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  doc.text(genDateStr, 196 - doc.getTextWidth(genDateStr), 20);

  if (profile.upiId) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(56, 189, 248);
    doc.text(`UPI Pay: ${profile.upiId}`, 196 - doc.getTextWidth(`UPI Pay: ${profile.upiId}`), 26);
  }

  y = 44;

  // --- SECTION 1: STORE SUMMARY ---
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(11, 19, 43);
  doc.text('SECTION 1: STORE SUMMARY', 14, y);
  y += 5;

  const summary = audit.executiveSummary;
  const cardW = 43;
  const cardH = 22;

  // 4 KPI Cards
  const cards = [
    {
      title: 'TOTAL GROSS SALES',
      value: formatSafeCurrency(summary.totalGrossSalesRevenue, currencySymbol),
      color: [30, 41, 59] as [number, number, number],
      bgColor: [248, 250, 252] as [number, number, number],
      borderColor: [203, 213, 225] as [number, number, number],
    },
    {
      title: 'CASH COLLECTED (IN)',
      value: formatSafeCurrency(summary.totalCashCollected, currencySymbol),
      color: [16, 185, 129] as [number, number, number], // Emerald
      bgColor: [240, 253, 244] as [number, number, number],
      borderColor: [167, 243, 208] as [number, number, number],
    },
    {
      title: 'PENDING DUES (MARKET)',
      value: formatSafeCurrency(summary.totalOutstandingDue, currencySymbol),
      color: [239, 68, 68] as [number, number, number], // Crimson
      bgColor: [254, 242, 242] as [number, number, number],
      borderColor: [254, 202, 202] as [number, number, number],
    },
    {
      title: profile.profitMode === 'REALIZED_CASH' ? 'REALIZED CASH IN HAND' : 'NET GROSS PROFIT',
      value: formatSafeCurrency(
        profile.profitMode === 'REALIZED_CASH'
          ? Math.max(0, summary.totalCashCollected - Math.round(summary.totalCostOfGoodsSold * 0.7))
          : summary.netEstimatedEarnings,
        currencySymbol
      ),
      color: [212, 175, 55] as [number, number, number], // Accent Gold
      bgColor: [254, 252, 232] as [number, number, number],
      borderColor: [254, 240, 138] as [number, number, number],
    },
  ];

  cards.forEach((card, i) => {
    const xPos = 14 + i * 46;
    doc.setFillColor(...card.bgColor);
    doc.setDrawColor(...card.borderColor);
    doc.roundedRect(xPos, y, cardW, cardH, 2.5, 2.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(card.title, xPos + 4, y + 6);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...card.color);
    doc.text(card.value, xPos + 4, y + 14);

    doc.setFontSize(6);
    doc.setTextColor(148, 163, 184);
    if (i === 3) doc.text(profile.profitMode === 'REALIZED_CASH' ? '(Inflow - Outflow)' : '(Sales - Est. COGS)', xPos + 4, y + 19);
    else if (i === 0) doc.text(`${summary.transactionCount} entries recorded`, xPos + 4, y + 19);
  });

  y += cardH + 4;

  // Subsection 1.3: Profit Engine Analysis
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(30, 41, 59);
  if (profile.profitMode === 'REALIZED_CASH') {
    const totalInflow = summary.totalCashCollected;
    const estimatedOutflow = Math.round(summary.totalCostOfGoodsSold * 0.7);
    const netCashInHand = Math.max(0, totalInflow - estimatedOutflow);
    doc.text(
      `Section 1.3: Net Cash Realization Summary (Total Inflow: ${formatSafeCurrency(totalInflow, currencySymbol)}, Total Outflow: ${formatSafeCurrency(estimatedOutflow, currencySymbol)}, Net Cash in Hand: ${formatSafeCurrency(netCashInHand, currencySymbol)})`,
      14,
      y
    );
  } else {
    doc.text(
      `Section 1.3: Estimated Retail Margin (22% Gross Margin model based on ${formatSafeCurrency(summary.totalGrossSalesRevenue, currencySymbol)} turnover: ${formatSafeCurrency(summary.netEstimatedEarnings, currencySymbol)} net profit)`,
      14,
      y
    );
  }
  y += 6;

  // --- SECTION 2: INVENTORY & SALES PERFORMANCE ---
  checkPageBreak(50);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(11, 19, 43);
  doc.text('SECTION 2: INVENTORY & SALES PERFORMANCE', 14, y);
  y += 5;

  // Inventory Table Header
  doc.setFillColor(241, 245, 249);
  doc.rect(14, y, 182, 7, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.line(14, y + 7, 196, y + 7);

  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(51, 65, 85);
  doc.text('Product Name', 16, y + 5);
  doc.text('Units Sold', 84, y + 5);
  doc.text('Selling Price', 108, y + 5);
  doc.text('Cost Price', 136, y + 5);
  doc.text('Sales Volume', 162, y + 5);
  doc.text('In-Stock', 184, y + 5);
  y += 10;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);

  audit.inventoryPerformance.forEach(item => {
    checkPageBreak(8);
    doc.setTextColor(15, 23, 42);
    doc.text(item.productName.slice(0, 32), 16, y);

    doc.setTextColor(71, 85, 105);
    doc.text(`${item.unitsSold} units`, 84, y);
    doc.text(formatSafeCurrency(item.sellingPrice, currencySymbol), 108, y);
    doc.text(formatSafeCurrency(item.costPrice, currencySymbol), 136, y);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(16, 185, 129);
    doc.text(formatSafeCurrency(item.totalSalesVolume, currencySymbol), 162, y);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(item.remainingStock <= 5 ? 239 : 71, item.remainingStock <= 5 ? 68 : 85, item.remainingStock <= 5 ? 68 : 105);
    doc.text(`${item.remainingStock}`, 186, y);

    doc.setDrawColor(241, 245, 249);
    doc.line(14, y + 2.5, 196, y + 2.5);
    y += 6.5;
  });

  y += 8;

  // --- SECTION 3: CUSTOMER LEDGER & CREDIT AUDIT ---
  checkPageBreak(50);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(11, 19, 43);
  doc.text('SECTION 3: CUSTOMER LEDGER & CREDIT AUDIT', 14, y);
  y += 5;

  doc.setFillColor(241, 245, 249);
  doc.rect(14, y, 182, 7, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.line(14, y + 7, 196, y + 7);

  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(51, 65, 85);
  doc.text('Customer Name', 16, y + 5);
  doc.text('Phone', 68, y + 5);
  doc.text('Purchased (+)', 102, y + 5);
  doc.text('Cleared (-)', 134, y + 5);
  doc.text('Balance Due', 164, y + 5);
  y += 10;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);

  audit.customerAudit.forEach(cust => {
    checkPageBreak(8);
    doc.setTextColor(15, 23, 42);
    doc.text(cust.customerName.slice(0, 24), 16, y);

    doc.setTextColor(100, 116, 139);
    doc.text(cust.phone, 68, y);

    doc.setTextColor(239, 68, 68);
    doc.text(formatSafeCurrency(cust.totalPurchased, currencySymbol), 102, y);

    doc.setTextColor(16, 185, 129);
    doc.text(formatSafeCurrency(cust.cashCleared, currencySymbol), 134, y);

    doc.setFont('helvetica', 'bold');
    if (cust.balanceDue > 0) {
      doc.setTextColor(239, 68, 68);
      doc.text(formatSafeCurrency(cust.balanceDue, currencySymbol), 164, y);
    } else {
      doc.setTextColor(16, 185, 129);
      doc.text('Settled', 164, y);
    }
    doc.setFont('helvetica', 'normal');

    doc.setDrawColor(241, 245, 249);
    doc.line(14, y + 2.5, 196, y + 2.5);
    y += 6.5;
  });

  y += 8;

  // --- SECTION 4: CHRONOLOGICAL TRANSACTION LOG ---
  checkPageBreak(50);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(11, 19, 43);
  doc.text('SECTION 4: CHRONOLOGICAL TRANSACTION AUDIT LOG', 14, y);
  y += 5;

  doc.setFillColor(241, 245, 249);
  doc.rect(14, y, 182, 7, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.line(14, y + 7, 196, y + 7);

  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(51, 65, 85);
  doc.text('Timestamp', 16, y + 5);
  doc.text('Customer / Entity', 54, y + 5);
  doc.text('Type', 106, y + 5);
  doc.text('Particulars / Note', 130, y + 5);
  doc.text('Amount', 174, y + 5);
  y += 10;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);

  const displayLogs = audit.transactionsLog.slice(0, 45); // Keep concise and clean
  displayLogs.forEach(tx => {
    checkPageBreak(7.5);
    const dateFormatted = new Date(tx.date).toLocaleDateString('en-US', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

    doc.setTextColor(100, 116, 139);
    doc.text(dateFormatted, 16, y);

    doc.setTextColor(15, 23, 42);
    doc.text(tx.customerName.slice(0, 22), 54, y);

    const isUdhaar = tx.type === 'UDHAAR';
    doc.setFont('helvetica', 'bold');
    if (isUdhaar) {
      doc.setTextColor(239, 68, 68);
      doc.text('GAVE (+)', 106, y);
    } else {
      doc.setTextColor(16, 185, 129);
      doc.text('GOT (-)', 106, y);
    }
    doc.setFont('helvetica', 'normal');

    doc.setTextColor(71, 85, 105);
    doc.text((tx.note || (isUdhaar ? 'Credit Sale' : 'Payment')).slice(0, 22), 130, y);

    doc.setFont('helvetica', 'bold');
    if (isUdhaar) {
      doc.setTextColor(239, 68, 68);
    } else {
      doc.setTextColor(16, 185, 129);
    }
    const amtStr = formatSafeCurrency(tx.amount, currencySymbol);
    doc.text(amtStr, 194 - doc.getTextWidth(amtStr), y);
    doc.setFont('helvetica', 'normal');

    doc.setDrawColor(241, 245, 249);
    doc.line(14, y + 2.5, 196, y + 2.5);
    y += 6;
  });

  // --- FOOTER AND PAGE NUMBERING ---
  const totalPages = doc.getNumberOfPages();
  const grossSalesStr = formatSafeCurrency(summary.totalGrossSalesRevenue, currencySymbol);
  const realizedCashStr = formatSafeCurrency(summary.totalCashCollected, currencySymbol);
  const estMarginStr = formatSafeCurrency(summary.netEstimatedEarnings, currencySymbol);
  const comparisonSummary = `[Gross Sales: ${grossSalesStr} | Realized Cash: ${realizedCashStr} | Est. Retail Margin: ${estMarginStr}]`;

  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(14, 281, 196, 281);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(51, 65, 85);
    doc.text(comparisonSummary, 14, 285);

    doc.setFont('helvetica', 'italic');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`"${profile.billFooterNote || 'Thank you for your visit!'}"`, 14, 289);

    doc.setFont('helvetica', 'normal');
    doc.text(`Page ${p} of ${totalPages}`, 196, 289, { align: 'right' });
  }

  const filename = FileNameFormatter.businessReport(audit.interval, profile.businessName, 'pdf');
  await ExportService.exportFile({
    filename,
    mimeType: 'application/pdf',
    data: doc.output('datauristring'),
    isBase64: true,
    title: filename,
  });
}

// 4. Full Inventory Stock Audit Report (PDF Document)
export async function generateInventoryPdf(
  products: Product[],
  profile: BusinessProfile
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const currencySymbol = profile.currencySymbol || 'Rs. ';
  let y = 14;

  const checkPageBreak = (needed: number) => {
    if (y + needed > 275) {
      doc.addPage();
      y = 16;
      drawHeader();
    }
  };

  const drawHeader = () => {
    doc.setFillColor(15, 23, 42);
    doc.rect(14, y, 182, 10, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(255, 255, 255);
    doc.text('#', 18, y + 6.5);
    doc.text('ITEM NAME', 30, y + 6.5);
    doc.text('UNIT', 95, y + 6.5);
    doc.text('STOCK', 120, y + 6.5);
    doc.text('PRICE', 150, y + 6.5);
    doc.text('STATUS', 175, y + 6.5);
    y += 12;
  };

  // Header banner
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(profile.businessName.toUpperCase(), 14, y);
  y += 6;

  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text(`STOCK CHECK REPORT • ${products.length} Items Listed`, 14, y);
  doc.text(`Generated: ${new Date().toLocaleDateString('en-IN')}`, 196, y, { align: 'right' });
  y += 10;

  drawHeader();

  products.forEach((p, idx) => {
    checkPageBreak(8);
    const isLow = p.stock <= p.minThreshold;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);

    doc.text(`${idx + 1}`, 18, y);
    doc.text(p.name.length > 28 ? p.name.slice(0, 26) + '...' : p.name, 30, y);
    doc.text(p.unit, 95, y);
    doc.setFont('helvetica', 'bold');
    doc.text(`${p.stock}`, 120, y);
    doc.text(formatSafeCurrency(p.sellingPrice, currencySymbol), 150, y);

    if (isLow) {
      doc.setTextColor(220, 38, 38);
      doc.text('LOW STOCK', 175, y);
    } else {
      doc.setTextColor(22, 163, 74);
      doc.text('IN STOCK', 175, y);
    }

    doc.setDrawColor(241, 245, 249);
    doc.line(14, y + 2.5, 196, y + 2.5);
    y += 6;
  });

  const filename = FileNameFormatter.inventoryReport(profile.businessName, 'pdf');
  await ExportService.exportFile({
    filename,
    mimeType: 'application/pdf',
    data: doc.output('datauristring'),
    isBase64: true,
    title: filename,
  });
}

// 5. Supplier Passbook Statement (PDF Document)
export async function generateSupplierPdfStatement(
  supplier: Supplier,
  transactions: SupplierTransaction[],
  profile: BusinessProfile,
  rangeLabel?: string
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const currencySymbol = profile.currencySymbol || 'Rs. ';
  let y = 14;

  const checkPageBreak = (needed: number) => {
    if (y + needed > 275) {
      doc.addPage();
      y = 16;
      drawHeader();
    }
  };

  const drawHeader = () => {
    doc.setFillColor(15, 23, 42);
    doc.rect(14, y, 182, 10, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(255, 255, 255);
    doc.text('DATE', 18, y + 6.5);
    doc.text('INVOICE / BILL #', 48, y + 6.5);
    doc.text('PURCHASE (+)', 110, y + 6.5);
    doc.text('PAYMENT (-)', 150, y + 6.5);
    doc.text('BALANCE', 180, y + 6.5);
    y += 12;
  };

  // Header banner
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(profile.businessName.toUpperCase(), 14, y);
  y += 6;

  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text(`SUPPLIER KHATA PASSBOOK: ${supplier.name.toUpperCase()}`, 14, y);
  doc.text(`Contact: ${supplier.phone}`, 196, y, { align: 'right' });
  y += 10;

  drawHeader();

  const sorted = [...transactions].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  let netDue = 0;
  sorted.forEach(t => {
    checkPageBreak(8);
    const isPurchase = t.type === 'PURCHASE';
    if (isPurchase) netDue += t.amount;
    else netDue -= t.amount;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);

    const dStr = new Date(t.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
    doc.text(dStr, 18, y);
    doc.text(t.invoiceNumber || '-', 48, y);

    if (isPurchase) {
      doc.setTextColor(220, 38, 38);
      doc.text(formatSafeCurrency(t.amount, currencySymbol), 110, y);
      doc.text('-', 150, y);
    } else {
      doc.text('-', 110, y);
      doc.setTextColor(22, 163, 74);
      doc.text(formatSafeCurrency(t.amount, currencySymbol), 150, y);
    }

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.text(formatSafeCurrency(netDue, currencySymbol), 180, y);

    doc.setDrawColor(241, 245, 249);
    doc.line(14, y + 2.5, 196, y + 2.5);
    y += 6;
  });

  const filename = FileNameFormatter.supplierStatement(
    supplier.name,
    rangeLabel || 'All_Transactions',
    'pdf'
  );
  await ExportService.exportFile({
    filename,
    mimeType: 'application/pdf',
    data: doc.output('datauristring'),
    isBase64: true,
    title: filename,
  });
}

export async function generateVendorSummaryPdf(
  suppliers: SupplierWithBalance[],
  profile: BusinessProfile,
  rangeLabel: string = 'All_Records'
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const currencySymbol = profile.currencySymbol || 'Rs. ';
  let y = 14;

  const totalPayable = suppliers.reduce((sum, s) => sum + (s.balanceDue > 0 ? s.balanceDue : 0), 0);

  const checkPageBreak = (needed: number) => {
    if (y + needed > 275) {
      doc.addPage();
      y = 16;
      drawHeader();
    }
  };

  const drawHeader = () => {
    doc.setFillColor(15, 23, 42);
    doc.rect(14, y, 182, 9, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(255, 255, 255);
    doc.text('#', 21, y + 6, { align: 'center' });
    doc.text('VENDOR NAME', 30, y + 6);
    doc.text('PHONE / GSTIN', 88, y + 6);
    doc.text('PURCHASES', 137, y + 6, { align: 'right' });
    doc.text('PAID', 165, y + 6, { align: 'right' });
    doc.text('BALANCE DUE', 194, y + 6, { align: 'right' });
    y += 11;
  };

  // Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(profile.businessName.toUpperCase(), 14, y);
  y += 6;

  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text(`VENDOR DUES & STOCK BUYS REPORT • ${rangeLabel.toUpperCase()}`, 14, y);
  doc.text(`Generated: ${new Date().toLocaleDateString('en-IN')}`, 196, y, { align: 'right' });
  y += 6;

  // Highlight Banner
  doc.setFillColor(254, 242, 242);
  doc.roundedRect(14, y, 182, 12, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(153, 27, 27);
  doc.text('TOTAL VENDOR PAYABLES DUE:', 20, y + 8);
  doc.setFontSize(12);
  doc.text(formatSafeCurrency(totalPayable, currencySymbol), 190, y + 8, { align: 'right' });
  y += 16;

  drawHeader();

  suppliers.forEach((s, idx) => {
    checkPageBreak(8);

    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(14, y - 5, 182, 7.5, 'F');
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`${idx + 1}`, 21, y, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(s.name.length > 25 ? s.name.slice(0, 23) + '..' : s.name, 30, y);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(s.phone || s.gstNumber || '-', 88, y);

    doc.text(formatSafeCurrency(s.totalPurchases, currencySymbol), 137, y, { align: 'right' });
    doc.text(formatSafeCurrency(s.totalPaid, currencySymbol), 165, y, { align: 'right' });

    doc.setTextColor(185, 28, 28);
    doc.setFont('helvetica', 'bold');
    doc.text(formatSafeCurrency(s.balanceDue, currencySymbol), 194, y, { align: 'right' });

    doc.setDrawColor(241, 245, 249);
    doc.line(14, y + 2.5, 196, y + 2.5);
    y += 7.5;
  });

  const filename = `ApnaKhata_Vendor_Report_${rangeLabel.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.pdf`;
  await ExportService.exportFile({
    filename,
    mimeType: 'application/pdf',
    data: doc.output('datauristring'),
    isBase64: true,
    title: filename,
  });
}

export const generateDuesPDFHTML = (
  storeName: string,
  customers: Array<{ name: string; phone?: string; pricingTier?: string; balance: number }>,
  totalDue: number
): string => {
  return `
  <!DOCTYPE html>
  <html>
  <head>
    <meta charset="utf-8" />
    <style>
      body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin: 0; padding: 24px; color: #0F172A; }
      .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #E2E8F0; padding-bottom: 12px; margin-bottom: 16px; }
      .brand-title { font-size: 20px; font-weight: 900; color: #0F172A; margin: 0; }
      .sub-title { font-size: 11px; color: #64748B; font-weight: 600; margin-top: 4px; }
      .date-badge { font-size: 11px; color: #475569; font-weight: 600; }
      
      .summary-banner { background: #FEF2F2; border: 1px solid #FEE2E2; border-radius: 12px; padding: 12px 16px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; }
      .summary-label { font-size: 11px; font-weight: 900; color: #991B1B; text-transform: uppercase; letter-spacing: 0.5px; }
      .summary-val { font-size: 18px; font-weight: 900; color: #991B1B; }

      table { width: 100%; border-collapse: collapse; font-size: 11px; }
      thead { background: #0F172A; color: #FFFFFF; }
      th { padding: 9px 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.4px; }
      td { padding: 8px 12px; border-bottom: 1px solid #E2E8F0; vertical-align: middle; }
      tr:nth-child(even) { background-color: #F8FAFC; }

      .col-num { width: 8%; text-align: center; color: #64748B; }
      .col-name { width: 32%; text-align: left; font-weight: 700; color: #0F172A; }
      .col-phone { width: 20%; text-align: left; color: #475569; font-family: monospace; }
      .col-tier { width: 15%; text-align: center; }
      .col-status { width: 10%; text-align: center; font-weight: 700; color: #DC2626; }
      .col-amount { width: 15%; text-align: right; font-weight: 800; color: #B91C1C; }

      .tier-badge { background: #F1F5F9; padding: 2px 6px; border-radius: 4px; font-size: 9px; font-weight: 700; color: #334155; }
      .footer { margin-top: 24px; text-align: center; font-size: 10px; color: #94A3B8; border-top: 1px solid #E2E8F0; padding-top: 8px; }
    </style>
  </head>
  <body>
    <div class="header">
      <div>
        <h1 class="brand-title">${storeName}</h1>
        <div class="sub-title">CUSTOMER OUTSTANDING DUES AUDIT &bull; ${customers.length} Accounts</div>
      </div>
      <div class="date-badge">Generated: ${new Date().toLocaleDateString('en-IN')}</div>
    </div>

    <div class="summary-banner">
      <span class="summary-label">Total Outstanding Receivable:</span>
      <span class="summary-val">₹${totalDue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
    </div>

    <table>
      <thead>
        <tr>
          <th class="col-num">#</th>
          <th class="col-name">Customer Name</th>
          <th class="col-phone">Phone</th>
          <th class="col-tier">Tier</th>
          <th class="col-status">Status</th>
          <th class="col-amount">Due Amount</th>
        </tr>
      </thead>
      <tbody>
        ${customers.map((c, i) => `
          <tr>
            <td class="col-num">${i + 1}</td>
            <td class="col-name">${c.name}</td>
            <td class="col-phone">${c.phone || '-'}</td>
            <td class="col-tier"><span class="tier-badge">${c.pricingTier || 'STANDARD'}</span></td>
            <td class="col-status">PENDING</td>
            <td class="col-amount">₹${c.balance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>

    <div class="footer">
      Generated automatically by Apna Khata &bull; End-to-End Encrypted Merchant Record
    </div>
  </body>
  </html>
  `;
};

export async function generateDuesSummaryPdf(
  customers: CustomerWithBalance[],
  profile: BusinessProfile
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const currencySymbol = profile.currencySymbol || 'Rs. ';
  let y = 14;

  const dueCustomers = customers
    .filter(c => c.netBalance > 0)
    .sort((a, b) => b.netBalance - a.netBalance);

  const totalDue = dueCustomers.reduce((sum, c) => sum + c.netBalance, 0);

  const checkPageBreak = (needed: number) => {
    if (y + needed > 275) {
      doc.addPage();
      y = 16;
      drawHeader();
    }
  };

  const drawHeader = () => {
    doc.setFillColor(15, 23, 42); // #0F172A
    doc.rect(14, y, 182, 9, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(255, 255, 255);
    doc.text('#', 21, y + 6, { align: 'center' });
    doc.text('CUSTOMER NAME', 30, y + 6);
    doc.text('PHONE', 88, y + 6);
    doc.text('TIER', 137, y + 6, { align: 'center' });
    doc.text('STATUS', 160, y + 6, { align: 'center' });
    doc.text('DUE AMOUNT', 194, y + 6, { align: 'right' });
    y += 11;
  };

  // Header Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(profile.businessName.toUpperCase(), 14, y);
  y += 6;

  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text(`TOTAL PENDING DUES REPORT • ${dueCustomers.length} Accounts Pending`, 14, y);
  doc.text(`Generated: ${new Date().toLocaleDateString('en-IN')}`, 196, y, { align: 'right' });
  y += 6;

  // Highlight Banner
  doc.setFillColor(254, 242, 242);
  doc.roundedRect(14, y, 182, 12, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(153, 27, 27);
  doc.text('TOTAL OUTSTANDING RECEIVABLE:', 20, y + 8);
  doc.setFontSize(12);
  doc.text(formatSafeCurrency(totalDue, currencySymbol), 190, y + 8, { align: 'right' });
  y += 16;

  drawHeader();

  dueCustomers.forEach((c, idx) => {
    checkPageBreak(8);

    // Zebra striping (#F8FAFC)
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(14, y - 5, 182, 7.5, 'F');
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`${idx + 1}`, 21, y, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    const displayName = c.name.length > 25 ? c.name.slice(0, 23) + '..' : c.name;
    doc.text(displayName, 30, y);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(c.phone || '-', 88, y);

    doc.text(c.pricingTier || 'STANDARD', 137, y, { align: 'center' });

    if (c.isOverdue) {
      doc.setTextColor(220, 38, 38);
      doc.setFont('helvetica', 'bold');
      doc.text('OVERDUE', 160, y, { align: 'center' });
    } else {
      doc.setTextColor(234, 88, 12);
      doc.setFont('helvetica', 'bold');
      doc.text('PENDING', 160, y, { align: 'center' });
    }

    doc.setTextColor(185, 28, 28);
    doc.setFont('helvetica', 'bold');
    doc.text(formatSafeCurrency(c.netBalance, currencySymbol), 194, y, { align: 'right' });

    doc.setDrawColor(241, 245, 249);
    doc.line(14, y + 2.5, 196, y + 2.5);
    y += 7.5;
  });

  const filename = `ApnaKhata_Dues_Report_${new Date().toISOString().slice(0, 10)}.pdf`;
  await ExportService.exportFile({
    filename,
    mimeType: 'application/pdf',
    data: doc.output('datauristring'),
    isBase64: true,
    title: filename,
  });
}

export async function generateCollectionsSummaryPdf(
  transactions: Transaction[],
  customersMap: Record<string, string>,
  filterLabel: string,
  profile: BusinessProfile,
  totalCollected: number
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const currencySymbol = profile.currencySymbol || 'Rs. ';
  let y = 14;

  const validTxs = transactions
    .filter(t => (t.type === 'JAMA' || t.is_counter_sale || t.isCounterSale) && t.status !== 'VOIDED' && t.status !== 'RETURNED')
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const checkPageBreak = (needed: number) => {
    if (y + needed > 275) {
      doc.addPage();
      y = 16;
      drawHeader();
    }
  };

  const drawHeader = () => {
    doc.setFillColor(15, 23, 42);
    doc.rect(14, y, 182, 10, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(255, 255, 255);
    doc.text('#', 18, y + 6.5);
    doc.text('DATE & TIME', 26, y + 6.5);
    doc.text('CUSTOMER / SOURCE', 68, y + 6.5);
    doc.text('MODE', 125, y + 6.5);
    doc.text('NOTE / REF', 148, y + 6.5);
    doc.text('AMOUNT RECEIVED', 194, y + 6.5, { align: 'right' });
    y += 12;
  };

  // Header Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(profile.businessName.toUpperCase(), 14, y);
  y += 6;

  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text(`COLLECTIONS & CASH INFLOW REPORT • ${filterLabel.toUpperCase()}`, 14, y);
  doc.text(`Generated: ${new Date().toLocaleDateString('en-IN')}`, 196, y, { align: 'right' });
  y += 6;

  // Highlight Banner
  doc.setFillColor(236, 253, 245);
  doc.roundedRect(14, y, 182, 12, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(6, 95, 70);
  doc.text('TOTAL REALIZED COLLECTIONS:', 20, y + 8);
  doc.setFontSize(12);
  doc.text(formatSafeCurrency(totalCollected, currencySymbol), 190, y + 8, { align: 'right' });
  y += 16;

  drawHeader();

  validTxs.forEach((t, idx) => {
    checkPageBreak(8);

    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(14, y - 5, 182, 7.5, 'F');
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);

    const custName = t.is_counter_sale || t.isCounterSale
      ? 'Walk-in Counter Sale'
      : (customersMap[t.customerId] || 'Customer');

    const dtStr = new Date(t.date).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });

    doc.text(`${idx + 1}`, 18, y);
    doc.text(dtStr, 26, y);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(custName.length > 22 ? custName.slice(0, 20) + '...' : custName, 68, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(t.paymentMode || 'CASH', 125, y);
    doc.text((t.note || t.billNumber || '-').slice(0, 15), 148, y);

    doc.setTextColor(6, 95, 70);
    doc.setFont('helvetica', 'bold');
    doc.text(formatSafeCurrency(t.amount, currencySymbol), 194, y, { align: 'right' });

    doc.setDrawColor(241, 245, 249);
    doc.line(14, y + 2.5, 196, y + 2.5);
    y += 7.5;
  });

  const filename = `ApnaKhata_Collections_${filterLabel.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.pdf`;
  await ExportService.exportFile({
    filename,
    mimeType: 'application/pdf',
    data: doc.output('datauristring'),
    isBase64: true,
    title: filename,
  });
}

export const PdfReportService = {
  generateCustomerStatementPdf: (
    profile: BusinessProfile,
    customer: Customer,
    transactions: Transaction[],
    rangeLabel?: string
  ) => generateCustomerPdfStatement(customer, transactions, profile, false, rangeLabel),
  generateThermalReceiptPdf: (
    profile: BusinessProfile,
    customer: Customer,
    transaction: Transaction,
    currentBalance?: number
  ) => generateThermalReceiptPdf(customer, [transaction], profile),
  generateDailyClosingSlip,
  generateThermalDailyClosingHtml,
  generateComprehensiveAuditPdf,
  generateInventoryPdf,
  generateSupplierPdfStatement,
  generateDuesSummaryPdf,
  generateCollectionsSummaryPdf,
};
