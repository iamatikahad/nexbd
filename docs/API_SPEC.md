# API Specification

Base URL: `http://localhost:4000/api` — interactive docs at `/api/docs` (Swagger).

## Conventions

- All responses: `{ "success": true, "data": ..., "timestamp": "..." }`
- Errors: `{ "success": false, "error": { "code", "message", "path", "timestamp" } }`
- Auth: `Authorization: Bearer <accessToken>` (except `@Public` routes)
- Pagination: `?limit=&offset=` or cursor `?before=<id>` for messages/feed
- Money: BDT `NUMBER(14,2)`; timestamps ISO-8601

## Implemented endpoints

### Auth (`/auth`)
| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | /auth/register/phone | public | BD phone registration → OTP (devOtp in dev mode) |
| POST | /auth/register/email | public | Email registration |
| POST | /auth/verify-otp | public | Verify OTP → tokens |
| POST | /auth/login | public | Password login → tokens |
| POST | /auth/refresh | public | Rotate refresh token |
| POST | /auth/logout | public | Revoke refresh token |

### Users (`/users`)
| Method | Path | Purpose |
|---|---|---|
| GET/PUT | /users/me | Profile get/update |
| POST | /users/me/change-password | Password change (revokes sessions) |
| GET/PUT | /users/me/privacy | Privacy settings |
| GET/DELETE | /users/me/devices[/:id] | Device management |
| GET | /users/me/login-history | Login history |
| POST | /users/me/delete-request | Account deletion request |
| GET | /users/search?q= | User search |

### Friends (`/friends`)
GET /friends · POST /friends/requests · GET /friends/requests/pending|sent ·
POST /friends/requests/:id/respond · DELETE /friends/requests/:id ·
DELETE /friends/:userId · POST /friends/block · DELETE /friends/block/:userId ·
GET /friends/blocked · POST /friends/contacts/sync ·
GET/POST /friends/groups · POST /friends/report/:userId

### Chat (`/chat`)
GET/POST /chat/conversations · GET/PUT /chat/conversations/:id ·
GET /chat/conversations/:id/members · POST/DELETE members ·
GET/POST /chat/conversations/:id/messages (?before&limit&q) ·
POST /chat/conversations/:id/read · GET /chat/conversations/:id/pinned ·
PUT /chat/messages/:id (edit) · DELETE /chat/messages/:id (for me) ·
POST /chat/messages/:id/recall · POST /chat/messages/:id/forward/:convId ·
POST/DELETE /chat/messages/:id/reactions · POST /chat/messages/:id/pin ·
POST /chat/messages/:id/favorite · GET /chat/favorites

### Social (`/posts`, `/stories`, `/users/:id/...`)
GET /posts/feed?cursor&limit · POST /posts · GET/DELETE /posts/:id ·
GET /users/:id/posts · POST /posts/:id/like|share|save · GET /posts/saved ·
GET/POST /posts/:id/comments · DELETE /comments/:id ·
POST /users/:id/follow · GET /users/:id/following|followers ·
POST /stories · GET /stories · POST /stories/:id/view ·
GET /hashtags/trending · GET /hashtags/:tag/posts

### Marketplace (`/categories`, `/sellers`, `/products`, `/cart`, `/orders`)
GET /categories · POST /sellers/register · GET /sellers[/me|/:id] ·
POST /products · GET /products/search?q&categoryId&minPrice&maxPrice&limit&offset ·
GET /products/mine|/:id · PUT /products/:id · GET/POST /products/:id/reviews ·
GET/POST /cart[/items] · PUT/DELETE /cart/items/:id · DELETE /cart ·
POST /orders/checkout · GET /orders[?status] · GET /orders/:id ·
GET /seller/orders · POST /orders/:id/status

### Payments (`/payments`)
GET /payments/providers (public) · POST /payments/initiate ·
POST /payments/:id/sandbox-confirm · POST /payments/:id/fail ·
GET /payments/history · GET /payments/:id · POST /payments/:id/refund ·
GET /payments/refunds · POST /payments/callback/:provider (public, signature-verified)

### Food (`/restaurants`, `/food/orders`)
GET /restaurants?q&district · POST /restaurants/register · GET /restaurants/me|/:id ·
GET /restaurants/:id/menu · POST /restaurants/me/menu ·
PUT /restaurants/me/menu/:id/availability ·
POST /food/orders · GET /food/orders · GET /restaurants/me/orders ·
POST /food/orders/:id/status

### Rides (`/rides`, `/driver`)
GET /rides/estimate?pickupLat&pickupLng&dropLat&dropLng ·
POST /rides · GET /rides · GET /rides/:id · POST /rides/:id/cancel|status ·
POST /driver/register · GET /driver/me · POST /driver/online|location ·
GET /driver/nearby?lat&lng · GET /driver/requests · POST /driver/rides/:id/accept

### Business (`/businesses`, `/ads`, `/business`)
POST /businesses/register · GET /businesses[/me|/:id] ·
POST /ads · GET /ads/mine · GET /business/analytics

### Mini apps (`/miniapps`)
GET /miniapps?q&category · GET /miniapps/:id · POST /miniapps ·
GET /miniapps/mine · POST /miniapps/:id/submit|install|events ·
GET /miniapps/installed · GET /miniapps/:id/analytics

### Admin (`/admin`) — ADMIN/SUPER_ADMIN only
GET /admin/stats · GET /admin/users?q&status&limit&offset ·
POST /admin/users/:id/status|roles|roles/remove ·
GET /admin/reports?status · POST /admin/reports/:id/resolve ·
GET /admin/moderation · POST /admin/moderation/:id/review ·
GET /admin/pending/:entity · POST /admin/entities/:entity/:id/status ·
POST /admin/miniapps/:id/review · POST /admin/ads/:id/review ·
GET /admin/audit-logs?entityType&entityId&limit

### Media (`/media`)
POST /media/upload (multipart `file`, `purpose`) · GET /media/:id/content

### Health
GET /health (public) — app + Oracle connectivity/latency

## WebSockets — `/realtime` namespace

Auth: `socket.handshake.auth.token` = access JWT.
Events: client→server `conversation:join`, `conversation:leave`, `typing`, `ping`;
server→client `message:new`, `message:edited`, `message:deleted`, `message:reaction`,
`message:pinned`, `message:read`, `typing`, `presence:update`, `pong`.
