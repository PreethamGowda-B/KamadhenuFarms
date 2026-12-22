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
      'Cholanayakanahalli, Magadi Main Road, Taverekere, Bangalore Urban, Karnataka - 562130',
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

export async function generateShippingLabelPdf(params: {
  order: any;
  qrUrl: string;
  format: ShippingLabelFormat;
}): Promise<Uint8Array> {
  const { order, qrUrl, format } = params;
  const sender = getBusinessSenderInfo();
  const paymentSummary = computeOrderPaymentSummary(order);

  const isA4 = format === 'a4';

  // Generate PDF doc, fonts, QR PNG (with quiet-zone margin), & Code 128 Barcode PNG in parallel
  const [pdfDoc, qrPngBuffer, barcodeBuffer] = await Promise.all([
    PDFDocument.create(),
    QRCode.toBuffer(qrUrl, {
      type: 'png',
      width: isA4 ? 240 : 170,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#000000', light: '#FFFFFF' },
    }),
    bwipjs.toBuffer({
      bcid: 'code128',
      text: String(order.orderNumber || 'KHF-ORDER'),
      scale: 2,
      height: 11,
      includetext: false,
      backgroundcolor: 'FFFFFF',
      barcolor: '000000',
    }),
  ]);

  pdfDoc.setTitle(`Shipping Label - ${order.orderNumber}`);
  pdfDoc.setCreator('Kamadhenu Honey Farms');

  const [pageW, pageH] = isA4 ? PageSizes.A4 : [288, 432]; // 4x6 in = 288x432 pt
  const page = pdfDoc.addPage([pageW, pageH]);

  const [fontRegular, fontBold, qrImage, barcodeImage] = await Promise.all([
    pdfDoc.embedFont(StandardFonts.Helvetica),
    pdfDoc.embedFont(StandardFonts.HelveticaBold),
    pdfDoc.embedPng(qrPngBuffer),
    pdfDoc.embedPng(barcodeBuffer),
  ]);

  const black = rgb(0.06, 0.06, 0.06);
  const muted = rgb(0.32, 0.32, 0.32);
  const white = rgb(1, 1, 1);

  const margin = isA4 ? 28 : 12;
  const boxX = margin;
  const boxW = pageW - margin * 2;
  const boxTop = pageH - margin;
  const minBoxBottom = margin;

  const logoBytes = loadLogoBytes();
  const logoImage = logoBytes ? await pdfDoc.embedPng(logoBytes).catch(() => null) : null;

  const pad = isA4 ? 16 : 9;
  let y = boxTop;

  // 1. HEADER BAND (Brand + Order Payment Badge)
  const headerH = isA4 ? 62 : 44;
  y -= headerH;

  let brandX = boxX + pad;
  if (logoImage) {
    const logoSize = isA4 ? 38 : 26;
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

  // 2. SHIP TO SECTION (Prominent Customer Name, Clean Multi-line Address, Deduplicated City/PIN, Mobile)
  const recipientName =
    order.shippingAddress?.recipientName || order.customer?.name || 'Customer';
  const recipientMobile =
    order.shippingAddress?.mobileNumber || order.customer?.mobile || '';

  const city = String(order.shippingAddress?.city || '').trim();
  const state = String(order.shippingAddress?.state || '').trim();
  const pincode = String(order.shippingAddress?.pincode || '').trim();
  const cityStatePin = [
    [city, state].filter(Boolean).join(', '),
    pincode,
  ]
    .filter(Boolean)
    .join(' - ');

  // Build neat multi-line address without repeating bare city/state/pincode
  const rawSegments = [
    order.shippingAddress?.addressLine1,
    order.shippingAddress?.addressLine2,
    order.shippingAddress?.area,
    order.shippingAddress?.landmark ? `Landmark: ${order.shippingAddress.landmark}` : '',
  ]
    .map((s) => String(s || '').trim())
    .filter(Boolean);

  const seenSegs = new Set<string>();
  const dedupedSegments: string[] = [];
  for (const seg of rawSegments) {
    const norm = seg.toLowerCase();
    const isJustCityOrPin =
      (city && norm === city.toLowerCase()) ||
      (pincode && norm === pincode.toLowerCase()) ||
      (cityStatePin && norm === cityStatePin.toLowerCase());
    if (!isJustCityOrPin && !seenSegs.has(norm)) {
      seenSegs.add(norm);
      dedupedSegments.push(seg);
    }
  }

  const nameFontSize = isA4 ? 17.5 : 12.5;
  const addrFontSize = isA4 ? 12 : 8.6;
  const nameLines = wrapTextLines(recipientName, fontBold, nameFontSize, boxW - pad * 2);
  const addrLines: string[] = [];
  for (const seg of dedupedSegments) {
    addrLines.push(...wrapTextLines(seg, fontRegular, addrFontSize, boxW - pad * 2));
  }
  const cityLines = wrapTextLines(cityStatePin, fontBold, addrFontSize, boxW - pad * 2);

  const lineGapName = isA4 ? 21 : 14.5;
  const lineGapAddr = isA4 ? 16 : 11;
  const shipToContentH =
    (isA4 ? 24 : 15) +
    nameLines.length * lineGapName +
    addrLines.length * lineGapAddr +
    cityLines.length * lineGapAddr +
    (isA4 ? 28 : 19);

  y -= shipToContentH;
  page.drawLine({
    start: { x: boxX, y },
    end: { x: boxX + boxW, y },
    thickness: isA4 ? 1.5 : 1.2,
    color: black,
  });

  let cursorY = y + shipToContentH - (isA4 ? 17 : 11.5);
  page.drawText('SHIP TO:', {
    x: boxX + pad,
    y: cursorY,
    size: isA4 ? 9.5 : 7,
    font: fontBold,
    color: muted,
  });
  cursorY -= isA4 ? 20 : 13.5;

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

  cursorY -= isA4 ? 4 : 1.5;
  page.drawText(`MOBILE: ${recipientMobile ? `+91 ${recipientMobile}` : 'N/A'}`, {
    x: boxX + pad,
    y: cursorY,
    size: isA4 ? 12.5 : 9,
    font: fontBold,
    color: black,
  });

  // 3. QR CODE + ORDER METADATA + BARCODE BAND (strictly bounded to prevent divider overlap)
  const qrSize = isA4 ? 116 : 80;
  const qrPad = isA4 ? 14 : 9;
  const items = Array.isArray(order.items) ? order.items : [];
  const totalWeightKg = items.reduce(
    (sum: number, item: any) =>
      sum + (Number(item.weightKg) || 0.5) * (Number(item.quantity) || 1),
    0
  );
  const weightText = `${totalWeightKg.toFixed(2)} kg`;
  const totalQty = items.reduce((s: number, i: any) => s + (Number(i.quantity) || 1), 0);
  const latestShipment = (order.shipments && order.shipments[0]) || null;

  const dividerX = boxX + boxW - qrPad - qrSize - qrPad;
  const leftColW = dividerX - (boxX + pad) - (isA4 ? 8 : 5);

  const orderIdFontSize = isA4 ? 13 : 9;
  const metaFontSize = isA4 ? 9.5 : 6.6;
  const orderIdLines = wrapTextLines(`ORDER ID: ${order.orderNumber}`, fontBold, orderIdFontSize, leftColW);
  const weightLines = wrapTextLines(`WEIGHT: ${weightText}  •  ITEMS: ${totalQty}`, fontRegular, metaFontSize, leftColW);
  const courierText = `COURIER: ${latestShipment?.courierProvider || 'Standard Courier'}${
    latestShipment?.trackingNumber ? ` (${latestShipment.trackingNumber})` : ''
  }`;
  const courierLines = wrapTextLines(courierText, fontRegular, metaFontSize, leftColW).slice(0, 2);

  const qrSectionH = Math.max(
    isA4 ? 174 : 118,
    (isA4 ? 28 : 18) +
      orderIdLines.length * (isA4 ? 16 : 11) +
      weightLines.length * (isA4 ? 14 : 9.5) +
      courierLines.length * (isA4 ? 13 : 9) +
      (isA4 ? 66 : 44)
  );

  y -= qrSectionH;
  page.drawLine({
    start: { x: boxX, y },
    end: { x: boxX + boxW, y },
    thickness: isA4 ? 1.5 : 1.2,
    color: black,
  });

  // Vertical divider before QR
  page.drawLine({
    start: { x: dividerX, y },
    end: { x: dividerX, y: y + qrSectionH },
    thickness: 1,
    color: black,
  });

  // Draw QR on right with quiet white space around it
  const qrX = dividerX + (boxX + boxW - dividerX - qrSize) / 2;
  const qrY = y + (qrSectionH - qrSize) / 2 + (isA4 ? 7 : 5);
  page.drawImage(qrImage, { x: qrX, y: qrY, width: qrSize, height: qrSize });
  const scanCaption = 'SCAN TO VIEW ORDER DETAILS';
  const capSize = isA4 ? 6.6 : 4.6;
  const capW = fontBold.widthOfTextAtSize(scanCaption, capSize);
  page.drawText(scanCaption, {
    x: dividerX + (boxX + boxW - dividerX - capW) / 2,
    y: y + (isA4 ? 8 : 4.5),
    size: capSize,
    font: fontBold,
    color: black,
  });

  // Draw wrapped Order ID, Weight, Courier & Code 128 Barcode strictly within leftColW
  let metaY = y + qrSectionH - (isA4 ? 20 : 13.5);
  for (const ol of orderIdLines) {
    page.drawText(ol, {
      x: boxX + pad,
      y: metaY,
      size: orderIdFontSize,
      font: fontBold,
      color: black,
    });
    metaY -= isA4 ? 16 : 11;
  }
  for (const wl of weightLines) {
    page.drawText(wl, {
      x: boxX + pad,
      y: metaY,
      size: metaFontSize,
      font: fontRegular,
      color: black,
    });
    metaY -= isA4 ? 14 : 9.5;
  }
  for (const cl of courierLines) {
    page.drawText(cl, {
      x: boxX + pad,
      y: metaY,
      size: metaFontSize,
      font: fontRegular,
      color: muted,
    });
    metaY -= isA4 ? 13 : 9;
  }

  // Real Code 128 Barcode
  const bcW = Math.min(leftColW, isA4 ? 250 : 146);
  const bcH = isA4 ? 38 : 25;
  page.drawImage(barcodeImage, {
    x: boxX + pad,
    y: y + (isA4 ? 20 : 13),
    width: bcW,
    height: bcH,
  });
  page.drawText(String(order.orderNumber), {
    x: boxX + pad,
    y: y + (isA4 ? 9 : 5),
    size: isA4 ? 8 : 5.6,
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

  // 5. FROM SECTION & 6. PACKAGE CONTENTS (balanced height without giant empty void on A4)
  const fromFontSize = isA4 ? 9.5 : 6.5;
  const fromNameLines = wrapTextLines(sender.name, fontBold, fromFontSize, boxW - pad * 2);
  const fromAddrLines = wrapTextLines(sender.address, fontRegular, fromFontSize, boxW - pad * 2);
  const fromContactLines = wrapTextLines(`Contact: ${sender.contactNumber}`, fontRegular, fromFontSize, boxW - pad * 2);
  const fromLineGap = isA4 ? 12.5 : 8.5;
  const fromH =
    (isA4 ? 26 : 17) +
    (fromNameLines.length + fromAddrLines.length + fromContactLines.length) * fromLineGap;

  const prodFontSize = isA4 ? 10.5 : 7.4;
  const prodLineGap = isA4 ? 15 : 10;
  const wrappedProductLines: Array<{ text: string; isOverflow?: boolean }> = [];
  for (let idx = 0; idx < items.length; idx++) {
    const it = items[idx];
    const lineStr = `${idx + 1}. ${it.productNameSnapshot || 'Honey'} (${it.weightVariant || 'Std'})  ×  ${it.quantity || 1}`;
    for (const wl of wrapTextLines(lineStr, fontRegular, prodFontSize, boxW - pad * 2)) {
      wrappedProductLines.push({ text: wl });
    }
  }

  const maxAvailProdH = Math.max(40, y - minBoxBottom - fromH);
  const neededProdH = (isA4 ? 38 : 26) + Math.max(1, wrappedProductLines.length) * prodLineGap;
  const productsH = isA4
    ? Math.min(maxAvailProdH, Math.max(88, neededProdH))
    : maxAvailProdH;

  const productsTopY = y;
  const productsBottomY = productsTopY - productsH;
  const actualBoxBottom = isA4 ? productsBottomY - fromH : minBoxBottom;

  // Draw outer border & header divider now that final box height is known
  page.drawRectangle({
    x: boxX,
    y: actualBoxBottom,
    width: boxW,
    height: boxTop - actualBoxBottom,
    borderColor: black,
    borderWidth: isA4 ? 1.8 : 1.4,
  });
  page.drawLine({
    start: { x: boxX, y: boxTop - headerH },
    end: { x: boxX + boxW, y: boxTop - headerH },
    thickness: isA4 ? 1.5 : 1.2,
    color: black,
  });

  // Draw FROM divider
  page.drawLine({
    start: { x: boxX, y: productsBottomY },
    end: { x: boxX + boxW, y: productsBottomY },
    thickness: isA4 ? 1.5 : 1.2,
    color: black,
  });

  // Render PACKAGE CONTENTS
  let prodY = productsTopY - (isA4 ? 18 : 11);
  page.drawText('PACKAGE CONTENTS:', {
    x: boxX + pad,
    y: prodY,
    size: isA4 ? 9.5 : 7,
    font: fontBold,
    color: muted,
  });
  prodY -= isA4 ? 16 : 11;

  const maxProdLines = Math.max(1, Math.floor((productsH - (isA4 ? 30 : 20)) / prodLineGap));
  for (let i = 0; i < Math.min(wrappedProductLines.length, maxProdLines); i++) {
    if (i === maxProdLines - 1 && wrappedProductLines.length > maxProdLines) {
      page.drawText(`+ ${wrappedProductLines.length - i} more line(s)...`, {
        x: boxX + pad,
        y: prodY,
        size: prodFontSize,
        font: fontBold,
        color: muted,
      });
      break;
    }
    page.drawText(wrappedProductLines[i].text, {
      x: boxX + pad,
      y: prodY,
      size: prodFontSize,
      font: fontRegular,
      color: black,
    });
    prodY -= prodLineGap;
  }

  // Render FROM section cleanly on 3+ lines
  let fromY = productsBottomY - (isA4 ? 16 : 11);
  page.drawText('FROM (RETURN ADDRESS):', {
    x: boxX + pad,
    y: fromY,
    size: isA4 ? 8.5 : 6.2,
    font: fontBold,
    color: muted,
  });
  fromY -= isA4 ? 14 : 9.5;
  for (const nl of fromNameLines) {
    page.drawText(nl, { x: boxX + pad, y: fromY, size: fromFontSize, font: fontBold, color: black });
    fromY -= fromLineGap;
  }
  for (const al of fromAddrLines) {
    page.drawText(al, { x: boxX + pad, y: fromY, size: fromFontSize, font: fontRegular, color: black });
    fromY -= fromLineGap;
  }
  for (const cl of fromContactLines) {
    page.drawText(cl, { x: boxX + pad, y: fromY, size: fromFontSize, font: fontRegular, color: black });
    fromY -= fromLineGap;
  }

  return pdfDoc.save();
}
