# Keynest Backend

The backend is a Node.js/Express REST API using Mongoose for MongoDB and Upstash Redis for rate limiting and short-lived caches. It provides account/session routes, client-encrypted vault routes, and admin user-management routes.

For the HLD, DFD, LLD, auth flow, encryption flow, and system boundaries, see the [architecture guide](../architecture.md).

## Local development

Configure a private backend environment with a MongoDB URI and a JWT signing secret. Upstash credentials are required by the production environment validation; in development, rate limits can fall back to process-local memory when Redis is missing or unavailable.

```sh
npm install
npm run start
```

`npm run start` runs `nodemon server.js`; the server defaults to port `7000`. The frontend and dashboard Vite dev servers proxy `/api` to that local port.

For production, configure the allowed client/admin origins and Upstash Redis credentials in the deployment environment. Never commit or publish actual environment values.

## API routes

All paths below are mounted below `/api`. Protected routes require a valid session and role where indicated.

### Account (`/auth`)

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/auth/register` | Create account; return one-time account recovery code |
| `POST` | `/auth/login` | Verify account credentials and set session cookie |
| `POST` | `/auth/logout` | Invalidate session and clear cookie |
| `GET` | `/auth/me` | Return the current authenticated account |
| `POST` | `/auth/forgot-password` | Reset a user password using account recovery code; rotate that code |
| `POST` | `/auth/admin/forgot-password` | Admin account password reset |
| `POST` | `/auth/recovery-code` | Rotate account recovery code for signed-in user |
| `POST` | `/auth/change-password` | Change signed-in user account password |
| `POST` | `/auth/admin/change-password` | Change signed-in admin account password |
| `DELETE` | `/auth/account` | Delete own user account and associated vault records |
| `DELETE` | `/auth/admin/profile` | Delete own admin profile |

### Vault (`/store`)

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/store/key` | Read the signed-in user's wrapped-key metadata |
| `POST` | `/store/key` | Create wrapped-key metadata once |
| `PUT` | `/store/key` | Update wrapped-key metadata using key-version check |
| `GET` | `/store` | List encrypted entry names, passwords, and optional emails (legacy plaintext names may be returned for older entries) |
| `POST` | `/store/create` | Create an entry with client-encrypted name, password, and optional email |
| `PATCH` | `/store/:id` | Update an owned entry |
| `DELETE` | `/store/:id` | Delete an owned entry |

The API does not include a vault plaintext-reveal route. It validates encrypted envelopes and owner-scopes records; decryption/reveal occurs in the browser.

### Admin (`/admin`)

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/admin/users?page=1&limit=10` | Admin-only paginated user list and vault entry counts |
| `DELETE` | `/admin/users/:id` | Admin-only deletion of a user and associated vault data |

The admin API returns account-level fields and entry counts, not entry contents or ciphertext.

## Data and security behavior

- Account passwords and account recovery codes are stored as bcrypt hashes. Account recovery codes are shown once and rotated when used or reissued.
- Login uses a signed JWT in an HttpOnly cookie. Production cookie settings include `Secure`; `SameSite` is `Lax`. Protected requests verify token signature/version and load the current user from MongoDB.
- State-changing auth routes check request origin/CSRF conditions and use rate-limit middleware. Vault routes also apply per-user write/read limits and an entry-count limit.
- Vault names, passwords, and optional emails are encrypted client-side using Web Crypto AES-GCM. The frontend decrypts names locally for search. Older records can retain a plaintext name until the name is updated; updating it stores the encrypted name and removes the old plaintext field.
- The vault-key record stores a PBKDF2-SHA-256 passphrase wrapper and separate recovery-key wrapper for the DEK, plus salt, key-check, and version metadata. The raw passphrase, DEK, and recovery key are not fields in the MongoDB schema.
- `GET /store` uses a 30-second per-user Upstash Redis cache for approved entry fields, including encrypted names for new/updated entries. Older records can still contribute a plaintext legacy name. On cache miss or Redis read failure it reads MongoDB; mutations and account deletion bump the cache version.
- Admin user-list responses have a separate 30-second Redis cache. These account-level records include user names/emails/dates/counts and should be treated as personal data.
- Data-source logs label MongoDB versus Redis-cache reads in non-production. Request bodies and secret values are not intended to be logged.
- Rate-limit IP identification uses the request IP by default. The Vercel proxies can forward Vercel's `x-real-ip` as `x-client-ip` with `x-proxy-secret`; the backend trusts that forwarded value only when `PROXY_SHARED_SECRET` matches. Configure that secret consistently for visitor-specific limits behind the proxies; without it, requests can share the proxy's connection IP.
- Production environment validation requires MongoDB, a sufficiently long JWT secret, configured origins, and Upstash Redis settings. Code configuration alone does not verify deployed backups, access controls, or frontend security headers.

## Source layout

```text
api/index.js                    # Vercel handler
server.js                       # Local server startup
src/
  config/                       # Allowed origins and environment validation
  controllers/                  # Auth, vault, and admin request logic
  db/                           # MongoDB connection reuse
  middlewares/                  # Authentication, role, CSRF, rate limits
  models/                       # User, entry, and wrapped-key schemas
  routes/                       # HTTP route definitions
  utils/                        # Cookies, tokens, cache, validation, entry limits, trusted proxy IP
tests/                          # Backend unit/controller tests
```

## Commands

```sh
npm run start
npm test
```

The backend package defines a test script but no separate lint or build script.
