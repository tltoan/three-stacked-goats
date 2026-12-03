export const CART_STORAGE_KEY = '3sg-cart-v1';
export const MAX_LINES = 20;
export const MAX_QUANTITY = 99;
export const DISPATCH = 'Hand assembled to order. Ships within 2–3 weeks of purchase. Delivery time is additional.';
export const PRODUCTS = Object.freeze({
  journal: {title: 'Three Stacked Goats journal', price: 59},
  refill: {title: 'Three-book refill pack', price: 10},
});
const TYPES = ['blank', 'lined', 'dotted'];
const COLORS = ['ivory', 'blue', 'black'];
const COVERS = ['brown', 'black', 'olive'];
const capitalize = value => value[0].toUpperCase() + value.slice(1);

// Validate strictly at the purchase boundary: never silently replace a choice.
export function normalizeItem(raw) {
  if (!Object.hasOwn(PRODUCTS, raw?.product)) throw new Error('Please choose a journal or refill pack.');
  if (!Array.isArray(raw.books) || raw.books.length !== 3) throw new Error('Choose paper for all three books.');
  const books = raw.books.map(book => {
    const type = book?.type === 'sketch' ? 'blank' : book?.type;
    if (!TYPES.includes(type) || !COLORS.includes(book?.color)) throw new Error('Please check each book’s paper type and color.');
    return {type, color: book.color};
  });
  if (raw.product === 'journal' && !COVERS.includes(raw.cover)) throw new Error('Please choose a leather color.');
  const quantity = raw.quantity ?? 1;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) throw new Error(`Quantity must be between 1 and ${MAX_QUANTITY}.`);
  return {product: raw.product, ...(raw.product === 'journal' ? {cover: raw.cover} : {}), books, quantity};
}

export function configurationKey(raw) {
  const {quantity, ...selection} = normalizeItem(raw);
  return JSON.stringify(selection);
}

export function addItem(items, raw) {
  const item = normalizeItem(raw), key = configurationKey(item);
  const existing = items.findIndex(line => configurationKey(line) === key);
  if (existing < 0) {
    if (items.length >= MAX_LINES) throw new Error(`A cart can hold ${MAX_LINES} different combinations. Please place a separate order for more.`);
    return [...items, item];
  }
  return items.map((line, index) => index === existing ? normalizeItem({...line, quantity: line.quantity + item.quantity}) : line);
}

export function restoreCart(value) {
  if (value?.version !== 1 || !Array.isArray(value.items) || value.items.length > MAX_LINES) return [];
  try { return value.items.reduce((items, item) => addItem(items, item), []); } catch { return []; }
}

export function paperLabel(product, type) {
  return type === 'blank' ? 'Sketch' : capitalize(type);
}
export function colorLabel(product, color) {
  return product === 'journal' ? {ivory:'Ivory', blue:'Cobalt', black:'Charcoal'}[color] : capitalize(color);
}
export function coverLabel(cover) { return capitalize(cover); }
export function bookSelectionLabel(product, book) {
  return `(${paperLabel(product, book.type)}, ${colorLabel(product, book.color)})`;
}

// These are LINE attributes, not cart-wide notes: every configured product owns
// its three book choices, even when two lines use the same Shopify variant.
export function orderAttributes(raw) {
  const item = normalizeItem(raw);
  const attributes = item.product === 'journal' ? [{key:'Leather color', value:coverLabel(item.cover)}] : [];
  item.books.forEach((book, index) => {
    attributes.push({key:`Book ${index + 1}`, value:bookSelectionLabel(item.product, book)});
  });
  attributes.push({key:'Dispatch', value:'Within 2–3 weeks of purchase'});
  attributes.push({key:'_3sg_configuration', value:JSON.stringify({version:1, ...JSON.parse(configurationKey(item))})});
  return attributes;
}

export function variantFor(item, catalog) {
  return item.product === 'journal' ? catalog?.journal?.[item.cover] : catalog?.refill;
}

export function checkoutLines(items, catalog) {
  if (!items.length || items.length > MAX_LINES) throw new Error('Please add a product to your cart.');
  return items.map(raw => {
    const item = normalizeItem(raw), variant = variantFor(item, catalog);
    if (!variant?.id || !variant.available) throw new Error(`${PRODUCTS[item.product].title}${item.cover ? ` in ${coverLabel(item.cover)}` : ''} is currently unavailable. Your choices are saved.`);
    return {merchandiseId:variant.id, quantity:item.quantity, attributes:orderAttributes(item)};
  });
}

export function verifyCartLines(expected, returned) {
  const signature = line => JSON.stringify([line.merchandiseId ?? line.merchandise?.id, [...(line.attributes ?? [])].map(a => [a.key,a.value]).sort((a,b) => a[0].localeCompare(b[0]))]);
  const totals = lines => {
    const map = new Map();
    for (const line of lines) {
      const key = signature(line);
      map.set(key, (map.get(key) ?? 0) + line.quantity);
    }
    return map;
  };
  const wanted = totals(expected), actual = totals(returned);
  if (wanted.size !== actual.size || [...wanted].some(([key,quantity]) => actual.get(key) !== quantity)) {
    throw new Error('We couldn’t confirm all your book choices in checkout. Your cart is saved; please try again.');
  }
}
