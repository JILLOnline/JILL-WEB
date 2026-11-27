import {type ActionFunctionArgs,type LoaderFunctionArgs} from "react-router";
import {workShopify} from "../shopify.server";
import {handleWorkRequestThread,projectWorkMessageOrganizationSource,readWorkRequestThread} from "../../../work-request-thread.mjs";
import {handleWorkArchiveWrite} from "../../../work-request-archive-store.mjs";

function messageOrganizationEnabled(env:{JILL_WORK_HOST_STAGE?:string;
  JILL_WORK_CONVERSATION_ENABLED?:string;JILL_WORK_HQ_MESSAGE_ARCHIVE_ENABLED?:string}){
  return env.JILL_WORK_HOST_STAGE==="canary"&&env.JILL_WORK_CONVERSATION_ENABLED==="true"&&
    env.JILL_WORK_HQ_MESSAGE_ARCHIVE_ENABLED==="true";
}
type MessageOrganizationEnv={JILL_WORK_HQ_MESSAGE_ARCHIVE_ENABLED?:string};

export async function loader({request,context}:LoaderFunctionArgs){
  const env=context.cloudflare.env as typeof context.cloudflare.env & MessageOrganizationEnv;
  return handleWorkRequestThread({request,authenticate:workShopify(env).authenticate,
    db:env.JILL_ORDER_DESK_WORK_DB,secret:env.JILL_HQ_MERCHANT_READ_SECRET,
    enabled:env.JILL_WORK_CONVERSATION_ENABLED==="true",
    messageOrganizationEnabled:messageOrganizationEnabled(env)});
}
export async function action({request,context}:ActionFunctionArgs){
  const env=context.cloudflare.env as typeof context.cloudflare.env & MessageOrganizationEnv;
  const params=new URL(request.url).searchParams;
  const submissionId=params.size===1?params.get("submission_id")??"":"";
  return handleWorkArchiveWrite({
    request,enabled:messageOrganizationEnabled(env),messageParent:submissionId,
    authenticate:workShopify(env).authenticate,db:env.JILL_ORDER_DESK_WORK_DB,
    readMessageSources:async()=>projectWorkMessageOrganizationSource(await readWorkRequestThread({
      submissionId,secret:env.JILL_HQ_MERCHANT_READ_SECRET,
    })),
  });
}
