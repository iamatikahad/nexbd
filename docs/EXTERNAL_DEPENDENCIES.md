# External Dependencies & Blockers

Everything below requires commercial approval/credentials before **live** use.
The app-side architecture and sandbox adapters are implemented; live processing
is BLOCKED until authorized access is provided.

| Integration | Status | What's needed |
|---|---|---|
| bKash | Sandbox adapter | Merchant account, API credentials, webhook secret |
| Nagad | Sandbox adapter | Merchant account, SSLCommerz-style API keys |
| Rocket (DBBL) | Sandbox adapter | Corporate gateway agreement |
| Bank gateway | Sandbox adapter | Acquiring bank contract |
| SMS OTP (Bangladesh) | Dev provider (console/log) | SSL Wireless / Alpha / MIM SMS gateway API key + sender ID |
| Maps/geocoding | Haversine distance only | Google Maps / Mapbox key for live maps & geocoding |
| Push notifications | Not implemented | FCM/APNs credentials |
| AI assistant / translation / recommendations | Not implemented | LLM provider API key (e.g., OpenAI/Azure) |
| Live streaming | Schema only | Streaming provider (e.g., Agora/Twilio) |
| Voice/video calls | Architecture only | WebRTC SFU (LiveKit/Janus) or provider SDK |
| Train/flight/bus ticketing | Not implemented | Authorized aggregator APIs (e.g., Air, Sh automatick, Pathao partner APIs) |
| Flutter SDK | Not installed locally | Install Flutter SDK to build/run `apps/mobile` |

Note: sandbox payment callbacks are verified with HMAC-SHA256 keyed by the
`PAYMENT_CALLBACK_SECRET` env var (falls back to `JWT_ACCESS_SECRET`). Live
providers must replace this with each provider's official signature scheme.

## Rule

If credentials are unavailable: build the integration architecture + sandbox
adapters, mark the feature BLOCKED in FEATURE_TRACKING.md, and surface
"sandbox/dev mode" status in the UI — never fake live success.
