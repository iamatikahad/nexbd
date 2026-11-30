# Roadmap

## Done (this build)

- Monorepo: NestJS backend, Next.js web, Flutter skeleton, shared package
- Oracle 12c data layer: pool, transactions, migrations runner, seed scripts
- Core schema: identity/auth/RBAC/media/audit (001), social+chat (002), commerce (003)
- Backend modules: auth, users, friends, chat, social, marketplace, payments
  (sandbox), food, rides/drivers, business/ads, miniapps, admin
- Web: auth pages, app shell, dashboard, profile, real chat UI
- Realtime: Socket.IO presence/typing/message events
- Docs + feature tracker

## Next (priority order)

1. **Unblock DB**: create NEXBD schema (needs SYS password) → run migrations →
   verify `/api/health` → run manual test checklist
2. Automated tests (jest specs for auth/chat/orders/payments)
3. Web UIs for moments/friends/market/food/rides/business/admin (APIs exist)
4. Call history + WebRTC calling architecture (needs SFU decision)
5. Delivery assignment engine + live tracking
6. Rate limiting middleware, i18n framework, image optimization
7. Flutter: expand modules to parity with web (chat/messages/social/market)

## Blocked on externals

- Live payments (bKash/Nagad/Rocket/bank merchant agreements)
- SMS gateway (OTP delivery beyond dev mode)
- AI features (LLM provider key)
- Maps/geocoding, push notifications, live streaming, ticketing aggregators
