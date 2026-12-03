# Three Stacked Goats

Interactive leather journal website with a Three.js configurator, refill packs,
and a Shopify hosted checkout integration.

Production domain: https://threestackedgoats.com/

Deployment target: Vercel project `three-stacked-goats` in the `anchor-b7a09568`
team, connected to `tltoan/three-stacked-goats`. Production uses the repository's
`main` branch. This is a static site served from the repository root; no install
or build command is required. Keep the `workstation/`, `refill/`, and `assets/`
folders in the deployment so the interactive previews can load their assets.

The existing GitHub Pages site is also available at
https://tltoan.github.io/three-stacked-goats/.

Local preview: run `python3 -m http.server 4173` from this folder.

Third-party library and font licenses are included in assets/.

## Refill pack

The homepage includes the three-book refill product at `#refills`, priced at $10.
Each 5 × 4 inch kraft booklet independently supports Blank, Lined, or Dotted
paper in Ivory, Blue, or Black. Selecting a book unties the pack, separates the booklets, and opens all
three before framing the selected spread at a readable size. The thumbnail row
switches between individual books on desktop and mobile. The Tied pack control closes and reties them. Choices are saved locally under `3sg-refill-pack-v1`, separately from the
journal configuration. Add to cart captures each booklet's type and color on
its own Shopify order item. The secondary Download action only saves a text
copy; it does not place an order. See [commerce/README.md](commerce/README.md)
for store configuration, verification, and remaining merchant launch setup.

`refill/app.js` connects the shared site controls to `refill/viewer.js`. The viewer
loads as the product approaches the viewport. Its charcoal cotton tie animation
uses `refill/assets/cord-motion.bin` and the matching JSON metadata. Keep these
files together when publishing. The standalone refill prototype remains separate.

Run `node scripts/check-refill-config.mjs` to check all 729 type/color combinations,
saved-state validation, migration of older ivory packs, exports, and the $10 pack price. Run
`node scripts/check-refill-motion.mjs` to check that the tie clears and the books
separate before opening, and that the final spreads do not overlap.
Run `node scripts/check-refill-slide.mjs` to check camera easing, rapid selection
changes, and consistent motion across frame rates.

Run `node scripts/check-commerce.mjs` to verify all 2,916 product combinations,
cart persistence, and Shopify checkout property handling.
