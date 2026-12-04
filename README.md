# LockZen Vault

Zero-knowledge password vault for website logins (Next.js 16, deploys on Vercel).

## Security model
- Master password never leaves the browser. PBKDF2-SHA256 (600k iterations) derives an AES-256-GCM key and a separate auth token.
- Server/DB only store ciphertext + a SHA-256 hash of the auth token. A DB leak exposes no passwords.
- httpOnly + SameSite=Strict signed session cookie (8h), invalidated on master password change.
- Login rate limit (8/15min/IP), origin/content-type checks, strict CSP + security headers, auto-lock (5 min), clipboard auto-clear.

## Deploy on Vercel
1. Push to GitHub, import in Vercel.
2. Storage tab → add **Upstash Redis** (Marketplace). It injects the env vars automatically.
3. Add env var `SESSION_SECRET` = `openssl rand -base64 48`.
4. Deploy, open the site, create the master password (only possible once). Do this immediately after deploy.

Local dev: `npm run dev` (stores encrypted vault in `.data/vault.json`).
