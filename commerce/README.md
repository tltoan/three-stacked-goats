# Shopify checkout

The static site keeps the existing journal and refill customizers. `cart.js`
captures an immutable selection when Add to cart is pressed, persists the cart
locally, and opens Shopify's hosted checkout. It never collects payment details.

## Store configuration

- Store: **Three Stacked Goats**, `rjq4qh-1y.myshopify.com`
- Headless storefront: **Three Stacked Goats website** (`442198`)
- API version: `2026-10`
- Public settings: `commerce/config.mjs`
- Checkout domain: `checkout.threestackedgoats.com` (Shopify primary domain,
  connected with a provisioned TLS certificate). The main website remains on Vercel.
- Journal handle: `three-stacked-goats-journal`, $59 USD, Cover color variants
  Brown / Black / Olive. Product ID `15402896163034`.
- Refill handle: `three-stacked-goats-refill-pack`, $10 USD, one variant.
  Product ID `15402897277146`.

The Headless public Storefront token is intentionally browser-visible. Do not
replace it with an Admin or private token. Only product listing and checkout
read/write scopes are enabled; customer account/content scopes are disabled.
Products must be published to this Headless storefront. Prices and availability
come from Shopify and are refreshed before checkout. The displayed USD prices
are estimates until Shopify responds; shipping, applicable taxes, and any
destination/currency adjustments are finalized in Shopify checkout.

## Each configured product owns its book choices

The website sends **cart line attributes**, which Shopify carries onto the order
line item as custom properties. These are not cart-wide notes that could
overwrite another product's selections:

- Leather color (journal only)
- Book 1: (Sketch, Ivory)
- Book 2: (Lined, Cobalt)
- Book 3: (Dotted, Charcoal)
- Dispatch: Within 2–3 weeks of purchase
- `_3sg_configuration`: versioned JSON with stable internal product, cover, type,
  and color IDs for later assembly exports. The leading underscore hides it
  from the customer-facing property list in Shopify.

Each book has one visible property combining its type and color. Sketch maps
to blank paper for both products. Journal colors use Cobalt and Charcoal;
refill colors use Blue and Black. The hidden JSON keeps the stable IDs
`blank`, `blue`, and `black`. Cart quantities mean multiple copies
of the exact same combination. Changing a booklet and adding again creates a
separate line, even when both use the same cover variant. The site verifies
Shopify returned every line, attribute, and quantity unchanged before redirecting.

Saved combinations remain intact on a network error or when returning from
checkout. No paid order is created until Shopify confirms the purchase; the
local cart is not an order database. The local cart is deliberately retained
after leaving for checkout, because this static site cannot determine whether
the customer paid or cancelled. Customers can remove items using the cart UI.

## Verification

On 2026-12-01, the live Storefront API preserved every attribute on a mixed
three-item cart (two journals using the same cover variant with different
Book 1 colors, plus a refill pack). The branded Shopify checkout displayed
all six book properties on each item. The existing storefront password was
used for this preview session; public password protection remains enabled.

On 2026-12-02, the merchant-approved simulated checkout created test order
**#1001** (`19040808829146`, confirmation `M5PXLP3VG`), totaling $128 USD.
Shopify explicitly confirms that no payment was processed. The saved order
contains all six paper properties and the versioned configuration JSON on
each of the three separate line items, including both differently configured
journals sharing one cover variant. The test order remains unfulfilled for
inspection; it must not be shipped. Live Shopify Payments setup is still
required. The temporary Test Payment Gateway was deactivated after verification.
The test verifies configuration persistence; it does not establish payment readiness.

On 2026-12-03, book properties were combined into `Book 1: (Sketch, Ivory)`
style entries. All 2,916 configuration checks passed, and a live Storefront
cart round-trip preserved the three combined book properties and full JSON
for both a journal and a refill pack. No new order was submitted. Existing
orders and already-delivered emails keep their original property format.

Run `node scripts/check-commerce.mjs` for all 2,916 journal/refill configurations,
immutable snapshots, separate same-variant lines, quantity changes, saved-cart
validation, missing/altered Shopify properties, inventory errors, network
failures, and checkout URL validation.

For a manual integration check, add two journals with the same cover but
different paper choices plus a refill pack. Open checkout and verify the three
combined book properties on **each** item. Complete a Shopify test payment and confirm
the same properties in Orders before launching paid traffic. Do not use a real
charge as an automated test.

## Merchant setup before campaign launch

The existing store is on Shopify Basic. Its storefront password is still
enabled and Shopify Payments still shows **Set up**. These merchant settings
must be resolved before public visitors can complete a real checkout.
Only the United States market is currently configured; international markets
and shipping rates still need the merchant's choices. Delivery estimates use
a manual three-week fulfillment allowance, plus transit time, to account for
the upper end of the confirmed 2–3 week assembly window.

The previous Bels Shopify theme is still installed. Checkout shows the new
store name, but its return-to-store link currently opens that old theme.
Resolve this before removing password protection or launching the campaign.

Vercel manages the authoritative DNS. Only the checkout subdomain was added:
`checkout` A → `23.227.38.65` and Shopify's requested verification TXT at
`shopify_verification_checkout`. The apex and wildcard records were preserved.

The products are configured for made-to-order sales: journal variants can sell
past zero inventory and refill stock is untracked. These settings do **not**
enforce an assembly capacity limit or reserve individual booklet materials.
Set a suitable capacity/material policy before campaign traffic.

Packed weights, shipping services/rates and supported countries, import/tax
settings, payment activation, and customer policies require the merchant's real
operational details. No guessed weights, destinations, or rates have been added.
