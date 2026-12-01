# NexBD Live Streaming — Infrastructure & Deployment

Self-hosted LiveKit + coturn stack. Oracle stores metadata only — never video.

## Architecture

```
Publisher (web/Flutter)                Viewers
      │  WebRTC media (UDP)                 │
      ▼                                     ▼
  ┌─────────────┐   signaling (WSS)   ┌─────────────┐
  │  LiveKit    │◄────────────────────►│  NestJS API │──► Oracle (live_streams)
  │  :7880      │                      │  /api/live/*│
  └──────┬──────┘                      └─────────────┘
         │ TURN relay (when P2P fails)
  ┌──────▼──────┐
  │   coturn    │ :3478 udp/tcp, :5349 tls, relay 49152-65535/udp
  └─────────────┘
```

## Files

- `livekit/docker-compose.yml` — LiveKit + coturn services
- `livekit/livekit.yaml.example` — server config template
- `livekit/coturn/turnserver.conf.example` — TURN config template
- `apps/backend/src/modules/social/social.service.ts` — `/live/*` endpoints (JWT minting, Oracle lifecycle)
- `apps/web/src/components/moments/CreatorStudio.tsx` — Go Live modal + camera/mic check

## Environment variables (backend `.env` — never commit)

```
LIVEKIT_URL=ws://<server>:7880          # or wss://live.nexbd.app
LIVEKIT_API_KEY=<key>
LIVEKIT_API_SECRET=<secret>            # server-side only
TURN_URL=turn:live.nexbd.app:3478      # or turns:...:5349
TURN_REST_SECRET=<coturn auth-secret>  # for time-limited creds
```

## Firewall / ports

| Port | Proto | Purpose |
|---|---|---|
| 7880 | TCP | LiveKit HTTP + WS signaling (put behind TLS proxy) |
| 7881 | TCP | ICE over TCP fallback |
| 7882–7900 | UDP | WebRTC media |
| 3478 | UDP+TCP | TURN allocation |
| 5349 | TCP | TURN over TLS |
| 49152–65535 | UDP | TURN relay ports |

## Deployment steps (VPS)

1. Provision VPS (2 vCPU / 4 GB / 100 GB, public IP, Ubuntu 22.04)
2. Point DNS `live.nexbd.app` → VPS IP; TLS via Caddy/Nginx → `localhost:7880`
3. `cd livekit && cp .env.example .env` — fill `LIVEKIT_API_KEY`/`SECRET`, `TURN_REST_SECRET`
4. `cp livekit.yaml.example livekit.yaml`, `cp coturn/turnserver.conf.example coturn/turnserver.conf` — fill public IP/domain/certs
5. `docker compose up -d`
6. Verify: `curl http://localhost:7880/` → 200; `turnutils_uclient` test relay
7. Backend `.env`: set `LIVEKIT_URL=wss://live.nexbd.app`, keys
8. Restart backend; run publisher→viewer test from two networks

## Health & monitoring

- LiveKit: `wget -qO- http://localhost:7880/` healthcheck in compose
- coturn: `turnutils_uclient -y -u <user> -w <pass> live.nexbd.app` connectivity test
- Logs: `docker compose logs -f livekit coturn` (JSON logging enabled)
- Metrics: LiveKit exposes Prometheus on `:6789` (optional)

## Recording / replay (phase 2 — not built)

Egress requires `livekit/egress` + S3/MinIO storage. Design: record to object storage, metadata row in Oracle (`live_recordings` table), playback via signed media URLs. Do NOT store video in Oracle.

## Viewer count

Must come from LiveKit room participant info (webhook `room_finished`/participant events or `RoomService.ListParticipants`), not fabricated. Currently `viewer_count` column exists but is not yet populated — wire LiveKit webhooks to update it.

## Status

- [x] LiveKit server binary tested locally (:7880, dev key)
- [x] Oracle `live_streams` table + lifecycle endpoints
- [x] Go Live UI with camera/mic verification
- [ ] Docker production deployment — **needs VPS + approval**
- [ ] coturn deployment + TURN credentials — **needs public IP**
- [ ] Publisher→viewer real test — **blocked on deployment**
- [ ] Viewer subscription UI — **not yet built** (backend token endpoint ready)
- [ ] Flutter client — **not yet wired** (API client exists)
