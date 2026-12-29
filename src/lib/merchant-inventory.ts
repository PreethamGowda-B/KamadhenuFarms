import { prisma } from './prisma';
import { merchantOffers } from './merchant-catalog';

export async function readMerchantOffers() {
  // Do not silently mark items in stock if the inventory database cannot be read.
  const inventory = await prisma.productInventory.findMany({ select: { id: true, stockStatus: true, retailPrices: true } });
  return merchantOffers(inventory);
}
