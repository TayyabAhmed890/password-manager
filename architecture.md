# Keynest Architecture

This guide explains the repository's current architecture in plain language. It describes what the code does; it is not an independent security audit or confirmation of production hosting, database, Redis, or backup settings.

## 1. At a glance

Keynest has three active applications:

1. **User frontend** — registration, login, account recovery, and password vault.
2. **Backend API** — account/session management, encrypted vault storage API, admin API.
3. **Admin dashboard** — admin-only account overview, user list, and user deletion.

The `keynest-extension/` directory is a WXT scaffold. Browser credential detection, saving, and autofill are not implemented.

## 2. HLD — High-level design

```mermaid
flowchart LR
  U[User browser<br/>React frontend]
  A[Admin browser<br/>React dashboard]
  FP[Frontend API proxy<br/>Vercel deployment]
  AP[Dashboard API proxy<br/>Vercel deployment]
  API[Express backend API]
  DB[(MongoDB<br/>users, entries, wrapped key metadata)]
  R[(Upstash Redis<br/>rate limits and short-lived caches)]

  U -->|HTTPS in production<br/>session cookie + encrypted vault fields| FP
  A -->|HTTPS in production<br/>session cookie + admin requests| AP
  FP -->|BACKEND_URL| API
  AP -->|BACKEND_URL| API
  U -. local dev proxy .-> API
  A -. local dev proxy .-> API
  API -->|Mongoose| DB
  API -->|rate-limit counters<br/>vault/admin cache| R
```

The Vercel proxies are only used in the corresponding deployment configuration. During local development, Vite forwards `/api` requests directly to the backend on port `7000`.

### Main building blocks

| Part | Responsibility |
|---|---|
| `frontend/src/app` | Routes, account session state, and route guards |
| `frontend/src/features/auth` | User registration/login/account recovery UI and API client |
| `frontend/src/features/vault/crypto` | Browser-side key derivation, encryption/decryption, and IndexedDB CryptoKey storage |
| `frontend/src/features/vault/components` | Vault lock/unlock lifecycle, layout, dialogs, and idle-lock |
| `backend/src/routes` | Route-to-middleware/controller wiring |
| `backend/src/middlewares` | JWT/session verification, role checks, CSRF origin checks, and rate limits |
| `backend/src/controllers` | Account, vault, and admin request behavior |
| `backend/src/models` | MongoDB schema and field validation |
| `backend/src/utils` | Redis caches, cookies, tokens, input validation, and vault entry count |
| `dashboard/src` | Admin login/session, overview, users table, and shared UI |

## 3. DFD — Data flow and trust boundaries

### DFD Level 0: external actors and data stores

```mermaid
flowchart LR
  User[User]
  Admin[Admin]
  UserApp[User frontend<br/>encrypts/decrypts vault fields]
  AdminApp[Admin dashboard]
  Backend[Backend API<br/>auth, authorization, persistence]
  Mongo[(MongoDB)]
  Redis[(Upstash Redis)]

  User -->|account credentials<br/>vault passphrase in setup/unlock UI| UserApp
  UserApp -->|account auth requests<br/>vault ciphertext + entry IDs| Backend
  Backend -->|JWT cookie| UserApp
  Backend -->|user/session/key/entry records| Mongo
  Backend -->|rate-limit state and cached responses| Redis
  UserApp -->|decrypt name/email/password after unlock| User

  Admin -->|admin credentials and actions| AdminApp
  AdminApp -->|same auth session API<br/>admin-only routes| Backend
  Backend -->|account list/count response| AdminApp
```

### DFD Level 1: what is visible where

| Data | Browser | Backend/API | MongoDB | Redis |
|---|---|---|---|---|
| Account email/name | Yes | Yes | Yes | Admin user-list cache can contain name/email |
| Account password | Form value during login/change | Receives it for verification/change | Only bcrypt hash | No intended cache |
| Account recovery code | Shown once to the account holder | Receives it for reset/rotation flow | Only bcrypt hash | No intended cache |
| Entry name (`website`) | Yes, decrypted locally | Ciphertext for new/updated entries; legacy names may be plaintext | Ciphertext for new/updated entries; older records may retain plaintext | Ciphertext for new/updated entries; legacy names may be plaintext |
| Entry email | Decrypted in browser after vault unlock | Entry APIs receive/return ciphertext only | Ciphertext + IV | Ciphertext + IV |
| Entry password/secret | Decrypted on reveal in browser | Entry APIs receive/return ciphertext only | Ciphertext + IV | Ciphertext + IV |
| Raw DEK, vault passphrase, vault recovery key | Used locally as needed | Not sent as raw values by the vault crypto flow | Not stored as raw values | Not stored as raw values |
| Wrapped DEK metadata | Browser creates/uses it | Receives and stores wrapper fields | Passphrase/recovery wrappers, salt, key-check, versions | Not part of vault list cache |

For new and name-edited entries, the backend cannot read the entry name; it receives its ciphertext. Older entries may retain a plaintext name until edited. The backend can also see whether an email ciphertext exists, record count, ciphertext sizes, and request timing. Admin list responses expose account-level fields and vault-entry counts, not vault entries themselves.

## 4. LLD — Important request flows

### 4.1 Registration and login

```mermaid
sequenceDiagram
  actor User
  participant Browser as User frontend
  participant API as Backend API
  participant Mongo as MongoDB

  User->>Browser: Submit name, email, account password
  Browser->>API: POST /api/auth/register
  API->>Mongo: Create user with bcrypt password/recovery-code hashes
  API-->>Browser: One-time account recovery code + account summary
  User->>Browser: Save recovery code, then log in
  Browser->>API: POST /api/auth/login (credentials + origin)
  API->>Mongo: Find account and compare bcrypt hash
  API-->>Browser: Set signed JWT in HttpOnly cookie
  Browser->>API: GET /api/auth/me on session restore
  API->>Mongo: Verify current user/token version
  API-->>Browser: Current account and role
```

Registration does not automatically create the login session. Account recovery uses the separate account recovery code; when a reset succeeds, the code is rotated and older sessions are invalidated by incrementing `tokenVersion`.

The dashboard uses the same login/session routes. Backend login checks the request origin to decide whether the request is from the user app or admin dashboard, then checks the account role. Dashboard routes also check the session and role in the browser, while backend admin middleware enforces authorization on each protected API request.

### 4.2 Vault setup and key storage

```mermaid
sequenceDiagram
  actor User
  participant Browser as User frontend / Web Crypto
  participant API as Backend API
  participant Mongo as MongoDB
  participant IDB as Browser IndexedDB

  Browser->>API: GET /api/store/key
  API->>Mongo: Read this user's wrapped-key record
  API-->>Browser: Public key metadata and encrypted wrappers, or no record
  User->>Browser: Set a separate vault passphrase
  Browser->>Browser: Generate random DEK, salt and vault recovery key
  Browser->>Browser: Derive passphrase KEK with PBKDF2, then wrap DEK with passphrase and recovery key
  Browser->>API: POST /api/store/key (wrappers and versioned metadata only)
  API->>Mongo: Store wrapped-key record
  Browser->>IDB: Store non-extractable CryptoKey when supported
```

MongoDB's `vaultKey` record contains the format/KDF identifiers and parameters, random salt, passphrase-wrapped DEK, recovery-wrapped DEK, key-check ciphertext, and key version. It does **not** contain the raw DEK, passphrase, or vault recovery key.

After account login, the vault provider fetches this record. If there is no record, it shows setup. If there is a record, it checks IndexedDB for a remembered key and verifies that key with the key-check. Otherwise, the user unlocks with the vault passphrase or starts recovery with the vault recovery key.

### 4.3 Save, list, and reveal an entry

```mermaid
sequenceDiagram
  actor User
  participant Browser as User frontend / Web Crypto
  participant API as Backend API
  participant Redis as Upstash Redis
  participant Mongo as MongoDB

  User->>Browser: Enter entry name, optional email, password
  Browser->>Browser: Encrypt name, email, and password independently with DEK
  Browser->>API: POST /api/store/create (entry ID + ciphertext fields)
  API->>Mongo: Validate ownership/limits and store ciphertext record
  API->>Redis: Bump this user's vault-list cache version

  Browser->>API: GET /api/store
  API->>Redis: Check versioned list cache
  alt Cache hit
    Redis-->>API: Cached encrypted names and encrypted entry fields
  else Cache miss or Redis unavailable
    API->>Mongo: Read this user's entry records
    Mongo-->>API: Encrypted names and encrypted entry fields
    API->>Redis: Write response for 30 seconds if available
  end
  API-->>Browser: Encrypted names, email, and password fields
  Browser->>Browser: Decrypt names and email fields for list display
  User->>Browser: Press Show for a password
  Browser->>Browser: Decrypt only that password locally
```

For crypto format version 3, the name, password, and email use separate AES-GCM ciphertexts, IVs, and authenticated data. This lets the UI decrypt the name and email for the card without decrypting the saved password until the user presses Show. If no email exists, the email ciphertext/IV fields are `null`; this reveals email presence to API/database/cache readers.

Search runs in the browser over locally decrypted entry names. Entries created before name encryption may still return a legacy plaintext name; updating such a name stores its encrypted form and removes the legacy plaintext field. The backend does not provide a password-reveal endpoint.

### 4.4 Lock behavior

- The working DEK is a Web Crypto `CryptoKey`; the app attempts to store it as non-extractable in IndexedDB so a refresh on the same browser profile can remain unlocked.
- The app tracks activity and locks after 15 minutes idle. The timestamp is stored in localStorage for cross-tab coordination; it is not a vault secret.
- Manual lock/logout tries to remove the IndexedDB key and clears the active vault state. Storage failure can prevent removal, so shared devices should be treated carefully.
- This does not protect against a compromised browser/device or malicious same-origin JavaScript while the vault is unlocked.

## 5. Crypto format, plainly

| Purpose | Current implementation |
|---|---|
| Entry name/password/email encryption | Web Crypto AES-GCM using a random 256-bit DEK |
| Entry format | Version 3; name, email, and password encrypted separately |
| Nonce/IV | Fresh random 12-byte IV for each encrypted field |
| Passphrase to wrapping key | PBKDF2-SHA-256, 600,000 iterations, random 16-byte salt |
| Recovery wrapper | Separate 32-byte random vault recovery key wraps the DEK |
| Ciphertext binding | Authenticated data includes format/purpose, user ID, entry ID, and field |
| Key record format | Version 2 |

The algorithms and parameters are public and are intentionally specified in the source; hiding algorithm names is not a security control. Changing the format requires versioning and compatibility planning. This documentation does not claim that the chosen parameters have had an independent cryptographic review or device benchmark.

## 6. Cache and rate limits

### Cache

- **Vault list:** Upstash Redis, 30-second TTL, per-user hashed cache namespace with versioned keys. Cache data contains encrypted names and encrypted entry fields for new/updated entries; untouched legacy entries can still contain plaintext names. Create/update/delete and account deletion bump the cache version.
- **Admin users list:** separate Upstash Redis cache, 30-second TTL, pagination/version keyed. It can contain user names, emails, signup dates, and entry counts.
- If Redis cache reads fail, the API attempts MongoDB for these cache-backed list endpoints. Cache writes/invalidation failures log warnings; stale vault-list data may remain until its 30-second TTL if version invalidation fails.
- Backend data-source logs report `mongodb` or `redis-cache` for relevant list reads outside production. Production request-by-request source logs are suppressed.
- The authenticated vault request still performs its user/token-version DB lookup in auth middleware before controller cache lookup. Redis avoids the vault-entry-list query, not every MongoDB operation.

### Rate limits

Rate-limit middleware uses Upstash Redis when configured. In development, it can use per-process in-memory buckets if Redis is missing/unavailable. In production, Redis is required by environment validation and a limiter failure returns `503` rather than silently bypassing the limit.

| Route group | Configured limit |
|---|---|
| Registration | 5 per 15 minutes |
| Login | 10 per 15 minutes per IP, plus 5 per 15 minutes per IP+normalized email |
| Admin login | Additional 5 per 15 minutes per IP+normalized email |
| Password recovery | 5 per 5 minutes per IP, plus 3 per 5 minutes per IP+email |
| Signed-in account security actions | 5 per 5 minutes per account |
| Vault reads/key reads | 120 per minute per account |
| Vault create | 10 per minute per account |
| Vault update | 20 per minute per account |
| Vault key writes | 5 per minute per account |
| Vault delete | 20 per minute per account |

IP-based limits use the request IP by default. The Vercel frontend and dashboard proxies can forward Vercel's `x-real-ip` as `x-client-ip` with `x-proxy-secret`; the backend trusts that IP only when `PROXY_SHARED_SECRET` matches and the value is a valid IP address. If the shared secret is not configured consistently, backend requests fall back to the proxy connection IP, so multiple visitors can share a rate-limit bucket. The admin user-list and user-delete routes do not currently have a dedicated rate limiter. Production proxy/IP behavior and Redis availability must be checked in the actual deployment.

## 7. Auth and security boundary

### Implemented protections

- Account passwords and account recovery codes are stored using bcrypt hashes.
- Login returns a signed JWT in an HttpOnly cookie. The cookie is Secure in production and uses `SameSite=Lax`.
- Protected requests verify the JWT and load the current user's role/token version from MongoDB.
- Password reset/change and logout invalidate old tokens through token versioning.
- Login uses a generic invalid-credentials message. State-changing auth routes and vault routes use CSRF/origin checks; protected routes enforce authentication and applicable role checks, with route-specific rate limits.
- Vault entry CRUD is scoped to the authenticated user; server validates allowed envelope shape, crypto version, field sizes, and entry limits.

### Important limitations and follow-up

- The account password and account recovery code travel to the backend because those are server-verified account credentials. They are distinct from the vault passphrase and vault recovery key.
- The vault encrypts names, emails, and passwords in the browser for new and name-edited entries. The server sees email-presence metadata, counts, ciphertext sizes, and access patterns; older records may still have a plaintext name until edited.
- A compromised frontend deployment or XSS can use browser decryption while the vault is unlocked. The current Express Helmet setup disables CSP; review and configure an appropriate CSP/XSS defense before making stronger security promises.
- MFA/passkeys and email verification are not implemented in the inspected auth routes. Session duration defaults to three days; review that policy for the product's needs.
- Code-level auth and encryption behavior do not prove that production origins, HTTPS, cookies, database/Redis permissions, logs, backups, or restore processes are configured safely.
- No live database, Redis instance, deployment, or backup was inspected as part of these docs.

## 8. Admin dashboard data boundary

The dashboard calls admin routes only after the backend authenticates and authorizes an admin. It can view a registered-user count, a short recent-users list, and paginated account records with email, join date, and vault-entry count. Search filters the currently fetched page in the browser. Deletion removes the selected user and associated vault/key records through a backend transaction.

The admin UI does not show entry contents. Admin list data is still personal information and is cached server-side briefly; protect access to the dashboard and Redis accordingly.

## 9. Local start and package commands

Start MongoDB and configure the backend environment privately. Do not copy secret values into this file or commit `.env` files.

```sh
cd backend
npm install
npm run start
```

Then start the user app:

```sh
cd frontend
npm install
npm run dev
```

Optional dashboard:

```sh
cd dashboard
npm install
npm run dev
```

Backend defaults to port `7000`; frontend Vite defaults to `5173`; dashboard Vite is configured for `5174`. The local Vite proxies point at `http://localhost:7000`. For Vercel proxy deployments, the frontend/dashboard proxy code expects a configured `BACKEND_URL`.

## 10. Repository documentation

- [Root README](README.md)
- [Frontend README](frontend/README.md)
- [Backend README](backend/README.md)
- [Dashboard README](dashboard/README.md)
- [Extension scaffold README](keynest-extension/README.md)
