# Keynest Admin Dashboard

The dashboard is a separate React/Vite application for administrators. It uses the same backend account/session API as the user app, but the backend accepts a dashboard login only when the request origin is configured for the admin audience and the account role is `admin`.

See the [architecture guide](../architecture.md) for diagrams and details of how dashboard requests pass through the proxy, API, role checks, MongoDB, and Redis.

## Current capabilities

- Admin login, session restore, logout, account password recovery, account password change, and admin-profile deletion.
- Overview page with registered-user count and a short list of recent accounts.
- Paginated user list, filtering the currently loaded page by email, refresh, and user deletion.
- Responsive layouts and confirmation dialogs around destructive actions.

The dashboard displays account-level information: email, registration date, and vault-entry count. It does not display vault entry names, ciphertext, emails stored in entries, or passwords.

## Request path

- Local Vite server runs on port `5174` and proxies `/api` to `http://localhost:7000`.
- In the Vercel setup, `api/proxy.js` forwards allowed API requests to the configured backend origin and passes session cookies through.
- The proxy can forward Vercel's visitor IP with the configured shared secret so backend rate limits can distinguish visitors; without the shared secret, the backend falls back to the proxy connection IP.
- `AdminAuthProvider` restores the session through `/api/auth/me`; `AdminRoute` blocks unauthenticated and non-admin sessions from dashboard pages.
- Backend authorization remains the actual security boundary. A client-side route guard by itself is not access control.

## Local development

Start the backend first, then run:

```sh
npm install
npm run dev
```

The dashboard dev server uses `http://localhost:5174`. The backend must allow the dashboard origin in its local/prod origin configuration as appropriate.

## Commands

```sh
npm run dev
npm run build
npm run lint
npm test
```

The lint script uses `oxlint`. The test script runs the dashboard's Node test suite.

## Source layout

```text
api/proxy.js                     # Vercel API proxy
src/
  App.jsx                        # Dashboard routes and providers
  features/auth/                 # Admin session, login, reset/change password
  features/dashboard/            # Overview
  features/users/                # User list, filtering, pagination, deletion
  shared/                        # Route/layout/dialog/toast/API helpers
tests/                           # API, auth, proxy, and list utility tests
```
