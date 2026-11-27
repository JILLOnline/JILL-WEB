import {type LoaderFunctionArgs} from "react-router";
import {workContactUnifiedEnabled} from "../work-contact-source.server";
import {workShopify} from "../shopify.server";
import {authenticateWorkAdminOnce} from "../../../work-admin-auth-once.mjs";
import {handleWorkNotifications} from "../../../work-notifications.mjs";
import {readWorkMerchantSourceCached} from "../../../work-merchant-source-cache.mjs";

export function loader({request,context}:LoaderFunctionArgs){
  const env=context.cloudflare.env;
  return handleWorkNotifications({
    request,
    enabled:env.JILL_WORK_HOST_STAGE==="canary"&&
      env.JILL_WORK_HQ_NOTIFICATIONS_ENABLED==="true"&&Boolean(env.JILL_HQ_MERCHANT_READ_SECRET),
    db:env.JILL_ORDER_DESK_WORK_DB,
    unifiedContact:workContactUnifiedEnabled(env),
    contactEnabled:env.JILL_WORK_CONTACT_INBOX_ENABLED==="true",
    authenticate:{admin:()=>authenticateWorkAdminOnce({
      scope:context.cloudflare,
      authenticate:()=>workShopify(env).authenticate.admin(request),
    })},
    readSource:()=>readWorkMerchantSourceCached({
      scope:context.cloudflare,secret:env.JILL_HQ_MERCHANT_READ_SECRET,
    }),
  });
}
export const action=loader;
