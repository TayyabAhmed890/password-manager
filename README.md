# Keynest

Keynest is a password manager project with a user-facing web app, an Express API, and a separate admin dashboard. A browser extension directory is also present, but it is currently a scaffold and does not yet save or autofill credentials.

## Architecture

The user app encrypts saved entry names, passwords, and optional email addresses in the browser before sending them to the API. MongoDB stores ciphertext and wrapped vault-key metadata; older entries may still have a plaintext name until the name is edited. The backend also uses Upstash Redis for rate limiting and short-lived response caches.

The architecture guide has the system diagrams (HLD, DFD, LLD), auth and vault request flows, data visibility, and current security boundaries:

**[Read the architecture guide](architecture.md)**

## Project directories

| Directory | Purpose | Documentation |
|---|---|---|
| `frontend/` | User registration/login and encrypted vault UI | [Frontend README](frontend/README.md) |
| `backend/` | Express API, account/session logic, vault metadata/ciphertext API | [Backend README](backend/README.md) |
| `dashboard/` | Admin login, overview, paginated user listing, account deletion | [Dashboard README](dashboard/README.md) |
| `keynest-extension/` | WXT extension scaffold; credential save/autofill is not implemented | [Extension README](keynest-extension/README.md) |

## Run locally

Use separate terminals. Start MongoDB and configure the backend environment first; do not commit environment files or credentials.

```sh
cd backend
npm install
npm run start
```

In another terminal:

```sh
cd frontend
npm install
npm run dev
```

Optional admin dashboard, in another terminal:

```sh
cd dashboard
npm install
npm run dev
```

The backend defaults to port `7000`. The user frontend's Vite proxy forwards `/api` to `http://localhost:7000`; the dashboard development server uses port `5174` and the same API target.

## Configuration overview

- Backend requires a MongoDB URI and a JWT signing secret. Production additionally validates client/admin origins and Upstash Redis URL/token.
- The frontend and dashboard Vercel API proxies use `BACKEND_URL` to reach the backend.
- For visitor-IP rate limits through those proxies, configure the same `PROXY_SHARED_SECRET` in each proxy deployment and the backend. Without it, the backend falls back to the proxy connection IP.
- Keep all actual values in private local/deployment environment configuration. Never paste secrets into docs, issues, or commits.

For component-specific commands and routes, see the linked READMEs. The documentation describes the repository implementation; it does not certify production deployment settings or provider configuration.
