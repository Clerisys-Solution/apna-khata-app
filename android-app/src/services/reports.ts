import jsPDF from 'jspdf';
import QRCode from 'qrcode';
import { Customer, Transaction, BusinessProfile } from '../types';
import { formatSafeCurrency, generateQrCodeDataUrl, getStatutoryDocumentTitle } from './pdfReport';
import { ExportService } from './exportService';

export interface CustomerLedgerReportOptions {
  dateRangeLabel?: string;
  startDate?: string;
  endDate?: string;
  includeQrCode?: boolean;
  notes?: string;
  customFilename?: string;
}

export interface CustomerLedgerSummary {
  totalGave: number; // Debit / Udhaar
  totalGot: number;  // Credit / Jama
  netBalance: number; // positive = customer owes store (DUE), negative = advance
  status: 'DUE' | 'ADVANCE' | 'SETTLED';
  transactionCount: number;
}

export interface EnrichedLedgerTransaction extends Transaction {
  runningBalance: number;
  formattedDate: string;
  formattedGave: string;
  formattedGot: string;
  formattedBalance: string;
}

/**
 * Enterprise-grade PDF Report Service for Customer Ledgers & Khata Statements.
 * Generates structured, printable A4 ledgers with business branding, statutory headers,
 * clean table alignment for 'Gave' and 'Got' entries, running balances, and payment QR codes.
 */
export class PdfReportService {
  /**
   * Calculate summary totals for a customer's transaction list
   */
  public static calculateLedgerSummary(transactions: Transaction[]): CustomerLedgerSummary {
    let totalGave = 0;
    let totalGot = 0;

    for (const t of transactions) {
      if (t.status === 'VOIDED' || t.status === 'RETURNED') continue;
      const amount = Number(t.amount) || 0;
      if (t.type === 'UDHAAR') {
        totalGave += amount;
      } else {
        totalGot += amount;
      }
    }

    const netBalance = totalGave - totalGot;
    let status: 'DUE' | 'ADVANCE' | 'SETTLED' = 'SETTLED';
    if (netBalance > 0.001) {
      status = 'DUE';
    } else if (netBalance < -0.001) {
      status = 'ADVANCE';
    }

    return {
      totalGave,
      totalGot,
      netBalance,
      status,
      transactionCount: transactions.length,
    };
  }

  /**
   * Sort transactions chronologically and compute running balance
   */
  public static enrichTransactions(
    transactions: Transaction[],
    currencySymbol: string = 'Rs. '
  ): EnrichedLedgerTransaction[] {
    const sorted = [...transactions].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );

    let running = 0;
    return sorted.map((t) => {
      const amount = Number(t.amount) || 0;
      const isInactive = t.status === 'VOIDED' || t.status === 'RETURNED';
      if (!isInactive) {
        if (t.type === 'UDHAAR') {
          running += amount;
        } else {
          running -= amount;
        }
      }

      const dateObj = new Date(t.date);
      const formattedDate = !isNaN(dateObj.getTime())
        ? dateObj.toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          })
        : t.date;

      return {
        ...t,
        runningBalance: running,
        formattedDate,
        formattedGave: t.type === 'UDHAAR' ? formatSafeCurrency(amount, currencySymbol) : '-',
        formattedGot: t.type === 'JAMA' ? formatSafeCurrency(amount, currencySymbol) : '-',
        formattedBalance: formatSafeCurrency(running, currencySymbol),
      };
    });
  }

  /**
   * Core generator that creates the structured jsPDF instance for a customer ledger
   */
  public static async generateCustomerLedger(
    customer: Customer,
    transactions: Transaction[],
    profile: BusinessProfile,
    options: CustomerLedgerReportOptions = {}
  ): Promise<jsPDF> {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pageWidth = 210;
    const pageHeight = 297;
    const marginLeft = 14;
    const marginRight = 14;
    const contentWidth = pageWidth - marginLeft - marginRight; // 182mm
    const currencySymbol = profile.currencySymbol || 'Rs. ';

    const summary = this.calculateLedgerSummary(transactions);
    const enrichedItems = this.enrichTransactions(transactions, currencySymbol);

    // ==========================================
    // 1. BUSINESS BRANDING & STATUTORY HEADER
    // ==========================================
    doc.setFillColor(15, 23, 42); // Slate-900 Header Banner
    doc.rect(0, 0, pageWidth, 40, 'F');

    // Accent strip (Warm Saffron / Amber)
    doc.setFillColor(234, 88, 12);
    doc.rect(0, 39, pageWidth, 1.5, 'F');

    // Business Name & Metadata
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text(profile.businessName || 'KIRANA KHATA & RETAIL STORE', marginLeft, 12);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(203, 213, 225); // Slate-300

    const proprietorLine = `Proprietor: ${profile.ownerName || 'Store Manager'} | Phone: ${profile.phone || 'N/A'}${
      profile.gstin ? ` | GSTIN: ${profile.gstin}` : ''
    }${profile.stateCode ? ` | State: ${profile.stateCode}` : ''}`;
    doc.text(proprietorLine, marginLeft, 18);

    const addressLine = `Address: ${profile.address || 'Local Market Store'}`;
    doc.text(addressLine.length > 75 ? addressLine.slice(0, 72) + '...' : addressLine, marginLeft, 23);

    if (profile.upiId) {
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(56, 189, 248); // Sky blue
      doc.text(`UPI Pay ID: ${profile.upiId}`, marginLeft, 28);
    }

    // Right-aligned Document Classification & Date
    const statutoryTitle = getStatutoryDocumentTitle(profile.registrationType);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(255, 255, 255);
    doc.text(statutoryTitle, pageWidth - marginRight - doc.getTextWidth(statutoryTitle), 12);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(203, 213, 225);
    const dateText = `Date: ${new Date().toLocaleDateString('en-IN')}`;
    doc.text(dateText, pageWidth - marginRight - doc.getTextWidth(dateText), 18);

    const rangeText = options.dateRangeLabel ? `Period: ${options.dateRangeLabel}` : 'All Records';
    doc.text(rangeText, pageWidth - marginRight - doc.getTextWidth(rangeText), 23);

    let y = 48;

    // ==========================================
    // 2. CUSTOMER INFO & SUMMARY TOTALS CARD
    // ==========================================
    // Customer Details Box (Left)
    const cardHeight = 32;
    doc.setFillColor(248, 250, 252); // Slate-50
    doc.setDrawColor(226, 232, 240); // Slate-200
    doc.roundedRect(marginLeft, y, 105, cardHeight, 2.5, 2.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(customer.name, marginLeft + 6, y + 8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(`Mobile: ${customer.phone || 'No phone recorded'}`, marginLeft + 6, y + 15);
    if (customer.address) {
      const custAddr = `Address: ${customer.address}`;
      doc.text(custAddr.length > 40 ? custAddr.slice(0, 37) + '...' : custAddr, marginLeft + 6, y + 21);
    }
    doc.text(`Account ID: CUST-${customer.id.slice(0, 8).toUpperCase()}`, marginLeft + 6, y + 27);

    // Summary Totals Card (Right)
    const summaryX = marginLeft + 110;
    const summaryWidth = contentWidth - 110; // 72mm

    const isDue = summary.status === 'DUE';
    const isAdv = summary.status === 'ADVANCE';

    doc.setFillColor(isDue ? 254 : isAdv ? 240 : 241, isDue ? 242 : isAdv ? 253 : 245, isDue ? 242 : isAdv ? 244 : 249);
    doc.setDrawColor(isDue ? 252 : isAdv ? 134 : 203, isDue ? 165 : isAdv ? 239 : 213, isDue ? 165 : isAdv ? 172 : 225);
    doc.roundedRect(summaryX, y, summaryWidth, cardHeight, 2.5, 2.5, 'FD');

    const statusTitle = isDue ? 'NET DUE (TO COLLECT)' : isAdv ? 'ADVANCE PAYMENT (CREDIT)' : 'ACCOUNT BALANCED (₹0)';
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(isDue ? 185 : isAdv ? 21 : 51, isDue ? 28 : isAdv ? 128 : 65, isDue ? 28 : isAdv ? 61 : 85);
    doc.text(statusTitle, summaryX + 6, y + 8);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    const balanceText = formatSafeCurrency(Math.abs(summary.netBalance), currencySymbol);
    doc.text(balanceText, summaryX + 6, y + 17);

    // Mini Breakdown line: Gave vs Got
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`Total Gave: ${formatSafeCurrency(summary.totalGave, currencySymbol)}`, summaryX + 6, y + 24);
    doc.text(`Total Got: ${formatSafeCurrency(summary.totalGot, currencySymbol)}`, summaryX + 6, y + 29);

    y += cardHeight + 8;

    // Optional Embedded QR Code if space permits and UPI is provided
    const isCustomStandeeLedger = (profile.upiQrMode === 'CUSTOM' || (profile as any).qrMode === 'custom') && Boolean(profile.customQrImageDataUrl);
    if ((profile.upiId || isCustomStandeeLedger) && options.includeQrCode !== false && summary.netBalance > 0) {
      try {
        let qrUrl = isCustomStandeeLedger ? profile.customQrImageDataUrl : '';
        if (!qrUrl && profile.upiId) {
          const upiData = `upi://pay?pa=${encodeURIComponent(profile.upiId.trim())}&pn=${encodeURIComponent(
            profile.businessName || 'Store'
          )}&am=${summary.netBalance.toFixed(2)}&cu=INR`;
          qrUrl = await QRCode.toDataURL(upiData, { margin: 1, width: 90 });
        }
        if (qrUrl) {
          doc.addImage(qrUrl, 'PNG', pageWidth - marginRight - 22, y - cardHeight - 7, 20, 20);
          doc.setFontSize(6);
          doc.setTextColor(100, 116, 139);
          doc.text(isCustomStandeeLedger ? 'Merchant QR' : 'Scan to Pay', pageWidth - marginRight - 19, y - cardHeight + 15);
        }
      } catch (e) {
        // Continue if QR fails
      }
    }

    // ==========================================
    // 3. TABLE COLUMNS SETUP
    // ==========================================
    // Columns:
    // [Date: 26mm] [Particulars: 66mm] [Payment Mode / Ref: 26mm] [Gave (+): 22mm] [Got (-): 22mm] [Balance: 20mm]
    const colDate = marginLeft;               // 14
    const colDesc = colDate + 26;             // 40
    const colMode = colDesc + 66;             // 106
    const colGave = colMode + 26;             // 132
    const colGot = colGave + 22;              // 154
    const colBal = colGot + 22;               // 176
    const tableRight = colBal + 20;           // 196

    const drawTableHeader = (curY: number): number => {
      doc.setFillColor(241, 245, 249); // Slate-100
      doc.rect(marginLeft, curY, contentWidth, 8, 'F');
      doc.setDrawColor(203, 213, 225); // Slate-300
      doc.line(marginLeft, curY + 8, tableRight, curY + 8);
      doc.line(marginLeft, curY, tableRight, curY);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(30, 41, 59);

      doc.text('Date', colDate + 2, curY + 5.5);
      doc.text('Particulars / Bill Description', colDesc + 2, curY + 5.5);
      doc.text('Mode / Due', colMode + 2, curY + 5.5);

      const gaveHdr = 'Gave (Dr)';
      doc.text(gaveHdr, colGot - 2 - doc.getTextWidth(gaveHdr), curY + 5.5);

      const gotHdr = 'Got (Cr)';
      doc.text(gotHdr, colBal - 2 - doc.getTextWidth(gotHdr), curY + 5.5);

      const balHdr = 'Balance';
      doc.text(balHdr, tableRight - 2 - doc.getTextWidth(balHdr), curY + 5.5);

      return curY + 9;
    };

    y = drawTableHeader(y);

    // ==========================================
    // 4. TRANSACTION ROWS
    // ==========================================
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);

    if (enrichedItems.length === 0) {
      doc.setTextColor(148, 163, 184);
      doc.text('No ledger transactions recorded for this account.', marginLeft + 4, y + 6);
      y += 12;
    } else {
      let rowIndex = 0;
      for (const item of enrichedItems) {
        // Page overflow protection
        if (y > pageHeight - 32) {
          doc.addPage();
          y = 20;
          y = drawTableHeader(y);
        }

        // Alternating row background
        if (rowIndex % 2 === 1) {
          doc.setFillColor(248, 250, 252);
          doc.rect(marginLeft, y, contentWidth, 7, 'F');
        }

        // Row border
        doc.setDrawColor(241, 245, 249);
        doc.line(marginLeft, y + 7, tableRight, y + 7);

        // Date
        doc.setTextColor(71, 85, 105);
        doc.text(item.formattedDate, colDate + 2, y + 5);

        // Particulars / Note / Cart items
        let note = item.note || (item.billNumber ? `Bill #${item.billNumber}` : 'Account Entry');
        if (item.cartItems && item.cartItems.length > 0) {
          note = `${item.cartItems.map((c) => `${c.productName}x${c.quantity}`).join(', ')}`;
        }
        if (item.billNumber && !note.includes(item.billNumber)) {
          note = `[#${item.billNumber}] ${note}`;
        }
        const truncatedNote = note.length > 38 ? note.slice(0, 35) + '...' : note;
        doc.setTextColor(15, 23, 42);
        doc.text(truncatedNote, colDesc + 2, y + 5);

        // Mode / Due Date
        const modeText = item.dueDate
          ? `Due: ${new Date(item.dueDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}`
          : item.paymentMode || (item.type === 'UDHAAR' ? 'Credit' : 'Cash');
        doc.setTextColor(100, 116, 139);
        doc.text(modeText.slice(0, 15), colMode + 2, y + 5);

        // Gave (Debit / Red)
        if (item.type === 'UDHAAR') {
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(220, 38, 38); // Red
          const gaveStr = item.formattedGave;
          doc.text(gaveStr, colGot - 2 - doc.getTextWidth(gaveStr), y + 5);
          doc.setFont('helvetica', 'normal');

          doc.setTextColor(148, 163, 184);
          doc.text('-', colBal - 6, y + 5);
        } else {
          doc.setTextColor(148, 163, 184);
          doc.text('-', colGot - 6, y + 5);

          // Got (Credit / Green)
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(22, 163, 74); // Green
          const gotStr = item.formattedGot;
          doc.text(gotStr, colBal - 2 - doc.getTextWidth(gotStr), y + 5);
          doc.setFont('helvetica', 'normal');
        }

        // Running Balance
        doc.setTextColor(30, 41, 59);
        doc.setFont('helvetica', 'bold');
        const balStr = item.formattedBalance;
        doc.text(balStr, tableRight - 2 - doc.getTextWidth(balStr), y + 5);
        doc.setFont('helvetica', 'normal');

        y += 7.5;
        rowIndex++;
      }
    }

    // ==========================================
    // 5. TOTALS FOOTER ROW
    // ==========================================
    if (y > pageHeight - 30) {
      doc.addPage();
      y = 20;
    }

    doc.setFillColor(226, 232, 240); // Slate-200
    doc.rect(marginLeft, y, contentWidth, 8, 'F');
    doc.setDrawColor(148, 163, 184);
    doc.line(marginLeft, y, tableRight, y);
    doc.line(marginLeft, y + 8, tableRight, y + 8);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text('CALCULATED TOTALS', colDate + 2, y + 5.5);

    // Total Gave
    doc.setTextColor(220, 38, 38);
    const totalGaveStr = formatSafeCurrency(summary.totalGave, currencySymbol);
    doc.text(totalGaveStr, colGot - 2 - doc.getTextWidth(totalGaveStr), y + 5.5);

    // Total Got
    doc.setTextColor(22, 163, 74);
    const totalGotStr = formatSafeCurrency(summary.totalGot, currencySymbol);
    doc.text(totalGotStr, colBal - 2 - doc.getTextWidth(totalGotStr), y + 5.5);

    // Final Net Balance
    doc.setTextColor(summary.netBalance > 0 ? 220 : 22, summary.netBalance > 0 ? 38 : 163, summary.netBalance > 0 ? 38 : 74);
    const finalBalStr = formatSafeCurrency(summary.netBalance, currencySymbol);
    doc.text(finalBalStr, tableRight - 2 - doc.getTextWidth(finalBalStr), y + 5.5);

    y += 14;

    // ==========================================
    // 6. BUSINESS SIGN-OFF & STATUTORY DECLARATION
    // ==========================================
    if (y > pageHeight - 35) {
      doc.addPage();
      y = 20;
    }

    doc.setDrawColor(226, 232, 240);
    doc.line(marginLeft, y, tableRight, y);
    y += 5;

    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    const footerMsg = profile.billFooterNote || 'Thank you for your business. Please verify your ledger balance.';
    doc.text(footerMsg, marginLeft, y + 2);

    doc.text(
      'This is a computer-generated statement and does not require a physical signature.',
      marginLeft,
      y + 6
    );

    // Signatures
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text("Customer's Acknowledgment", marginLeft + 10, y + 16);
    doc.text(`For ${profile.businessName || 'Store'} (Authorized Signatory)`, tableRight - 65, y + 16);

    // Page numbers on all pages
    const totalPages = doc.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184);
      doc.text(
        `Page ${p} of ${totalPages} | ${profile.businessName || 'Store'}`,
        pageWidth / 2 - 30,
        pageHeight - 6
      );
    }

    return doc;
  }

  /**
   * Generates and downloads the PDF directly in browser
   */
  public static async downloadCustomerLedger(
    customer: Customer,
    transactions: Transaction[],
    profile: BusinessProfile,
    filename?: string
  ): Promise<void> {
    const doc = await this.generateCustomerLedger(customer, transactions, profile);
    const cleanCustomerName = customer.name.replace(/[^a-zA-Z0-9_-]/g, '_');
    const safeFilename =
      filename || `Ledger_${cleanCustomerName}_${new Date().toISOString().slice(0, 10)}.pdf`;
    await ExportService.exportFile({
      filename: `Statements/${safeFilename}`,
      mimeType: 'application/pdf',
      data: doc.output('datauristring'),
      isBase64: true,
      title: safeFilename,
    });
  }

  /**
   * Generates a Blob for printing, sharing, or previewing
   */
  public static async getCustomerLedgerBlob(
    customer: Customer,
    transactions: Transaction[],
    profile: BusinessProfile
  ): Promise<Blob> {
    const doc = await this.generateCustomerLedger(customer, transactions, profile);
    return doc.output('blob');
  }

  /**
   * Generates a Data URI string for iframe preview
   */
  public static async getCustomerLedgerDataUri(
    customer: Customer,
    transactions: Transaction[],
    profile: BusinessProfile
  ): Promise<string> {
    const doc = await this.generateCustomerLedger(customer, transactions, profile);
    return doc.output('datauristring');
  }
}
