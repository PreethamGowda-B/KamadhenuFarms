import crypto from 'crypto';

const INITIAL_ORDER_BASELINE = 9; // 9 orders already completed; next sequential order starts at 10

/**
 * Fallback non-enumerable order number if sequence table is unavailable in isolated mocks.
 */
export function generateNextOrderNumber(): string {
  const now = new Date();
  const yy = String(now.getUTCFullYear()).slice(-2);
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(now.getUTCDate()).padStart(2, '0');
  const randHex = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `KHF-ORD-${yy}${mm}${dd}-${randHex}`;
}

export function formatSequentialOrderNumber(seq: number, date = new Date()): string {
  const yyyy = date.getUTCFullYear();
  const padded = String(Math.max(1, Math.floor(seq))).padStart(2, '0');
  return `KHF-ORD-${yyyy}-${padded}`;
}

/**
 * Atomically allocates the next sequential order number inside a Prisma transaction:
 * KHF-ORD-2026-10, KHF-ORD-2026-11, ...
 */
export async function allocateNextOrderNumber(tx: any): Promise<string> {
  if (!tx?.ecommerceOrderSequence?.upsert) {
    return generateNextOrderNumber();
  }

  const existingSeq = await tx.ecommerceOrderSequence.findUnique({
    where: { id: 1 },
    select: { lastSeq: true },
  });

  let nextRow: { lastSeq: number };
  if (!existingSeq) {
    const orderCount = typeof tx.order?.count === 'function' ? await tx.order.count() : 0;
    const baseline = Math.max(INITIAL_ORDER_BASELINE, Number(orderCount) || 0);
    nextRow = await tx.ecommerceOrderSequence.upsert({
      where: { id: 1 },
      create: { id: 1, lastSeq: baseline + 1 },
      update: { lastSeq: { increment: 1 } },
      select: { lastSeq: true },
    });
  } else if (existingSeq.lastSeq < INITIAL_ORDER_BASELINE) {
    nextRow = await tx.ecommerceOrderSequence.update({
      where: { id: 1 },
      data: { lastSeq: INITIAL_ORDER_BASELINE + 1 },
      select: { lastSeq: true },
    });
  } else {
    nextRow = await tx.ecommerceOrderSequence.update({
      where: { id: 1 },
      data: { lastSeq: { increment: 1 } },
      select: { lastSeq: true },
    });
  }

  return formatSequentialOrderNumber(nextRow.lastSeq);
}
