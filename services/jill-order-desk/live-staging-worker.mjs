const REQUIRED_TABLES = [
  'jill_merchant_authority',
  'jill_merchant_grants',
  'jill_shopify_sessions',
  'jill_work_contact_tickets',
  'jill_work_contact_messages',
  'jill_work_contact_customer_replies',
];

export default {
  async fetch(request, env) {
    if (request.method !== 'GET' || new URL(request.url).pathname !== '/healthz') {
      return new Response(null, {status: 404});
    }
    let ready = false;
    try {
      const result = await env.JILL_ORDER_DESK_LIVE_DB.prepare(
        "SELECT name FROM sqlite_schema WHERE type='table' AND name IN (?, ?, ?, ?, ?, ?)"
      ).bind(...REQUIRED_TABLES).all();
      const names = new Set(result?.results?.map(row => row.name));
      ready = result?.success === true && REQUIRED_TABLES.every(name => names.has(name));
    } catch {
      ready = false;
    }
    return Response.json({ok: ready, state: 'live_hq_staging'}, {
      status: ready ? 200 : 503, headers: {'cache-control': 'no-store'},
    });
  },
};
