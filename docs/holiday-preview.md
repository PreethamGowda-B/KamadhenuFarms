# Christmas and New Year preview

Branch `codex/holiday-honey` starts from the existing premium storefront preview at `05a0d81`. Keep this separate from production. The independent immersive farm branch has not been merged.

## Schedule and pricing

The existing dates cover 24 December 2026 through 3 January 2027 in India. To switch off early, set `enabled` to `false` in `src/lib/festive-season.ts` and redeploy. The scheduled end requires no redeploy. The client checks the time on page return and at each boundary. The server checks the offer again for new orders.

The 10% applies to merchandise before shipping. Round the saving once to the nearest rupee across the basket. Applying a valid alternate code replaces the offer. Removing it restores the seasonal rate while active. Payment retries retain their original terms.

## Preview checks

- Check a ₹449 jar at ₹404, two at ₹808, then try a different coupon and remove it.
- Use Add to Cart, Skip to basket, Escape and reduced motion. Buy Now remains direct.
- Review full payment and 50% advance with the mock gateway in the test suite. Avoid real payments on a preview.
- Verify the original theme and basket pricing after the scheduled end.

## Campaign artwork

The hero uses both the raw honey and dry fruits honey catalog photos as references for built-in image generation. WebP exports are stored in `public/assets/`. These are illustrative campaign visuals. Check label details against retail packaging before a production launch. Product cards retain the original catalog images.

The three image briefs were

1. Photograph both branded jars on burgundy velvet with a gold ribbon, wrapped emerald gift, fir sprigs, honeycomb and a honey dipper. Leave room on the left for the headline. Export `holiday.webp` and `holiday-mobile.webp`.
2. Render an ornate empty sleigh with an open sack, a reaching Santa and a flying harnessed reindeer as separate transparent assets. Export `holiday-sleigh.webp`, `holiday-santa.webp` and `holiday-deer.webp`.
3. Create an empty ivory studio with soft pine shadows and a gold bauble and ribbon at the outer edges. Export `holiday-studio.webp`.

The animation uses layered character artwork and a rotating 3D jar textured with the selected catalog photo. It does not include a skeletal character rig. The product is saved before playback.
