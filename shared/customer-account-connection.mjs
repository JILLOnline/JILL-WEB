// Each app build pins one shop and one signed account gateway.
const WORK_SHOP = 'jill-work.myshopify.com';
const LIVE_SHOP = 'jqtdgr-1y.myshopify.com';
const WORK_GATEWAY = 'https://jill-work-custom-orders-qa.jill-work-custom-orders.workers.dev';
const LIVE_GATEWAY = 'https://jill-account-gateway-live.jill-work-custom-orders.workers.dev';

export function createCustomerAccountConnection({stage, gateway} = {}) {
  if (stage === 'work' && (gateway ?? WORK_GATEWAY) === WORK_GATEWAY)
    return Object.freeze({shop: WORK_SHOP, gateway: WORK_GATEWAY});
  if (stage !== 'live') throw Error('invalid_customer_account_stage');
  if (!gateway) return Object.freeze({shop: LIVE_SHOP, gateway: null});
  const url = new URL(gateway);
  if (url.protocol !== 'https:' || url.origin !== gateway ||
      url.hostname === WORK_SHOP || (url.hostname.endsWith('.jill-work-custom-orders.workers.dev') && url.hostname !== new URL(LIVE_GATEWAY).hostname) ||
      url.hostname === 'example.com' || url.hostname.endsWith('.example.com'))
    throw Error('invalid_live_customer_account_gateway');
  return Object.freeze({shop: LIVE_SHOP, gateway});
}

export const accountConnection = createCustomerAccountConnection({stage: 'live', gateway: LIVE_GATEWAY});

export function accountEndpoint(path) {
  return accountConnection.gateway ? new URL(path, accountConnection.gateway).href : null;
}
