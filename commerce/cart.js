import {SHOPIFY} from './config.mjs';
import {createShopifyClient} from './shopify.mjs';
import {CART_STORAGE_KEY, DISPATCH, PRODUCTS, MAX_QUANTITY, normalizeItem, addItem, restoreCart, bookSelectionLabel, coverLabel, variantFor, checkoutLines} from './cart-model.mjs';

const dialog = document.getElementById('cart-dialog');
const list = document.getElementById('cart-items');
const error = document.getElementById('cart-error');
const checkoutButton = document.getElementById('cart-checkout');
const client = createShopifyClient(SHOPIFY);
const purchaseBindings = [];
let items = [], catalog = null, catalogPromise = null, busy = false, returnFocus;
try { items = restoreCart(JSON.parse(localStorage.getItem(CART_STORAGE_KEY))); } catch {}
const money = value => new Intl.NumberFormat('en-US', {style:'currency',currency:'USD',maximumFractionDigits:Number.isInteger(value) ? 0 : 2}).format(value);
const node = (tag, text, className) => {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
};
function persist() {
  try { localStorage.setItem(CART_STORAGE_KEY, JSON.stringify({version:1,items})); }
  catch { document.getElementById('cart-storage-note').textContent = 'Your cart is kept while this page is open.'; }
}
function status(message = '') { error.textContent = message; }
function announce(message) { document.getElementById('cart-announcement').textContent = message; }
function openCart(trigger) {
  if (dialog.open) return;
  returnFocus = trigger;
  render(); dialog.showModal(); document.body.classList.add('cart-open');
  document.getElementById('cart-close').focus();
}
function closeCart() { if (!busy) dialog.close(); }
dialog.addEventListener('close', () => { document.body.classList.remove('cart-open'); returnFocus?.focus({preventScroll:true}); });
dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
dialog.addEventListener('click', event => { if (event.target === dialog) { const rect = dialog.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closeCart(); } });
document.getElementById('cart-close').addEventListener('click', closeCart);
document.getElementById('cart-continue').addEventListener('click', closeCart);
document.querySelector('[data-open-cart]').addEventListener('click', event => { status(); openCart(event.currentTarget); });

function updateQuantity(index, quantity) {
  if (busy) return;
  try {
    if (quantity === 0) items = items.filter((_, i) => i !== index);
    else items = items.map((item, i) => i === index ? normalizeItem({...item, quantity}) : item);
    status(); persist(); render();
    const target = list.querySelectorAll('.cart-line')[Math.min(index, items.length - 1)];
    (target?.querySelector('button') ?? document.getElementById('cart-continue')).focus();
    announce('Cart updated.');
  } catch (cause) { status(cause.message); }
}
function cartLine(item, index) {
  const row = node('li', undefined, 'cart-line');
  const heading = node('div', undefined, 'cart-line-heading');
  heading.append(node('h3', PRODUCTS[item.product].title));
  const remove = node('button', 'Remove', 'cart-remove');
  remove.type = 'button'; remove.disabled = busy;
  remove.setAttribute('aria-label', `Remove item ${index + 1}: ${PRODUCTS[item.product].title}`);
  remove.addEventListener('click', () => updateQuantity(index, 0)); heading.append(remove); row.append(heading);
  if (item.cover) row.append(node('p', `${coverLabel(item.cover)} leather`, 'cart-cover'));
  const books = node('ol', undefined, 'cart-books');
  item.books.forEach((book, i) => {
    const entry = node('li');
    const swatch = node('span', undefined, `cart-swatch ${book.color}`); swatch.setAttribute('aria-hidden','true');
    entry.append(swatch, node('span',`Book ${i + 1}`), node('span',bookSelectionLabel(item.product,book))); books.append(entry);
  }); row.append(books);
  const bottom = node('div', undefined, 'cart-line-bottom'), controls = node('div', undefined, 'cart-quantity');
  const less = node('button','−'), more = node('button','+');
  less.type = more.type = 'button';
  less.setAttribute('aria-label', `Decrease quantity of item ${index + 1}`); more.setAttribute('aria-label', `Increase quantity of item ${index + 1}`);
  less.disabled = busy || item.quantity === 1; more.disabled = busy || item.quantity === MAX_QUANTITY;
  less.addEventListener('click', () => updateQuantity(index,item.quantity - 1)); more.addEventListener('click', () => updateQuantity(index,item.quantity + 1));
  controls.append(less,node('span',String(item.quantity)),more);
  const variant = variantFor(item,catalog);
  bottom.append(controls,node('span',money((variant?.price ?? PRODUCTS[item.product].price) * item.quantity))); row.append(bottom);
  if (catalog && !variant?.available) row.append(node('p','Currently unavailable. Remove this item or try again later.','cart-unavailable'));
  return row;
}
function render() {
  const count = items.reduce((total,item) => total + item.quantity,0);
  document.querySelector('[data-cart-count]').textContent = count;
  document.querySelector('[data-open-cart]').setAttribute('aria-label',`Open cart, ${count} ${count === 1 ? 'item' : 'items'}`);
  list.replaceChildren(...items.map(cartLine));
  document.getElementById('cart-empty').hidden = items.length > 0;
  document.getElementById('cart-footer').hidden = !items.length;
  const total = items.reduce((sum,item) => sum + item.quantity * (variantFor(item,catalog)?.price ?? PRODUCTS[item.product].price),0);
  document.getElementById('cart-subtotal').textContent = `${money(total)} USD`;
  checkoutButton.disabled = busy || !items.length;
  checkoutButton.textContent = busy ? 'Opening checkout…' : 'Continue to checkout';
  document.getElementById('cart-close').disabled = document.getElementById('cart-continue').disabled = busy;
  dialog.setAttribute('aria-busy',String(busy));
  for (const {button,getItem} of purchaseBindings) {
    const item = getItem();
    const variant = variantFor(item,catalog);
    button.textContent = `Add to cart — ${money(variant?.price ?? PRODUCTS[item.product].price)}`;
    button.disabled = busy;
  }
  // The product prices and button prices use Shopify's catalog once loaded.
  const journalBinding = purchaseBindings.find(binding => binding.getItem().product === 'journal');
  const journalPrice = journalBinding && variantFor(journalBinding.getItem(),catalog)?.price;
  if (journalPrice) document.querySelector('[data-journal-price]').textContent = money(journalPrice);
  if (catalog?.refill) document.querySelectorAll('[data-refill-price]').forEach(el => { el.textContent = money(catalog.refill.price); });
}
async function loadCatalog(force = false) {
  if (!catalogPromise || force) catalogPromise = client.catalog().then(value => { catalog = value; render(); return value; }).catch(cause => { catalogPromise = null; throw cause; });
  return catalogPromise;
}

export function bindPurchase(button, getItem) {
  purchaseBindings.push({button,getItem});
  button.addEventListener('click', () => {
    try { items = addItem(items,getItem()); status(); persist(); openCart(button); render(); announce('Your combination was added to the cart.'); }
    catch (cause) { status(cause.message); openCart(button); }
  });
  render();
  // A network problem must not prevent choosing or saving combinations.
  loadCatalog().catch(() => {});
  return render;
}

checkoutButton.addEventListener('click', async () => {
  if (busy || !items.length) return;
  const snapshot = items.map(item => normalizeItem(item));
  const oldPrices = snapshot.map(item => variantFor(item,catalog)?.price ?? PRODUCTS[item.product].price);
  busy = true; status(); render();
  try {
    const freshCatalog = await loadCatalog(true);
    checkoutLines(snapshot,freshCatalog);
    if (snapshot.some((item,index) => variantFor(item,freshCatalog).price !== oldPrices[index])) throw new Error('A product price has changed. Review the updated subtotal, then continue to checkout.');
    const url = await client.checkout(snapshot,freshCatalog);
    // Keep the local cart when navigating: cancelled/failed checkouts and Back
    // must preserve the buyer's exact combinations. No customer/payment data
    // or Shopify cart secrets are stored on this site.
    window.location.assign(url);
  } catch (cause) { status(cause.message); }
  finally { busy = false; render(); }
});
window.addEventListener('pageshow', () => { busy = false; render(); });
document.getElementById('cart-dispatch').textContent = DISPATCH;
render();
