import { prisma } from '@/lib/prisma';
import { buildWholesaleCatalog } from '@/lib/retailer-policy';
type CatalogReader = Pick<typeof prisma, 'wholesalePrice' | 'productInventory'>;
export async function readWholesaleCatalog(db: CatalogReader = prisma) {
  const [prices, inventory] = await Promise.all([
    db.wholesalePrice.findMany({where:{enabled:true}}),
    db.productInventory.findMany({select:{id:true,stockStatus:true}}),
  ]);
  return buildWholesaleCatalog(prices, inventory);
}
