import fs from 'fs';
import path from 'path';
import { PDFDocument, PageSizes, StandardFonts, rgb, PDFFont } from 'pdf-lib';
import QRCode from 'qrcode';
import bwipjs from 'bwip-js';
import { computeOrderPaymentSummary } from '@/lib/shippingLabelToken';

export type ShippingLabelFormat = 'a4' | '4x6';

export interface BusinessSenderInfo {
  name: string;
  address: string;
  contactNumber: string;
}

export function getBusinessSenderInfo(): BusinessSenderInfo {
  const rawPhone =
    process.env.BUSINESS_SENDER_PHONE?.trim() ||
    process.env.OWNER_WHATSAPP_NUMBER?.trim() ||
    '919980114675';
  const formattedPhone = rawPhone.startsWith('+')
    ? rawPhone
    : rawPhone.startsWith('91') && rawPhone.length === 12
    ? `+91 ${rawPhone.slice(2)}`
    : rawPhone;

  return {
    name: process.env.BUSINESS_SENDER_NAME?.trim() || 'Kamadhenu Honey Farms',
    address:
      process.env.BUSINESS_SENDER_ADDRESS?.trim() ||
      'Cholanayakanahalli, Magadi Main Road, Taverekere, Bangalore Urban, KA - 562130',
    contactNumber: formattedPhone,
  };
}

function toWinAnsiSafe(input: string): string {
  return String(input || '')
    .replace(/₹/g, 'Rs.')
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
        // Handle single very long unbroken tokens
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

function loadLogoBytes(): Uint8Array | null {
  const candidates = [
    path.join(process.cwd(), 'public', 'icon.png'),
    path.join(process.cwd(), 'public', 'apple-icon.png'),
    path.join(process.cwd(), 'public', 'favicon-48x48.png'),
  ];
  for (const filePath of candidates) {
    try {
      if (fs.existsSync(filePath)) {
        return new Uint8Array(fs.readFileSync(filePath));
      }
    } catch {
      // ignore
    }
  }
  return null;
}

export async function generateShippingLabelPdf(params: {
  order: any;
  qrUrl: string;
  format: ShippingLabelFormat;
}): Promise<Uint8Array> {
  const { order, qrUrl, format } = params;
  const sender = getBusinessSenderInfo();
  const paymentSummary = computeOrderPaymentSummary(order);

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`Shipping Label - ${order.orderNumber}`);
  pdfDoc.setCreator('Kamadhenu Honey Farms');

  const isA4 = format === 'a4';
  const [pageW, pageH] = isA4 ? PageSizes.A4 : [288, 432]; // 4x6 in = 288x432 pt
  const page = pdfDoc.addPage([pageW, pageH]);

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const black = rgb(0.06, 0.06, 0.06);
  const muted = rgb(0.32, 0.32, 0.32);
  const white = rgb(1, 1, 1);

  const margin = isA4 ? 28 : 12;
  const boxX = margin;
  const boxW = pageW - margin * 2;
  const boxTop = pageH - margin;
  const boxBottom = margin;
  const boxH = boxTop - boxBottom;

  // Outer B&W Shipping Label Frame
  page.drawRectangle({
    x: boxX,
    y: boxBottom,
    width: boxW,
    height: boxH,
    borderColor: black,
    borderWidth: isA4 ? 1.8 : 1.4,
    color: white,
  });

  // Generate QR PNG + Scannable Code 128 Barcode PNG
  const qrPngBuffer = await QRCode.toBuffer(qrUrl, {
    type: 'png',
    width: isA4 ? 260 : 180,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: '#000000', light: '#FFFFFF' },
  });
  const qrImage = await pdfDoc.embedPng(qrPngBuffer);

  const barcodeBuffer = await bwipjs.toBuffer({
    bcid: 'code128',
    text: String(order.orderNumber || 'KHF-ORDER'),
    scale: 2,
    height: 10,
    includetext: false,
    backgroundcolor: 'FFFFFF',
    barcolor: '000000',
  });
  const barcodeImage = await pdfDoc.embedPng(barcodeBuffer);

  const logoBytes = loadLogoBytes();
  const logoImage = logoBytes ? await pdfDoc.embedPng(logoBytes).catch(() => null) : null;

  const pad = isA4 ? 14 : 9;
  let y = boxTop;

  // 1. HEADER BAND (Brand + Order ID + Payment Mode Badge)
  const headerH = isA4 ? 62 : 44;
  y -= headerH;
  page.drawLine({
    start: { x: boxX, y },
    end: { x: boxX + boxW, y },
    thickness: isA4 ? 1.5 : 1.2,
    color: black,
  });

  let brandX = boxX + pad;
  if (logoImage) {
    const logoSize = isA4 ? 36 : 26;
    page.drawImage(logoImage, {
      x: brandX,
      y: y + (headerH - logoSize) / 2,
      width: logoSize,
      height: logoSize,
    });
    brandX += logoSize + (isA4 ? 10 : 6);
  }

  page.drawText(sender.name.toUpperCase(), {
    x: brandX,
    y: y + headerH - (isA4 ? 24 : 17),
    size: isA4 ? 14 : 9.5,
    font: fontBold,
    color: black,
  });
  page.drawText('PURE RAW HONEY • TRUSTED SINCE 2016', {
    x: brandX,
    y: y + (isA4 ? 16 : 10),
    size: isA4 ? 8 : 5.8,
    font: fontRegular,
    color: muted,
  });

  const badgeText = paymentSummary.isCodSplit
    ? paymentSummary.remainingBalance > 0
      ? '50% ADV + 50% UPI'
      : 'FULLY PAID (UPI)'
    : 'PREPAID';
  const badgeFontSize = isA4 ? 10 : 7;
  const badgeW = fontBold.widthOfTextAtSize(badgeText, badgeFontSize) + (isA4 ? 18 : 10);
  const badgeH = isA4 ? 24 : 16;
  const badgeX = boxX + boxW - pad - badgeW;
  const badgeY = y + (headerH - badgeH) / 2;

  page.drawRectangle({
    x: badgeX,
    y: badgeY,
    width: badgeW,
    height: badgeH,
    color: black,
  });
  page.drawText(badgeText, {
    x: badgeX + (isA4 ? 9 : 5),
    y: badgeY + (isA4 ? 7.5 : 5),
    size: badgeFontSize,
    font: fontBold,
    color: white,
  });

  // 2. SHIP TO SECTION (Prominent Customer Name, Multiline Address, City/State/PIN, Mobile)
  const recipientName =
    order.shippingAddress?.recipientName || order.customer?.name || 'Customer';
  const recipientMobile =
    order.shippingAddress?.mobileNumber || order.customer?.mobile || '';
  const addrParts = [
    order.shippingAddress?.addressLine1,
    order.shippingAddress?.addressLine2,
    order.shippingAddress?.area,
    order.shippingAddress?.landmark ? `Landmark: ${order.shippingAddress.landmark}` : '',
  ]
    .filter(Boolean)
    .join(', ');
  const cityStatePin = `${order.shippingAddress?.city || ''}, ${
    order.shippingAddress?.state || ''
  } - ${order.shippingAddress?.pincode || ''}`;

  const nameFontSize = isA4 ? 16 : 11.5;
  const addrFontSize = isA4 ? 11.5 : 8.2;
  const nameLines = wrapTextLines(recipientName, fontBold, nameFontSize, boxW - pad * 2);
  const addrLines = wrapTextLines(addrParts, fontRegular, addrFontSize, boxW - pad * 2);
  const cityLines = wrapTextLines(cityStatePin, fontBold, addrFontSize, boxW - pad * 2);

  const lineGapName = isA4 ? 19 : 13.5;
  const lineGapAddr = isA4 ? 15 : 10.5;
  const shipToContentH =
    (isA4 ? 22 : 14) +
    nameLines.length * lineGapName +
    addrLines.length * lineGapAddr +
    cityLines.length * lineGapAddr +
    (isA4 ? 26 : 18);

  y -= shipToContentH;
  page.drawLine({
    start: { x: boxX, y },
    end: { x: boxX + boxW, y },
    thickness: isA4 ? 1.5 : 1.2,
    color: black,
  });

  let cursorY = y + shipToContentH - (isA4 ? 16 : 11);
  page.drawText('SHIP TO:', {
    x: boxX + pad,
    y: cursorY,
    size: isA4 ? 9 : 6.8,
    font: fontBold,
    color: muted,
  });
  cursorY -= isA4 ? 18 : 13;

  for (const nl of nameLines) {
    page.drawText(nl, { x: boxX + pad, y: cursorY, size: nameFontSize, font: fontBold, color: black });
    cursorY -= lineGapName;
  }
  for (const al of addrLines) {
    page.drawText(al, { x: boxX + pad, y: cursorY, size: addrFontSize, font: fontRegular, color: black });
    cursorY -= lineGapAddr;
  }
  for (const cl of cityLines) {
    page.drawText(cl, { x: boxX + pad, y: cursorY, size: addrFontSize, font: fontBold, color: black });
    cursorY -= lineGapAddr;
  }

  cursorY -= isA4 ? 3 : 1;
  page.drawText(`MOBILE: ${recipientMobile ? `+91 ${recipientMobile}` : 'N/A'}`, {
    x: boxX + pad,
    y: cursorY,
    size: isA4 ? 12 : 8.8,
    font: fontBold,
    color: black,
  });

  // 3. QR CODE + ORDER METADATA + BARCODE BAND
  const qrSize = isA4 ? 126 : 86;
  const qrSectionH = isA4 ? 156 : 106;
  y -= qrSectionH;
  page.drawLine({
    start: { x: boxX, y },
    end: { x: boxX + boxW, y },
    thickness: isA4 ? 1.5 : 1.2,
    color: black,
  });

  const leftColW = boxW - qrSize - pad * 3;
  // Vertical divider before QR
  page.drawLine({
    start: { x: boxX + pad + leftColW + pad / 2, y },
    end: { x: boxX + pad + leftColW + pad / 2, y: y + qrSectionH },
    thickness: 1,
    color: black,
  });

  // Draw QR on right
  const qrX = boxX + boxW - pad - qrSize;
  const qrY = y + (qrSectionH - qrSize) / 2 + (isA4 ? 6 : 4);
  page.drawImage(qrImage, { x: qrX, y: qrY, width: qrSize, height: qrSize });
  const scanCaption = 'SCAN FOR ORDER STATUS';
  const capSize = isA4 ? 7 : 5.2;
  const capW = fontBold.widthOfTextAtSize(scanCaption, capSize);
  page.drawText(scanCaption, {
    x: qrX + (qrSize - capW) / 2,
    y: y + (isA4 ? 7 : 4),
    size: capSize,
    font: fontBold,
    color: black,
  });

  // Draw Order ID, Weight, Date, & Code 128 Barcode on left
  const items = Array.isArray(order.items) ? order.items : [];
  const totalWeightKg = items.reduce(
    (sum: number, item: any) =>
      sum + (Number(item.weightKg) || 0.5) * (Number(item.quantity) || 1),
    0
  );
  const weightText = `${totalWeightKg.toFixed(2)} kg`;
  const latestShipment = (order.shipments && order.shipments[0]) || null;

  let metaY = y + qrSectionH - (isA4 ? 18 : 13);
  page.drawText(`ORDER ID: ${order.orderNumber}`, {
    x: boxX + pad,
    y: metaY,
    size: isA4 ? 12 : 8.5,
    font: fontBold,
    color: black,
  });
  metaY -= isA4 ? 16 : 11;
  page.drawText(`PACKAGE WEIGHT: ${weightText}   •   ITEMS: ${items.reduce((s: number, i: any) => s + (Number(i.quantity) || 1), 0)}`, {
    x: boxX + pad,
    y: metaY,
    size: isA4 ? 9.5 : 6.8,
    font: fontRegular,
    color: black,
  });
  metaY -= isA4 ? 14 : 10;
  page.drawText(
    `COURIER: ${latestShipment?.courierProvider || 'Standard Courier'}${
      latestShipment?.trackingNumber ? ` (${latestShipment.trackingNumber})` : ''
    }`,
    {
      x: boxX + pad,
      y: metaY,
      size: isA4 ? 9 : 6.4,
      font: fontRegular,
      color: muted,
    }
  );

  // Real Code 128 Barcode
  const bcW = Math.min(leftColW, isA4 ? 260 : 152);
  const bcH = isA4 ? 42 : 28;
  page.drawImage(barcodeImage, {
    x: boxX + pad,
    y: y + (isA4 ? 22 : 14),
    width: bcW,
    height: bcH,
  });
  page.drawText(order.orderNumber, {
    x: boxX + pad,
    y: y + (isA4 ? 10 : 5.5),
    size: isA4 ? 8 : 5.8,
    font: fontRegular,
    color: black,
  });

  // 4. PAYMENT / COURIER INSTRUCTION BANNER (if 50% Advance + 50% After Dispatch)
  if (paymentSummary.isCodSplit) {
    const noticeH = isA4 ? 32 : 22;
    y -= noticeH;
    page.drawLine({
      start: { x: boxX, y },
      end: { x: boxX + boxW, y },
      thickness: 1,
      color: black,
    });
    const noticeText =
      paymentSummary.remainingBalance > 0
        ? `DO NOT COLLECT CASH/PAYMENT AT DOORSTEP • REMAINING Rs.${paymentSummary.remainingBalance} VIA KMD UPI AFTER DISPATCH`
        : '100% PAID (50% CASHFREE + 50% VERIFIED UPI) • DO NOT COLLECT PAYMENT';
    const noticeLines = wrapTextLines(noticeText, fontBold, isA4 ? 8.5 : 5.8, boxW - pad * 2);
    let ny = y + noticeH - (isA4 ? 13 : 9);
    for (const nl of noticeLines.slice(0, 2)) {
      page.drawText(nl, { x: boxX + pad, y: ny, size: isA4 ? 8.5 : 5.8, font: fontBold, color: black });
      ny -= isA4 ? 11 : 8;
    }
  }

  // 5. FROM SECTION (Bottom reserved height, computed before Products)
  const fromFontSize = isA4 ? 9 : 6.5;
  const fromAddrLines = wrapTextLines(
    `${sender.name}, ${sender.address} | Contact: ${sender.contactNumber}`,
    fontRegular,
    fromFontSize,
    boxW - pad * 2
  );
  const fromH = (isA4 ? 26 : 18) + fromAddrLines.length * (isA4 ? 12 : 8.5);
  const productsTopY = y;
  const productsBottomY = boxBottom + fromH;
  const productsAvailH = Math.max(40, productsTopY - productsBottomY);

  // Draw FROM divider
  page.drawLine({
    start: { x: boxX, y: productsBottomY },
    end: { x: boxX + boxW, y: productsBottomY },
    thickness: isA4 ? 1.5 : 1.2,
    color: black,
  });

  // 6. PRODUCT & QUANTITY DETAILS
  let prodY = productsTopY - (isA4 ? 16 : 11);
  page.drawText('PACKAGE CONTENTS:', {
    x: boxX + pad,
    y: prodY,
    size: isA4 ? 9 : 6.8,
    font: fontBold,
    color: muted,
  });
  prodY -= isA4 ? 15 : 10;

  const prodFontSize = isA4 ? 9.8 : 7;
  const prodLineGap = isA4 ? 13 : 9.2;
  const maxProdLines = Math.floor((productsAvailH - (isA4 ? 28 : 18)) / prodLineGap);
  let renderedLines = 0;

  for (let idx = 0; idx < items.length; idx++) {
    const it = items[idx];
    const lineStr = `${idx + 1}. ${it.productNameSnapshot || 'Honey'} (${it.weightVariant || 'Std'})  ×  ${it.quantity || 1}`;
    const wrapped = wrapTextLines(lineStr, fontRegular, prodFontSize, boxW - pad * 2);
    for (const wl of wrapped) {
      if (renderedLines >= maxProdLines - 1 && idx < items.length - 1) {
        page.drawText(`+ ${items.length - idx} more item(s)...`, {
          x: boxX + pad,
          y: prodY,
          size: prodFontSize,
          font: fontBold,
          color: muted,
        });
        renderedLines = maxProdLines;
        break;
      }
      if (renderedLines >= maxProdLines) break;
      page.drawText(wl, {
        x: boxX + pad,
        y: prodY,
        size: prodFontSize,
        font: fontRegular,
        color: black,
      });
      prodY -= prodLineGap;
      renderedLines++;
    }
    if (renderedLines >= maxProdLines) break;
  }

  // Render FROM section at bottom
  let fromY = productsBottomY - (isA4 ? 15 : 11);
  page.drawText('FROM (RETURN ADDRESS):', {
    x: boxX + pad,
    y: fromY,
    size: isA4 ? 8.5 : 6.2,
    font: fontBold,
    color: muted,
  });
  fromY -= isA4 ? 13 : 9;
  for (const fl of fromAddrLines) {
    page.drawText(fl, {
      x: boxX + pad,
      y: fromY,
      size: fromFontSize,
      font: fontRegular,
      color: black,
    });
    fromY -= isA4 ? 12 : 8.5;
  }

  return pdfDoc.save();
}
