import assert from 'node:assert/strict';
import {normalizeItem, configurationKey, addItem, restoreCart, orderAttributes, checkoutLines, verifyCartLines} from '../commerce/cart-model.mjs';
import {createShopifyClient, parseCatalog} from '../commerce/shopify.mjs';

const books = [{type:'sketch',color:'blue'},{type:'lined',color:'black'},{type:'dotted',color:'ivory'}];
const journal = normalizeItem({product:'journal',cover:'brown',books});
const refill = normalizeItem({product:'refill',books});
const variant = (id,price=59) => ({id:`gid://shopify/ProductVariant/${id}`,price,currency:'USD',available:true});
const catalog = {journal:{brown:variant(1),black:variant(2),olive:variant(3)},refill:variant(4,10)};
const expectedTypes = {blank:'Sketch',lined:'Lined',dotted:'Dotted'};
const expectedColors = {journal:{ivory:'Ivory',blue:'Cobalt',black:'Charcoal'},refill:{ivory:'Ivory',blue:'Blue',black:'Black'}};
const variants = new Set();
for (const product of ['journal','refill']) for (const cover of product === 'journal' ? ['brown','black','olive'] : [null]) {
  for (let permutation=0;permutation<729;permutation++) {
    let n = permutation;
    const selection = Array.from({length:3},() => { const v=n%9;n=Math.floor(n/9);return {type:['blank','lined','dotted'][v%3],color:['ivory','blue','black'][Math.floor(v/3)]}; });
    const item = normalizeItem({product,cover,books:selection});
    const attrs = orderAttributes(item), saved = JSON.parse(attrs.find(a=>a.key==='_3sg_configuration').value);
    assert.deepEqual(saved.books,selection);
    assert.deepEqual(attrs.filter(a=>a.key.startsWith('Book ')),selection.map((book,i)=>({key:`Book ${i+1}`,value:`(${expectedTypes[book.type]}, ${expectedColors[product][book.color]})`})));
    const signature = JSON.stringify(checkoutLines([item],catalog)[0]);
    assert.ok(!variants.has(signature),'Different combinations must produce different Shopify lines'); variants.add(signature);
  }
}
assert.equal(variants.size,2916);
const added = addItem([],journal);
books[0].color='black';
assert.equal(added[0].books[0].color,'blue','Cart must snapshot, not reference the live configurator');
const changed = {...journal,books:journal.books.map((b,i)=>i===0?{...b,color:'black'}:b)};
const two = addItem(added,changed);
assert.equal(two.length,2);
assert.equal(addItem(two,journal)[0].quantity,2);
assert.equal(two[0].quantity,1,'Updates must not mutate prior cart state');
assert.notEqual(configurationKey(journal),configurationKey(changed));
assert.deepEqual(restoreCart({version:1,items:[journal,changed,refill]}),[journal,changed,refill]);
assert.deepEqual(restoreCart({version:1,items:[{...journal,quantity:-1}]}),[]);
assert.deepEqual(restoreCart({version:7,items:[journal]}),[]);
for (const bad of [{...journal,books:[]},{...journal,cover:'red'},{...journal,quantity:1.5},{...journal,quantity:0},{...journal,books:[{type:'anything',color:'blue'},...journal.books.slice(1)]}]) assert.throws(()=>normalizeItem(bad));
assert.throws(()=>checkoutLines([journal],{...catalog,journal:{brown:{...catalog.journal.brown,available:false}}}),/unavailable/);
const lines = checkoutLines([journal,changed,refill],catalog);
const responseLines = lines.map(line=>({quantity:line.quantity,attributes:line.attributes,merchandise:{id:line.merchandiseId}}));
verifyCartLines(lines,responseLines.toReversed());
assert.throws(()=>verifyCartLines(lines,responseLines.slice(1)),/confirm/);
assert.throws(()=>verifyCartLines(lines,responseLines.map((line,i)=>i?line:{...line,quantity:2})),/confirm/);
assert.throws(()=>verifyCartLines(lines,responseLines.map((line,i)=>i?line:{...line,attributes:line.attributes.slice(1)})),/confirm/);
assert.throws(()=>verifyCartLines(lines,responseLines.map((line,i)=>i?line:{...line,attributes:line.attributes.map(a=>a.key==='Book 1'?{...a,value:'(Sketch, Ivory)'}:a)})),/confirm/);

const config = {domain:'example.myshopify.com',apiVersion:'2026-10',handles:{journal:'journal',refill:'refill'},checkoutHosts:['example.myshopify.com']};
let submitted;
const mock = payload => async (url,options) => { assert.equal(url,'https://example.myshopify.com/api/2026-10/graphql.json');submitted=JSON.parse(options.body);return {ok:true,json:async()=>payload}; };
const good = {data:{cartCreate:{cart:{checkoutUrl:'https://example.myshopify.com/checkouts/test',lines:{nodes:responseLines}},userErrors:[],warnings:[]}}};
assert.equal(await createShopifyClient(config,mock(good)).checkout([journal,changed,refill],catalog),'https://example.myshopify.com/checkouts/test');
assert.deepEqual(submitted.variables.input.lines,lines);
assert.ok(!JSON.stringify(submitted).includes('unitPrice'),'Shopify owns all prices');
for (const url of ['http://example.myshopify.com/checkouts/test','https://example.myshopify.com.evil.test/checkout','javascript:alert(1)','https://user:password@example.myshopify.com/checkouts/test']) {
  const payload = structuredClone(good);payload.data.cartCreate.cart.checkoutUrl=url;
  await assert.rejects(createShopifyClient(config,mock(payload)).checkout([journal,changed,refill],catalog));
}
for (const field of ['userErrors','warnings']) {
  const payload=structuredClone(good);payload.data.cartCreate[field]=[{message:'Inventory changed'}];
  await assert.rejects(createShopifyClient(config,mock(payload)).checkout([journal,changed,refill],catalog),/could not be added/);
}
await assert.rejects(createShopifyClient(config,async()=>{throw new TypeError('offline');}).checkout([journal],catalog),/cart is saved/);
await assert.rejects(createShopifyClient(config,mock({errors:[{message:'Access denied'}]})).catalog(),/unavailable/);
await assert.rejects(createShopifyClient(config,async()=>({ok:false})).catalog(),/unavailable/);
const parsed = parseCatalog({journal:{variants:{nodes:[{id:'gid://shopify/ProductVariant/1',availableForSale:true,selectedOptions:[{name:'Cover color',value:'Brown'}],price:{amount:'59.00',currencyCode:'USD'}}]}},refill:{variants:{nodes:[{id:'gid://shopify/ProductVariant/4',availableForSale:true,price:{amount:'10.00',currencyCode:'USD'}}]}}});
assert.deepEqual(parsed.journal.brown,catalog.journal.brown);assert.deepEqual(parsed.refill,catalog.refill);
assert.equal(parseCatalog({refill:{variants:{nodes:[{id:'gid://shopify/ProductVariant/4',price:{amount:'10',currencyCode:'CAD'}}]}}}).refill,null);
console.log('Commerce checks passed: 2,916 configurations, immutable cart snapshots, distinct same-variant lines, quantities, persistence, Shopify attribute verification, inventory/network failures, and safe checkout URLs.');
