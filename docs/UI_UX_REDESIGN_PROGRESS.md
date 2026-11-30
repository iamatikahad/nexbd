# NexBD UI/UX Redesign — Master Progress

Legend: NOT STARTED / AUDITED / IN PROGRESS / IMPLEMENTED / TESTED / VERIFIED / BLOCKED

## Route inventory (54 pages)

### Auth
| Route | Module | Status | Notes |
|---|---|---|---|
| /login | Auth | VERIFIED | premium redesign done earlier |
| /register | Auth | VERIFIED | premium redesign done earlier |
| /forgot-password | Auth | AUDITED | |
| /verify | Auth | AUDITED | |
| /verify/blood/[code] | Blood verify | AUDITED | |
| /verify/cert/[code] | Cert verify | AUDITED | |

### Core app
| Route | Module | Status | Notes |
|---|---|---|---|
| /dashboard | Home | AUDITED | |
| /moments | Social | VERIFIED | full redesign + studio + realtime tabs |
| /chat | Social | VERIFIED | messenger UI done earlier |
| /community | Social | TESTED | premium dir + detail hero, type icons/badges, member counts, skeletons |
| /notifications | Social | TESTED | premium redesign: type icons, unread highlight, day grouping, rel-time, skeletons, prefs; API actions preserved |
| /profile | Social | AUDITED | |
| /u/[username] | Social | AUDITED | |
| /friends | Social | AUDITED | stub (377B) |
| /explore | Social | AUDITED | |
| /video | Social | AUDITED | stub |
| /calls | Social | AUDITED | stub |

### Finance
| Route | Module | Status | Notes |
|---|---|---|---|
| /wallet | Nex Pay | AUDITED | |
| /payments | Nex Pay | AUDITED | |
| /rewards | Nex Pay | AUDITED | |
| /deals | Commerce | AUDITED | stub (14 lines) |

### Commerce
| Route | Module | Status | Notes |
|---|---|---|---|
| /market | Nex Market | AUDITED | |
| /food | Nex Market | AUDITED | |
| /services | Nex Market | AUDITED | |
| /rides | Nex Market | AUDITED | |
| /travel | Nex Market | AUDITED | |
| /business | Nex Market | VERIFIED | premium redesign done |

### Life
| Route | Module | Status | Notes |
|---|---|---|---|
| /health | Nex Life | AUDITED | |
| /blood (+12 subroutes) | Nex Life | VERIFIED | blood system done earlier |
| /emergency | Nex Life | AUDITED | |
| /learn | Nex Life | AUDITED | |
| /ai | Nex Life | AUDITED | |
| /family | Nex Life | AUDITED | |
| /miniapps | Nex Life | AUDITED | |
| /vault | Nex Life | AUDITED | |
| /account | Settings | AUDITED | |
| /settings | Settings | AUDITED | |
| /admin | Admin | AUDITED | |
| /developers | Dev | AUDITED | |
| /support | Support | AUDITED | |
| /studio | Redirect | VERIFIED | → /moments?tab=studio |

## Design system
- Tokens live in `apps/web/src/app/globals.css` (--brand, --bg, --bg-card, --border, --text, --muted, gradients)
- Shared UI primitives: `src/components/ui.tsx` (PageHeader, Card, Badge, Empty, ErrorBox, Spinner, Tabs)
- Icons: `premium-icons.tsx`, `solid-icons.tsx`, `service-icons.tsx`, lucide-react

## Session log
- Session 1: audit complete (54 routes), progress file created, Moments/Business/Blood/Login/Chat previously VERIFIED.
