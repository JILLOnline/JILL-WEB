// Single internal route registry for My JILL. No duplicate Shopify app pages.
export const HUB_ROUTES = Object.freeze([
  {id:'overview',label:'Overview',path:''},
  {id:'rewards',label:'Rewards',path:'rewards'},
  {id:'coupons',label:'Coupons',path:'coupons'},
  {id:'custom-orders',label:'Custom Orders',path:'custom-orders'},
  {id:'contact-requests',label:'Contact Requests',path:'contact-requests'},
  {id:'messages',label:'Messages',path:'messages'},
  {id:'celebrations',label:'Celebrations',path:'celebrations'},
  {id:'saved',label:'Saved for You',path:'saved'},
  {id:'settings',label:'JILL Settings',path:'settings'},
]);

export function canonicalRoute(route) {
  return HUB_ROUTES.some((item) => item.id===route) ? route : 'overview';
}
export function routeFromEntry(entry) {
  if (!entry?.url) return 'overview';
  try {
    const url = new URL(entry.url);
    const last = url.pathname.split('/').filter(Boolean).at(-1);
    // Shopify's currentEntry can be either the resolved account URL or the
    // extension://route target; in the latter the route may be the hostname.
    return canonicalRoute(last || (url.protocol === 'extension:' ? url.hostname : 'overview'));
  } catch {
    return 'overview';
  }
}
// A conversation ID is a navigation hint. Each destination rechecks its signed list.
export function conversationFromEntry(entry) {
  try {
    const url=new URL(entry.url);
    const route=routeFromEntry(entry);
    const ids=url.searchParams.getAll('conversation');
    if(!['messages','contact-requests'].includes(route)||ids.length===0)return null;
    // A malformed explicit link must not open the first unrelated thread.
    return ids.length===1&&validConversationId(route,ids[0])?ids[0]:'';
  } catch { return null; }
}
function validConversationId(route,id) {
  if(typeof id!=='string'||['__proto__','constructor','prototype'].includes(id))return false;
  if(route==='contact-requests')return /^jill:contact:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id);
  return route==='messages'&&/^[A-Za-z0-9._:-]{8,128}$/.test(id);
}
export function extensionRoute(route,conversationId=null) {
  const item=HUB_ROUTES.find((x)=>x.id===canonicalRoute(route));
  return 'extension://' + item.path + (validConversationId(item.id,conversationId)
    ? '?conversation='+encodeURIComponent(conversationId) : '');
}
