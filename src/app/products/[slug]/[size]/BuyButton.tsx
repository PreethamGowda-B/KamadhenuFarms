'use client';

export default function BuyButton({ productId, size }: { productId: string; size: string }) {
  const href = '/?merchantProduct=' + encodeURIComponent(productId) + '&merchantSize=' + encodeURIComponent(size) + '#product-' + encodeURIComponent(productId);
  return (
    <a href={href} className="block rounded-xl bg-[#a47620] px-6 py-4 text-center font-semibold text-white hover:bg-[#805b18] focus-visible:outline focus-visible:outline-offset-4 focus-visible:outline-[#805b18]"
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        // The home page consumes this intent exactly once. A crawler or shared URL never modifies the cart.
        try {
          sessionStorage.setItem('khf_merchant_buy_intent', JSON.stringify({ productId, size, createdAt: Date.now() }));
        } catch { /* Fall back to the preselected product card without modifying the cart. */ }
      }}>
      Buy Now
    </a>
  );
}
