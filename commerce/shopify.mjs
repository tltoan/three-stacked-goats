import {checkoutLines, verifyCartLines} from './cart-model.mjs';

const CATALOG_QUERY = `query Catalog($journal: String!, $refill: String!) {
  journal: product(handle: $journal) { variants(first: 10) { nodes { id availableForSale selectedOptions { name value } price { amount currencyCode } } } }
  refill: product(handle: $refill) { variants(first: 2) { nodes { id availableForSale price { amount currencyCode } } } }
}`;
const CREATE_CART = `mutation Checkout($input: CartInput!) {
  cartCreate(input: $input) {
    cart { checkoutUrl lines(first: 20) { nodes { quantity attributes { key value } merchandise { ... on ProductVariant { id } } } } }
    userErrors { field message code }
    warnings { code message }
  }
}`;

function productVariant(raw) {
  const price = Number(raw?.price?.amount);
  if (!/^gid:\/\/shopify\/ProductVariant\/\d+$/.test(raw?.id ?? '') || !Number.isFinite(price) || price <= 0 || raw.price.currencyCode !== 'USD') return null;
  return {id:raw.id, available:raw.availableForSale === true, price, currency:raw.price.currencyCode};
}

export function parseCatalog(data) {
  const journal = {};
  for (const raw of data?.journal?.variants?.nodes ?? []) {
    const cover = raw.selectedOptions?.find(option => ['cover color','leather color','color'].includes(option.name.toLowerCase()))?.value.toLowerCase();
    if (['brown','black','olive'].includes(cover)) journal[cover] = productVariant(raw);
  }
  return {journal, refill:productVariant(data?.refill?.variants?.nodes?.[0])};
}

export function createShopifyClient(config, fetcher = fetch) {
  if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(config.domain) || !/^\d{4}-(01|04|07|10)$/.test(config.apiVersion)) throw new Error('Checkout is not configured yet.');
  const endpoint = `https://${config.domain}/api/${config.apiVersion}/graphql.json`;
  async function request(query, variables) {
    let response;
    try {
      response = await fetcher(endpoint, {
        method:'POST', headers:{'Content-Type':'application/json', ...(config.publicAccessToken ? {'X-Shopify-Storefront-Access-Token':config.publicAccessToken} : {})},
        body:JSON.stringify({query,variables}), signal:AbortSignal.timeout(15000),
      });
    } catch { throw new Error('We couldn’t reach checkout. Check your connection and try again. Your cart is saved.'); }
    if (!response.ok) throw new Error('Checkout is temporarily unavailable. Your cart is saved; please try again shortly.');
    let payload;
    try { payload = await response.json(); } catch { throw new Error('Checkout returned an unexpected response. Please try again.'); }
    if (payload.errors?.length || !payload.data) throw new Error('Checkout is temporarily unavailable. Your cart is saved; please try again shortly.');
    return payload.data;
  }
  return {
    async catalog() { return parseCatalog(await request(CATALOG_QUERY, config.handles)); },
    async checkout(items, catalog) {
      const lines = checkoutLines(items, catalog);
      const data = await request(CREATE_CART, {input:{lines, attributes:[{key:'Order source',value:'Three Stacked Goats website'}]}});
      const result = data.cartCreate;
      // Shopify may adjust/remove unavailable merchandise. Never send the buyer
      // on to payment until every quantity and configuration round-trips intact.
      if (!result?.cart || result.userErrors?.length || result.warnings?.length) throw new Error('Some items could not be added to checkout. Please review availability and try again. Your cart is saved.');
      verifyCartLines(lines, result.cart.lines?.nodes ?? []);
      let url;
      try { url = new URL(result.cart.checkoutUrl); } catch { throw new Error('Checkout couldn’t be opened. Please try again.'); }
      if (url.protocol !== 'https:' || url.username || url.password || url.port || !config.checkoutHosts.includes(url.hostname)) throw new Error('Checkout returned an unrecognized address. Please try again later.');
      return url.href;
    },
  };
}
