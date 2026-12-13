import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import {
  Customer,
  CustomerWithBalance,
  Transaction,
  BusinessProfile,
  ComprehensiveAuditReportData,
  Product,
  Supplier,
  SupplierTransaction,
  SupplierWithBalance,
  InvoiceTemplateId,
} from '../types';
import { FileNameFormatter } from './csvExport';
import { ExportService } from './exportService';
import { toPaise, fromPaise, addPaise, subtractPaise } from '../utils/currencyMath';

const MAX_PDF_ROWS = 5000;

// Safe currency formatter: replaces Unicode Rupee ('₹') with universal 'Rs. ' to prevent font glyph breakage across standard PDF viewers
export function formatSafeCurrency(amount: number, symbol: string = 'Rs. '): string {
  const cleanSymbol = symbol.includes('₹') ? 'Rs. ' : symbol.endsWith(' ') ? symbol : `${symbol} `;
  const formattedNumber = Math.abs(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${cleanSymbol}${formattedNumber}`;
}

const DEVANAGARI_VOWELS: Record<string, string> = {
  अ: 'a', आ: 'aa', इ: 'i', ई: 'ee', उ: 'u', ऊ: 'oo', ऋ: 'ri',
  ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au', ऍ: 'e', ऑ: 'o',
};

const DEVANAGARI_CONSONANTS: Record<string, string> = {
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'ng',
  च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'ny',
  ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n',
  त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n',
  प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm',
  य: 'y', र: 'r', ल: 'l', व: 'v', श: 'sh',
  ष: 'sh', स: 's', ह: 'h',
  क़: 'q', ख़: 'kh', ग़: 'gh', ज़: 'z', ड़: 'd', ढ़: 'dh', फ़: 'f', य़: 'y',
  ळ: 'l',
};

const DEVANAGARI_MATRAS: Record<string, string> = {
  'ा': 'a', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo',
  'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au',
  'ॅ': 'e', 'ॉ': 'o',
};

const DEVANAGARI_DIGITS: Record<string, string> = {
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
  '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
};

/**
 * Transliterates Devanagari (Hindi) script into readable Latin characters so
 * shop, customer, and supplier names remain legible in jsPDF Helvetica output.
 */
export function transliterateDevanagari(text: string): string {
  if (!/[\u0900-\u097F]/.test(text)) return text;

  const words = text.split(/(\s+)/);
  return words
    .map(segment => {
      if (!/[\u0900-\u097F]/.test(segment)) return segment;
      let out = '';
      const chars = Array.from(segment);
      let hadDevanagari = false;

      for (let i = 0; i < chars.length; i++) {
        const ch = chars[i];
        if (DEVANAGARI_DIGITS[ch] !== undefined) {
          out += DEVANAGARI_DIGITS[ch];
        } else if (DEVANAGARI_VOWELS[ch] !== undefined) {
          out += DEVANAGARI_VOWELS[ch];
          hadDevanagari = true;
        } else if (DEVANAGARI_CONSONANTS[ch] !== undefined) {
          hadDevanagari = true;
          out += DEVANAGARI_CONSONANTS[ch];
          const next = chars[i + 1];
          if (next === '्') {
            i++;
          } else if (next && DEVANAGARI_MATRAS[next] !== undefined) {
            out += DEVANAGARI_MATRAS[next];
            i++;
          } else {
            const isWordEnd =
              i === chars.length - 1 ||
              !/[\u0900-\u097F]/.test(chars[i + 1]);
            if (!isWordEnd || out.length <= 2) {
              out += 'a';
            }
          }
        } else if (ch === 'ं' || ch === 'ँ') {
          out += 'n';
        } else if (ch === 'ः') {
          out += 'h';
        } else if (ch === '।') {
          out += '.';
        } else if (ch === '़') {
          // Ignore standalone nukta
        } else {
          out += ch;
        }
      }

      if (hadDevanagari && out.length > 0) {
        return out.charAt(0).toUpperCase() + out.slice(1);
      }
      return out;
    })
    .join('');
}

/**
 * Transliterates Devanagari text, then strips emoji glyphs, unprintable Unicode,
 * and controls that cause jsPDF Helvetica to throw or render square blocks.
 * Retains ASCII 0x20-0x7E and Rupee symbol.
 */
export function sanitizePdfString(input?: string | null, fallback: string = '-'): string {
  if (!input) return fallback;
  const transliterated = transliterateDevanagari(input);
  const cleaned = transliterated.replace(/[^\x20-\x7E\u20B9]/g, '').trim();
  return cleaned || fallback;
}

export function hasBankDetails(profile: BusinessProfile): boolean {
  return Boolean(
    profile.bankAccountHolderName?.trim() ||
    profile.bankName?.trim() ||
    profile.bankAccountNumber?.trim() ||
    profile.bankIfscCode?.trim()
  );
}

export function formatBankDetailsForWhatsApp(profile: BusinessProfile): string {
  if (!hasBankDetails(profile)) return '';
  const lines: string[] = ['*Bank Transfer Details:*'];
  if (profile.bankAccountHolderName?.trim()) lines.push(`• A/c Holder: ${profile.bankAccountHolderName.trim()}`);
  if (profile.bankName?.trim()) lines.push(`• Bank: ${profile.bankName.trim()}`);
  if (profile.bankAccountNumber?.trim()) lines.push(`• A/c No: ${profile.bankAccountNumber.trim()}`);
  if (profile.bankIfscCode?.trim()) lines.push(`• IFSC: ${profile.bankIfscCode.trim().toUpperCase()}`);
  return lines.join('\n');
}

function getShopName(profile: BusinessProfile): string {
  return sanitizePdfString(profile.businessName, 'MY STORE');
}

function getImageFormat(dataUrl: string): 'PNG' | 'JPEG' {
  if (dataUrl.includes('image/jpeg') || dataUrl.includes('image/jpg')) return 'JPEG';
  return 'PNG';
}

function addWhiteLabelFooter(doc: jsPDF, profile: BusinessProfile, label?: string): void {
  const totalPages = doc.getNumberOfPages();
  const shopName = getShopName(profile);
  const footerNote = sanitizePdfString(profile.billFooterNote, 'Thank you for your business!');
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(14, 282, 196, 282);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(`"${footerNote}"`, 14, 287, { maxWidth: 115 });
    doc.setFont('helvetica', 'normal');
    doc.text(
      `${shopName}${label ? ` • ${label}` : ''} | Page ${p} of ${totalPages}`,
      196,
      287,
      { align: 'right' }
    );
  }
}

function drawBankDetailsBox(
  doc: jsPDF,
  profile: BusinessProfile,
  x: number,
  y: number,
  width: number = 90,
  accentColor: [number, number, number] = [11, 79, 159],
  fillBg: [number, number, number] = [248, 250, 252]
): void {
  if (!hasBankDetails(profile)) return;
  doc.setFillColor(...fillBg);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(x, y, width, 34, 2.5, 2.5, 'FD');

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...accentColor);
  doc.text('BANK PAYMENT DETAILS', x + 4, y + 6.5);

  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(51, 65, 85);

  let rowY = y + 12.5;
  if (profile.bankAccountHolderName?.trim()) {
    doc.text(`Account Name: ${sanitizePdfString(profile.bankAccountHolderName, '-')}`, x + 4, rowY, { maxWidth: width - 8 });
    rowY += 5;
  }
  if (profile.bankName?.trim()) {
    doc.text(`Bank: ${sanitizePdfString(profile.bankName, '-')}`, x + 4, rowY, { maxWidth: width - 8 });
    rowY += 5;
  }
  if (profile.bankAccountNumber?.trim()) {
    doc.setFont('helvetica', 'bold');
    doc.text(`Account No.: ${sanitizePdfString(profile.bankAccountNumber, '-')}`, x + 4, rowY, { maxWidth: width - 8 });
    doc.setFont('helvetica', 'normal');
    rowY += 5;
  }
  if (profile.bankIfscCode?.trim()) {
    doc.text(`IFSC Code: ${sanitizePdfString(profile.bankIfscCode.toUpperCase(), '-')}`, x + 4, rowY, { maxWidth: width - 8 });
  }
}

async function resolveQrDataUrl(profile: BusinessProfile, amount: number): Promise<{ qrDataUrl: string; isCustom: boolean } | null> {
  const isQrEnabled = profile.isUpiQrEnabled !== false;
  if (!isQrEnabled) return null;
  const isCustom = (profile.upiQrMode === 'CUSTOM' || (profile as any).qrMode === 'custom') && Boolean(profile.customQrImageDataUrl);
  if (isCustom && profile.customQrImageDataUrl) {
    return { qrDataUrl: profile.customQrImageDataUrl, isCustom: true };
  }
  if (profile.upiId) {
    const upiUri = generateUpiUri(profile.upiId, profile.businessName || 'Store', amount > 0 ? amount : undefined);
    const qrDataUrl = await generateQrCodeDataUrl(upiUri);
    if (qrDataUrl) return { qrDataUrl, isCustom: false };
  }
  return null;
}

// Generate dynamic UPI payment URI
export function generateUpiUri(
  upiId: string,
  businessName: string,
  amount?: number,
  currency: string = 'INR'
): string {
  const cleanId = upiId.trim();
  const cleanName = encodeURIComponent((businessName || 'Store').trim());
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
    return 'TAX INVOICE';
  }
  if (registrationType === 'COMPOSITION') {
    return 'BILL OF SUPPLY';
  }
  return 'INVOICE';
}

interface TemplateThemeSpec {
  id: InvoiceTemplateId;
  primary: [number, number, number];
  secondary: [number, number, number];
  softTint: [number, number, number];
  tableTheme: 'striped' | 'grid' | 'plain';
}

const TEMPLATE_SPECS: Record<InvoiceTemplateId, TemplateThemeSpec> = {
  EXECUTIVE_NAVY: {
    id: 'EXECUTIVE_NAVY',
    primary: [11, 79, 159],     // #0B4F9F
    secondary: [232, 226, 217], // #E8E2D9 Warm Sand
    softTint: [248, 250, 252],
    tableTheme: 'plain',
  },
  CLASSIC_GRID: {
    id: 'CLASSIC_GRID',
    primary: [15, 23, 42],      // #0F172A Monochrome Black
    secondary: [241, 245, 249],
    softTint: [248, 250, 252],
    tableTheme: 'grid',
  },
  TEAL_CORPORATE: {
    id: 'TEAL_CORPORATE',
    primary: [26, 155, 168],    // #1A9BA8 Teal
    secondary: [239, 248, 249],
    softTint: [239, 248, 249],
    tableTheme: 'grid',
  },
  MINIMAL_STUDIO: {
    id: 'MINIMAL_STUDIO',
    primary: [15, 23, 42],      // #0F172A Studio Black
    secondary: [243, 244, 246],
    softTint: [243, 244, 246],
    tableTheme: 'plain',
  },
  SAGE_MODERN: {
    id: 'SAGE_MODERN',
    primary: [61, 107, 76],     // #3D6B4C Sage Green
    secondary: [137, 168, 134], // Muted Sage Bar
    softTint: [242, 247, 243],
    tableTheme: 'plain',
  },
};

// 1. A4 Customer Statement & Invoice Generator (5 Selectable Templates + White-Label + AutoTable)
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

  const templateId: InvoiceTemplateId = profile.invoiceTemplate || 'EXECUTIVE_NAVY';
  const spec = TEMPLATE_SPECS[templateId] || TEMPLATE_SPECS.EXECUTIVE_NAVY;
  const currencySymbol = profile.currencySymbol || 'Rs. ';
  const shopName = getShopName(profile);
  const custName = sanitizePdfString(customer.name, 'Customer');
  const custPhone = sanitizePdfString(customer.phone, '-');
  const custAddress = sanitizePdfString(customer.address, '-');
  const shopPhone = sanitizePdfString(profile.phone, '-');
  const shopAddress = sanitizePdfString(profile.address, '-');
  const isSalesInvoice = /^INVOICE|^BILL|^INV-/i.test(dateRangeLabel || '');
  const headerTitle = isSalesInvoice ? getStatutoryDocumentTitle(profile.registrationType) : 'CUSTOMER STATEMENT';
  const voucherNum = `${profile.invoicePrefix || 'INV-2026-'}${String(profile.nextInvoiceSequence || 1).padStart(4, '0')}`;
  const refLabel = isSalesInvoice ? 'Invoice No' : 'Period';
  const refValue = isSalesInvoice ? voucherNum : sanitizePdfString(dateRangeLabel || 'All Time');
  const dateStr = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const savedSignature = typeof window !== 'undefined' ? localStorage.getItem('apna_khata_owner_signature') : null;

  // Sort chronologically & calculate exact integer-paise totals
  const sorted = [...transactions].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  let totalGavePaise = 0;
  let totalGotPaise = 0;
  let runningPaise = 0;
  const allRows: string[][] = sorted.map(t => {
    const amtPaise = t.amountPaise !== undefined ? Math.round(t.amountPaise) : toPaise(t.amount);
    const amt = fromPaise(amtPaise);
    const isVoid = t.status === 'VOIDED' || t.status === 'RETURNED';
    if (!isVoid) {
      if (t.type === 'UDHAAR') {
        totalGavePaise = addPaise(totalGavePaise, amtPaise);
        runningPaise = addPaise(runningPaise, amtPaise);
      } else {
        totalGotPaise = addPaise(totalGotPaise, amtPaise);
        runningPaise = subtractPaise(runningPaise, amtPaise);
      }
    }
    const txDate = new Date(t.date).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const noteText = t.note
      ? t.billNumber
        ? `[#${t.billNumber}] ${t.note}`
        : t.note
      : t.billNumber
      ? `Invoice #${t.billNumber}`
      : t.type === 'UDHAAR'
      ? 'Credit Sale (Udhaar)'
      : 'Payment Received (Jama)';
    return [
      txDate,
      sanitizePdfString(noteText, '-'),
      t.type === 'UDHAAR' ? formatSafeCurrency(amt, currencySymbol) : '-',
      t.type === 'JAMA' ? formatSafeCurrency(amt, currencySymbol) : '-',
      formatSafeCurrency(fromPaise(runningPaise), currencySymbol),
    ];
  });

  const tableRows =
    allRows.length > MAX_PDF_ROWS
      ? [
          [
            '-',
            `Notice: Showing latest ${MAX_PDF_ROWS.toLocaleString('en-IN')} of ${allRows.length.toLocaleString('en-IN')} rows (use Date Filter or CSV for full archive).`,
            '-',
            '-',
            '-',
          ],
          ...allRows.slice(-MAX_PDF_ROWS),
        ]
      : allRows;

  const totalGave = fromPaise(totalGavePaise);
  const totalGot = fromPaise(totalGotPaise);
  const netDue = fromPaise(subtractPaise(totalGavePaise, totalGotPaise));
  const amountStr = formatSafeCurrency(Math.abs(netDue), currencySymbol);

  let startY = 72;

  // --- TEMPLATE-SPECIFIC HEADER & PARTY BLOCKS ---
  if (templateId === 'EXECUTIVE_NAVY') {
    // Bottom-right geometric Navy/Sand/Gold corner accent on page 1
    doc.setFillColor(...spec.secondary);
    doc.triangle(140, 297, 210, 227, 210, 297, 'F');
    doc.setFillColor(...spec.primary);
    doc.triangle(172, 297, 210, 259, 210, 297, 'F');
    doc.setFillColor(245, 158, 11); // Gold accent
    doc.triangle(160, 297, 194, 263, 200, 275, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isSalesInvoice ? 26 : 21);
    doc.setTextColor(30, 41, 59);
    doc.text(headerTitle, 14, 24);

    if (profile.shopLogoDataUrl) {
      try {
        doc.addImage(profile.shopLogoDataUrl, getImageFormat(profile.shopLogoDataUrl), 174, 10, 22, 22);
      } catch {
        // Ignore broken logo image
      }
    }
    doc.setFontSize(13);
    doc.setTextColor(...spec.primary);
    doc.text(shopName.toUpperCase(), profile.shopLogoDataUrl ? 170 : 196, 18, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`Ph: ${shopPhone}${profile.gstin ? ` | GSTIN: ${sanitizePdfString(profile.gstin)}` : ''}`, profile.shopLogoDataUrl ? 170 : 196, 23, { align: 'right' });

    // ISSUED TO (left) + Period / Invoice No & Date (right)
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text('ISSUED TO:', 14, 42);
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(custName, 14, 48);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(`Ph: ${custPhone}`, 14, 53);
    doc.text(custAddress, 14, 58, { maxWidth: 95 });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(51, 65, 85);
    doc.text(`${refLabel}: ${refValue}`, 196, 46, { align: 'right' });
    doc.text(`Date: ${dateStr}`, 196, 52, { align: 'right' });
    startY = 68;
  } else if (templateId === 'CLASSIC_GRID') {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isSalesInvoice ? 26 : 21);
    doc.setTextColor(15, 23, 42);
    doc.text(headerTitle, 14, 24);

    if (profile.shopLogoDataUrl) {
      try {
        doc.addImage(profile.shopLogoDataUrl, getImageFormat(profile.shopLogoDataUrl), 178, 12, 18, 18);
      } catch {}
    } else {
      doc.setDrawColor(15, 23, 42);
      doc.setLineWidth(1.2);
      doc.circle(188, 21, 7, 'S');
      doc.setFontSize(9);
      doc.text(shopName.slice(0, 2).toUpperCase(), 188, 22.5, { align: 'center' });
      doc.setLineWidth(0.2);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(shopName.toUpperCase(), 174, 22, { align: 'right' });

    // Left stacked underlined fields
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    doc.text(`Date:  ${dateStr}`, 14, 38);
    doc.line(14, 40, 88, 40);
    doc.text(`${refLabel}:  ${refValue}`, 14, 47);
    doc.line(14, 49, 88, 49);
    doc.setFont('helvetica', 'bold');
    doc.text(`Bill to:  ${custName}`, 14, 56);
    doc.line(14, 58, 88, 58);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.text(`${custPhone} • ${custAddress}`, 14, 63, { maxWidth: 85 });

    // Right Payment Method summary
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text('Payment Method:', 114, 47);
    doc.setFont('helvetica', 'normal');
    doc.text(`Bank Name: ${sanitizePdfString(profile.bankName, '-')}`, 114, 53);
    doc.text(`Account No: ${sanitizePdfString(profile.bankAccountNumber, '-')}`, 114, 58);
    if (profile.bankIfscCode) {
      doc.text(`IFSC: ${sanitizePdfString(profile.bankIfscCode.toUpperCase())}`, 114, 63);
    } else if (profile.upiId) {
      doc.text(`UPI ID: ${sanitizePdfString(profile.upiId)}`, 114, 63);
    }
    startY = 72;
  } else if (templateId === 'TEAL_CORPORATE') {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(isSalesInvoice ? 28 : 21);
    doc.setTextColor(...spec.primary);
    doc.text(headerTitle, 14, 26);

    // Boxed Date & Period/Invoice No top-right
    doc.setDrawColor(100, 116, 139);
    doc.rect(142, 13, 54, 7.5);
    doc.rect(142, 20.5, 54, 7.5);
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text(`Date: ${dateStr}`, 145, 18);
    doc.text(`${refLabel}: ${refValue}`, 145, 25.5);

    // Two-column soft-teal tinted bars
    doc.setFillColor(...spec.softTint);
    doc.rect(14, 36, 82, 7, 'F');
    doc.rect(114, 36, 82, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text('FROM', 16, 41);
    doc.text('BILL TO', 116, 41);

    doc.setFontSize(8.5);
    doc.text(shopName.toUpperCase(), 16, 48);
    doc.text(custName, 116, 48);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(`${shopPhone}${profile.gstin ? ` | GSTIN: ${sanitizePdfString(profile.gstin)}` : ''}`, 16, 53);
    doc.text(shopAddress, 16, 58, { maxWidth: 80 });
    doc.text(custPhone, 116, 53);
    doc.text(custAddress, 116, 58, { maxWidth: 80 });
    startY = 68;
  } else if (templateId === 'MINIMAL_STUDIO') {
    if (profile.shopLogoDataUrl) {
      try {
        doc.addImage(profile.shopLogoDataUrl, getImageFormat(profile.shopLogoDataUrl), 14, 12, 16, 16);
      } catch {}
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42);
    doc.text(shopName.toUpperCase(), profile.shopLogoDataUrl ? 34 : 14, 20);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(shopAddress, profile.shopLogoDataUrl ? 34 : 14, 25, { maxWidth: 95 });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isSalesInvoice ? 26 : 19);
    doc.setTextColor(15, 23, 42);
    doc.text(headerTitle, 196, 22, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(`${refLabel} :  ${refValue}`, 196, 29, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('INVOICE TO', 14, 42);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(`Name     :  ${custName}`, 14, 48);
    doc.text(`Address  :  ${custAddress}`, 14, 53, { maxWidth: 110 });
    doc.text(`Contact  :  ${custPhone}`, 14, 58);

    doc.text(`Date Issued :  ${dateStr}`, 196, 58, { align: 'right' });
    startY = 66;
  } else {
    // SAGE_MODERN — top decorative arcs shifted up by 10mm (-6) so they stay cleanly in the top margin
    doc.setDrawColor(...spec.secondary);
    doc.setLineWidth(0.5);
    doc.circle(16, -6, 24, 'S');
    doc.circle(196, -6, 22, 'S');
    doc.setLineWidth(0.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isSalesInvoice ? 26 : 21);
    doc.setTextColor(...spec.primary);
    doc.text(headerTitle, 14, 25);

    if (profile.shopLogoDataUrl) {
      try {
        doc.addImage(profile.shopLogoDataUrl, getImageFormat(profile.shopLogoDataUrl), 178, 10, 18, 18);
      } catch {}
    }
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(shopName, profile.shopLogoDataUrl ? 174 : 196, 24, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    doc.text(`Customer    :  ${custName}`, 14, 38);
    doc.text(`Address     :  ${custAddress}`, 14, 43.5, { maxWidth: 100 });
    doc.text(`Telephone   :  ${custPhone}`, 14, 49);

    doc.text(`${refLabel}   :  ${refValue}`, 142, 43.5);
    doc.text(`Account   :  ${sanitizePdfString(profile.bankAccountNumber, shopPhone)}`, 142, 49);
    doc.text(`Date      :  ${dateStr}`, 142, 54.5);
    startY = 64;
  }

  // --- AUTO-TABLE LEDGER / ITEM BREAKDOWN (showHead: 'everyPage') ---
  const headStyles: any =
    templateId === 'EXECUTIVE_NAVY'
      ? { fillColor: spec.primary, textColor: [255, 255, 255], fontStyle: 'bold' }
      : templateId === 'CLASSIC_GRID'
      ? { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', lineColor: [15, 23, 42], lineWidth: 0.25 }
      : templateId === 'TEAL_CORPORATE'
      ? { fillColor: spec.softTint, textColor: [15, 23, 42], fontStyle: 'bold', lineColor: [51, 65, 85], lineWidth: 0.25 }
      : templateId === 'MINIMAL_STUDIO'
      ? { fillColor: [243, 244, 246], textColor: [15, 23, 42], fontStyle: 'bold' }
      : { fillColor: [255, 255, 255], textColor: [15, 23, 42], fontStyle: 'bold', lineColor: spec.primary, lineWidth: { bottom: 0.4, top: 0.4 } };

  autoTable(doc, {
    startY,
    margin: { left: 14, right: 14, bottom: 24 },
    showHead: 'everyPage',
    theme: spec.tableTheme,
    head: [['DATE', 'PARTICULARS / DESCRIPTION', 'YOU GAVE (+)', 'YOU GOT (-)', 'BALANCE']],
    body:
      tableRows.length > 0
        ? tableRows
        : [['-', 'No ledger transaction records found for this customer.', '-', '-', formatSafeCurrency(0, currencySymbol)]],
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: 3,
      textColor: [30, 41, 59],
    },
    headStyles,
    columnStyles: {
      0: { cellWidth: 26 },
      1: { cellWidth: 74 },
      2: { halign: 'right', cellWidth: 28, textColor: [185, 28, 28] },
      3: { halign: 'right', cellWidth: 27, textColor: [21, 128, 61] },
      4: { halign: 'right', cellWidth: 27, fontStyle: 'bold' },
    },
  });

  let y = ((doc as any).lastAutoTable?.finalY || startY + 20) + 6;
  if (y > 215) {
    doc.addPage();
    y = 20;
  }

  // --- SUMMARY HIGHLIGHT BAR ---
  if (templateId === 'EXECUTIVE_NAVY') {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text('Total Gave (Udhaar):', 130, y);
    doc.text(formatSafeCurrency(totalGave, currencySymbol), 192, y, { align: 'right' });
    y += 5;
    doc.text('Total Got (Jama):', 130, y);
    doc.text(formatSafeCurrency(totalGot, currencySymbol), 192, y, { align: 'right' });
    y += 5;

    doc.setFillColor(...spec.secondary);
    doc.rect(14, y, 182, 10, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text('NET SUMMARY', 18, y + 6.5);
    doc.text(netDue > 0 ? 'NET DUE' : netDue < 0 ? 'ADVANCE' : 'SETTLED', 155, y + 6.5, { align: 'right' });
    doc.text(amountStr, 192, y + 6.5, { align: 'right' });
    y += 16;
  } else if (templateId === 'SAGE_MODERN') {
    doc.setFillColor(...spec.secondary);
    doc.rect(14, y, 182, 10, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(255, 255, 255);
    doc.text(netDue > 0 ? 'Total payable balance' : 'Settled / Advance balance', 18, y + 6.5);
    doc.text(amountStr, 192, y + 6.5, { align: 'right' });
    y += 16;
  } else if (templateId === 'MINIMAL_STUDIO') {
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.9);
    doc.line(14, y, 196, y);
    doc.setLineWidth(0.2);
    y += 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text('TOTAL GAVE', 132, y);
    doc.text(formatSafeCurrency(totalGave, currencySymbol), 192, y, { align: 'right' });
    y += 5;
    doc.text('TOTAL GOT', 132, y);
    doc.text(formatSafeCurrency(totalGot, currencySymbol), 192, y, { align: 'right' });
    y += 4;
    doc.setFillColor(243, 244, 246);
    doc.rect(126, y, 70, 9, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(netDue > 0 ? 'NET DUE' : 'BALANCE', 132, y + 6);
    doc.text(amountStr, 192, y + 6, { align: 'right' });
    y += 15;
  } else {
    // CLASSIC_GRID & TEAL_CORPORATE
    doc.setFillColor(...spec.softTint);
    doc.setDrawColor(...spec.primary);
    doc.rect(116, y, 80, 11, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(netDue > 0 ? 'Total Due:' : 'Balance:', 120, y + 7);
    doc.text(amountStr, 192, y + 7, { align: 'right' });
    y += 17;
  }

  // --- PAYMENT INSTRUCTIONS (BANK DETAILS) + QR CODE + SIGNATURE ---
  if (y > 235) {
    doc.addPage();
    y = 20;
  }

  const qrResult = await resolveQrDataUrl(profile, netDue);
  const showBank = hasBankDetails(profile);

  if (showBank) {
    drawBankDetailsBox(doc, profile, 14, y, 88, spec.primary, spec.softTint);
  }

  // Bottom-center-right: 24mm x 24mm UPI QR Code + caption
  if (qrResult) {
    try {
      const qrX = showBank ? 110 : 14;
      doc.addImage(qrResult.qrDataUrl, getImageFormat(qrResult.qrDataUrl), qrX + 4, y, 24, 24);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(15, 23, 42);
      doc.text('Scan to Pay via UPI', qrX + 16, y + 28, { align: 'center' });
      if (profile.upiId) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.5);
        doc.setTextColor(100, 116, 139);
        doc.text(sanitizePdfString(profile.upiId), qrX + 16, y + 32, { align: 'center', maxWidth: 34 });
      }
    } catch {}
  }

  // Bottom-right: Authorized Signatory block
  if (savedSignature) {
    try {
      doc.addImage(savedSignature, getImageFormat(savedSignature), 156, y + 1, 34, 15);
    } catch {}
  }
  doc.setDrawColor(100, 116, 139);
  doc.line(150, y + 21, 196, y + 21);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text('Authorized Signatory', 173, y + 26, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text(sanitizePdfString(profile.ownerName, shopName), 173, y + 30.5, { align: 'center' });

  addWhiteLabelFooter(doc, profile, dateRangeLabel || 'Account Statement');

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

// 2. Clean 80mm Thermal Receipt Generator (100% White-Label Shopkeeper Branding)
export async function generateThermalReceiptPdf(
  customer: Customer,
  transactions: Transaction[],
  profile: BusinessProfile,
  returnBlob: boolean = false
): Promise<string | void> {
  const height = Math.max(170, 115 + transactions.length * 10);
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [80, height],
  });

  const currencySymbol = profile.currencySymbol || 'Rs. ';
  let y = 8;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(getShopName(profile).toUpperCase(), 40, y, { align: 'center' });
  y += 5;

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(sanitizePdfString(profile.address, '-'), 40, y, { align: 'center', maxWidth: 70 });
  y += 4;
  doc.text(`Phone: ${sanitizePdfString(profile.phone, '-')}${profile.gstin ? ` | GST: ${sanitizePdfString(profile.gstin)}` : ''}`, 40, y, { align: 'center' });
  y += 4.5;

  doc.setDrawColor(203, 213, 225);
  doc.setLineDashPattern([1.5, 1.5], 0);
  doc.line(4, y, 76, y);
  doc.setLineDashPattern([], 0);
  y += 4.5;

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
    `Date: ${new Date().toLocaleDateString('en-IN')} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
    4,
    y
  );
  y += 4.5;

  doc.setDrawColor(203, 213, 225);
  doc.setLineDashPattern([1.5, 1.5], 0);
  doc.line(4, y, 76, y);
  doc.setLineDashPattern([], 0);
  y += 4.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(51, 65, 85);
  doc.text('DATE', 4, y);
  doc.text('PARTICULARS', 20, y);
  doc.text('AMT', 76, y, { align: 'right' });
  y += 2;
  doc.line(4, y, 76, y);
  y += 4;

  let totalGavePaise = 0;
  let totalGotPaise = 0;
  const recentTxs = [...transactions]
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    .slice(-15);

  recentTxs.forEach(t => {
    if (t.status === 'VOIDED' || t.status === 'RETURNED') return;
    const amtPaise = t.amountPaise !== undefined ? Math.round(t.amountPaise) : toPaise(t.amount);
    const amt = fromPaise(amtPaise);
    if (t.type === 'UDHAAR') totalGavePaise = addPaise(totalGavePaise, amtPaise);
    else totalGotPaise = addPaise(totalGotPaise, amtPaise);

    const d = new Date(t.date);
    const dStr = `${String(d.getDate()).padStart(2, '0')} ${d.toLocaleString('en-US', { month: 'short' })}`;
    const note = sanitizePdfString(t.note || (t.type === 'UDHAAR' ? 'Credit' : 'Paid'), '-');
    const shortNote = note.length > 18 ? note.slice(0, 16) + '..' : note;
    const amtStr = `${t.type === 'UDHAAR' ? '+' : '-'}${formatSafeCurrency(amt, currencySymbol)}`;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(71, 85, 105);
    doc.text(dStr, 4, y);
    doc.setTextColor(15, 23, 42);
    doc.text(shortNote, 20, y);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(t.type === 'UDHAAR' ? 185 : 21, t.type === 'UDHAAR' ? 28 : 128, t.type === 'UDHAAR' ? 28 : 61);
    doc.text(amtStr, 76, y, { align: 'right' });
    y += 4.5;
  });

  const netDue = fromPaise(subtractPaise(totalGavePaise, totalGotPaise));

  y += 1;
  doc.setDrawColor(203, 213, 225);
  doc.setLineDashPattern([1.5, 1.5], 0);
  doc.line(4, y, 76, y);
  doc.setLineDashPattern([], 0);
  y += 5;

  doc.setFillColor(netDue > 0 ? 254 : 240, netDue > 0 ? 242 : 253, netDue > 0 ? 242 : 244);
  doc.setDrawColor(netDue > 0 ? 252 : 187, netDue > 0 ? 165 : 247, netDue > 0 ? 165 : 208);
  doc.roundedRect(4, y, 72, 11, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(netDue > 0 ? 185 : 21, netDue > 0 ? 28 : 128, netDue > 0 ? 28 : 61);
  doc.text(netDue > 0 ? 'NET DUE AMOUNT:' : 'BALANCE ADVANCE:', 7, y + 7);
  doc.setFontSize(9.5);
  doc.text(formatSafeCurrency(netDue, currencySymbol), 73, y + 7, { align: 'right' });
  y += 15;

  const qrResult = await resolveQrDataUrl(profile, netDue);
  if (qrResult) {
    try {
      doc.addImage(qrResult.qrDataUrl, getImageFormat(qrResult.qrDataUrl), 26, y, 28, 28);
      y += 31;
      doc.setFontSize(7.5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(qrResult.isCustom ? 'Scan & Pay via UPI' : `UPI: ${sanitizePdfString(profile.upiId)}`, 40, y, { align: 'center' });
      y += 4.5;
    } catch {}
  }

  if (hasBankDetails(profile)) {
    doc.setFontSize(6.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text('BANK TRANSFER DETAILS', 40, y, { align: 'center' });
    y += 3.2;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    if (profile.bankAccountHolderName?.trim()) {
      doc.text(`A/c: ${sanitizePdfString(profile.bankAccountHolderName, '-')}`, 40, y, { align: 'center', maxWidth: 70 });
      y += 3;
    }
    if (profile.bankName?.trim() || profile.bankAccountNumber?.trim()) {
      const bankLine = [
        profile.bankName?.trim() ? sanitizePdfString(profile.bankName) : '',
        profile.bankAccountNumber?.trim() ? `No: ${sanitizePdfString(profile.bankAccountNumber)}` : '',
      ].filter(Boolean).join(' | ');
      doc.text(bankLine, 40, y, { align: 'center', maxWidth: 70 });
      y += 3;
    }
    if (profile.bankIfscCode?.trim()) {
      doc.text(`IFSC: ${sanitizePdfString(profile.bankIfscCode.toUpperCase())}`, 40, y, { align: 'center' });
      y += 3.5;
    }
  }

  doc.setFontSize(7);
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(100, 116, 139);
  doc.text(`"${sanitizePdfString(profile.billFooterNote, 'Thank you for your visit!')}"`, 40, y, { align: 'center' });
  y += 3.5;
  doc.setFontSize(6);
  doc.setFont('helvetica', 'normal');
  doc.text(`Issued by ${getShopName(profile)}`, 40, y, { align: 'center' });

  if (returnBlob) {
    return doc.output('bloburl').toString();
  }

  const cleanName = FileNameFormatter.sanitize(customer.name);
  const filename = `Statements/Thermal_Receipt_${cleanName}.pdf`;
  await ExportService.exportFile({
    filename,
    mimeType: 'application/pdf',
    data: doc.output('datauristring'),
    isBase64: true,
    title: `Thermal Receipt ${cleanName}`,
  });
}

// 3. Report Design 1: Daily Cash / Galla & Expense Tracker PDF (80mm + A4 White-Label)
export async function generateDailyGallaReportPdf(
  entries: Array<{
    category: string;
    openingOrPlanned: number;
    cashIn: number;
    cashOut: number;
    notes: string;
  }>,
  dateRangeLabel: string,
  profile: BusinessProfile
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const currencySymbol = profile.currencySymbol || 'Rs. ';
  const shopName = getShopName(profile);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(15, 23, 42);
  doc.text(shopName.toUpperCase(), 14, 18);

  doc.setFontSize(11);
  doc.setTextColor(234, 88, 12);
  doc.text('DAILY GALLA & CASH FLOW REPORT', 14, 25);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Period: ${sanitizePdfString(dateRangeLabel)}`, 196, 25, { align: 'right' });

  const totalCashIn = entries.reduce((s, e) => s + (Number(e.cashIn) || 0), 0);
  const totalCashOut = entries.reduce((s, e) => s + (Number(e.cashOut) || 0), 0);
  const netGalla = totalCashIn - totalCashOut;

  autoTable(doc, {
    startY: 32,
    margin: { left: 14, right: 14, bottom: 24 },
    showHead: 'everyPage',
    theme: 'grid',
    head: [['CATEGORY / PARTICULARS', 'OPENING / PLANNED', 'CASH IN / ACTUAL', 'CASH OUT / DIFF', 'NOTES / MODE']],
    body: entries.map(e => [
      sanitizePdfString(e.category, '-'),
      formatSafeCurrency(e.openingOrPlanned, currencySymbol),
      formatSafeCurrency(e.cashIn, currencySymbol),
      formatSafeCurrency(e.cashOut, currencySymbol),
      sanitizePdfString(e.notes, '-'),
    ]),
    styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 3 },
    headStyles: { fillColor: [254, 226, 226], textColor: [15, 23, 42], fontStyle: 'bold' },
    bodyStyles: { fillColor: [254, 249, 195] },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right', textColor: [21, 128, 61] },
      3: { halign: 'right', textColor: [185, 28, 28] },
    },
  });

  const y = ((doc as any).lastAutoTable?.finalY || 120) + 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(`Total Cash In: ${formatSafeCurrency(totalCashIn, currencySymbol)}`, 14, y);
  doc.text(`Total Cash Out: ${formatSafeCurrency(totalCashOut, currencySymbol)}`, 14, y + 6);
  doc.setTextColor(234, 88, 12);
  doc.text(`Net Galla Balance: ${formatSafeCurrency(netGalla, currencySymbol)}`, 14, y + 12);

  addWhiteLabelFooter(doc, profile, 'Daily Galla Report');
  const filename = `${FileNameFormatter.sanitize(shopName)}_Daily_Galla_${new Date().toISOString().slice(0, 10)}.pdf`;
  await ExportService.exportFile({
    filename,
    mimeType: 'application/pdf',
    data: doc.output('datauristring'),
    isBase64: true,
    title: filename,
  });
}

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

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(getShopName(profile).toUpperCase(), 40, y, { align: 'center' });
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

  doc.setDrawColor(203, 213, 225);
  doc.setLineDashPattern([1.5, 1.5], 0);
  doc.line(6, y, 74, y);
  doc.setLineDashPattern([], 0);
  y += 6;

  const drawRow = (label: string, value: string, isBold = false, textColor: [number, number, number] = [15, 23, 42]) => {
    doc.setFont('helvetica', isBold ? 'bold' : 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(label, 7, y);
    doc.setTextColor(...textColor);
    doc.text(value, 73, y, { align: 'right' });
    y += 5.5;
  };

  drawRow('Opening Balance:', formatSafeCurrency(summary.openingBalance, currencySymbol));
  drawRow('Cash Received (+):', formatSafeCurrency(summary.totalCashReceived, currencySymbol), true, [22, 163, 74]);
  drawRow('Credit Given (-):', formatSafeCurrency(summary.totalCreditGiven, currencySymbol), true, [220, 38, 38]);
  drawRow('Transactions Count:', `${summary.transactionsCount} Entries`);

  y += 2;
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(6, y, 68, 14, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text('CLOSING BALANCE:', 10, y + 9);
  doc.setFontSize(10.5);
  doc.text(formatSafeCurrency(summary.netClosingBalance, currencySymbol), 70, y + 9, { align: 'right' });
  y += 20;

  const savedSignature = typeof window !== 'undefined' ? localStorage.getItem('apna_khata_owner_signature') : null;
  if (savedSignature) {
    try {
      doc.addImage(savedSignature, getImageFormat(savedSignature), 44, y, 30, 12);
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
  doc.text(sanitizePdfString(profile.ownerName, 'Store Manager'), 74, y, { align: 'right' });
  y += 7;

  doc.setDrawColor(226, 232, 240);
  doc.setLineDashPattern([1.5, 1.5], 0);
  doc.line(6, y, 74, y);
  doc.setLineDashPattern([], 0);
  y += 5;

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7);
  doc.setTextColor(148, 163, 184);
  doc.text(`"${sanitizePdfString(profile.billFooterNote, 'Thank you for your visit!')}"`, 40, y, { align: 'center' });

  const filename = `${FileNameFormatter.sanitize(getShopName(profile))}_Daily_Closing_${new Date().toISOString().slice(0, 10)}.pdf`;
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
        body { margin: 0; padding: 10px; display: flex; justify-content: center; background-color: #F8FAFC; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
        .slip-container { width: 80mm; max-width: 80mm; background: white; padding: 12px; border: 1px dashed #CBD5E1; box-sizing: border-box; }
        .signature-zone { margin-top: 24px; padding-top: 8px; border-top: 1px dashed #94A3B8; text-align: right; }
      </style>
    </head>
    <body>
      <div class="slip-container">
        <div style="text-align: center; font-weight: 900; font-size: 16px; color: #0F172A; margin-bottom: 2px;">${(storeName || 'STORE').toUpperCase()}</div>
        <div style="text-align: center; font-weight: 700; font-size: 11px; color: #475569; letter-spacing: 0.5px;">DAILY CLOSING SLIP</div>
        <div style="text-align: center; font-size: 10px; color: #64748B; margin-bottom: 12px;">${dateStr}</div>
        <div style="border-top: 1px dashed #CBD5E1; margin-bottom: 10px;"></div>
        <div style="display: flex; justify-content: space-between; font-size: 11px; margin-bottom: 4px; color: #334155;"><span>Opening Bal:</span><span>₹${openingBal.toLocaleString('en-IN')}</span></div>
        <div style="display: flex; justify-content: space-between; font-size: 11px; margin-bottom: 4px; color: #16A34A; font-weight: 700;"><span>Cash In (+):</span><span>+₹${cashIn.toLocaleString('en-IN')}</span></div>
        <div style="display: flex; justify-content: space-between; font-size: 11px; margin-bottom: 6px; color: #DC2626; font-weight: 700;"><span>Credit Out (-):</span><span>-₹${creditOut.toLocaleString('en-IN')}</span></div>
        <div style="border-top: 1px solid #0F172A; padding-top: 6px; margin-top: 6px; display: flex; justify-content: space-between; font-size: 13px; font-weight: 900; color: #0F172A;">
          <span>CLOSING BAL:</span>
          <span>₹${closingBal.toLocaleString('en-IN')}</span>
        </div>
        <div class="signature-zone">
          ${savedSignature ? `<div style="text-align: right; margin-bottom: 4px;"><img src="${savedSignature}" alt="Signature" style="max-height: 40px; max-width: 120px; object-fit: contain; display: inline-block;" /></div>` : `<div style="height: 28px;"></div>`}
          <div style="border-bottom: 1px solid #0F172A; width: 140px; margin-left: auto;"></div>
          <div style="font-size: 10px; color: #475569; margin-top: 3px; font-weight: 700;">Owner / Authorized Signature</div>
          <div style="font-size: 10px; font-weight: 900; color: #0F172A;">${ownerName || 'Store Manager'}</div>
        </div>
      </div>
    </body>
  </html>`;
};

// Safely compute live balance sheet figures from localStorage when not explicitly passed
function getLiveBalanceSheetMetrics(audit: ComprehensiveAuditReportData) {
  let closingStockValue = audit.inventoryPerformance.reduce(
    (sum, item) => sum + (Number(item.costPrice) || Number(item.sellingPrice) || 0) * (Number(item.remainingStock) || 0),
    0
  );
  let supplierPayables = 0;

  if (typeof window !== 'undefined') {
    try {
      const rawProducts = localStorage.getItem('apna_khata_products_v3');
      if (rawProducts) {
        const prods: Product[] = JSON.parse(rawProducts);
        if (Array.isArray(prods) && prods.length > 0) {
          closingStockValue = prods.reduce(
            (sum, p) => sum + (Number(p.costPrice) || Number(p.sellingPrice) || 0) * (Number(p.stock) || 0),
            0
          );
        }
      }
      const rawSuppTxs = localStorage.getItem('apna_khata_supplier_transactions_v3');
      if (rawSuppTxs) {
        const stxs: SupplierTransaction[] = JSON.parse(rawSuppTxs);
        if (Array.isArray(stxs)) {
          const totalPurchased = stxs.filter(t => t.type === 'PURCHASE').reduce((s, t) => s + (Number(t.amount) || 0), 0);
          const totalPaid = stxs.filter(t => t.type === 'PAYMENT').reduce((s, t) => s + (Number(t.amount) || 0), 0);
          supplierPayables = Math.max(0, totalPurchased - totalPaid);
        }
      }
    } catch {
      // Ignore parse fallback
    }
  }

  const cashInHand = Math.max(0, audit.executiveSummary.totalCashCollected);
  const customerReceivables = Math.max(0, audit.executiveSummary.totalOutstandingDue);
  const totalCurrentAssets = cashInHand + customerReceivables + closingStockValue;
  const pendingExpenses = 0;
  const totalLiabilities = supplierPayables + pendingExpenses;
  const ownerNetCapital = Math.max(0, totalCurrentAssets - totalLiabilities);

  return {
    cashInHand,
    customerReceivables,
    closingStockValue,
    totalCurrentAssets,
    supplierPayables,
    pendingExpenses,
    totalLiabilities,
    ownerNetCapital,
    totalLiabilitiesAndEquity: totalLiabilities + ownerNetCapital,
  };
}

// 4. Report Design 2: Annual Audit & Financial Position Balance Sheet PDF (100% White-Label + AutoTable)
export async function generateComprehensiveAuditPdf(
  audit: ComprehensiveAuditReportData,
  profile: BusinessProfile
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const currencySymbol = profile.currencySymbol || 'Rs. ';
  const shopName = getShopName(profile);

  // Header Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 34, 'F');
  doc.setFillColor(245, 158, 11); // Gold accent line
  doc.rect(0, 34, 210, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text(shopName.toUpperCase(), 14, 12);

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(203, 213, 225);
  doc.text(`Proprietor: ${sanitizePdfString(profile.ownerName, 'Owner')} | Contact: ${sanitizePdfString(profile.phone, '-')}`, 14, 18);
  doc.text(`Address: ${sanitizePdfString(profile.address, '-')}${profile.gstin ? ` | GSTIN: ${sanitizePdfString(profile.gstin)}` : ''}`, 14, 23);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(253, 186, 116);
  doc.text(sanitizePdfString(audit.periodLabel, 'AUDIT REPORT').toUpperCase(), 196, 13, { align: 'right' });
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(203, 213, 225);
  doc.text(`Generated: ${new Date(audit.generatedAt).toLocaleDateString('en-IN')}`, 196, 19, { align: 'right' });
  doc.text('FINANCIAL POSITION & AUDIT DOSSIER', 196, 25, { align: 'right' });

  // SECTION 1: SIDE-BY-SIDE BALANCE SHEET (Report Design 2)
  const bs = getLiveBalanceSheetMetrics(audit);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('BALANCE SHEET — FINANCIAL POSITION', 14, 44);

  autoTable(doc, {
    startY: 48,
    margin: { left: 14, right: 14, bottom: 24 },
    showHead: 'everyPage',
    theme: 'grid',
    head: [['ASSETS & RECEIVABLES', 'AMOUNT', 'LIABILITIES & NET EQUITY', 'AMOUNT']],
    body: [
      ['Cash in Hand (Galla)', formatSafeCurrency(bs.cashInHand, currencySymbol), 'Supplier / Vendor Payables', formatSafeCurrency(bs.supplierPayables, currencySymbol)],
      ['Customer Udhaar Receivables', formatSafeCurrency(bs.customerReceivables, currencySymbol), 'Pending Expenses', formatSafeCurrency(bs.pendingExpenses, currencySymbol)],
      ['Closing Stock Valuation', formatSafeCurrency(bs.closingStockValue, currencySymbol), 'Total Liabilities', formatSafeCurrency(bs.totalLiabilities, currencySymbol)],
      ['', '', "Shop Owner's Net Capital / Equity", formatSafeCurrency(bs.ownerNetCapital, currencySymbol)],
      [
        { content: 'Total Current Assets', styles: { fontStyle: 'bold', fillColor: [248, 250, 252] } },
        { content: formatSafeCurrency(bs.totalCurrentAssets, currencySymbol), styles: { fontStyle: 'bold', halign: 'right', fillColor: [248, 250, 252] } },
        { content: 'Total Liabilities & Equity', styles: { fontStyle: 'bold', fillColor: [248, 250, 252] } },
        { content: formatSafeCurrency(bs.totalLiabilitiesAndEquity, currencySymbol), styles: { fontStyle: 'bold', halign: 'right', fillColor: [248, 250, 252] } },
      ],
    ],
    styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 3, lineColor: [15, 23, 42], lineWidth: 0.25 },
    headStyles: { fillColor: [251, 191, 36], textColor: [15, 23, 42], fontStyle: 'bold' }, // Gold header
    columnStyles: {
      1: { halign: 'right' },
      3: { halign: 'right' },
    },
  });

  // SECTION 2: INVENTORY & SALES PERFORMANCE
  let nextY = ((doc as any).lastAutoTable?.finalY || 110) + 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('SECTION 2: INVENTORY & SALES PERFORMANCE', 14, nextY);

  autoTable(doc, {
    startY: nextY + 3,
    margin: { left: 14, right: 14, bottom: 24 },
    showHead: 'everyPage',
    theme: 'striped',
    head: [['Product Name', 'Units Sold', 'Selling Price', 'Cost Price', 'Sales Volume', 'In-Stock']],
    body: audit.inventoryPerformance.map(item => [
      sanitizePdfString(item.productName, '-'),
      `${item.unitsSold}`,
      formatSafeCurrency(item.sellingPrice, currencySymbol),
      formatSafeCurrency(item.costPrice, currencySymbol),
      formatSafeCurrency(item.totalSalesVolume, currencySymbol),
      `${item.remainingStock}`,
    ]),
    styles: { font: 'helvetica', fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' } },
  });

  // SECTION 3: CUSTOMER CREDIT AUDIT
  nextY = ((doc as any).lastAutoTable?.finalY || nextY + 30) + 10;
  if (nextY > 240) {
    doc.addPage();
    nextY = 18;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('SECTION 3: CUSTOMER LEDGER & CREDIT AUDIT', 14, nextY);

  autoTable(doc, {
    startY: nextY + 3,
    margin: { left: 14, right: 14, bottom: 24 },
    showHead: 'everyPage',
    theme: 'striped',
    head: [['Customer Name', 'Phone', 'Purchased (+)', 'Cleared (-)', 'Balance Due']],
    body: audit.customerAudit.map(cust => [
      sanitizePdfString(cust.customerName, '-'),
      sanitizePdfString(cust.phone, '-'),
      formatSafeCurrency(cust.totalPurchased, currencySymbol),
      formatSafeCurrency(cust.cashCleared, currencySymbol),
      cust.balanceDue > 0 ? formatSafeCurrency(cust.balanceDue, currencySymbol) : 'Settled',
    ]),
    styles: { font: 'helvetica', fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: { 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right', fontStyle: 'bold' } },
  });

  // SECTION 4: CHRONOLOGICAL TRANSACTION AUDIT LOG
  nextY = ((doc as any).lastAutoTable?.finalY || nextY + 30) + 10;
  if (nextY > 240) {
    doc.addPage();
    nextY = 18;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('SECTION 4: CHRONOLOGICAL TRANSACTION LOG', 14, nextY);

  autoTable(doc, {
    startY: nextY + 3,
    margin: { left: 14, right: 14, bottom: 24 },
    showHead: 'everyPage',
    theme: 'striped',
    head: [['Date', 'Customer / Entity', 'Type', 'Particulars', 'Amount']],
    body: audit.transactionsLog.slice(0, 60).map(tx => [
      new Date(tx.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
      sanitizePdfString(tx.customerName, '-'),
      tx.type === 'UDHAAR' ? 'GAVE (+)' : 'GOT (-)',
      sanitizePdfString(tx.note || (tx.type === 'UDHAAR' ? 'Credit Sale' : 'Payment'), '-'),
      formatSafeCurrency(tx.amount, currencySymbol),
    ]),
    styles: { font: 'helvetica', fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: { 4: { halign: 'right', fontStyle: 'bold' } },
  });

  nextY = ((doc as any).lastAutoTable?.finalY || nextY + 20) + 8;
  if (hasBankDetails(profile)) {
    if (nextY > 235) {
      doc.addPage();
      nextY = 20;
    }
    drawBankDetailsBox(doc, profile, 14, nextY, 96);
  }

  addWhiteLabelFooter(doc, profile, audit.periodLabel);
  const filename = FileNameFormatter.businessReport(audit.interval, shopName, 'pdf');
  await ExportService.exportFile({
    filename,
    mimeType: 'application/pdf',
    data: doc.output('datauristring'),
    isBase64: true,
    title: filename,
  });
}

// 5. Report Design 3: Stock Movement & Status Audit PDF (6-column AutoTable)
export async function generateInventoryPdf(
  products: Product[],
  profile: BusinessProfile
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const currencySymbol = profile.currencySymbol || 'Rs. ';
  const shopName = getShopName(profile);

  const totalValuation = products.reduce(
    (s, p) => s + (Number(p.costPrice) || Number(p.sellingPrice) || 0) * (Number(p.stock) || 0),
    0
  );

  doc.setFillColor(51, 65, 85); // Slate-700 header
  doc.rect(0, 0, 210, 26, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(255, 255, 255);
  doc.text('STOCK MOVEMENT & STATUS AUDIT', 105, 13, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(226, 232, 240);
  doc.text(
    `${shopName.toUpperCase()} • ${new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })} • Total Valuation: ${formatSafeCurrency(totalValuation, currencySymbol)}`,
    105,
    20,
    { align: 'center' }
  );

  autoTable(doc, {
    startY: 34,
    margin: { left: 14, right: 14, bottom: 24 },
    showHead: 'everyPage',
    theme: 'grid',
    head: [['ITEM CODE / SKU', 'ITEM NAME & UNIT', 'CURRENT QTY', 'UNIT PRICE', 'STOCK VALUE', 'STATUS / REMARKS']],
    body: products.map((p, idx) => {
      const qty = Number(p.stock) || 0;
      const unitPrice = Number(p.sellingPrice) || Number(p.costPrice) || 0;
      const val = qty * (Number(p.costPrice) || Number(p.sellingPrice) || 0);
      const status = qty <= 0 ? 'Out of Stock' : qty <= (p.minThreshold ?? 5) ? 'Low Stock' : 'In Stock';
      return [
        sanitizePdfString(p.barcode || `SKU-${String(idx + 1).padStart(3, '0')}`),
        `${sanitizePdfString(p.name, '-')} (${sanitizePdfString(p.unit, 'pcs')})`,
        `${qty}`,
        formatSafeCurrency(unitPrice, currencySymbol),
        formatSafeCurrency(val, currencySymbol),
        status,
      ];
    }),
    styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 3, lineColor: [100, 116, 139], lineWidth: 0.2 },
    headStyles: { fillColor: [71, 85, 105], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right', fontStyle: 'bold' },
    },
  });

  addWhiteLabelFooter(doc, profile, 'Stock Status Audit');
  const filename = FileNameFormatter.inventoryReport(shopName, 'pdf');
  await ExportService.exportFile({
    filename,
    mimeType: 'application/pdf',
    data: doc.output('datauristring'),
    isBase64: true,
    title: filename,
  });
}

// 6. Report Design 4: Master Product Inventory Valuation PDF (6-column AutoTable)
export async function generateMasterInventoryValuationPdf(
  products: Product[],
  profile: BusinessProfile
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const currencySymbol = profile.currencySymbol || 'Rs. ';
  const shopName = getShopName(profile);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(15, 23, 42);
  doc.text('MASTER PRODUCT INVENTORY', 14, 20);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(`Date: ${new Date().toLocaleDateString('en-IN')}`, 140, 16);
  doc.text(`Shop: ${shopName}`, 140, 22);

  autoTable(doc, {
    startY: 30,
    margin: { left: 14, right: 14, bottom: 24 },
    showHead: 'everyPage',
    theme: 'grid',
    head: [['UPDATED DATE', 'PRODUCT NAME', 'BARCODE / REF', 'COST / SELLING', 'TOTAL VALUE', 'UNIT / STATUS']],
    body: products.map(p => {
      const updated = p.updatedAt ? new Date(p.updatedAt).toLocaleDateString('en-IN') : new Date().toLocaleDateString('en-IN');
      const totalVal = (Number(p.costPrice) || Number(p.sellingPrice) || 0) * (Number(p.stock) || 0);
      return [
        updated,
        sanitizePdfString(p.name, '-'),
        sanitizePdfString(p.barcode || '-', '-'),
        `${formatSafeCurrency(p.costPrice, currencySymbol)} / ${formatSafeCurrency(p.sellingPrice, currencySymbol)}`,
        formatSafeCurrency(totalVal, currencySymbol),
        `${p.stock} ${sanitizePdfString(p.unit, 'pcs')}`,
      ];
    }),
    styles: { font: 'helvetica', fontSize: 8, cellPadding: 3, lineColor: [209, 199, 184], lineWidth: 0.25 },
    headStyles: { fillColor: [241, 236, 228], textColor: [71, 85, 105], fontStyle: 'bold' },
    columnStyles: {
      4: { halign: 'right', fontStyle: 'bold' },
    },
  });

  addWhiteLabelFooter(doc, profile, 'Master Product Inventory');
  const filename = `${FileNameFormatter.sanitize(shopName)}_Master_Inventory_${new Date().toISOString().slice(0, 10)}.pdf`;
  await ExportService.exportFile({
    filename,
    mimeType: 'application/pdf',
    data: doc.output('datauristring'),
    isBase64: true,
    title: filename,
  });
}

// 7. Supplier Passbook Statement PDF (AutoTable + White-Label + Bank Details)
export async function generateSupplierPdfStatement(
  supplier: Supplier,
  transactions: SupplierTransaction[],
  profile: BusinessProfile,
  rangeLabel?: string
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const currencySymbol = profile.currencySymbol || 'Rs. ';
  const shopName = getShopName(profile);

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 32, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(255, 255, 255);
  doc.text(shopName.toUpperCase(), 14, 13);

  doc.setFontSize(9.5);
  doc.setTextColor(253, 186, 116);
  doc.text(`SUPPLIER PASSBOOK: ${sanitizePdfString(supplier.name, 'SUPPLIER').toUpperCase()}`, 14, 21);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(`Vendor Ph: ${sanitizePdfString(supplier.phone, '-')}${supplier.gstNumber ? ` | GSTIN: ${sanitizePdfString(supplier.gstNumber)}` : ''}`, 14, 27);
  doc.text(`Generated: ${new Date().toLocaleDateString('en-IN')}`, 196, 27, { align: 'right' });

  const sorted = [...transactions].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  let netDuePaise = 0;
  const allRows = sorted.map(t => {
    const isPurchase = t.type === 'PURCHASE';
    const amtPaise = t.amountPaise !== undefined ? Math.round(t.amountPaise) : toPaise(t.amount);
    const amt = fromPaise(amtPaise);
    if (isPurchase) netDuePaise = addPaise(netDuePaise, amtPaise);
    else netDuePaise = subtractPaise(netDuePaise, amtPaise);
    return [
      new Date(t.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
      sanitizePdfString(t.invoiceNumber || '-', '-'),
      sanitizePdfString(t.note || (isPurchase ? 'Stock Purchase Bill' : 'Payment Made'), '-'),
      isPurchase ? formatSafeCurrency(amt, currencySymbol) : '-',
      !isPurchase ? formatSafeCurrency(amt, currencySymbol) : '-',
      formatSafeCurrency(fromPaise(netDuePaise), currencySymbol),
    ];
  });
  const rows =
    allRows.length > MAX_PDF_ROWS
      ? [
          ['-', '-', `Showing latest ${MAX_PDF_ROWS.toLocaleString('en-IN')} of ${allRows.length.toLocaleString('en-IN')} entries (use CSV for full archive).`, '-', '-', '-'],
          ...allRows.slice(-MAX_PDF_ROWS),
        ]
      : allRows;

  autoTable(doc, {
    startY: 40,
    margin: { left: 14, right: 14, bottom: 24 },
    showHead: 'everyPage',
    theme: 'grid',
    head: [['DATE', 'BILL #', 'PARTICULARS', 'PURCHASE (+)', 'PAYMENT (-)', 'BALANCE']],
    body: rows.length > 0 ? rows : [['-', '-', 'No transactions recorded', '-', '-', formatSafeCurrency(0, currencySymbol)]],
    styles: { font: 'helvetica', fontSize: 8, cellPadding: 3 },
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      3: { halign: 'right', textColor: [185, 28, 28] },
      4: { halign: 'right', textColor: [21, 128, 61] },
      5: { halign: 'right', fontStyle: 'bold' },
    },
  });

  let y = ((doc as any).lastAutoTable?.finalY || 90) + 8;
  if (y > 235) {
    doc.addPage();
    y = 20;
  }
  if (hasBankDetails(profile)) {
    drawBankDetailsBox(doc, profile, 14, y, 96);
  }
  doc.setDrawColor(100, 116, 139);
  doc.line(150, y + 21, 196, y + 21);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text('Authorized Signatory', 173, y + 26, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text(sanitizePdfString(profile.ownerName, shopName), 173, y + 30.5, { align: 'center' });

  addWhiteLabelFooter(doc, profile, `Supplier Passbook (${sanitizePdfString(supplier.name)})`);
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
  const shopName = getShopName(profile);
  const totalPayable = suppliers.reduce((sum, s) => sum + (s.balanceDue > 0 ? s.balanceDue : 0), 0);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(shopName.toUpperCase(), 14, 16);

  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text(`VENDOR DUES & STOCK BUYS REPORT • ${sanitizePdfString(rangeLabel).toUpperCase()}`, 14, 22);
  doc.text(`Generated: ${new Date().toLocaleDateString('en-IN')}`, 196, 22, { align: 'right' });

  doc.setFillColor(254, 242, 242);
  doc.roundedRect(14, 27, 182, 12, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(153, 27, 27);
  doc.text('TOTAL VENDOR PAYABLES DUE:', 20, 35);
  doc.setFontSize(12);
  doc.text(formatSafeCurrency(totalPayable, currencySymbol), 190, 35, { align: 'right' });

  autoTable(doc, {
    startY: 44,
    margin: { left: 14, right: 14, bottom: 24 },
    showHead: 'everyPage',
    theme: 'striped',
    head: [['#', 'VENDOR NAME', 'PHONE / GSTIN', 'PURCHASES', 'PAID', 'BALANCE DUE']],
    body: suppliers.map((s, idx) => [
      `${idx + 1}`,
      sanitizePdfString(s.name, '-'),
      sanitizePdfString(s.phone || s.gstNumber || '-', '-'),
      formatSafeCurrency(s.totalPurchases, currencySymbol),
      formatSafeCurrency(s.totalPaid, currencySymbol),
      formatSafeCurrency(s.balanceDue, currencySymbol),
    ]),
    styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 3 },
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      0: { halign: 'center', cellWidth: 12 },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right', fontStyle: 'bold', textColor: [185, 28, 28] },
    },
  });

  addWhiteLabelFooter(doc, profile, 'Vendor Payables Summary');
  const filename = `${FileNameFormatter.sanitize(shopName)}_Vendor_Report_${rangeLabel.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.pdf`;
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
    <div class="footer">${storeName} &bull; Verified Store Ledger Statement</div>
  </body>
  </html>`;
};

export async function generateDuesSummaryPdf(
  customers: CustomerWithBalance[],
  profile: BusinessProfile
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const currencySymbol = profile.currencySymbol || 'Rs. ';
  const shopName = getShopName(profile);

  const dueCustomers = customers
    .filter(c => c.netBalance > 0)
    .sort((a, b) => b.netBalance - a.netBalance);
  const totalDue = dueCustomers.reduce((sum, c) => sum + c.netBalance, 0);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(shopName.toUpperCase(), 14, 16);

  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text(`TOTAL PENDING DUES REPORT • ${dueCustomers.length} Accounts Pending`, 14, 22);
  doc.text(`Generated: ${new Date().toLocaleDateString('en-IN')}`, 196, 22, { align: 'right' });

  doc.setFillColor(254, 242, 242);
  doc.roundedRect(14, 27, 182, 12, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(153, 27, 27);
  doc.text('TOTAL OUTSTANDING RECEIVABLE:', 20, 35);
  doc.setFontSize(12);
  doc.text(formatSafeCurrency(totalDue, currencySymbol), 190, 35, { align: 'right' });

  autoTable(doc, {
    startY: 44,
    margin: { left: 14, right: 14, bottom: 24 },
    showHead: 'everyPage',
    theme: 'striped',
    head: [['#', 'CUSTOMER NAME', 'PHONE', 'TIER', 'STATUS', 'DUE AMOUNT']],
    body: dueCustomers.map((c, idx) => [
      `${idx + 1}`,
      sanitizePdfString(c.name, '-'),
      sanitizePdfString(c.phone, '-'),
      c.pricingTier || 'STANDARD',
      c.isOverdue ? 'OVERDUE' : 'PENDING',
      formatSafeCurrency(c.netBalance, currencySymbol),
    ]),
    styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 3 },
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      0: { halign: 'center', cellWidth: 12 },
      3: { halign: 'center' },
      4: { halign: 'center', fontStyle: 'bold' },
      5: { halign: 'right', fontStyle: 'bold', textColor: [185, 28, 28] },
    },
  });

  addWhiteLabelFooter(doc, profile, 'Dues Summary');
  const filename = `${FileNameFormatter.sanitize(shopName)}_Dues_Report_${new Date().toISOString().slice(0, 10)}.pdf`;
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
  const shopName = getShopName(profile);

  const validTxs = transactions
    .filter(t => t.type === 'JAMA' && t.status !== 'VOIDED' && t.status !== 'RETURNED')
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(shopName.toUpperCase(), 14, 16);

  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text(`CASH & UPI COLLECTIONS REPORT (${sanitizePdfString(filterLabel).toUpperCase()}) • ${validTxs.length} Entries`, 14, 22);
  doc.text(`Generated: ${new Date().toLocaleDateString('en-IN')}`, 196, 22, { align: 'right' });

  doc.setFillColor(236, 253, 245);
  doc.roundedRect(14, 27, 182, 12, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(6, 95, 70);
  doc.text('TOTAL COLLECTIONS RECEIVED:', 20, 35);
  doc.setFontSize(12);
  doc.text(formatSafeCurrency(totalCollected, currencySymbol), 190, 35, { align: 'right' });

  autoTable(doc, {
    startY: 44,
    margin: { left: 14, right: 14, bottom: 24 },
    showHead: 'everyPage',
    theme: 'striped',
    head: [['DATE', 'CUSTOMER', 'MODE', 'NOTE / BILL REF', 'COLLECTED']],
    body: validTxs.map(t => [
      new Date(t.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
      sanitizePdfString(customersMap[t.customerId] || (t.is_counter_sale ? 'Walk-in Cash' : 'Customer'), '-'),
      t.paymentMode || 'CASH',
      sanitizePdfString(t.note || t.billNumber || '-', '-'),
      formatSafeCurrency(t.amount, currencySymbol),
    ]),
    styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 3 },
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      4: { halign: 'right', fontStyle: 'bold', textColor: [4, 120, 87] },
    },
  });

  addWhiteLabelFooter(doc, profile, 'Collections Report');
  const filename = `${FileNameFormatter.sanitize(shopName)}_Collections_${filterLabel.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.pdf`;
  await ExportService.exportFile({
    filename,
    mimeType: 'application/pdf',
    data: doc.output('datauristring'),
    isBase64: true,
    title: filename,
  });
}

// 8. Inward Purchase Bill / Voucher PDF (AutoTable + White-Label + Bank Details)
export async function generatePurchaseBillPdf(
  transaction: SupplierTransaction,
  supplier: Supplier | null,
  profile: BusinessProfile,
  parsedItems: Array<{ name: string; qty: number; unit: string; rate: number; total: number }>,
  totalPaid: number,
  balanceDue: number
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const currencySymbol = profile.currencySymbol || 'Rs. ';
  const shopName = getShopName(profile);
  const billNumber = transaction.invoiceNumber || `PO-${transaction.id.slice(-6).toUpperCase()}`;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(234, 88, 12);
  doc.text(shopName.toUpperCase(), 14, 16);

  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text('INWARD PURCHASE BILL', 196, 16, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(sanitizePdfString(profile.address || 'Inward Stock Purchase Voucher', '-'), 14, 22);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`BILL #: ${billNumber}`, 196, 22, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text(`Phone: ${sanitizePdfString(profile.phone || '-', '-')}${profile.gstin ? `  |  GSTIN: ${profile.gstin}` : ''}`, 14, 27);

  const isSettled = balanceDue <= 0;
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(isSettled ? 22 : 217, isSettled ? 163 : 119, isSettled ? 74 : 6);
  doc.text(isSettled ? 'STATUS: PAID IN FULL' : 'STATUS: CREDIT DUE', 196, 27, { align: 'right' });

  doc.setDrawColor(226, 232, 240);
  doc.line(14, 32, 196, 32);

  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, 36, 88, 25, 2, 2, 'F');
  doc.roundedRect(108, 36, 88, 25, 2, 2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text('SUPPLIER / WHOLESALER DETAILS', 18, 41);
  doc.text('BILL & SETTLEMENT INFO', 112, 41);

  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(sanitizePdfString(supplier?.name || 'Vendor', 'Supplier'), 18, 46.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  if (supplier?.companyName) doc.text(sanitizePdfString(supplier.companyName, ''), 18, 50.5);
  doc.text(`Phone: ${sanitizePdfString(supplier?.phone || '-', '-')}`, 18, 54.5);
  if (supplier?.gstNumber) doc.text(`GSTIN: ${supplier.gstNumber}`, 18, 58.5);

  const dateStr = new Date(transaction.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  doc.text(`Date: ${dateStr}`, 112, 46.5);
  doc.text(`Payment Mode: ${transaction.paymentMode || 'OTHER'}`, 112, 51.5);
  if (transaction.dueDate) {
    doc.text(`Due Date: ${new Date(transaction.dueDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}`, 112, 56.5);
  }

  autoTable(doc, {
    startY: 67,
    margin: { left: 14, right: 14, bottom: 24 },
    showHead: 'everyPage',
    theme: 'striped',
    head: [['#', 'ITEM / PRODUCT NAME', 'QTY & UNIT', `RATE (${currencySymbol.trim()})`, `TOTAL (${currencySymbol.trim()})`]],
    body: parsedItems.map((it, idx) => [
      `${idx + 1}`,
      sanitizePdfString(it.name, 'Item'),
      `${it.qty} ${sanitizePdfString(it.unit, 'pcs')}`,
      formatSafeCurrency(it.rate, currencySymbol),
      formatSafeCurrency(it.total, currencySymbol),
    ]),
    styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 3 },
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 12 },
      2: { halign: 'center', cellWidth: 30 },
      3: { halign: 'right', cellWidth: 32 },
      4: { halign: 'right', fontStyle: 'bold', cellWidth: 34 },
    },
  });

  let y = ((doc as any).lastAutoTable?.finalY || 110) + 8;
  if (y > 215) {
    doc.addPage();
    y = 20;
  }

  if (hasBankDetails(profile)) {
    drawBankDetailsBox(doc, profile, 14, y, 88);
  }

  doc.setFillColor(255, 247, 237);
  doc.setDrawColor(254, 215, 170);
  doc.roundedRect(108, y, 88, 26, 2, 2, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Total Inward Bill Value:', 112, y + 6);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(formatSafeCurrency(transaction.amount, currencySymbol), 192, y + 6, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(22, 163, 74);
  doc.text('Amount Paid / Cleared:', 112, y + 12);
  doc.setFont('helvetica', 'bold');
  doc.text(formatSafeCurrency(totalPaid, currencySymbol), 192, y + 12, { align: 'right' });

  doc.setDrawColor(254, 215, 170);
  doc.line(112, y + 15.5, 192, y + 15.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(194, 65, 12);
  doc.text('Balance Due on Bill:', 112, y + 21);
  doc.text(formatSafeCurrency(balanceDue, currencySymbol), 192, y + 21, { align: 'right' });

  y += 42;
  doc.setDrawColor(203, 213, 225);
  doc.setLineDashPattern([1.5, 1.5], 0);
  doc.line(14, y, 196, y);
  doc.setLineDashPattern([], 0);
  y += 14;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('Goods Received & Verified By', 14, y);
  doc.text(`For ${shopName}`, 196, y, { align: 'right' });

  y += 8;
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('Store Manager / Receiver', 14, y);
  doc.text('Authorized Signatory', 196, y, { align: 'right' });

  addWhiteLabelFooter(doc, profile, `Purchase Bill ${billNumber}`);
  const filename = `Purchase_Bill_${billNumber}_${new Date().toISOString().slice(0, 10)}.pdf`;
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
    _currentBalance?: number
  ) => generateThermalReceiptPdf(customer, [transaction], profile),
  generateDailyClosingSlip,
  generateDailyGallaReportPdf,
  generateThermalDailyClosingHtml,
  generateComprehensiveAuditPdf,
  generateInventoryPdf,
  generateMasterInventoryValuationPdf,
  generateSupplierPdfStatement,
  generateVendorSummaryPdf,
  generatePurchaseBillPdf,
  generateDuesSummaryPdf,
  generateCollectionsSummaryPdf,
};
