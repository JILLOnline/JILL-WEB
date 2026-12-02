// Single internal route registry for My JILL. No duplicate Shopify app pages.
export const HUB_ROUTES = Object.freeze([
  {id:'overview',label:'Overview',path:''},
  {id:'rewards',label:'Rewards',path:'rewards'},
  {id:'coupons',label:'Coupons',path:'coupons'},
  {id:'requests',label:'Requests',path:'requests'},
  {id:'custom-orders',label:'Custom Orders',path:'custom-orders'},
  {id:'contact-requests',label:'Contact Requests',path:'contact-requests'},
  {id:'messages',label:'Messages',path:'messages'},
  {id:'notifications',label:'Notifications',path:'notifications'},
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
export function extensionRoute(route) {
  const item=HUB_ROUTES.find((x)=>x.id===canonicalRoute(route));
  return 'extension://' + item.path;
}

export function activityTargetFromEntry(entry){
  if(!entry?.url)return null;
  try {
    const params=new URL(entry.url).searchParams;
    const target=params.get('request')??params.get('submission_id')??params.get('ticket_id');
    return /^[A-Za-z0-9._:-]{8,128}$/.test(target??'')?target:null;
  } catch {
    return null;
  }
}
