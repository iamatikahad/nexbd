# NexBD Database

Oracle Database 12c R12.1 — service `MNC` @ `localhost:1521`, schema `NEXBD`.

## Conventions

- `NUMBER` PKs from per-table sequences (`<table>_seq`)
- `TIMESTAMP` columns, `SYSTIMESTAMP` defaults; `created_at`/`updated_at` everywhere
- Soft delete via `deleted_at` on user-owned content
- `CLOB` for long text (posts, message content, addresses, payloads)
- Money stored as `NUMBER(14,2)` BDT columns (`*_bdt`)
- Status columns constrained by `CHECK` constraints

## Migration files

| File | Domain |
|---|---|
| `001_core.sql` | roles, permissions, users, privacy, devices, login history, OTP, refresh tokens, media, audit, deletion requests |
| `002_social_chat.sql` | friendships, friend requests, blocks, contact groups/sync, conversations, members, messages, reactions, favorites, deletions, posts, likes, comments, shares, follows, saved posts, stories, hashtags, reports, moderation |
| `003_commerce.sql` | categories, sellers, products, images, coupons, cart, orders, items, status history, returns, reviews, payment providers/payments/callbacks/refunds, restaurants, menus, food orders, delivery partners/deliveries, drivers/rides, businesses, ads, mini apps/installs/analytics, districts/upazilas |

## Key relationships

- `users` 1—N `user_roles` N—1 `roles`; roles → `role_permissions` → `permissions`
- `conversations` 1—N `conversation_members` N—1 `users`; `conversations` 1—N `messages`
- `messages` self-references `reply_to_id`, `forwarded_from_id`; `message_reactions`,
  `favorite_messages`, `message_deletions` per user
- `posts` 1—N `post_media`/`post_likes`/`post_comments`/`post_shares`/`post_hashtags`
- `orders` 1—N `order_items` + `order_status_history`; `payments.order_id` links payment→order
- `sellers`/`restaurants`/`businesses`/`drivers` all FK to `users`

## Seed data

`database/scripts/seed.js` inserts permissions and role→permission grants
(idempotent MERGE). `001_core.sql` seeds the 11 system roles.
`003_commerce.sql` seeds payment providers (all `is_sandbox=1`).

## Query rules

- All SQL parameterized (`:bind` style) — never string-concatenate user input
- Reads via `OracleService.query()`, writes via `execute()`, multi-step via `transaction()`
- Pagination: `OFFSET :off ROWS FETCH NEXT :lim ROWS ONLY`
