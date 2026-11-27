import assert from 'node:assert/strict';
import {readWorkRewardsOffers,workRewardOffersEnabled}
  from '../services/jill-order-desk/app-home/app/rewards-offers.server.ts';
const now=Date.parse('2026-11-27T22:00:00.000Z');
const snapshot={version:1,synced_at:'2026-11-27T21:58:00.000Z',
  offers:[
    {code:'CURRENT',summary:'November offer',details:'Terms',ends_at:'2026-11-28T00:00:00.000Z'},
    {code:'ENDED',summary:'Ended',ends_at:'2026-11-26T00:00:00.000Z'},
  ],
  upcoming:[{title:'December offer',summary:'Coming soon',starts_at:'2026-12-01T00:00:00.000Z'}],
};
const admin=(value,errors)=>({graphql:async query=>{
  assert.match(query,/jill_promotions/);
  return Response.json({errors,data:{shop:{snapshot:{value:JSON.stringify(value)}}}});
}});
const catalog=await readWorkRewardsOffers(admin(snapshot),now);
assert.equal(catalog.active.length,1);
assert.equal(catalog.active[0].summary,'November offer');
assert.equal(catalog.upcoming[0].title,'December offer');
assert.doesNotMatch(JSON.stringify(catalog),/CURRENT|ENDED/);
const badUpcoming=await readWorkRewardsOffers(admin({...snapshot,upcoming:[{...snapshot.upcoming[0],code:'PRIVATE'}]}),now);
assert.equal(badUpcoming.upcoming,null);
assert.equal(badUpcoming.active.length,1);
await assert.rejects(readWorkRewardsOffers(admin({...snapshot,synced_at:'2026-11-27T20:00:00.000Z'}),now));
await assert.rejects(readWorkRewardsOffers(admin(snapshot,[{}]),now));
const config={JILL_WORK_HOST_STAGE:'canary',JILL_WORK_HQ_REWARD_JOURNAL_ENABLED:'true',JILL_WORK_HQ_REWARD_OFFERS_ENABLED:'true'};
assert.equal(workRewardOffersEnabled(config),true);
assert.equal(workRewardOffersEnabled({...config,JILL_WORK_HQ_REWARD_JOURNAL_ENABLED:'false'}),false);
console.log('PASS HQ Offers: existing Shopify mirror, freshness, schedule, code redaction and gate.');
