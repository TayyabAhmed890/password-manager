# Keynest User Frontend

The user-facing application is a React single-page app built with Vite, Tailwind CSS, and React Router. It contains the public landing page, account registration/login/recovery screens, and the password vault.

For the full cross-component diagrams and security boundaries, see the [architecture guide](../architecture.md).

## Current features

- Register, log in, account password recovery using a one-time account recovery code, change account password, and delete account.
- Vault first-time setup with a separate vault passphrase and vault recovery key.
- Save, update, list, reveal, and delete named vault entries.
- Encrypt the entry name, optional email, and password in the browser. The app decrypts names locally for search; password decryption happens only when revealed.
- Filter locally by whether an entry has an email; reveal the email and password only in the browser.
- Remember an unlocked vault key as a non-extractable Web Crypto `CryptoKey` in IndexedDB when supported.
- Lock the vault manually or after 15 minutes without activity. Activity time is shared between tabs through localStorage; the secret key is not stored there.
- Theme preference is stored in localStorage per account.

The account recovery code and vault recovery key are separate credentials. Account recovery resets account login; the vault recovery key can recover the vault's data key. Losing both the vault passphrase and vault recovery key means the encrypted vault cannot be recovered by the server.

## Browser-side vault crypto

The current key-record format is version 2; encrypted entries use version 3:

- Web Crypto AES-GCM encrypts the name, password, and optional email independently using a random 256-bit data-encryption key (DEK).
- The vault passphrase is processed with PBKDF2-SHA-256 (600,000 iterations) to wrap the DEK. A separate random vault recovery key wraps the same DEK independently.
- Each encrypted field uses a fresh 12-byte IV and authenticated data bound to the account, entry, field, and format version.
- New and name-edited entries send encrypted name, email, and password fields to the backend. Older entries may still have a legacy plaintext name until edited. The backend/DB can infer whether an email exists from whether its ciphertext fields are null.
- A non-extractable IndexedDB CryptoKey improves refresh UX but does not stop same-origin JavaScript from asking the browser to decrypt. XSS, compromised frontend code, or a compromised device can expose an unlocked vault.

This is the design implemented by the code, not an independent cryptographic audit or proof of production security.

## Local development

Requirements: a Node.js release supported by the installed Vite version, and the backend available at `http://localhost:7000`.

```sh
npm install
npm run dev
```

Vite runs the app at `http://localhost:5173` by default and proxies `/api` to the local backend. The Vercel deployment config rewrites API calls to `api/proxy.js`, which forwards to the configured backend origin.

## Commands

```sh
npm run dev
npm run build
npm run lint
npm test
```

`npm run build` creates the production frontend bundle in `dist/`. `npm test` runs the frontend's Node test suite.

## Main source areas

```text
src/
  app/                 # App routes, auth context, guest/auth route guards
  features/auth/       # Account screens and API client
  features/landing/    # Public landing page
  features/vault/
    api/               # Vault API calls
    components/        # Vault state, lock, layout, dialogs, notifications
    crypto/            # Browser encryption and IndexedDB CryptoKey storage
    pages/             # Vault list and entry creation page
  styles/              # Global styling
tests/                 # Frontend API, crypto, filtering, and storage tests
api/proxy.js            # Vercel API proxy
```
