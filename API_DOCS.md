# Attendify AI / RMSA Government School Hunsikatte — REST API Reference

Base URL: `http://localhost:3000` (or production HTTPS origin)

All JSON request bodies are recursively sanitized on `/api/*` to strip control characters and block prototype-pollution / `$` operator keys, and protected by sliding-window IP rate limiters (`429 Retry-After`).

## Health & Multi-School Directory

- `GET /api/health` — Returns service health, active database engine (`Cloud Firestore`), and Gemini API readiness.
- `GET /api/demo/directory` — Returns the 3 pre-seeded school tenants and the 9 RBAC roles (non-sensitive metadata only).
- `POST /api/schools/validate-tenant` — Validates school name, slug code, subscription plan (`starter | growth | enterprise`), and student capacity ceilings.

## Attendance (QR Signing & Verification)

- `POST /api/attendance/qr/generate` — Generates an HMAC-SHA256 signed dynamic QR session token with configurable TTL (`1–60` minutes).
- `POST /api/attendance/qr/verify` — Timing-safe HMAC verification + expiry enforcement (`403` on tampered signatures, `410` on expired QR tokens).

## Payments & Webhooks

- `POST /api/payments/create-order` — Issues a signed payment order ID, nonce, HMAC `orderToken`, and UPI payment deep-link.
- `POST /api/payments/verify` — Verifies the HMAC `orderToken`, generates `transactionId`, `receiptNo`, and webhook signature.
- `POST /api/payments/webhook` — Validates `X-Gateway-Signature` header via `crypto.timingSafeEqual`.
- `POST /api/erp/fee-calculate` — Calculates scholarship percentage deductions, flat discounts, net total, and installment schedule.

## Security, Uploads & Notifications

- `POST /api/security/validate-password` — Checks password policy complexity and returns `scrypt-sha256` digest preview.
- `POST /api/security/login-attempt` — Tracks per-email failed attempts and enforces account lockout (`423 Locked`).
- `POST /api/security/backup-checksum` — Computes SHA-256 integrity checksum for school JSON backups.
- `POST /api/security/verify-upload` — Validates PDF (`%PDF` magic header) and image uploads within the 450 KB limit.
- `POST /api/uploads/profile-photo` — Inspects JPEG/PNG/WEBP magic bytes and stores verified avatars under `/uploads/avatars/`.
- `POST /api/notifications/dispatch` — Logs channel dispatch confirmation (`in_app | sms | email | whatsapp | push`).

## Server-Side AI (Gemini & Nova)

- `POST /api/ai/attendance-report` — Generates executive monthly, class-wise, repeated-absence, and trend reports.
- `POST /api/ai/query` — Answers staff natural-language dashboard & portal help queries against live school metrics.
- `POST /api/ai/notification-suggestions` — Generates structured JSON notification drafts using Gemini schema output.
- `POST /api/ai/nova` & `POST /api/ai/learn` — Multi-turn educational problem solver and general assistant (`Nova`).
