// Owner-only WORK soft archive, normally OFF until distinct D1 migration
// and explicit release. Never calls Google or Shopify deletions.
import {type ActionFunctionArgs,type LoaderFunctionArgs} from "react-router";
import {workShopify} from "../shopify.server";
import {authenticateWorkAdminOnce} from "../../../work-admin-auth-once.mjs";
import {handleWorkArchiveRead,handleWorkArchiveWrite,handleWorkRequestFolderWrite}
  from "../../../work-request-archive-store.mjs";
import {readWorkGoogleQaMerchantList}
  from "../../../work-google-merchant-read.mjs";

function archiveEnabled(env:{
  JILL_WORK_HOST_STAGE?:string;JILL_WORK_HQ_ARCHIVE_ENABLED?:string;
}) {
  return env.JILL_WORK_HOST_STAGE==="canary" &&
    env.JILL_WORK_HQ_ARCHIVE_ENABLED==="true";
}
export async function loader(args:LoaderFunctionArgs){
  return readArchive(args);
}
function readArchive({request,context}:LoaderFunctionArgs,submissionIds?:string[]){
  const env=context.cloudflare.env as typeof context.cloudflare.env & {
    JILL_WORK_HQ_ARCHIVE_ENABLED?:string;
  };
  return handleWorkArchiveRead({
    request,enabled:archiveEnabled(env),
    authenticate:{admin:()=>authenticateWorkAdminOnce({
      scope:context.cloudflare,
      authenticate:()=>workShopify(env).authenticate.admin(request),
    })},
    db:env.JILL_ORDER_DESK_WORK_DB,
    submissionIds,
  });
}
export async function action({request,context}:ActionFunctionArgs){
  const env=context.cloudflare.env as typeof context.cloudflare.env & {
    JILL_WORK_HQ_ARCHIVE_ENABLED?:string;
  };
  if(new URL(request.url).searchParams.get("manage")==="folder")
    return handleWorkRequestFolderWrite({request,enabled:archiveEnabled(env),
      authenticate:workShopify(env).authenticate,db:env.JILL_ORDER_DESK_WORK_DB});
  return handleWorkArchiveWrite({
    request,enabled:archiveEnabled(env),
    authenticate:workShopify(env).authenticate,
    db:env.JILL_ORDER_DESK_WORK_DB,
    readFreshList:()=>readWorkGoogleQaMerchantList({
      secret:env.JILL_HQ_MERCHANT_READ_SECRET,
    }),
  });
}

// Home and Messages use the same authorized overlay as Requests. A failed
// read must never be presented as a verified empty archive.
export async function readArchiveOverlay(args:LoaderFunctionArgs,submissionIds:string[],
  {includeTrash=false}={}):Promise<string[]|null>{
  if(!archiveEnabled(args.context.cloudflare.env))return [];
  const response=await readArchive(args,submissionIds);
  if(!response.ok)return null;
  const model=await response.json() as {ok?:boolean;states?:Array<{
    submission_id:string;is_removed:boolean;is_trashed:boolean}>};
  if(!model.ok||!Array.isArray(model.states))return null;
  return model.states.filter(row=>row.is_removed||(includeTrash&&row.is_trashed))
    .map(row=>row.submission_id);
}
