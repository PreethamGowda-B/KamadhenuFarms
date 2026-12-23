import fs from 'fs';
import path from 'path';
import { PDFDocument, PageSizes, StandardFonts, rgb, PDFFont } from 'pdf-lib';

let cachedLogoBytes: Uint8Array | null | undefined = undefined;

function loadLogoBytes(): Uint8Array | null {
  if (cachedLogoBytes !== undefined) return cachedLogoBytes;
  const candidates = [
    path.join(process.cwd(), 'public', 'icon.png'),
    path.join(process.cwd(), 'public', 'apple-icon.png'),
    path.join(process.cwd(), 'public', 'favicon-48x48.png'),
  ];
  for (const filePath of candidates) {
    try {
      if (fs.existsSync(filePath)) {
        cachedLogoBytes = new Uint8Array(fs.readFileSync(filePath));
        return cachedLogoBytes;
      }
    } catch {
      // ignore
    }
  }
  cachedLogoBytes = null;
  return null;
}

function toWinAnsiSafe(input: string): string {
  return String(input || '')
    .replace(/₹/g, 'Rs.')
    .replace(/–/g, '-')
    .replace(/[^\x20-\x7E\xA0-\xFF\r\n\u2022]/g, ' ');
}

function wrapTextLines(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const paragraphs = toWinAnsiSafe(text)
    .split(/\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function formatInr(amount: number): string {
  const val = Number(amount) || 0;
  return `Rs. ${val.toLocaleString('en-IN', {
    minimumFractionDigits: val % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export async function generateInstantInvoicePdf(params: {
  invoice: any;
  settings: any;
}): Promise<Uint8Array> {
  const { invoice, settings } = params;
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`${invoice.documentType} - ${invoice.invoiceNumber}`);
  pdfDoc.setCreator('Kamadhenu Honey Farms');

  const [pageW, pageH] = PageSizes.A4;
  let page = pdfDoc.addPage([pageW, pageH]);

  const [fontRegular, fontBold] = await Promise.all([
    pdfDoc.embedFont(StandardFonts.Helvetica),
    pdfDoc.embedFont(StandardFonts.HelveticaBold),
  ]);

  const logoBytes = loadLogoBytes();
  const logoImage = logoBytes ? await pdfDoc.embedPng(logoBytes).catch(() => null) : null;

  const gold = rgb(0.76, 0.55, 0.16);
  const darkGold = rgb(0.54, 0.36, 0.08);
  const creamTint = rgb(0.985, 0.968, 0.93);
  const charcoal = rgb(0.14, 0.11, 0.08);
  const muted = rgb(0.42, 0.39, 0.35);
  const border = rgb(0.86, 0.81, 0.72);
  const white = rgb(1, 1, 1);
  const rose = rgb(0.72, 0.15, 0.15);

  const margin = 34;
  const contentW = pageW - margin * 2;
  let y = pageH - margin;

  // Top Gold Accent Bar
  page.drawRectangle({ x: 0, y: pageH - 8, width: pageW, height: 8, color: gold });

  // 1. HEADER: Brand + Document Title
  let brandX = margin;
  if (logoImage) {
    page.drawImage(logoImage, { x: margin, y: y - 44, width: 44, height: 44 });
    brandX += 54;
  }

  const businessName = toWinAnsiSafe(settings?.businessName || 'KAMADHENU HONEY FARMS');
  const brandName = toWinAnsiSafe(settings?.brandName || 'KMD Farms');
  const sellerAddr = toWinAnsiSafe(
    settings?.address ||
      'Cholanayakanahalli, Magadi Main Road, Taverekere, Bangalore Urban, Karnataka - 562130'
  );
  const sellerPhone = toWinAnsiSafe(settings?.phone || '+91 9980114675');
  const sellerWebsite = toWinAnsiSafe(settings?.website || 'https://kamadhenuhoneyfarms.in');
  const sellerFssai = toWinAnsiSafe(invoice.sellerFssai || settings?.fssaiNumber || '21226010001201');
  const sellerGstin = toWinAnsiSafe(invoice.sellerGstin || settings?.gstin || '');
  const sellerEmail = toWinAnsiSafe(invoice.sellerEmail || settings?.businessEmail || '');

  page.drawText(businessName, {
    x: brandX,
    y: y - 14,
    size: 16,
    font: fontBold,
    color: charcoal,
  });
  page.drawText(`Brand: ${brandName}  |  ${sellerWebsite}`, {
    x: brandX,
    y: y - 28,
    size: 8.5,
    font: fontBold,
    color: darkGold,
  });

  const addrLines = wrapTextLines(sellerAddr, fontRegular, 8.2, 290);
  let ay = y - 40;
  for (const al of addrLines) {
    page.drawText(al, { x: brandX, y: ay, size: 8.2, font: fontRegular, color: muted });
    ay -= 10.5;
  }
  page.drawText(
    `Phone: ${sellerPhone}${sellerEmail ? `  |  Email: ${sellerEmail}` : ''}`,
    { x: brandX, y: ay, size: 8.2, font: fontRegular, color: muted }
  );
  ay -= 11;
  page.drawText(
    `FSSAI Lic. No.: ${sellerFssai}${sellerGstin ? `   |   GSTIN: ${sellerGstin}` : ''}`,
    { x: brandX, y: ay, size: 8.5, font: fontBold, color: charcoal }
  );

  // Right Document Meta Box
  const docTitle =
    invoice.documentType === 'ESTIMATE'
      ? 'ESTIMATE / QUOTATION'
      : invoice.documentType === 'DRAFT'
      ? 'DRAFT INVOICE'
      : invoice.documentType === 'CREDIT_NOTE'
      ? 'CREDIT NOTE'
      : 'TAX INVOICE';

  const titleW = fontBold.widthOfTextAtSize(docTitle, 13);
  page.drawText(docTitle, {
    x: pageW - margin - titleW,
    y: y - 14,
    size: 13,
    font: fontBold,
    color: darkGold,
  });

  const dateStr = new Date(invoice.invoiceDate || Date.now()).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const metaRightLines = [
    `Invoice #: ${toWinAnsiSafe(invoice.invoiceNumber)}`,
    `Date: ${dateStr}`,
    `Status: ${invoice.status}  |  Payment: ${invoice.paymentStatus}`,
  ];
  let mrY = y - 30;
  for (const ml of metaRightLines) {
    const mw = fontRegular.widthOfTextAtSize(ml, 8.5);
    page.drawText(ml, {
      x: pageW - margin - mw,
      y: mrY,
      size: 8.5,
      font: fontRegular,
      color: charcoal,
    });
    mrY -= 12;
  }

  y = Math.min(ay, mrY) - 12;

  if (invoice.status === 'CANCELLED' || invoice.status === 'VOID') {
    page.drawRectangle({
      x: margin,
      y: y - 20,
      width: contentW,
      height: 20,
      color: rgb(0.99, 0.92, 0.92),
      borderColor: rose,
      borderWidth: 1,
    });
    page.drawText(
      `THIS DOCUMENT IS ${invoice.status}${invoice.cancelReason ? ` - ${toWinAnsiSafe(invoice.cancelReason)}` : ''}`,
      { x: margin + 10, y: y - 13, size: 8.5, font: fontBold, color: rose }
    );
    y -= 28;
  }

  page.drawLine({
    start: { x: margin, y },
    end: { x: pageW - margin, y },
    thickness: 1.2,
    color: gold,
  });
  y -= 14;

  // 2. CUSTOMER BILLING & DELIVERY DETAILS
  const colW = (contentW - 14) / 2;
  const billingLines = [
    toWinAnsiSafe(invoice.customerName),
    ...wrapTextLines(invoice.billingAddress, fontRegular, 8.5, colW - 18),
    `${toWinAnsiSafe(invoice.customerCity)}, ${toWinAnsiSafe(invoice.customerState)} - ${toWinAnsiSafe(invoice.customerPincode)}`,
    `Mobile: +91 ${toWinAnsiSafe(invoice.customerMobile)}`,
    ...(invoice.customerEmail ? [`Email: ${toWinAnsiSafe(invoice.customerEmail)}`] : []),
    ...(invoice.customerGstin ? [`Customer GSTIN: ${toWinAnsiSafe(invoice.customerGstin)}`] : []),
  ];

  const deliveryText = invoice.deliveryAddress || invoice.billingAddress;
  const deliveryLines = [
    toWinAnsiSafe(invoice.customerName),
    ...wrapTextLines(deliveryText, fontRegular, 8.5, colW - 18),
    `${toWinAnsiSafe(invoice.customerCity)}, ${toWinAnsiSafe(invoice.customerState)} - ${toWinAnsiSafe(invoice.customerPincode)}`,
    `Mobile: +91 ${toWinAnsiSafe(invoice.customerMobile)}`,
  ];

  const custBoxH = 26 + Math.max(billingLines.length, deliveryLines.length) * 12;
  page.drawRectangle({
    x: margin,
    y: y - custBoxH,
    width: colW,
    height: custBoxH,
    color: creamTint,
    borderColor: border,
    borderWidth: 0.8,
  });
  page.drawRectangle({
    x: margin + colW + 14,
    y: y - custBoxH,
    width: colW,
    height: custBoxH,
    color: creamTint,
    borderColor: border,
    borderWidth: 0.8,
  });

  page.drawText('BILLED TO:', { x: margin + 9, y: y - 14, size: 8, font: fontBold, color: darkGold });
  page.drawText('DELIVERY ADDRESS:', {
    x: margin + colW + 23,
    y: y - 14,
    size: 8,
    font: fontBold,
    color: darkGold,
  });

  let by = y - 27;
  billingLines.forEach((line, idx) => {
    page.drawText(line, {
      x: margin + 9,
      y: by,
      size: idx === 0 ? 9.5 : 8.3,
      font: idx === 0 ? fontBold : fontRegular,
      color: charcoal,
    });
    by -= 11.5;
  });

  let dy = y - 27;
  deliveryLines.forEach((line, idx) => {
    page.drawText(line, {
      x: margin + colW + 23,
      y: dy,
      size: idx === 0 ? 9.5 : 8.3,
      font: idx === 0 ? fontBold : fontRegular,
      color: charcoal,
    });
    dy -= 11.5;
  });

  y -= custBoxH + 16;

  // 3. PRODUCT TABLE
  const cols = {
    num: margin + 8,
    item: margin + 28,
    qty: margin + 280,
    unit: margin + 332,
    rate: margin + 390,
    total: pageW - margin - 8,
  };

  const drawTableHeader = (currY: number) => {
    page.drawRectangle({
      x: margin,
      y: currY - 22,
      width: contentW,
      height: 22,
      color: charcoal,
    });
    page.drawText('#', { x: cols.num, y: currY - 14.5, size: 8, font: fontBold, color: white });
    page.drawText('PRODUCT & DESCRIPTION', {
      x: cols.item,
      y: currY - 14.5,
      size: 8,
      font: fontBold,
      color: white,
    });
    page.drawText('QTY', { x: cols.qty, y: currY - 14.5, size: 8, font: fontBold, color: white });
    page.drawText('UNIT', { x: cols.unit, y: currY - 14.5, size: 8, font: fontBold, color: white });
    page.drawText('RATE', { x: cols.rate, y: currY - 14.5, size: 8, font: fontBold, color: white });
    const amtLabel = 'AMOUNT';
    page.drawText(amtLabel, {
      x: cols.total - fontBold.widthOfTextAtSize(amtLabel, 8),
      y: currY - 14.5,
      size: 8,
      font: fontBold,
      color: white,
    });
    return currY - 22;
  };

  y = drawTableHeader(y);

  const items = Array.isArray(invoice.items) ? invoice.items : [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const descLines = it.description
      ? wrapTextLines(it.description, fontRegular, 7.8, 235)
      : [];
    const rowH = 22 + descLines.length * 10;

    if (y - rowH < 170) {
      page = pdfDoc.addPage([pageW, pageH]);
      y = pageH - margin;
      y = drawTableHeader(y);
    }

    if (i % 2 === 1) {
      page.drawRectangle({
        x: margin,
        y: y - rowH,
        width: contentW,
        height: rowH,
        color: creamTint,
      });
    }
    page.drawLine({
      start: { x: margin, y: y - rowH },
      end: { x: pageW - margin, y: y - rowH },
      thickness: 0.5,
      color: border,
    });

    page.drawText(String(i + 1), { x: cols.num, y: y - 14, size: 8.5, font: fontRegular, color: muted });
    page.drawText(toWinAnsiSafe(it.productName), {
      x: cols.item,
      y: y - 14,
      size: 9,
      font: fontBold,
      color: charcoal,
    });
    let descY = y - 24;
    for (const dl of descLines) {
      page.drawText(dl, { x: cols.item, y: descY, size: 7.8, font: fontRegular, color: muted });
      descY -= 10;
    }

    page.drawText(String(it.quantity), {
      x: cols.qty,
      y: y - 14,
      size: 8.5,
      font: fontRegular,
      color: charcoal,
    });
    page.drawText(toWinAnsiSafe(it.unit), {
      x: cols.unit,
      y: y - 14,
      size: 8.5,
      font: fontRegular,
      color: charcoal,
    });
    page.drawText(formatInr(it.unitPrice), {
      x: cols.rate,
      y: y - 14,
      size: 8.5,
      font: fontRegular,
      color: charcoal,
    });
    const lineTotalStr = formatInr(it.lineTotal);
    page.drawText(lineTotalStr, {
      x: cols.total - fontBold.widthOfTextAtSize(lineTotalStr, 8.8),
      y: y - 14,
      size: 8.8,
      font: fontBold,
      color: charcoal,
    });

    y -= rowH;
  }

  y -= 16;

  // 4. TOTALS SUMMARY & AMOUNT IN WORDS
  const summaryW = 225;
  const summaryX = pageW - margin - summaryW;
  const summaryRows: Array<{ label: string; value: string; bold?: boolean }> = [
    { label: 'Subtotal:', value: formatInr(invoice.subtotal) },
  ];
  if (Number(invoice.discount) > 0) {
    summaryRows.push({ label: 'Discount:', value: `- ${formatInr(invoice.discount)}` });
  }
  if (Number(invoice.deliveryCharges) > 0) {
    summaryRows.push({ label: 'Delivery Charges:', value: formatInr(invoice.deliveryCharges) });
  }
  if (Number(invoice.totalTaxAmount) > 0) {
    const modeTag = invoice.taxMode === 'INCLUSIVE' ? ' (Incl.)' : '';
    if (Number(invoice.cgstAmount) > 0) {
      summaryRows.push({
        label: `CGST (${invoice.gstRate / 2}%)${modeTag}:`,
        value: formatInr(invoice.cgstAmount),
      });
      summaryRows.push({
        label: `SGST (${invoice.gstRate / 2}%)${modeTag}:`,
        value: formatInr(invoice.sgstAmount),
      });
    } else if (Number(invoice.igstAmount) > 0) {
      summaryRows.push({
        label: `IGST (${invoice.gstRate}%)${modeTag}:`,
        value: formatInr(invoice.igstAmount),
      });
    }
  }

  let sy = y;
  for (const row of summaryRows) {
    page.drawText(row.label, { x: summaryX, y: sy, size: 8.8, font: fontRegular, color: muted });
    page.drawText(row.value, {
      x: pageW - margin - fontRegular.widthOfTextAtSize(row.value, 8.8),
      y: sy,
      size: 8.8,
      font: fontRegular,
      color: charcoal,
    });
    sy -= 14;
  }

  // Highlighted Payable Box
  page.drawRectangle({
    x: summaryX - 6,
    y: sy - 20,
    width: summaryW + 6,
    height: 26,
    color: creamTint,
    borderColor: gold,
    borderWidth: 1.2,
  });
  page.drawText('TOTAL PAYABLE:', {
    x: summaryX + 2,
    y: sy - 11,
    size: 9.5,
    font: fontBold,
    color: darkGold,
  });
  const totalStr = formatInr(invoice.totalAmount);
  page.drawText(totalStr, {
    x: pageW - margin - 4 - fontBold.widthOfTextAtSize(totalStr, 11),
    y: sy - 11,
    size: 11,
    font: fontBold,
    color: charcoal,
  });

  // Left side: Amount in words & Payment Info
  const leftW = summaryX - margin - 20;
  page.drawText('AMOUNT IN WORDS:', { x: margin, y, size: 8, font: fontBold, color: darkGold });
  const wordsLines = wrapTextLines(invoice.amountInWords, fontBold, 8.8, leftW);
  let wy = y - 13;
  for (const wl of wordsLines) {
    page.drawText(wl, { x: margin, y: wy, size: 8.8, font: fontBold, color: charcoal });
    wy -= 12;
  }

  const upiId = toWinAnsiSafe(invoice.sellerUpiId || settings?.upiId || '');
  const bankDetails = toWinAnsiSafe(invoice.sellerBankDetails || '');
  if (upiId || bankDetails) {
    wy -= 8;
    page.drawText('PAYMENT DETAILS:', { x: margin, y: wy, size: 8, font: fontBold, color: darkGold });
    wy -= 12;
    if (upiId) {
      page.drawText(`UPI ID: ${upiId}`, { x: margin, y: wy, size: 8.2, font: fontRegular, color: charcoal });
      wy -= 11;
    }
    if (bankDetails) {
      for (const bl of wrapTextLines(bankDetails, fontRegular, 8, leftW)) {
        page.drawText(bl, { x: margin, y: wy, size: 8, font: fontRegular, color: muted });
        wy -= 10.5;
      }
    }
  }

  // 5. FOOTER: Terms & Authorized Signatory
  const footerY = margin + 52;
  page.drawLine({
    start: { x: margin, y: footerY + 18 },
    end: { x: pageW - margin, y: footerY + 18 },
    thickness: 0.8,
    color: border,
  });

  const termsText = toWinAnsiSafe(
    invoice.terms ||
      '1. Pure & natural farm honey. Store in a cool, dry place.\n2. Subject to Bengaluru jurisdiction.'
  );
  page.drawText('TERMS & CONDITIONS:', { x: margin, y: footerY + 5, size: 7.8, font: fontBold, color: darkGold });
  let ty = footerY - 7;
  for (const tl of wrapTextLines(termsText, fontRegular, 7.6, 300).slice(0, 3)) {
    page.drawText(tl, { x: margin, y: ty, size: 7.6, font: fontRegular, color: muted });
    ty -= 10;
  }

  const sigLabel = `For ${businessName}`;
  page.drawText(sigLabel, {
    x: pageW - margin - fontBold.widthOfTextAtSize(sigLabel, 8.5),
    y: footerY + 5,
    size: 8.5,
    font: fontBold,
    color: charcoal,
  });
  page.drawLine({
    start: { x: pageW - margin - 140, y: footerY - 22 },
    end: { x: pageW - margin, y: footerY - 22 },
    thickness: 0.8,
    color: muted,
  });
  const authText = 'Authorized Signatory';
  page.drawText(authText, {
    x: pageW - margin - fontRegular.widthOfTextAtSize(authText, 8),
    y: footerY - 33,
    size: 8,
    font: fontRegular,
    color: muted,
  });

  return pdfDoc.save();
}
