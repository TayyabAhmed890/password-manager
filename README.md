# Keynest — Monorepo Architecture & Project Overview

**Keynest** is a password manager with a React web app and a server-mediated vault API. Vault passwords are encrypted by the backend with AES-256-GCM before they are stored in MongoDB. This is encryption at rest, not end-to-end or zero-knowledge encryption: the backend can access plaintext passwords while saving or revealing them.

---

## 🏛️ High-Level System Architecture

The project is structured as an integrated multi-project monorepo containing the REST API backend, the public client web application, and the administrative console:

```mermaid
flowchart TD
    Client["Client Web App (frontend)
    React 19 + Tailwind v4"]
    Dashboard["Admin Console (dashboard)
    React 19 + Tailwind v4"]
    Backend["Backend API (backend)
    Node.js + Express 5"]
    Mongo[("MongoDB
    Encrypted Passwords, Users & Wrapped Vault Keys")]
    Redis[("Upstash Redis
    Rate Limits & Admin Cache")]

    Client -- "HTTPS / Cookie Credentials" --> Backend
    Dashboard -- "HTTPS / Cookie Credentials (role: admin)" --> Backend
    Backend -- "Mongoose ODM" --> Mongo
    Backend -- "REST / TCP" --> Redis
```

---

## 📁 Repository Structure

```
Password Manager/
├── backend/            # Express 5 REST API, cryptographic utilities & MongoDB models
├── frontend/           # Client web application (User Landing, Auth, and Password Vault)
├── dashboard/          # Privileged Admin console for user management & platform auditing
├── keynest-extension/  # Cross-browser extension (WXT + TypeScript)
└── README.md           # Master repository documentation
```

---

## 📦 Project Summaries & Documentation Links

| Component | Tech Stack | Port (Dev) | Description | README |
| :--- | :--- | :--- | :--- | :--- |
| **Backend** | Node.js, Express 5, MongoDB, Upstash | `7000` | API for account/session management and server-side AES-256-GCM vault encryption. Passwords are encrypted at rest; the backend can decrypt them for reveal requests. | [Backend README](backend/README.md) |
| **Frontend** | React 19, Vite, Tailwind v4, React Router 7 | `5173` | User-facing application for account access and vault management. It sends vault passwords to the backend over the API. | [Frontend README](frontend/README.md) |
| **Dashboard** | React 19, Vite, Tailwind v4, Lucide React | `5174` | Admin dashboard for account-level metrics and user management. Admin endpoints do not return vault password records. | [Dashboard README](dashboard/README.md) |
| **Extension** | WXT, React, TypeScript | — | Early scaffold only; authentication, credential detection, saving, and autofill are not implemented yet. | [Extension README](keynest-extension/README.md) |

---

## 🚀 Quick Start Guide

### 1. Start Backend API
```bash
cd backend
npm install
npm run start
```
*API will run on `http://localhost:7000`.*

### 2. Start Frontend Web App
```bash
cd frontend
npm install
npm run dev
```
*App will launch on `http://localhost:5173`.*

### 3. Start Admin Dashboard
```bash
cd dashboard
npm install
npm run dev
```
*Dashboard will launch on `http://localhost:5174`.*

---

## 🔒 Security Model (Current Implementation)

* **Vault password encryption at rest:** The browser sends the password to the backend in an API request. The backend encrypts it with AES-256-GCM using a per-user data-encryption key before MongoDB storage. The backend unwraps that key using the server-side `VAULT_KEY`, so it can decrypt passwords during save/reveal operations. This is not zero-knowledge or end-to-end encryption.
* **Metadata visibility:** Website names, optional sign-in emails, password-strength status, and password length are stored as readable metadata. The encrypted password itself is not returned in vault-list responses; reveal returns only the requested password.
* **Account password vs. vault password:** The Keynest account password is bcrypt-hashed. A saved website password is reversibly encrypted because the app must be able to reveal it.
* **HttpOnly session cookies:** The session JWT is normally carried in an HttpOnly cookie. This prevents scripts from directly reading the cookie, but does not make the app immune to XSS or stop injected scripts from making authenticated requests.
* **Recovery codes and role checks:** Recovery codes are stored as hashes and rotated on reset. Admin routes use role checks and do not return vault password records; this is an API boundary, not a claim that the server operator cannot access vault data.
* **Production requirements:** Use HTTPS and protect `VAULT_KEY` separately from the database. Deployment settings and secret handling must be verified in the target environment.

For the detailed current assessment and limitations, see [SECURITY-REVIEW.md](SECURITY-REVIEW.md).
