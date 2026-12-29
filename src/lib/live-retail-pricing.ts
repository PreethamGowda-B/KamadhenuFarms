import { prisma } from './prisma';
import { retailPriceCatalog } from './retail-pricing';

export async function readRetailPriceCatalog() {
  const rows = await prisma.productInventory.findMany({ select: { id: true, retailPrices: true } });
  return retailPriceCatalog(rows);
}
