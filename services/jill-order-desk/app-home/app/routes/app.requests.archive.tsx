// Owner-only WORK soft archive, normally OFF until distinct D1 migration
// and explicit release. Never calls Google or Shopify deletions.
import {type ActionFunctionArgs,type LoaderFunctionArgs} from "react-router";
import {workShopify} from "../shopify.server";
import {archiveEnabled,readArchive} from "../work-request-archive.server";
import {handleWorkArchiveWrite,handleWorkRequestFolderWrite}
  from "../../../work-request-archive-store.mjs";
import {readWorkGoogleQaMerchantList}
  from "../../../work-google-merchant-read.mjs";

export async function loader(args:LoaderFunctionArgs){
  return readArchive(args);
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
