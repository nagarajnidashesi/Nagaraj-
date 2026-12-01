# Attendify AI — Deployment & Operations Guide

## Architecture Overview

- **Frontend**: React 19 + TypeScript + Tailwind CSS v4 + Recharts + Framer Motion + `vite-plugin-pwa` (installable PWA with Workbox offline asset cache and `localStorage` offline attendance queue).
- **Backend**: Node.js + Express (`server.ts`) providing HMAC-signed QR tokens, HMAC payment/webhook verification, scrypt password validation, account lockout, magic-byte file upload inspection, and server-side Gemini AI endpoints.
- **Database & Auth**: Firebase Authentication + Cloud Firestore with strict tenant (`schoolId`) and 9-role RBAC enforcement in `firestore.rules`.
  - *Note on Cloud SQL*: This project uses Cloud Firestore as the primary database because GCP Developer Edition Cloud SQL quota (`DEVELOPER_EDITION_QUOTA_PER_PROJECT_EXHAUSTED`) is exhausted on the current project.

## Environment Variables

Configure `.env` (see `.env.example`):

```env
PORT=3000
GEMINI_API_KEY=your_server_gemini_api_key
PAYMENT_GATEWAY_SECRET=strong_random_64_char_hex_secret
NODE_ENV=production
```

## Build, Test & Run Commands

```bash
npm install
npm run lint        # TypeScript check (tsc --noEmit)
npm test            # Automated Node.js backend API integration suite
npm run build       # Production Vite + PWA bundle into dist/
npm start           # Production Express server (node server.ts)
```

## Firestore Security Rules Deployment

Validate rules locally with ESLint before deploying:

```bash
npx eslint firestore.rules
```

Then deploy `firestore.rules` to your Firebase project via Firebase CLI or AI Studio Firebase rules deployment.

## PWA & Transport GPS Hardware Notes

1. **HTTPS Requirement**: Service worker registration, `beforeinstallprompt` PWA installation, device camera QR scanning, and Web Face Verification require HTTPS in production (`localhost` works for local dev).
2. **Transport GPS Checkpoints**: Bus drivers/transport managers can log route stop checkpoints directly in `TransportView`. Automated real-time satellite GPS telemetry requires connecting external physical vehicle GPS tracker hardware webhooks to an ingestion endpoint.
