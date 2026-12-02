import {DurableObject} from 'cloudflare:workers';
import {consumeQuota} from './limiter.mjs';
import {handleLiveAccountRequest} from './live-account-handler.mjs';

export class LiveAccountRateLimiter extends DurableObject {
  async allow({shop, client, minute}) {
    if (shop !== 'jqtdgr-1y.myshopify.com') return false;
    return consumeQuota(this.ctx.storage.sql, {bucket: minute, client});
  }
}

export default {fetch: handleLiveAccountRequest};
