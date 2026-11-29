# Web authentication rollout

Normal web/PWA: access token in memory only; first-party HttpOnly refresh cookie; 7-day absolute login session; refresh once after explicit 401; Web Locks serialize across modern tabs, same-tab fallback; logout waits for backend success. Legacy localStorage credentials are removed on first load. Old access-only users must log in again. No raw credentials in cross-tab notifications.

The Vercel routes /api/members/login and /api/auth/* proxy to the existing production Railway API. Vite dev uses its existing /api proxy. Standalone Node server proxies only the allowlisted auth endpoints (AUTH_API_PROXY_TARGET can target a local backend). Do not change ordinary public API base URL. Apps in Toss retains the legacy cross-origin bearer-only flow until first-party auth is supported there.

Before deploying, merge/deploy the matching backend Refresh Token PR, set exact Railway FRONTEND_URL and AUTH_ALLOWED_ORIGINS, ensure CORS allows that origin, add KAKAO_WEB_REDIRECT_URI to Railway and Kakao Developers while keeping old redirect URI. The new web authorize route uses ?web=true. If the web Kakao redirect is not configured, the old flow remains compatible but only provides an in-memory bearer token (no persistent 7-day web session).

Verification:
- npm ci
- npm run test:auth
- npm run build
- npm run build:ait:web (if maintaining Toss)
- npm run dev with local backend / Vercel preview using explicitly allowed origin
- password login, reload, close/reopen browser, concurrent authenticated requests after expiry, multiple tabs, account switch, logout, offline failure
- mobile Safari/Chrome; verify Set-Cookie belongs to frontend origin, HttpOnly/Secure/SameSite=Lax, no storage token, no JWT fragment in new web Kakao callback
- inspect refresh response 401 on expired/replayed session; 403 must not trigger rotation; invalid network response must not discard valid in-memory session.

Network/proxy behavior and real browser builds still need verification. Old browsers without Web Locks may log out on simultaneous cross-tab refresh; an already-issued JWT is valid until its expiration even after logout.
