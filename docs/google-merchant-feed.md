# Google Merchant Center

HTTPS data source: https://www.kamadhenuhoneyfarms.in/google-merchant.xml

- Feed reads the authoritative product configuration and current ProductInventory rows. It returns HTTP 503, not stale in-stock defaults, if the inventory query fails.
- Every weight variant has a distinct server-rendered landing page with exact price, image, availability and a buy link. The explicit Buy Now click delegates to the existing cart and Cashfree checkout; a shared URL only selects the correct variant.
- No GTIN or manufacturer part number is invented; confirm any assigned barcode or manufacturer identifier before adding it to the feed.
- Pure Raw Honey and Dry Fruits Honey: six sizes are included initially. Bee-Crafted Honey Comb Jar and Honey Cake have product pages, but their current image filenames indicate generated imagery. Hold these two offers until photographs accurately representing the actual items, or correctly labeled AI imagery, are confirmed. Remove each approved product from PHOTO_REVIEW in merchant-catalog.ts once validated. Verify images for every submitted variant.
- Configure India shipping and return settings separately. The website uses current courier calculations and a ₹999 cart subtotal threshold; don't claim free nationwide shipping.
- Google fetch schedule: every 24 hours; it may take time to review products and update availability after a price or stock change.
- Test the exact variant landing link and buy button before marketing; never submit a real payment as a test without authorization.
