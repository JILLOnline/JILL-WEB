import {createHash} from 'node:crypto';
import {handleLiveCustomOrderAccountRead} from '../../backend/custom-order-account-read.mjs';

import {handleLiveCustomerReply} from '../../backend/custom-order-conversation.mjs';

import {handleLiveContactAccountRead} from '../../backend/work-contact-account-read.mjs';
import {readLiveContactConversationV2} from '../../backend/work-contact-conversation-v2.mjs';
import {persistLiveCustomerContactReply} from '../../backend/work-contact-customer-reply.mjs';

const contactRoutes = new Map([
  ['/jill-contact-account', handleLiveContactAccountRead],
  ['/jill-contact-conversation-v2', readLiveContactConversationV2],
  ['/jill-contact-reply', persistLiveCustomerContactReply],
]);

const SHOP = 'jqtdgr-1y.myshopify.com';
const ACCOUNT_ROUTE = '/jill-custom-order-account';

export function handleLiveAccountRequest(request, env) {
  const path = new URL(request.url).pathname;
  const contactHandler = contactRoutes.get(path);
  if (contactHandler) {
    const enabled = env?.JILL_LIVE_CONTACT_ACCOUNT_ENABLED === 'true' &&
      (path !== '/jill-contact-reply' || env.JILL_LIVE_CONTACT_REPLY_ENABLED === 'true');
    return contactHandler({
      request, enabled, includeActivity: new URL(request.url).searchParams.get('includeActivity') === '1',
      customerRepliesEnabled: path === '/jill-contact-conversation-v2' &&
        env?.JILL_LIVE_CONTACT_REPLY_ENABLED === 'true',
      shopifyAppSecret: env?.JILL_LIVE_SHOPIFY_API_SECRET,
      db: env?.JILL_ORDER_DESK_LIVE_DB, rateLimit: identity => allowAccountRequest(env, identity),
    });
  }

  const isReply = path === '/jill-custom-order-reply';
  if (path !== ACCOUNT_ROUTE && !isReply) return new Response(null, {status: 404});
  const handle = isReply ? handleLiveCustomerReply : handleLiveCustomOrderAccountRead;
  if (env?.JILL_LIVE_ACCOUNT_READ_ENABLED !== 'true' ||
      typeof env?.LIVE_ACCOUNT_RATE_LIMITER?.getByName !== 'function') {
    return handle(request);
  }

  const repliesEnabled = env.JILL_LIVE_ACCOUNT_REPLY_ENABLED === 'true';
  return handle(request, {
    enabled: repliesEnabled,
    conversationEnabled: repliesEnabled,
    shopifyAppSecret: env.JILL_LIVE_SHOPIFY_API_SECRET,
    productionGatewaySecret: env.JILL_LIVE_REQUEST_GATEWAY_SECRET,
    productionRequestEndpoint: env.JILL_LIVE_REQUEST_AUTHORITY_URL,
    rateLimit: identity => allowAccountRequest(env, identity),
  });
}

async function allowAccountRequest(env, {shop, customer}) {
  if (shop !== SHOP) return false;
  const client = createHash('sha256').update(customer).digest('hex').slice(0, 32);
  const limiter = env.LIVE_ACCOUNT_RATE_LIMITER.getByName('jill-live-account-read');
  return limiter.allow({shop, client, minute: Math.floor(Date.now() / 60000)});
}
