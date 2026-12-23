export const INVOICE_PRODUCT_OPTIONS = [
  'Pure Raw Honey',
  'Dry Fruits Honey',
  'Honeycomb Jar',
  'Honey Cake',
  'Other',
] as const;

export const INVOICE_UNIT_OPTIONS = ['kg', 'gram', 'pieces', 'boxes'] as const;

export type InvoiceTaxMode = 'NONE' | 'EXCLUSIVE' | 'INCLUSIVE';

export interface InvoiceItemInput {
  productName: string;
  description?: string | null;
  quantity: number;
  unit: string;
  unitPrice: number;
}

export interface CalculatedInvoiceItem {
  productName: string;
  description: string | null;
  quantity: number;
  unit: string;
  unitPrice: number;
  lineTotal: number;
  sortOrder: number;
}

export interface CalculatedInvoiceTotals {
  items: CalculatedInvoiceItem[];
  subtotal: number;
  discount: number;
  deliveryCharges: number;
  taxMode: InvoiceTaxMode;
  gstRate: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalTaxAmount: number;
  totalAmount: number;
  amountInWords: string;
}

export function round2(n: number): number {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

/**
 * Computes line total for an invoice item.
 * When unit is 'gram', quantity is in grams while unitPrice is per kg (1000g).
 */
export function calculateInvoiceItemLineTotal(
  quantity: number,
  unit: string,
  unitPrice: number
): number {
  const q = Number(quantity) || 0;
  const p = Number(unitPrice) || 0;
  const effectiveQty = unit === 'gram' ? q / 1000 : q;
  return round2(effectiveQty * p);
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety',
];

function twoDigitsToWords(n: number): string {
  if (n === 0) return '';
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o ? `${TENS[t]} ${ONES[o]}` : TENS[t];
}

function threeDigitsToWords(n: number): string {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  const parts: string[] = [];
  if (h > 0) parts.push(`${ONES[h]} Hundred`);
  if (rem > 0) parts.push(twoDigitsToWords(rem));
  return parts.join(' ');
}

function integerToIndianWords(num: number): string {
  if (num === 0) return 'Zero';
  const parts: string[] = [];

  const crore = Math.floor(num / 10000000);
  num %= 10000000;
  const lakh = Math.floor(num / 100000);
  num %= 100000;
  const thousand = Math.floor(num / 1000);
  num %= 1000;
  const rest = num;

  if (crore > 0) parts.push(`${integerToIndianWords(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (rest > 0) parts.push(threeDigitsToWords(rest));

  return parts.join(' ').trim();
}

export function amountToIndianWords(amount: number): string {
  const safe = Math.max(0, round2(Number(amount) || 0));
  const rupees = Math.floor(safe);
  const paise = Math.round((safe - rupees) * 100);

  const rupeeWords = `Rupees ${integerToIndianWords(rupees)}`;
  if (paise > 0) {
    return `${rupeeWords} and ${twoDigitsToWords(paise)} Paise Only`;
  }
  return `${rupeeWords} Only`;
}

export function calculateInvoiceTotals(params: {
  items: InvoiceItemInput[];
  discount?: number;
  deliveryCharges?: number;
  taxMode?: string;
  gstRate?: number;
  gstEnabled?: boolean;
  customerState?: string;
}): CalculatedInvoiceTotals {
  if (!Array.isArray(params.items) || params.items.length === 0) {
    throw new Error('At least one product row is required.');
  }

  const calculatedItems: CalculatedInvoiceItem[] = params.items.map((raw, idx) => {
    const productName = String(raw.productName || '').trim();
    if (!productName) {
      throw new Error(`Product name is required for item #${idx + 1}.`);
    }
    const quantity = Number(raw.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw new Error(`Quantity must be greater than 0 for "${productName}".`);
    }
    const unitPrice = Number(raw.unitPrice);
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new Error(`Unit price must be 0 or more for "${productName}".`);
    }
    const unit = String(raw.unit || 'kg').trim() || 'kg';
    if (!INVOICE_UNIT_OPTIONS.includes(unit as any)) {
      throw new Error(`Invalid unit "${unit}" for "${productName}".`);
    }

    const lineTotal = calculateInvoiceItemLineTotal(quantity, unit, unitPrice);
    return {
      productName,
      description: raw.description ? String(raw.description).trim() || null : null,
      quantity: round2(quantity),
      unit,
      unitPrice: round2(unitPrice),
      lineTotal,
      sortOrder: idx,
    };
  });

  const subtotal = round2(calculatedItems.reduce((sum, item) => sum + item.lineTotal, 0));
  const discount = round2(Number(params.discount || 0));
  const deliveryCharges = round2(Number(params.deliveryCharges || 0));

  if (!Number.isFinite(discount) || discount < 0) {
    throw new Error('Discount cannot be negative.');
  }
  if (discount > subtotal) {
    throw new Error('Discount cannot exceed subtotal.');
  }
  if (!Number.isFinite(deliveryCharges) || deliveryCharges < 0) {
    throw new Error('Delivery charges cannot be negative.');
  }

  const requestedMode = String(params.taxMode || 'NONE').toUpperCase();
  const taxMode: InvoiceTaxMode =
    requestedMode === 'EXCLUSIVE' || requestedMode === 'INCLUSIVE' ? requestedMode : 'NONE';
  const rawGstRate = Number(params.gstRate || 0);
  if (!Number.isFinite(rawGstRate) || rawGstRate < 0 || rawGstRate > 28) {
    throw new Error('GST rate must be between 0% and 28%.');
  }

  const shouldApplyGst = Boolean(params.gstEnabled) && taxMode !== 'NONE' && rawGstRate > 0;
  const effectiveMode: InvoiceTaxMode = shouldApplyGst ? taxMode : 'NONE';
  const gstRate = shouldApplyGst ? round2(rawGstRate) : 0;

  const baseAfterDiscountAndDelivery = round2(subtotal - discount + deliveryCharges);

  let totalTaxAmount = 0;
  let totalAmount = baseAfterDiscountAndDelivery;

  if (effectiveMode === 'EXCLUSIVE') {
    totalTaxAmount = round2(baseAfterDiscountAndDelivery * (gstRate / 100));
    totalAmount = round2(baseAfterDiscountAndDelivery + totalTaxAmount);
  } else if (effectiveMode === 'INCLUSIVE') {
    totalAmount = baseAfterDiscountAndDelivery;
    const preTax = round2(totalAmount / (1 + gstRate / 100));
    totalTaxAmount = round2(totalAmount - preTax);
  }

  const isKarnataka = /karnataka|^ka$/i.test(String(params.customerState || '').trim());
  let cgstAmount = 0;
  let sgstAmount = 0;
  let igstAmount = 0;

  if (totalTaxAmount > 0) {
    if (isKarnataka) {
      cgstAmount = round2(totalTaxAmount / 2);
      sgstAmount = round2(totalTaxAmount - cgstAmount);
    } else {
      igstAmount = totalTaxAmount;
    }
  }

  return {
    items: calculatedItems,
    subtotal,
    discount,
    deliveryCharges,
    taxMode: effectiveMode,
    gstRate,
    cgstAmount,
    sgstAmount,
    igstAmount,
    totalTaxAmount,
    totalAmount,
    amountInWords: amountToIndianWords(totalAmount),
  };
}

export function getIndianFinancialYear(date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth(); // 0 = Jan, 3 = Apr
  const startYear = month >= 3 ? year : year - 1;
  const endShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endShort}`;
}

export function formatInvoiceNumber(
  financialYear: string,
  seq: number,
  type: 'TAX_INVOICE' | 'CREDIT_NOTE' = 'TAX_INVOICE'
): string {
  const padded = String(Math.max(1, Math.floor(seq))).padStart(3, '0');
  return type === 'CREDIT_NOTE' ? `KMD/CN/${financialYear}/${padded}` : `KMD/${financialYear}/${padded}`;
}

/**
 * Atomically allocates the next sequential invoice number for the current Indian Financial Year.
 * Guarantees uniqueness under concurrent requests via InvoiceSequence primary key lock.
 */
export async function allocateNextInvoiceNumber(
  tx: any,
  type: 'TAX_INVOICE' | 'CREDIT_NOTE' = 'TAX_INVOICE',
  date = new Date()
): Promise<string> {
  const fy = getIndianFinancialYear(date);
  const seqKey = type === 'CREDIT_NOTE' ? `CN-${fy}` : fy;

  const row = await tx.invoiceSequence.upsert({
    where: { financialYear: seqKey },
    create: { financialYear: seqKey, lastSeq: 1 },
    update: { lastSeq: { increment: 1 } },
    select: { lastSeq: true },
  });

  return formatInvoiceNumber(fy, row.lastSeq, type);
}
