import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Capacitor } from '@capacitor/core';
import { ExportService } from './exportService';

export interface AuditReportData {
  storeName: string;
  ownerName: string;
  phone: string;
  address?: string;
  gstin?: string;
  reportType: 'Monthly' | 'Quarterly' | 'Annual';
  financialYear: string;
  dateRange: string;
  metrics: {
    grossSales: number;
    cashIn: number;
    creditGiven: number;
    totalRecovered: number;
    pendingDues: number;
    estimatedProfit: number;
    stockValuation: number;
  };
  monthlyBreakdown?: Array<{
    month: string;
    sales: number;
    cash: number;
    udhaar: number;
    profit: number;
  }>;
  topDebtors: Array<{
    name: string;
    phone: string;
    amount: number;
    daysOverdue: number;
    status: string;
  }>;
  inventorySummary: Array<{
    category: string;
    itemCount: number;
    costValue: number;
    retailValue: number;
  }>;
  signatureImage?: string | null;
}

export class AuditReportService {
  static async generateStoreAuditPDF(data: AuditReportData): Promise<void> {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 14;

    // --- COLOR PALETTE ---
    const primaryColor: [number, number, number] = [234, 88, 12]; // Orange #EA580C
    const darkHeader: [number, number, number] = [15, 23, 42]; // Slate #0F172A
    const textGray: [number, number, number] = [100, 116, 139];

    // Helper: Header on Every Page
    const drawHeader = (docInstance: jsPDF, title: string) => {
      docInstance.setFillColor(...darkHeader);
      docInstance.rect(0, 0, pageWidth, 24, 'F');

      docInstance.setFont('helvetica', 'bold');
      docInstance.setFontSize(14);
      docInstance.setTextColor(255, 255, 255);
      docInstance.text(data.storeName.toUpperCase(), margin, 11);

      docInstance.setFont('helvetica', 'normal');
      docInstance.setFontSize(8);
      docInstance.setTextColor(203, 213, 225);
      docInstance.text(
        `Prop: ${data.ownerName} | Ph: ${data.phone} | GSTIN: ${data.gstin || 'Unregistered / Composition'}`,
        margin,
        18
      );

      docInstance.setFont('helvetica', 'bold');
      docInstance.setFontSize(9);
      docInstance.setTextColor(249, 115, 22);
      docInstance.text(title, pageWidth - margin, 14, { align: 'right' });
    };

    // Helper: Footer with Page Numbers & Compliance
    const totalPagesExp = '{total_pages_count_string}';
    const drawFooter = (docInstance: jsPDF, pageNum: number) => {
      docInstance.setDrawColor(226, 232, 240);
      docInstance.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);

      docInstance.setFont('helvetica', 'normal');
      docInstance.setFontSize(7.5);
      docInstance.setTextColor(...textGray);
      docInstance.text(
        `Apna Khata Digital Ledger • 100% Offline Cryptographic Standard • Section 44AA Compliant`,
        margin,
        pageHeight - 7
      );

      docInstance.text(
        `Page ${pageNum} of ${totalPagesExp}`,
        pageWidth - margin,
        pageHeight - 7,
        { align: 'right' }
      );
    };

    // ==========================================
    // PAGE 1: EXECUTIVE AUDIT SUMMARY & SCORECARD
    // ==========================================
    drawHeader(doc, `${data.reportType.toUpperCase()} STORE AUDIT REPORT`);

    let currentY = 32;

    // Report Title & Meta
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(...darkHeader);
    doc.text(`Official Business Audit Dossier (${data.financialYear})`, margin, currentY);

    currentY += 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...textGray);
    doc.text(`Reporting Period: ${data.dateRange} | Generated: ${new Date().toLocaleDateString('en-IN', { dateStyle: 'full' })}`, margin, currentY);

    currentY += 8;

    // Key Performance Metrics Grid (2x3 Box Matrix)
    const metricsGrid = [
      ['Gross Sales Turn', `Rs. ${data.metrics.grossSales.toLocaleString('en-IN')}`, 'Direct counter & credit billings'],
      ['Cash Realized', `Rs. ${data.metrics.cashIn.toLocaleString('en-IN')}`, 'Cash till + UPI payments cleared'],
      ['Credit Extended (Udhaar)', `Rs. ${data.metrics.creditGiven.toLocaleString('en-IN')}`, 'Unsettled balances recorded'],
      ['Total Recovered', `Rs. ${data.metrics.totalRecovered.toLocaleString('en-IN')}`, 'Collections from credit book'],
      ['Active Pending Dues', `Rs. ${data.metrics.pendingDues.toLocaleString('en-IN')}`, 'Receivables requiring recovery'],
      ['Estimated Net Profit', `Rs. ${data.metrics.estimatedProfit.toLocaleString('en-IN')}`, 'Gross sales minus wholesale COGS'],
    ];

    autoTable(doc, {
      startY: currentY,
      head: [['AUDIT KPI METRIC', 'TOTAL VALUE', 'OPERATIONAL BREAKDOWN']],
      body: metricsGrid,
      theme: 'grid',
      headStyles: { fillColor: primaryColor, textColor: 255, fontSize: 8.5, fontStyle: 'bold' },
      bodyStyles: { fontSize: 8, textColor: 30 },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        0: { fontStyle: 'bold', cellWidth: 55 },
        1: { fontStyle: 'bold', textColor: [234, 88, 12], cellWidth: 45 },
        2: { textColor: [100, 116, 139] },
      },
      margin: { left: margin, right: margin },
    });

    currentY = (doc as any).lastAutoTable.finalY + 10;

    // Monthly Performance Breakdown Table
    if (data.monthlyBreakdown && data.monthlyBreakdown.length > 0) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(...darkHeader);
      doc.text('12-Month Sequential Performance Register', margin, currentY);

      currentY += 4;

      const monthlyRows = data.monthlyBreakdown.map((m) => [
        m.month,
        `Rs. ${m.sales.toLocaleString('en-IN')}`,
        `Rs. ${m.cash.toLocaleString('en-IN')}`,
        `Rs. ${m.udhaar.toLocaleString('en-IN')}`,
        `Rs. ${m.profit.toLocaleString('en-IN')}`,
      ]);

      autoTable(doc, {
        startY: currentY,
        head: [['MONTH', 'GROSS SALES', 'CASH REVENUE', 'CREDIT EXTENDED', 'EST. NET PROFIT']],
        body: monthlyRows,
        theme: 'striped',
        headStyles: { fillColor: darkHeader, textColor: 255, fontSize: 8 },
        bodyStyles: { fontSize: 7.5, textColor: 40 },
        margin: { left: margin, right: margin },
      });

      currentY = (doc as any).lastAutoTable.finalY + 10;
    }

    drawFooter(doc, 1);

    // ==========================================
    // PAGE 2: AGING SCHEDULE & TOP CUSTOMER DUES
    // ==========================================
    doc.addPage();
    drawHeader(doc, 'ACCOUNTS RECEIVABLE & DEBTOR AGING');

    currentY = 32;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...darkHeader);
    doc.text('Customer Udhaar Ledger & Overdue Aging Analysis', margin, currentY);

    currentY += 6;

    const debtorRows = data.topDebtors.map((d, index) => [
      index + 1,
      d.name,
      d.phone || 'N/A',
      `Rs. ${d.amount.toLocaleString('en-IN')}`,
      `${d.daysOverdue} Days`,
      d.status,
    ]);

    autoTable(doc, {
      startY: currentY,
      head: [['#', 'CUSTOMER NAME', 'MOBILE NUMBER', 'OUTSTANDING', 'AGE', 'RECOVERY STATUS']],
      body: debtorRows.length > 0 ? debtorRows : [['-', 'No outstanding debtors', '-', 'Rs. 0', '0 Days', 'Clean']],
      theme: 'grid',
      headStyles: { fillColor: [194, 65, 12], textColor: 255, fontSize: 8 },
      bodyStyles: { fontSize: 7.5 },
      columnStyles: {
        3: { fontStyle: 'bold', textColor: [225, 29, 72] }, // Red for pending dues
      },
      margin: { left: margin, right: margin },
    });

    currentY = (doc as any).lastAutoTable.finalY + 12;

    // Inventory Valuation Register
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...darkHeader);
    doc.text('Category-Wise Inventory & Asset Valuation', margin, currentY);

    currentY += 4;

    const inventoryRows = data.inventorySummary.map((inv) => [
      inv.category,
      `${inv.itemCount} SKUs`,
      `Rs. ${inv.costValue.toLocaleString('en-IN')}`,
      `Rs. ${inv.retailValue.toLocaleString('en-IN')}`,
      `Rs. ${(inv.retailValue - inv.costValue).toLocaleString('en-IN')}`,
    ]);

    autoTable(doc, {
      startY: currentY,
      head: [['STOCK CATEGORY', 'COUNT', 'WHOLESALE COST', 'RETAIL VALUATION', 'UNREALIZED MARGIN']],
      body: inventoryRows.length > 0 ? inventoryRows : [['Staples & Kirana', '0 SKUs', 'Rs. 0', 'Rs. 0', 'Rs. 0']],
      theme: 'striped',
      headStyles: { fillColor: [51, 65, 85], textColor: 255, fontSize: 8 },
      bodyStyles: { fontSize: 7.5 },
      margin: { left: margin, right: margin },
    });

    currentY = (doc as any).lastAutoTable.finalY + 14;

    // Dual Sign-off & Verification Section
    if (currentY > pageHeight - 50) {
      doc.addPage();
      drawHeader(doc, 'STATUTORY VERIFICATION & SIGN-OFF');
      currentY = 35;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...darkHeader);
    doc.text('PROPRIETOR DECLARATION & AUDIT VERIFICATION', margin, currentY);

    currentY += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...textGray);
    doc.text(
      'I hereby declare that this audit report represents a complete and accurate ledger of sales, receipts, inventory, and pending credit balances maintained offline under the Apna Khata accounting system.',
      margin,
      currentY,
      { maxWidth: pageWidth - margin * 2 }
    );

    currentY += 16;

    // Draw Signature Box
    doc.setDrawColor(203, 213, 225);
    doc.line(margin, currentY + 14, margin + 55, currentY + 14);
    doc.line(pageWidth - margin - 55, currentY + 14, pageWidth - margin, currentY + 14);

    doc.setFontSize(8);
    doc.setTextColor(30);
    doc.text('Proprietor / Store Manager Signature', margin, currentY + 18);
    doc.text('Chartered Accountant / Tax Auditor', pageWidth - margin - 55, currentY + 18);

    // If active digital signature exists, render it
    if (data.signatureImage) {
      try {
        const format = data.signatureImage.includes('image/jpeg') || data.signatureImage.includes('image/jpg') ? 'JPEG' : 'PNG';
        doc.addImage(data.signatureImage, format, margin + 5, currentY - 8, 35, 18);
      } catch (e) {
        try {
          doc.addImage(data.signatureImage, 'JPEG', margin + 5, currentY - 8, 35, 18);
        } catch (e2) {
          console.warn('Could not render signature in PDF:', e, e2);
        }
      }
    }

    drawFooter(doc, doc.getNumberOfPages());

    // Resolve Dynamic Page Count
    if (typeof (doc as any).putTotalPages === 'function') {
      (doc as any).putTotalPages(totalPagesExp);
    }

    // Save and Trigger Native Download
    const fileName = `${data.storeName.replace(/\s+/g, '_')}_${data.reportType}_Audit_${data.financialYear.replace(/\s+/g, '_')}.pdf`;
    if (Capacitor.isNativePlatform()) {
      try {
        await ExportService.exportFile({
          filename: fileName,
          mimeType: 'application/pdf',
          data: doc.output('datauristring'),
          isBase64: true,
          title: fileName,
        });
      } catch (err) {
        console.warn('Native export failed, falling back to doc.save:', err);
        doc.save(fileName);
      }
    } else {
      doc.save(fileName);
    }
  }
}
