import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {prepareWorkQuoteCalculation,projectWorkQuoteCalculation} from '../../services/jill-order-desk/work-quote-calculation.mjs';
import {workDraftOrderCorrelation} from '../../services/jill-order-desk/work-quote-commerce-handoff.mjs';
import {freezeWorkQuote,publishWorkQuote,recordWorkQuoteDecision} from '../../services/jill-order-desk/work-quote-agreement.mjs';
const SHOP='jill-work.myshopify.com',APP='f8e1ebdbae84490dc8ea5b133637e6c0',GID='gid://shopify/Customer/111';
const ID='jill:readback-synthetic-111',DRAFT='gid://shopify/DraftOrder/111',NOW=1794657600000;
const OP='00000000-0000-0000-0000-000000000111',SECRET='synthetic-draft-read-proof-not-a-credential';
const source={customer_gid:GID,revision:3,sha256:'a'.repeat(64)};
const intent={customer_gid:GID,lines:[{variant_id:'gid://shopify/ProductVariant/111',quantity:2,unit_price_cents:500,options:'Blue / Maya'}],
 fulfillment:'shipping',address:{address1:'1 Synthetic Way',city:'Test',provinceCode:'FL',zip:'32218',countryCode:'US'},
 shipping:{title:'Approved shipping',amount_cents:100},reward:{reservation_id:'synthetic-reservation-111',code:'ORIGINAL_V13_CODE',discount_cents:50,policy:'v13'}};
const prepared=prepareWorkQuoteCalculation(intent),bag=cents=>({shopMoney:{amount:(cents/100).toFixed(2),currencyCode:'USD'},presentmentMoney:{amount:(cents/100).toFixed(2),currencyCode:'USD'}});
const calculated={currencyCode:'USD',presentmentCurrencyCode:'USD',customer:{id:GID},taxesIncluded:false,acceptAutomaticDiscounts:false,
 discountCodes:['ORIGINAL_V13_CODE'],warnings:[],lineItems:[{variant:{id:intent.lines[0].variant_id},quantity:2,custom:false,
 customAttributes:prepared.variables.input.lineItems[0].customAttributes,originalTotalSet:bag(1000)}],
 totalShippingPriceSet:bag(100),totalTaxSet:bag(20),totalDiscountsSet:bag(50),totalPriceSet:bag(1070)};
const calculation=projectWorkQuoteCalculation({prepared,result:{data:{draftOrderCalculate:{userErrors:[],calculatedDraftOrder:calculated}}},nowMs:NOW}).calculation;
const frozen=freezeWorkQuote({submissionId:ID,revision:1,source,calculation,nowMs:NOW,expiresAtMs:NOW+3600000,staffId:'123'});
const accepted={terms:frozen.terms,hash:frozen.hash,staffId:'123',operationId:OP,commerceState:'needs_reconciliation',draftGid:DRAFT};
const correlation=workDraftOrderCorrelation({accepted});
const rawDraft={...structuredClone(calculated),id:DRAFT,ready:true,allowDiscountCodesInCheckout:false,allVariantPricesOverridden:true,
 appliedDiscount:null,customAttributes:[...correlation.customAttributes,{key:'internal_cost',value:'PRIVATE staff diagnostic'}],
 tags:[correlation.tag,'unrelated-tag'],shippingAddress:prepared.intent.address,shippingLine:{title:intent.shipping.title},
 lineItems:{nodes:calculated.lineItems.map(l=>({...l,components:[],appliedDiscount:null,priceOverride:{amount:'5.00',currencyCode:'USD'}})),pageInfo:{hasNextPage:false}},
 note2:'PRIVATE staff note',internal_cost:9876,diagnostics:'PRIVATE'};
const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
sql.exec(readFileSync('services/jill-order-desk/quote-proposals/0009_work_quote_agreements.sql','utf8'));
const db={prepare(text){return {bind(...values){const execute=()=>{const row=sql.prepare(text).run(...values);return {meta:{changes:Number(row.changes)}};};return {
 first:async()=>text.includes('FROM jill_merchant_authority')?(true?{shop:SHOP,environment:'WORK',app_client_id:APP,owner_staff_id:'123'}:null):
  text.includes('FROM jill_merchant_grants')?null:sql.prepare(text).get(...values)??null,
 run:async()=>execute(),execute,
};}};},async batch(statements){sql.exec('BEGIN');try{const rows=statements.map(x=>x.execute());sql.exec('COMMIT');return rows;}
 catch(error){sql.exec('ROLLBACK');throw error;}}};

export {SHOP,APP,GID,ID,DRAFT,NOW,OP,source,prepared,frozen,accepted,rawDraft,db,sql};
export async function seed(){
 await publishWorkQuote({db,frozen,operationId:'00000000-0000-0000-0000-000000000001',expectedRevision:0,readAuthorizedSource:async()=>source,now:()=>NOW});
 await recordWorkQuoteDecision({db,submissionId:ID,operationId:OP,revision:1,hash:frozen.hash,decision:'accept',identity:{shop:SHOP,customerGid:GID},readOwnedSource:async()=>source,nowMs:NOW});
 sql.prepare("UPDATE jill_work_commerce_intents SET state='draft_linked',draft_gid=? WHERE submission_id=?").run(DRAFT,ID);
 sql.prepare('INSERT INTO jill_work_commerce_links VALUES (?,?,?,?,?)').run(SHOP,ID,DRAFT,null,frozen.hash);
}
