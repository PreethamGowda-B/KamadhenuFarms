import fs from 'fs';
import path from 'path';
import { PDFDocument, PageSizes, StandardFonts, rgb, PDFFont, PDFPage } from 'pdf-lib';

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
    .replace(/—/g, '-')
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
        if (font.widthOfTextAtSize(word, fontSize) > maxWidth) {
          let chunk = '';
          for (const ch of word) {
            if (font.widthOfTextAtSize(chunk + ch, fontSize) <= maxWidth) {
              chunk += ch;
            } else {
              if (chunk) lines.push(chunk);
              chunk = ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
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

  const [pageW, pageH] = PageSizes.A4; // 595.28 x 841.89 pt
  const [fontRegular, fontBold, fontItalic] = await Promise.all([
    pdfDoc.embedFont(StandardFonts.Helvetica),
    pdfDoc.embedFont(StandardFonts.HelveticaBold),
    pdfDoc.embedFont(StandardFonts.HelveticaOblique),
  ]);

  const logoBytes = loadLogoBytes();
  const logoImage = logoBytes ? await pdfDoc.embedPng(logoBytes).catch(() => null) : null;

  // Warm Ivory, Honey-Gold & Charcoal Luxury Palette
  const gold = rgb(0.76, 0.55, 0.16);
  const darkGold = rgb(0.52, 0.34, 0.07);
  const softGoldHeader = rgb(0.965, 0.933, 0.855);
  const warmIvory = rgb(0.988, 0.976, 0.945);
  const altRowIvory = rgb(0.992, 0.984, 0.965);
  const charcoal = rgb(0.15, 0.12, 0.09);
  const muted = rgb(0.43, 0.39, 0.34);
  const softBorder = rgb(0.88, 0.82, 0.71);
  const emeraldText = rgb(0.08, 0.45, 0.25);
  const emeraldBg = rgb(0.92, 0.97, 0.94);
  const amberBg = rgb(0.99, 0.95, 0.86);
  const rose = rgb(0.72, 0.15, 0.15);
  const roseBg = rgb(0.99, 0.92, 0.92);

  const margin = 38;
  const contentW = pageW - margin * 2;

  const createPage = (isContinuation = false): { page: PDFPage; startY: number } => {
    const p = pdfDoc.addPage([pageW, pageH]);
    // Subtle top & bottom warm gold accent rules
    p.drawRectangle({ x: 0, y: pageH - 6, width: pageW, height: 6, color: gold });
    p.drawRectangle({ x: 0, y: 0, width: pageW, height: 3, color: gold });

    if (isContinuation) {
      p.drawText(
        `${toWinAnsiSafe(settings?.businessName || 'KAMADHENU HONEY FARMS')}  •  Invoice #${toWinAnsiSafe(
          invoice.invoiceNumber
        )} (Continued)`,
        {
          x: margin,
          y: pageH - 28,
          size: 8.5,
          font: fontBold,
          color: darkGold,
        }
      );
      p.drawLine({
        start: { x: margin, y: pageH - 36 },
        end: { x: pageW - margin, y: pageH - 36 },
        thickness: 0.8,
        color: softBorder,
      });
      return { page: p, startY: pageH - 52 };
    }
    return { page: p, startY: pageH - 30 };
  };

  let { page, startY: y } = createPage(false);

  // 1. TWO-COLUMN HEADER
  const businessName = toWinAnsiSafe(settings?.businessName || 'KAMADHENU HONEY FARMS');
  const brandName = toWinAnsiSafe(settings?.brandName || 'KMD Farms');
  const sellerAddr = toWinAnsiSafe(
    settings?.address ||
      'Cholanayakanahalli, Magadi Main Road, Taverekere, Bangalore Urban, Karnataka - 562130'
  );
  const sellerPhone = toWinAnsiSafe(settings?.phone || '+91 9980114675');
  const sellerWebsite = toWinAnsiSafe(settings?.website || 'https://kamadhenuhoneyfarms.in');
  const sellerFssai = toWinAnsiSafe(
    invoice.sellerFssai || settings?.fssaiNumber || '21226010001201'
  );
  const sellerGstin = toWinAnsiSafe(invoice.sellerGstin || settings?.gstin || '');
  const sellerEmail = toWinAnsiSafe(invoice.sellerEmail || settings?.businessEmail || '');

  // Left Column: Logo & Business Identity
  let brandX = margin;
  if (logoImage) {
    page.drawImage(logoImage, { x: margin, y: y - 46, width: 46, height: 46 });
    brandX += 56;
  }

  page.drawText(businessName, {
    x: brandX,
    y: y - 13,
    size: 16.5,
    font: fontBold,
    color: charcoal,
  });
  page.drawText(`${brandName}  •  ${sellerWebsite}`, {
    x: brandX,
    y: y - 27,
    size: 8.5,
    font: fontBold,
    color: darkGold,
  });

  const addrLines = wrapTextLines(sellerAddr, fontRegular, 8.2, 265);
  let leftY = y - 40;
  for (const al of addrLines) {
    page.drawText(al, { x: brandX, y: leftY, size: 8.2, font: fontRegular, color: muted });
    leftY -= 11;
  }
  page.drawText(
    `Phone: ${sellerPhone}${sellerEmail ? `  •  ${sellerEmail}` : ''}`,
    { x: brandX, y: leftY, size: 8.2, font: fontRegular, color: muted }
  );
  leftY -= 12;
  page.drawText(
    `FSSAI Lic. No.: ${sellerFssai}${sellerGstin ? `   •   GSTIN: ${sellerGstin}` : ''}`,
    { x: brandX, y: leftY, size: 8.6, font: fontBold, color: charcoal }
  );

  // Right Column: Invoice Heading, Number, Date, Payment Status Badge
  // Rule 9: Only label "TAX INVOICE" if business is GST-registered (sellerGstin present); otherwise "INVOICE".
  const isGstRegistered = Boolean(sellerGstin);
  const docTitle =
    invoice.documentType === 'ESTIMATE'
      ? 'ESTIMATE / QUOTATION'
      : invoice.documentType === 'DRAFT'
      ? 'DRAFT INVOICE'
      : invoice.documentType === 'CREDIT_NOTE'
      ? 'CREDIT NOTE'
      : isGstRegistered
      ? 'TAX INVOICE'
      : 'INVOICE';

  const titleW = fontBold.widthOfTextAtSize(docTitle, 17);
  page.drawText(docTitle, {
    x: pageW - margin - titleW,
    y: y - 14,
    size: 17,
    font: fontBold,
    color: darkGold,
  });

  const invNumText = toWinAnsiSafe(invoice.invoiceNumber);
  const invNumW = fontBold.widthOfTextAtSize(invNumText, 11.5);
  page.drawText(invNumText, {
    x: pageW - margin - invNumW,
    y: y - 31,
    size: 11.5,
    font: fontBold,
    color: charcoal,
  });

  const dateStr = new Date(invoice.invoiceDate || Date.now()).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const dateText = `Issue Date: ${dateStr}`;
  const dateW = fontRegular.widthOfTextAtSize(dateText, 8.6);
  page.drawText(dateText, {
    x: pageW - margin - dateW,
    y: y - 45,
    size: 8.6,
    font: fontRegular,
    color: muted,
  });

  const statusText = `${invoice.paymentStatus}`;
  const pillFontSize = 8;
  const pillW = fontBold.widthOfTextAtSize(statusText, pillFontSize) + 16;
  const pillH = 17;
  const pillX = pageW - margin - pillW;
  const pillY = y - 68;
  const isPaidBadge = invoice.paymentStatus === 'PAID';
  const isCancelledBadge = invoice.status === 'CANCELLED' || invoice.status === 'VOID';

  page.drawRectangle({
    x: pillX,
    y: pillY,
    width: pillW,
    height: pillH,
    color: isCancelledBadge ? roseBg : isPaidBadge ? emeraldBg : amberBg,
    borderColor: isCancelledBadge ? rose : isPaidBadge ? emeraldText : gold,
    borderWidth: 0.7,
  });
  page.drawText(statusText, {
    x: pillX + 8,
    y: pillY + 5.5,
    size: pillFontSize,
    font: fontBold,
    color: isCancelledBadge ? rose : isPaidBadge ? emeraldText : darkGold,
  });

  y = Math.min(leftY, pillY) - 14;

  // Thin elegant gold divider underneath header
  page.drawLine({
    start: { x: margin, y },
    end: { x: pageW - margin, y },
    thickness: 1.1,
    color: gold,
  });
  y -= 16;

  if (invoice.status === 'CANCELLED' || invoice.status === 'VOID') {
    page.drawRectangle({
      x: margin,
      y: y - 22,
      width: contentW,
      height: 22,
      color: roseBg,
      borderColor: rose,
      borderWidth: 0.9,
    });
    page.drawText(
      `DOCUMENT ${invoice.status}${invoice.cancelReason ? `: ${toWinAnsiSafe(invoice.cancelReason)}` : ''}`,
      { x: margin + 10, y: y - 14, size: 8.5, font: fontBold, color: rose }
    );
    y -= 30;
  }

  // 2. CUSTOMER INFORMATION CARDS (Light Ivory, Clean Spacing, Prominent Name)
  const colGap = 16;
  const colW = (contentW - colGap) / 2;
  const cardPad = 12;

  const billingAddrLines = wrapTextLines(invoice.billingAddress || '', fontRegular, 8.8, colW - cardPad * 2);
  const billingMeta = [
    `${toWinAnsiSafe(invoice.customerCity)}, ${toWinAnsiSafe(invoice.customerState)} - ${toWinAnsiSafe(invoice.customerPincode)}`,
    `Phone: +91 ${toWinAnsiSafe(invoice.customerMobile)}`,
    ...(invoice.customerEmail ? [`Email: ${toWinAnsiSafe(invoice.customerEmail)}`] : []),
    ...(invoice.customerGstin ? [`GSTIN: ${toWinAnsiSafe(invoice.customerGstin)}`] : []),
  ];

  const deliveryText = invoice.deliveryAddress || invoice.billingAddress || '';
  const deliveryAddrLines = wrapTextLines(deliveryText, fontRegular, 8.8, colW - cardPad * 2);
  const deliveryMeta = [
    `${toWinAnsiSafe(invoice.customerCity)}, ${toWinAnsiSafe(invoice.customerState)} - ${toWinAnsiSafe(invoice.customerPincode)}`,
    `Phone: +91 ${toWinAnsiSafe(invoice.customerMobile)}`,
  ];

  const lineH = 12.5;
  const maxLines = Math.max(
    billingAddrLines.length + billingMeta.length,
    deliveryAddrLines.length + deliveryMeta.length
  );
  const custBoxH = 42 + maxLines * lineH;

  page.drawRectangle({
    x: margin,
    y: y - custBoxH,
    width: colW,
    height: custBoxH,
    color: warmIvory,
    borderColor: softBorder,
    borderWidth: 0.6,
  });
  page.drawRectangle({
    x: margin + colW + colGap,
    y: y - custBoxH,
    width: colW,
    height: custBoxH,
    color: warmIvory,
    borderColor: softBorder,
    borderWidth: 0.6,
  });

  page.drawText('BILLED TO', {
    x: margin + cardPad,
    y: y - 15,
    size: 7.8,
    font: fontBold,
    color: darkGold,
  });
  page.drawText('DELIVERY ADDRESS', {
    x: margin + colW + colGap + cardPad,
    y: y - 15,
    size: 7.8,
    font: fontBold,
    color: darkGold,
  });

  const custName = toWinAnsiSafe(invoice.customerName);
  page.drawText(custName, {
    x: margin + cardPad,
    y: y - 30,
    size: 10.5,
    font: fontBold,
    color: charcoal,
  });
  page.drawText(custName, {
    x: margin + colW + colGap + cardPad,
    y: y - 30,
    size: 10.5,
    font: fontBold,
    color: charcoal,
  });

  let by = y - 44;
  for (const line of [...billingAddrLines, ...billingMeta]) {
    page.drawText(line, {
      x: margin + cardPad,
      y: by,
      size: 8.7,
      font: line.startsWith('Phone:') ? fontBold : fontRegular,
      color: line.startsWith('Phone:') ? charcoal : muted,
    });
    by -= lineH;
  }

  let dy = y - 44;
  for (const line of [...deliveryAddrLines, ...deliveryMeta]) {
    page.drawText(line, {
      x: margin + colW + colGap + cardPad,
      y: dy,
      size: 8.7,
      font: line.startsWith('Phone:') ? fontBold : fontRegular,
      color: line.startsWith('Phone:') ? charcoal : muted,
    });
    dy -= lineH;
  }

  y -= custBoxH + 18;

  // 3. PRODUCT DETAILS TABLE (Subtle Gold Header, Light Alternating Rows)
  const cols = {
    num: margin + 10,
    item: margin + 30,
    qtyRight: margin + 302,
    unit: margin + 318,
    rateRight: margin + 432,
    amtRight: pageW - margin - 10,
  };

  const drawTableHeader = (currY: number) => {
    const h = 24;
    page.drawRectangle({
      x: margin,
      y: currY - h,
      width: contentW,
      height: h,
      color: softGoldHeader,
    });
    page.drawLine({
      start: { x: margin, y: currY - h },
      end: { x: pageW - margin, y: currY - h },
      thickness: 1,
      color: gold,
    });
    page.drawText('#', { x: cols.num, y: currY - 15.5, size: 8, font: fontBold, color: darkGold });
    page.drawText('PRODUCT & DESCRIPTION', {
      x: cols.item,
      y: currY - 15.5,
      size: 8,
      font: fontBold,
      color: darkGold,
    });
    const qtyLbl = 'QTY';
    page.drawText(qtyLbl, {
      x: cols.qtyRight - fontBold.widthOfTextAtSize(qtyLbl, 8),
      y: currY - 15.5,
      size: 8,
      font: fontBold,
      color: darkGold,
    });
    page.drawText('UNIT', { x: cols.unit, y: currY - 15.5, size: 8, font: fontBold, color: darkGold });
    const rateLbl = 'RATE';
    page.drawText(rateLbl, {
      x: cols.rateRight - fontBold.widthOfTextAtSize(rateLbl, 8),
      y: currY - 15.5,
      size: 8,
      font: fontBold,
      color: darkGold,
    });
    const amtLbl = 'AMOUNT';
    page.drawText(amtLbl, {
      x: cols.amtRight - fontBold.widthOfTextAtSize(amtLbl, 8),
      y: currY - 15.5,
      size: 8,
      font: fontBold,
      color: darkGold,
    });
    return currY - h;
  };

  y = drawTableHeader(y);

  const items = Array.isArray(invoice.items) ? invoice.items : [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const descLines = it.description
      ? wrapTextLines(it.description, fontRegular, 8, 226)
      : [];
    const rowH = 26 + descLines.length * 11;

    if (y - rowH < margin + 70) {
      ({ page, startY: y } = createPage(true));
      y = drawTableHeader(y);
    }

    if (i % 2 === 1) {
      page.drawRectangle({
        x: margin,
        y: y - rowH,
        width: contentW,
        height: rowH,
        color: altRowIvory,
      });
    }
    page.drawLine({
      start: { x: margin, y: y - rowH },
      end: { x: pageW - margin, y: y - rowH },
      thickness: 0.5,
      color: softBorder,
    });

    page.drawText(String(i + 1), { x: cols.num, y: y - 16, size: 8.8, font: fontRegular, color: muted });
    page.drawText(toWinAnsiSafe(it.productName), {
      x: cols.item,
      y: y - 16,
      size: 9.5,
      font: fontBold,
      color: charcoal,
    });

    let descY = y - 28;
    for (const dl of descLines) {
      page.drawText(dl, { x: cols.item, y: descY, size: 8, font: fontRegular, color: muted });
      descY -= 11;
    }

    const qtyStr = String(it.quantity);
    page.drawText(qtyStr, {
      x: cols.qtyRight - fontRegular.widthOfTextAtSize(qtyStr, 9),
      y: y - 16,
      size: 9,
      font: fontRegular,
      color: charcoal,
    });
    page.drawText(toWinAnsiSafe(it.unit), {
      x: cols.unit,
      y: y - 16,
      size: 8.8,
      font: fontRegular,
      color: muted,
    });
    const rateStr = it.unit === 'gram' ? `${formatInr(it.unitPrice)}/kg` : formatInr(it.unitPrice);
    page.drawText(rateStr, {
      x: cols.rateRight - fontRegular.widthOfTextAtSize(rateStr, 9),
      y: y - 16,
      size: 9,
      font: fontRegular,
      color: charcoal,
    });
    const lineTotalStr = formatInr(it.lineTotal);
    page.drawText(lineTotalStr, {
      x: cols.amtRight - fontBold.widthOfTextAtSize(lineTotalStr, 9.2),
      y: y - 16,
      size: 9.2,
      font: fontBold,
      color: charcoal,
    });

    y -= rowH;
  }

  y -= 20;

  // Estimate height needed for Summary + Payment + Footer so it flows cleanly without orphan footer
  const summaryRows: Array<{ label: string; value: string; isDiscount?: boolean }> = [
    { label: 'Subtotal', value: formatInr(invoice.subtotal) },
  ];
  if (Number(invoice.discount) > 0) {
    summaryRows.push({
      label: 'Discount',
      value: `- ${formatInr(invoice.discount)}`,
      isDiscount: true,
    });
  }
  if (Number(invoice.deliveryCharges) > 0) {
    summaryRows.push({
      label: 'Delivery Charges',
      value: formatInr(invoice.deliveryCharges),
    });
  }
  if (Number(invoice.totalTaxAmount) > 0) {
    const modeTag = invoice.taxMode === 'INCLUSIVE' ? ' (Incl.)' : '';
    if (Number(invoice.cgstAmount) > 0) {
      summaryRows.push({
        label: `CGST (${invoice.gstRate / 2}%)${modeTag}`,
        value: formatInr(invoice.cgstAmount),
      });
      summaryRows.push({
        label: `SGST (${invoice.gstRate / 2}%)${modeTag}`,
        value: formatInr(invoice.sgstAmount),
      });
    } else if (Number(invoice.igstAmount) > 0) {
      summaryRows.push({
        label: `IGST (${invoice.gstRate}%)${modeTag}`,
        value: formatInr(invoice.igstAmount),
      });
    }
  }

  const upiId = toWinAnsiSafe(invoice.sellerUpiId || settings?.upiId || '');
  const bankDetails = toWinAnsiSafe(invoice.sellerBankDetails || '');
  const paymentNotes = toWinAnsiSafe(invoice.notes || '');
  const summaryBlockH = summaryRows.length * 16 + 44;
  const neededLowerH = summaryBlockH + 145;

  if (y - neededLowerH < margin) {
    ({ page, startY: y } = createPage(true));
  }

  // 4. AMOUNT SUMMARY (Right) & AMOUNT IN WORDS + OPTIONAL PAYMENT INFO (Left)
  const summaryW = 232;
  const summaryX = pageW - margin - summaryW;
  const leftW = summaryX - margin - 24;

  // Left: Amount in Words
  let leftBlockY = y;
  page.drawText('AMOUNT IN WORDS', {
    x: margin,
    y: leftBlockY,
    size: 7.8,
    font: fontBold,
    color: darkGold,
  });
  leftBlockY -= 13;
  for (const wl of wrapTextLines(invoice.amountInWords, fontBold, 9.2, leftW)) {
    page.drawText(wl, { x: margin, y: leftBlockY, size: 9.2, font: fontBold, color: charcoal });
    leftBlockY -= 13;
  }

  // Left: Optional Payment Information (only configured details)
  leftBlockY -= 10;
  const hasPayInfo = Boolean(upiId || bankDetails || paymentNotes);
  if (hasPayInfo) {
    page.drawText('PAYMENT INFORMATION', {
      x: margin,
      y: leftBlockY,
      size: 7.8,
      font: fontBold,
      color: darkGold,
    });
    leftBlockY -= 13;
    page.drawText(`Status: ${invoice.paymentStatus}`, {
      x: margin,
      y: leftBlockY,
      size: 8.5,
      font: fontBold,
      color: charcoal,
    });
    leftBlockY -= 12;
    if (upiId) {
      page.drawText(`UPI ID: ${upiId}`, {
        x: margin,
        y: leftBlockY,
        size: 8.5,
        font: fontRegular,
        color: charcoal,
      });
      leftBlockY -= 12;
    }
    if (bankDetails) {
      for (const bl of wrapTextLines(bankDetails, fontRegular, 8.2, leftW)) {
        page.drawText(bl, { x: margin, y: leftBlockY, size: 8.2, font: fontRegular, color: muted });
        leftBlockY -= 11;
      }
    }
    if (paymentNotes) {
      for (const nl of wrapTextLines(`Note: ${paymentNotes}`, fontItalic, 8.2, leftW)) {
        page.drawText(nl, { x: margin, y: leftBlockY, size: 8.2, font: fontItalic, color: muted });
        leftBlockY -= 11;
      }
    }
  }

  // Right: Calculation Rows + Strong TOTAL PAYABLE Card
  let sy = y;
  for (const row of summaryRows) {
    page.drawText(row.label, {
      x: summaryX + 4,
      y: sy,
      size: 9,
      font: fontRegular,
      color: muted,
    });
    page.drawText(row.value, {
      x: pageW - margin - 4 - fontRegular.widthOfTextAtSize(row.value, 9),
      y: sy,
      size: 9,
      font: fontRegular,
      color: row.isDiscount ? emeraldText : charcoal,
    });
    sy -= 16;
  }

  sy -= 4;
  const totalBoxH = 34;
  page.drawRectangle({
    x: summaryX,
    y: sy - totalBoxH + 10,
    width: summaryW,
    height: totalBoxH,
    color: softGoldHeader,
    borderColor: gold,
    borderWidth: 1.4,
  });
  page.drawText('TOTAL PAYABLE', {
    x: summaryX + 10,
    y: sy - 11,
    size: 10,
    font: fontBold,
    color: darkGold,
  });
  const totalStr = formatInr(invoice.totalAmount);
  page.drawText(totalStr, {
    x: pageW - margin - 10 - fontBold.widthOfTextAtSize(totalStr, 13),
    y: sy - 12,
    size: 13,
    font: fontBold,
    color: charcoal,
  });

  // 5. NATURAL FOOTER & AUTHORIZED SIGNATURE (No giant middle empty space!)
  const contentBottomY = Math.min(leftBlockY, sy - totalBoxH);
  const footerStartY = contentBottomY - 26;

  page.drawLine({
    start: { x: margin, y: footerStartY },
    end: { x: pageW - margin, y: footerStartY },
    thickness: 0.8,
    color: softBorder,
  });

  const termsText = toWinAnsiSafe(
    invoice.terms ||
      '1. Pure & natural farm honey. Store in a cool, dry place away from direct sunlight.\n2. Subject to Bengaluru jurisdiction.'
  );
  page.drawText('TERMS & CONDITIONS', {
    x: margin,
    y: footerStartY - 15,
    size: 7.8,
    font: fontBold,
    color: darkGold,
  });
  let ty = footerStartY - 27;
  for (const tl of wrapTextLines(termsText, fontRegular, 7.8, 310).slice(0, 3)) {
    page.drawText(tl, { x: margin, y: ty, size: 7.8, font: fontRegular, color: muted });
    ty -= 10.5;
  }

  // Right: Authorized Signatory
  const sigLabel = `For ${businessName}`;
  page.drawText(sigLabel, {
    x: pageW - margin - fontBold.widthOfTextAtSize(sigLabel, 8.8),
    y: footerStartY - 15,
    size: 8.8,
    font: fontBold,
    color: charcoal,
  });
  page.drawLine({
    start: { x: pageW - margin - 145, y: footerStartY - 46 },
    end: { x: pageW - margin, y: footerStartY - 46 },
    thickness: 0.8,
    color: muted,
  });
  const authText = 'Authorized Signatory';
  page.drawText(authText, {
    x: pageW - margin - fontRegular.widthOfTextAtSize(authText, 8),
    y: footerStartY - 58,
    size: 8,
    font: fontRegular,
    color: muted,
  });

  // Closing thank-you line
  const closingText = 'Thank you for choosing KMD Farms.';
  const closingW = fontItalic.widthOfTextAtSize(closingText, 9.2);
  page.drawText(closingText, {
    x: (pageW - closingW) / 2,
    y: Math.min(ty, footerStartY - 68) - 14,
    size: 9.2,
    font: fontItalic,
    color: darkGold,
  });

  return pdfDoc.save();
}
