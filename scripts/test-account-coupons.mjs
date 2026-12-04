import assert from 'node:assert/strict';
import fs from 'node:fs';
import {CUSTOMER_ACCOUNT_API} from '../shared/customer-account-api.mjs';
import {
  STOREFRONT_API, PUBLIC_PROMOTIONS_QUERY, PERSONAL_WALLET_QUERY,
  loadPersonalCoupons, loadPublicPromotionCatalog,
} from '../shared/customer-coupons.mjs';

const read = path => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const includesAll = (source, owner, markers) => {
  for (const marker of markers) assert.ok(source.includes(marker), owner + ' is missing ' + marker);
};
const standalone = read('extensions/jill-account-coupons/src/Coupons.jsx');
const dashboard = read('extensions/jill-account-dashboard/src/pages/Coupons.jsx');
const overview = read('extensions/jill-account-dashboard/src/pages/Overview.jsx');

includesAll(read('extensions/jill-account-coupons/shopify.extension.toml'), 'Coupons extension', [
  'api_version = "2026-07"',
  'handle = "jill-account-coupons"',
  'uid = "dfb3e6f0-162d-b114-19a1-d854706d0d45166f43aa"',
  'target = "customer-account.page.render"',
  'module = "./src/Coupons.jsx"',
  'api_access = true',
]);
includesAll(read('extensions/jill-account-dashboard/shopify.extension.toml'), 'Dashboard extension', [
  'handle = "jill-account-dashboard"',
  'uid = "2f093e56-265e-4263-57fc-eb7b7a8a3f49ccd3b19a"',
]);
includesAll(read('extensions/jill-account-home/shopify.extension.toml'), 'Settings extension', [
  'handle = "jill-account-home"',
  'uid = "923e30e6-dbf9-f48a-57a6-0dbd1ab57763f55ebbde"',
  'target = "customer-account.profile.block.render"',
]);
includesAll(standalone, 'Coupons compatibility route', [
  "from '../../jill-account-dashboard/src/pages/Coupons.jsx'",
  'extension:jill-account-dashboard/',
  '<Coupons onNavigate={returnToHub}',
]);
includesAll(overview, 'Dashboard wallet', ["from './Coupons.jsx'", '<Coupons walletRevision=']);
includesAll(dashboard, 'Shared Coupons screen', [
  'loadPersonalCoupons()', 'loadPublicPromotionCatalog()', 'REWARDS_REFRESH_MS',
  'clearInterval(timer)', 'walletRevision', 'stale:true', 'canUse={Boolean(store)&&!feed.stale}',
]);
for (const source of [standalone, dashboard]) {
  assert.doesNotMatch(source, /X-Shopify-Access-Token|admin\/api|shopify:\/\/|\bfetch\(/,
    'Renderers delegate transport to the shared loaders');
}
assert.match(PERSONAL_WALLET_QUERY, /customer\s*\{[\s\S]+namespace:\s*"jill_rewards"\s*,\s*key:\s*"coupons"/);
assert.match(PUBLIC_PROMOTIONS_QUERY, /shop\s*\{[\s\S]+namespace:\s*"jill_promotions"\s*,\s*key:\s*"active_public_codes"/);

const now = Date.parse('2026-12-04T12:00:00Z');
const iso = minutes => new Date(now + minutes * 60_000).toISOString();
const requestFor = (expectedUrl, query, data) => async (url, options) => {
  assert.equal(url, expectedUrl);
  assert.equal(options.method, 'POST');
  assert.deepEqual(JSON.parse(options.body), {query});
  assert.deepEqual(options.headers, {'Content-Type':'application/json'});
  return Response.json({data});
};
const wallet = coupons => requestFor(CUSTOMER_ACCOUNT_API, PERSONAL_WALLET_QUERY, {
  customer: {id:'gid://shopify/Customer/123', coupons:{value:JSON.stringify(coupons)}},
});
const coupon = {code:'FIXTURE-REWARD', status:'active', expires_at:iso(60), points:20, value:12, minimum:50};
assert.deepEqual(await loadPersonalCoupons(wallet({coupons:[coupon]}),now), [{
  code:'FIXTURE-REWARD', value:12, minimum:50, points:20, expiresAt:iso(60), status:'active',
}]);
assert.deepEqual(await loadPersonalCoupons(wallet([]), now), []);
assert.equal((await loadPersonalCoupons(wallet([{...coupon,expires_at:iso(-1)}]),now))[0].status,'expired');
await assert.rejects(loadPersonalCoupons(wallet([{...coupon,code:''}]),now),/invalid coupon/);
await assert.rejects(loadPersonalCoupons(requestFor(CUSTOMER_ACCOUNT_API, PERSONAL_WALLET_QUERY, {
  customer:null,
}),now),/Authenticated customer/);
await assert.rejects(loadPersonalCoupons(requestFor(CUSTOMER_ACCOUNT_API, PERSONAL_WALLET_QUERY, {
  customer:{id:'gid://shopify/Customer/123',coupons:null},
}),now),/wallet is unavailable/);

const snapshot = {
  version:1, synced_at:iso(-1),
  offers:[
    {code:'FIXTURE-ACTIVE',summary:'Current offer',starts_at:iso(-60),ends_at:iso(60)},
    {code:'FIXTURE-EXPIRED',summary:'Expired offer',ends_at:iso(-1)},
    {code:'FIXTURE-FUTURE',summary:'Future offer',starts_at:iso(120)},
  ],
  upcoming:[
    {title:'Later offer',summary:'Starts later',starts_at:iso(120),kind:'basic'},
    {title:'Soon offer',summary:'Starts soon',starts_at:iso(30),kind:'free_shipping'},
  ],
};
const publicFeed = value => requestFor(STOREFRONT_API, PUBLIC_PROMOTIONS_QUERY, {
  shop:{promotionSnapshot:{value:JSON.stringify(value)}},
});
const {offers,upcoming,upcomingError} = await loadPublicPromotionCatalog(publicFeed(snapshot),now);
assert.deepEqual(offers.map(offer=>offer.code), ['FIXTURE-ACTIVE']);
assert.deepEqual(upcoming.map(offer=>offer.title), ['Soon offer','Later offer']);
assert.equal(upcomingError,false);
assert.ok(upcoming.every(offer=>!Object.hasOwn(offer,'code')));
assert.deepEqual(await loadPublicPromotionCatalog(publicFeed({
  ...snapshot,offers:[],upcoming:[],
}),now),{offers:[],upcoming:[],upcomingError:false});
assert.deepEqual(await loadPublicPromotionCatalog(publicFeed({
  ...snapshot,upcoming:[{...snapshot.upcoming[0],code:'FIXTURE-PRIVATE'}],
}),now),{offers,upcoming:[],upcomingError:true});
await assert.rejects(loadPublicPromotionCatalog(publicFeed({...snapshot,synced_at:iso(-11)}),now),/fresh Shopify sync/);

console.log('Shared account Coupons: extension identities, personal wallet, current and upcoming offers, and stale-feed guards passed.');
