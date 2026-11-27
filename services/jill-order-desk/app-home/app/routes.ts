import {type RouteConfig,index,route} from "@react-router/dev/routes";
export default [
  index("routes/index.tsx"),
  route("auth/login","routes/auth.login.tsx"),
  route("auth/*","routes/auth.catchall.tsx"),
  route("app","routes/app.tsx",[
    index("routes/app.index.tsx"),
    route("access","routes/app.access.tsx"),
    route("catalog","routes/app.catalog.tsx"),
    route("rewards","routes/app.rewards.tsx"),
    route("rewards/levels","routes/app.rewards.levels.tsx"),
    route("rewards/campaigns","routes/app.rewards.campaigns.tsx"),
    route("queue","routes/app.queue.tsx"),
    // Source-only Owner unified queue; Worker ingress flag is absent by default.
    route("queue/unified","routes/app.queue-unified.tsx"),
    // Owner-only unified inquiries page, no menu link or release flag yet.
    route("inquiries","routes/app.inquiries.tsx"),
    route("messages","routes/app.messages.tsx"),
    route("messages/contact/:ticketId","routes/app.messages.contact.$ticketId.tsx"),
    route("requests/contact/:ticketId","routes/app.requests.contact.$ticketId.tsx"),
    route("notifications","routes/app.notifications.ts"),
    route("contacts","routes/app.contacts.tsx"),
    route("contacts/:ticketId","routes/app.contacts.$ticketId.tsx"),
    route("contacts/:ticketId/message","routes/app.contacts.$ticketId.message.tsx"),
    route("requests","routes/app.requests.layout.tsx",[
      index("routes/app.requests.tsx"),
      route(":submissionId","routes/app.requests.$submissionId.tsx"),
    ]),
    route("requests/command","routes/app.requests.command.tsx"),
    route("requests/archive","routes/app.requests.archive.tsx"),
    route("requests/search","routes/app.requests.search.tsx"),
    route("requests/thread","routes/app.requests.thread.tsx"),
    route("requests/quote-draft","routes/app.requests.quote-draft.tsx"),
    route("requests/quote-catalog","routes/app.requests.quote-catalog.tsx"),
    route("requests/quote-preflight","routes/app.requests.quote-preflight.tsx"),
    route("requests/media/inspect","routes/app.requests.media.inspect.tsx"),
    route("setup-owner","routes/app.setup-owner.tsx"),
  ]),
] satisfies RouteConfig;
