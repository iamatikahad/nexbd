# Blood Donation & Emergency Response Module

Integrated module inside NexBD. Free for all users — no subscriptions, premium
plans, paid memberships, or feature paywalls. Uses existing NexBD accounts,
auth (JWT), Oracle database, notifications, geo reference data, rewards ledger,
and UI kit. It is not a separate application.

## Database

- Migration: `database/migrations/020_blood_donation.sql` (additive, non-destructive).
- Extends the pre-existing `blood_donors` table (legacy `available` numeric flag
  kept compatible) and adds privacy/consent, requests, request-donor responses,
  donation records, organizations, members, camps, camp registrations, hospital
  staff, blood banks, bank staff, units, inventory transactions, ambulance
  profiles/trips, certificates, and audit logs — each with Oracle sequences,
  indexes, and status constraints.

## Backend (`apps/backend/src/modules/blood/`)

- `blood.controller.ts` — ~100 routes under `/api/blood`.
- `blood.service.ts` — shared helpers: authz, audit, public-donor mapping,
  blood-group compatibility rules.
- `donors.service.ts` — profile upsert/update, availability, privacy,
  deactivation/reactivation, search (group/geo/org/privacy-aware), history,
  card, public QR verify, rule-based recommendations with score + reasons.
- `requests.service.ts` — request CRUD, status workflow, moderation,
  assign/unassign, donor accept/decline, emergency fan-out (per-donor
  notification failure isolation), donation recording + verification,
  rewards integration.
- `orgs.service.ts` — organizations, membership approval, camps lifecycle,
  registration, capacity, check-in.
- `hospitals.service.ts` — hospital staff management, request queues,
  dashboards scoped to authorized hospitals.
- `bloodbanks.service.ts` — bank verification, staff, unit lifecycle
  (receive → quarantine/screen → available → reserve/issue/discard/recall/expire),
  inventory transactions, stock reports, expiry queries.
- `ambulance.service.ts` — profiles, trips with status transitions.
- `certificates.service.ts` — issue (verified donors/verified donations only),
  revoke, public verify.
- `admin.service.ts` — stats, moderation queues (donors, donations, requests),
  audit log, donation reports/exports.

Key rules enforced server-side:

- Blood-group compatibility on donor response (donor group must be able to
  donate to the requested group).
- Duplicate open requests per requester+group guarded.
- Duplicate donor responses and double-acceptance prevented.
- Donations start `PENDING`; only verified records count for stats, rewards,
  and certificates.
- Verified donation → auto certificate + 10-point `EARN` entry in the shared
  `reward_entries` ledger (`reftype=BLOOD_DONATION`) via `RewardsService`.
- Emergency alerts respect `accept_emergency_alerts` privacy and only notify
  verified/available/compatible donors; `alert_sent_at` tracked.
- Public endpoints (`/donors/verify/:code`, `/certificates/verify/:code`)
  expose only masked name, blood group, status, verified donation count.
- Admin routes require `ADMIN`/`SUPER_ADMIN`; org/hospital/bank actions check
  membership/ownership roles.

## Frontend (`apps/web/src/app/(blood)/`)

Routes: `/blood` dashboard, `/blood/profile`, `/blood/donors`, `/blood/requests`
(+ `/new`, `/[id]`), `/blood/history`, `/blood/organizations`, `/blood/camps`,
`/blood/hospitals`, `/blood/bloodbanks`, `/blood/ambulance`, `/blood/card`,
`/blood/admin`. Public: `/verify/blood/[code]`, `/verify/cert/[code]`.
Navigation entry added under the Aura section in `(app)/layout.tsx`.
All pages use `apiFetch`, the shared UI kit (`PageHeader`, `Tabs`, `Field`,
`Modal`, `Badge`, `Stat`, `Spinner`, `Empty`, `ErrorBox`, `toast`), and the
lowercase keys returned by `OracleService` normalization.

## Verified end-to-end (local dev, Oracle `localhost:1521/MNC`)

- Migration applies cleanly; backend boots; 100+ `/api/blood/*` routes mapped.
- Donor upsert creates `blood_donors` row + privacy defaults; availability,
  deactivate/reactivate, privacy updates persist.
- Donor search + recommendations return scored, explained matches.
- Request create → duplicate guard → detail → donor accept → status
  `DONOR_ACCEPTED`; incompatible-group responses rejected with 400.
- Emergency request → `SEARCHING` + pending `blood_request_donors` rows +
  notifications delivered (per-user Socket.IO `notification:new` via
  `RealtimeGateway`).
- Donation record `PENDING` → admin verify → `VERIFIED`, auto certificate,
  `reward_entries` +10 `EARN`, donor history updated.
- Org create/list, camp create/register/check-in, bank receive/screen/issue
  with invalid-transition guards, ambulance register/trip transitions,
  admin queues/reports — all exercised against the live API.
- Public donor + certificate verification return minimal masked data.
- `tsc --noEmit` clean (backend + web); `nest build` clean; `next build`
  production bundle succeeds (all blood routes compiled).

## Known limitations / external blockers

- **SMS/push delivery:** no SMS gateway configured (`SMS_GATEWAY_API_KEY`
  unset); OTP falls back to dev-mode console logging. In-app notifications
  work and are delivered over Socket.IO in real time.
- **Maps:** no map provider integrated; `lat`/`lng` are stored and distance is
  computed only when coordinates are supplied. A provider can be added later
  without changing search contracts.
- **Multilingual:** the app has a `locale` user field but no i18n framework;
  blood UI strings are English-only for now. Bangla translation requires the
  app's localization layer.
- **Offline:** no dedicated offline store; donor card/history rely on normal
  page loads; certificates are printable via browser print.
- **Voice assistant:** not implemented (no existing voice infrastructure).
- **Realtime:** no blood-specific socket events; status changes surface via
  the existing per-user `notification:new` channel and page refresh.
