# Dead Code Cleanup Report

## Removed (verified zero references across src, imports, routes, DI)
| Item | Evidence |
|---|---|
| `apps/web/src/components/ModulePlaceholder.tsx` | Grep: 0 imports; file self-defined only. Deleted this pass. |
| Blood `__test` UI + duplicate `/requests/new` route | Removed in earlier blood batch (see BLOOD_DONATION.md). |
| `timeAgoLocal` duplicate in business page | Replaced with shared `timeAgo` (earlier batch). |

## Verified KEPT (appeared unused but is live)
- `solid-icons.tsx`, `service-icons.tsx` — used by icons.tsx / explore page.
- `lib/emojis.ts`, `lib/text.ts` — 44+ importers.
- `@heroicons/react`, `lucide-react`, `qrcode`, `socket.io-client` — all imported.
- Backend `uuid`, `dotenv` — declared deps, **no src imports found**; retained pending transitive/config check (nest CLI/config may use dotenv indirectly). Flagged for removal in next pass after `npm ls` trace.

## Not removed (safety)
- No backend service/controller deleted — all routes registered in modules.
- No Oracle migrations touched.
- No CSS purged beyond confirmed-unused rules — globals.css is hand-maintained; full unused-CSS audit requires build tooling (PurgeCSS not installed).

## Method
Reference search via ripgrep across `apps/web/src` and `apps/backend/src`; dynamic imports checked for the deleted file (none exist — it was statically imported or nothing).
