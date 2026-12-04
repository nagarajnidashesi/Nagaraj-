import express from 'express';
import http from 'http';
import crypto from 'crypto';
import fs from 'fs';
import { writeFile } from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import mammoth from 'mammoth';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const SERVER_HMAC_SECRET =
  process.env.PAYMENT_GATEWAY_SECRET && process.env.PAYMENT_GATEWAY_SECRET.trim().length > 0
    ? process.env.PAYMENT_GATEWAY_SECRET
    : crypto.randomBytes(32).toString('hex');

const GEMINI_MODEL = 'gemini-4-hydrogen';
const ETHICAL_AI_SYSTEM_INSTRUCTION = [
  'You are Attendify AI, the advisory school analytics and communication assistant for RMSA Government School Hunsikatte (Classes 6-10, Karnataka, India).',
  'CRITICAL ETHICAL GUARDRAIL: You must NEVER recommend punishing, penalizing, lowering academic marks/grades, or making high-stakes disciplinary decisions about any student.',
  'Always frame attendance concerns constructively around supportive outreach, family check-ins, transport/health assistance, and encouraging mentoring.',
  'Cite exact numbers provided in the live school context only; never fabricate student records or metrics.',
].join(' ');

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim() || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey: apiKey.trim(),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function classifyAiError(err: unknown, fallback = 'AI service request failed.'): {
  status: number;
  message: string;
} {
  const raw = err instanceof Error ? err.message : String(err || '');
  const numericStatus =
    typeof (err as { status?: unknown })?.status === 'number'
      ? (err as { status: number }).status
      : undefined;

  let extracted = raw;
  const jsonStart = raw.indexOf('{');
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(raw.slice(jsonStart)) as { error?: { message?: string; code?: number } };
      if (parsed?.error?.message) {
        extracted = parsed.error.message;
      }
    } catch {
      // keep raw message
    }
  }

  const isUnavailable =
    numericStatus === 503 ||
    raw.includes('503') ||
    raw.includes('UNAVAILABLE') ||
    raw.toLowerCase().includes('high demand');
  if (isUnavailable) {
    return {
      status: 503,
      message: 'NEXA AI is temporarily busy due to high demand. Please retry in a few seconds.',
    };
  }

  const isRateLimit =
    numericStatus === 429 || raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED');
  if (isRateLimit) {
    return {
      status: 429,
      message: 'AI rate limit reached. Please wait a moment and try again.',
    };
  }

  return {
    status: 502,
    message: extracted.trim().slice(0, 300) || fallback,
  };
}

async function generateWithBackoff(
  ai: GoogleGenAI,
  params: Parameters<GoogleGenAI['models']['generateContent']>[0],
  maxRetries = 1
) {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await ai.models.generateContent(params);
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('high demand');
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 1000 * Math.pow(2, attempt)));
    }
  }
  throw lastError;
}

// Recursive input sanitizer to block prototype pollution / operator keys
function sanitizeValue(val: unknown, depth = 0): unknown {
  if (depth > 8) return undefined;
  if (typeof val === 'string') {
    return val.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  }
  if (Array.isArray(val)) {
    return val.slice(0, 200).map((item) => sanitizeValue(item, depth + 1));
  }
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(val as Record<string, unknown>)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype' || key.startsWith('$')) {
        continue;
      }
      out[key] = sanitizeValue(v, depth + 1);
    }
    return out;
  }
  return val;
}

// Sliding-window API rate limiter
interface RateBucket {
  timestamps: number[];
}
const rateBuckets = new Map<string, RateBucket>();

function createRateLimiter(maxRequests: number, windowMs: number, bucketPrefix: string) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const ip =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : req.ip) || 'local';
    const key = `${bucketPrefix}:${ip}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key) || { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((t) => now - t < windowMs);

    if (bucket.timestamps.length >= maxRequests) {
      const oldest = bucket.timestamps[0] || now;
      const retryAfterSeconds = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
      res.setHeader('Retry-After', String(retryAfterSeconds));
      return res.status(429).json({
        error: `Rate limit exceeded. Please wait ${retryAfterSeconds}s before retrying.`,
        retryAfterSeconds,
      });
    }

    bucket.timestamps.push(now);
    rateBuckets.set(key, bucket);
    next();
  };
}

// Account lockout state per email
interface LockoutEntry {
  failures: number;
  lockedUntil: number;
  lastAttemptAt: number;
}
const lockoutTracker = new Map<string, LockoutEntry>();

const app = express();
app.use(express.json({ limit: '5mb' }));

// Security Headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self)');
  next();
});

// Sanitize JSON body for all API requests
app.use('/api', (req, _res, next) => {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeValue(req.body);
  }
  next();
});

app.use('/api', createRateLimiter(120, 60_000, 'api_general'));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    school: 'RMSA Government School Hunsikatte',
    aiConfigured: Boolean(getGeminiClient()),
    database: 'Cloud Firestore',
    timestamp: new Date().toISOString(),
  });
});

// Security Endpoints: Password Policy + scrypt hashing, Account Lockout, Upload Inspection, Backup Checksum
app.post('/api/security/validate-password', createRateLimiter(30, 60_000, 'sec_pw'), (req, res) => {
  const { password, policy } = req.body ?? {};
  if (typeof password !== 'string' || password.length === 0) {
    return res.status(400).json({ error: 'Password is required for policy validation.' });
  }
  const minLength = Math.min(24, Math.max(6, Number(policy?.minLength) || 8));
  const requireUppercase = Boolean(policy?.requireUppercase ?? true);
  const requireNumber = Boolean(policy?.requireNumber ?? true);
  const requireSymbol = Boolean(policy?.requireSymbol ?? false);

  const issues: string[] = [];
  if (password.length < minLength) issues.push(`Must be at least ${minLength} characters.`);
  if (requireUppercase && !/[A-Z]/.test(password)) issues.push('Include at least one uppercase letter (A-Z).');
  if (requireNumber && !/[0-9]/.test(password)) issues.push('Include at least one number (0-9).');
  if (requireSymbol && !/[^A-Za-z0-9]/.test(password)) issues.push('Include at least one special symbol.');

  let score = 0;
  if (password.length >= minLength) score += 25;
  if (/[A-Z]/.test(password)) score += 25;
  if (/[0-9]/.test(password)) score += 25;
  if (/[^A-Za-z0-9]/.test(password)) score += 25;

  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 32).toString('hex');

  return res.json({
    valid: issues.length === 0,
    score,
    issues,
    hashAlgorithm: 'scrypt-sha256',
    verificationDigestPreview: `scrypt$${salt.slice(0, 8)}$${derived.slice(0, 16)}...`,
  });
});

app.post('/api/security/login-attempt', createRateLimiter(40, 60_000, 'sec_lock'), (req, res) => {
  const { email, outcome, maxAttempts, lockoutMinutes } = req.body ?? {};
  if (typeof email !== 'string' || !email.trim()) {
    return res.status(400).json({ error: 'Valid email is required.' });
  }
  const normalized = email.trim().toLowerCase();
  const limit = Math.min(15, Math.max(3, Number(maxAttempts) || 5));
  const durationMs = Math.min(120, Math.max(1, Number(lockoutMinutes) || 15)) * 60_000;
  const now = Date.now();

  let entry = lockoutTracker.get(normalized) || { failures: 0, lockedUntil: 0, lastAttemptAt: now };

  if (entry.lockedUntil > 0 && now >= entry.lockedUntil) {
    entry = { failures: 0, lockedUntil: 0, lastAttemptAt: now };
  }

  if (outcome === 'success') {
    lockoutTracker.delete(normalized);
    return res.json({ locked: false, failures: 0, remainingAttempts: limit });
  }

  if (entry.lockedUntil > now) {
    const retryAfterSeconds = Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000));
    return res.status(423).json({
      locked: true,
      failures: entry.failures,
      remainingAttempts: 0,
      lockoutEndsAt: new Date(entry.lockedUntil).toISOString(),
      retryAfterSeconds,
      error: `Account temporarily locked after repeated failed attempts. Try again in ${Math.ceil(
        retryAfterSeconds / 60
      )} minute(s).`,
    });
  }

  if (outcome === 'fail') {
    entry.failures += 1;
    entry.lastAttemptAt = now;
    if (entry.failures >= limit) {
      entry.lockedUntil = now + durationMs;
    }
    lockoutTracker.set(normalized, entry);
  }

  const isLocked = entry.lockedUntil > now;
  const remainingAttempts = Math.max(0, limit - entry.failures);

  if (isLocked) {
    const retryAfterSeconds = Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000));
    return res.status(423).json({
      locked: true,
      failures: entry.failures,
      remainingAttempts: 0,
      lockoutEndsAt: new Date(entry.lockedUntil).toISOString(),
      retryAfterSeconds,
      error: `Too many failed sign-in attempts. Account locked for ${Math.ceil(
        durationMs / 60_000
      )} minute(s).`,
    });
  }

  return res.json({
    locked: false,
    failures: entry.failures,
    remainingAttempts,
  });
});

app.post('/api/security/backup-checksum', createRateLimiter(20, 60_000, 'sec_bkp'), (req, res) => {
  const { snapshot } = req.body ?? {};
  if (!snapshot || typeof snapshot !== 'object') {
    return res.status(400).json({ error: 'Snapshot object is required to compute backup checksum.' });
  }
  const serialized = JSON.stringify(snapshot);
  const checksumSha256 = crypto.createHash('sha256').update(serialized).digest('hex');
  return res.json({
    checksumSha256,
    bytes: Buffer.byteLength(serialized, 'utf8'),
    verifiedAt: new Date().toISOString(),
  });
});

const UPLOADS_ROOT = path.resolve(__dirname, 'public', 'uploads');
const AVATARS_UPLOAD_DIR = path.join(UPLOADS_ROOT, 'avatars');
fs.mkdirSync(AVATARS_UPLOAD_DIR, { recursive: true });
app.use('/uploads', express.static(UPLOADS_ROOT));

app.post('/api/security/verify-upload', createRateLimiter(30, 60_000, 'sec_up'), (req, res) => {
  const { fileName, mimeType, dataUrl } = req.body ?? {};
  if (typeof fileName !== 'string' || typeof dataUrl !== 'string') {
    return res.status(400).json({ error: 'fileName and dataUrl are required.' });
  }
  const allowedMimes = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];
  if (!allowedMimes.includes(String(mimeType))) {
    return res.status(415).json({ error: 'Unsupported file type. Allowed: PDF, PNG, JPEG, WEBP.' });
  }
  if (!dataUrl.startsWith(`data:${mimeType};base64,`)) {
    return res.status(400).json({ error: 'File payload header does not match declared MIME type.' });
  }
  if (dataUrl.length > 650_000) {
    return res.status(413).json({ error: 'File exceeds maximum allowed 450 KB secure storage limit.' });
  }
  const base64Part = dataUrl.split(',')[1] || '';
  const buffer = Buffer.from(base64Part, 'base64');
  if (mimeType === 'application/pdf' && buffer.slice(0, 4).toString('utf8') !== '%PDF') {
    return res.status(400).json({ error: 'Invalid PDF file signature.' });
  }
  return res.json({
    verified: true,
    safeFileName: fileName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120),
    bytes: buffer.length,
  });
});

function hasValidImageMagicBytes(mimeType: string, buffer: Buffer): boolean {
  if (buffer.length < 12) return false;
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

app.post('/api/uploads/profile-photo', createRateLimiter(30, 60_000, 'up_avatar'), async (req, res) => {
  const { fileName, mimeType, dataUrl, entityType } = req.body ?? {};
  if (typeof dataUrl !== 'string' || typeof mimeType !== 'string') {
    return res.status(400).json({ error: 'mimeType and dataUrl are required.' });
  }

  const extMap: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
  };
  const ext = extMap[mimeType];
  if (!ext) {
    return res.status(415).json({ error: 'Unsupported image format. Allowed: JPEG, PNG, WEBP.' });
  }

  const expectedPrefix = `data:${mimeType};base64,`;
  if (!dataUrl.startsWith(expectedPrefix)) {
    return res.status(400).json({ error: 'Image payload prefix does not match declared MIME type.' });
  }
  if (dataUrl.length > 750_000) {
    return res.status(413).json({ error: 'Compressed image exceeds 550 KB upload limit.' });
  }

  const base64Part = dataUrl.slice(expectedPrefix.length);
  const buffer = Buffer.from(base64Part, 'base64');
  if (!hasValidImageMagicBytes(mimeType, buffer)) {
    return res.status(400).json({ error: 'Invalid or corrupted image file signature.' });
  }

  const safeEntity =
    entityType === 'teacher' || entityType === 'student' || entityType === 'user'
      ? entityType
      : 'profile';
  const safeBaseName =
    typeof fileName === 'string' && fileName.trim()
      ? fileName
          .replace(/\.[^/.]+$/, '')
          .replace(/[^a-zA-Z0-9_-]/g, '')
          .slice(0, 24)
      : 'photo';

  const storedName = `${safeEntity}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}${
    safeBaseName ? `_${safeBaseName}` : ''
  }.${ext}`;
  const targetPath = path.join(AVATARS_UPLOAD_DIR, storedName);

  try {
    await writeFile(targetPath, buffer);
    return res.json({
      ok: true,
      photoUrl: `/uploads/avatars/${storedName}`,
      bytes: buffer.length,
      mimeType,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to save uploaded photo.';
    return res.status(500).json({ error: message });
  }
});

// Dynamic QR Attendance Signing & Verification
app.post('/api/attendance/qr/generate', (req, res) => {
  const { classId, className, sectionName, date, ttlMinutes } = req.body ?? {};
  if (typeof classId !== 'string' || !classId.trim() || typeof date !== 'string' || !date.trim()) {
    return res.status(400).json({ error: 'classId and date are required to generate a QR session.' });
  }

  const minutes = Math.min(60, Math.max(1, Number(ttlMinutes) || 10));
  const sessionId = `qr_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const expiresAt = new Date(Date.now() + minutes * 60 * 1000).toISOString();
  const section = typeof sectionName === 'string' && sectionName.trim() ? sectionName.trim() : 'ALL';
  const payload = `${sessionId}|${classId}|${section}|${date}|${expiresAt}`;
  const tokenSignature = crypto
    .createHmac('sha256', SERVER_HMAC_SECRET)
    .update(payload)
    .digest('hex');

  const qrContent = JSON.stringify({
    sessionId,
    classId,
    className: typeof className === 'string' ? className : classId,
    sectionName: section,
    date,
    expiresAt,
    sig: tokenSignature,
  });

  return res.json({
    sessionId,
    classId,
    sectionName: section,
    date,
    expiresAt,
    tokenSignature,
    qrContent,
  });
});

app.post('/api/attendance/qr/verify', (req, res) => {
  const { sessionId, classId, sectionName, date, expiresAt, sig } = req.body ?? {};
  if (
    typeof sessionId !== 'string' ||
    typeof classId !== 'string' ||
    typeof date !== 'string' ||
    typeof expiresAt !== 'string' ||
    typeof sig !== 'string'
  ) {
    return res.status(400).json({ error: 'Malformed QR attendance payload.' });
  }

  const section = typeof sectionName === 'string' && sectionName.trim() ? sectionName.trim() : 'ALL';
  const expectedPayload = `${sessionId}|${classId}|${section}|${date}|${expiresAt}`;
  const expectedSig = crypto
    .createHmac('sha256', SERVER_HMAC_SECRET)
    .update(expectedPayload)
    .digest('hex');

  const validSig =
    sig.length === expectedSig.length &&
    crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig));

  if (!validSig) {
    return res.status(403).json({ error: 'Invalid or tampered QR code signature.' });
  }

  const expTime = Date.parse(expiresAt);
  if (Number.isNaN(expTime) || Date.now() > expTime) {
    return res.status(410).json({ error: 'QR attendance session has expired. Ask your teacher for a fresh QR.' });
  }

  return res.json({
    verified: true,
    sessionId,
    classId,
    sectionName: section,
    date,
    verifiedAt: new Date().toISOString(),
  });
});

// Fee Payment Order Creation, Verification & Gateway Webhook
app.post('/api/payments/create-order', createRateLimiter(30, 60_000, 'pay_ord'), (req, res) => {
  const { feeId, studentId, amount, studentName, term } = req.body ?? {};
  if (
    typeof feeId !== 'string' ||
    !feeId.trim() ||
    typeof studentId !== 'string' ||
    !studentId.trim() ||
    typeof amount !== 'number' ||
    !Number.isFinite(amount) ||
    amount <= 0
  ) {
    return res.status(400).json({ error: 'Invalid payment order request parameters.' });
  }

  const orderId = `ORD_RMSA_${Date.now()}_${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const nonce = crypto.randomBytes(8).toString('hex');
  const payload = `${orderId}|${feeId}|${studentId}|${amount}`;
  const orderToken = crypto.createHmac('sha256', SERVER_HMAC_SECRET).update(payload).digest('hex');

  return res.json({
    orderId,
    nonce,
    orderToken,
    amount,
    currency: 'INR',
    merchantName: 'RMSA Government School Hunsikatte',
    studentName: typeof studentName === 'string' ? studentName : 'Student',
    term: typeof term === 'string' ? term : 'Academic Fee',
    upiUri: `upi://pay?pa=rmsa.hunsikatte@sbi&pn=RMSA%20Govt%20School%20Hunsikatte&am=${amount.toFixed(
      2
    )}&cu=INR&tr=${orderId}`,
    createdAt: new Date().toISOString(),
  });
});

app.post('/api/payments/verify', createRateLimiter(30, 60_000, 'pay_ver'), (req, res) => {
  const { orderId, feeId, studentId, amount, orderToken, method } = req.body ?? {};
  if (
    typeof orderId !== 'string' ||
    typeof feeId !== 'string' ||
    typeof studentId !== 'string' ||
    typeof amount !== 'number' ||
    typeof orderToken !== 'string'
  ) {
    return res.status(400).json({ error: 'Missing required payment verification fields.' });
  }

  const expectedPayload = `${orderId}|${feeId}|${studentId}|${amount}`;
  const expectedToken = crypto
    .createHmac('sha256', SERVER_HMAC_SECRET)
    .update(expectedPayload)
    .digest('hex');

  const isValid =
    orderToken.length === expectedToken.length &&
    crypto.timingSafeEqual(Buffer.from(orderToken), Buffer.from(expectedToken));

  if (!isValid) {
    return res.status(403).json({ error: 'Payment signature verification failed.' });
  }

  const transactionId = `TXN_${Date.now()}_${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const receiptNo = `RMSA-${new Date().getFullYear()}-${crypto
    .randomBytes(3)
    .toString('hex')
    .toUpperCase()}`;

  const webhookPayload = `${orderId}|${transactionId}|captured`;
  const webhookSignature = crypto
    .createHmac('sha256', SERVER_HMAC_SECRET)
    .update(webhookPayload)
    .digest('hex');

  return res.json({
    verified: true,
    orderId,
    transactionId,
    receiptNo,
    webhookSignature,
    method: typeof method === 'string' ? method : 'UPI',
    paidAt: new Date().toISOString(),
  });
});

app.post('/api/payments/webhook', (req, res) => {
  const signatureHeader = req.headers['x-gateway-signature'];
  const { orderId, transactionId, event } = req.body ?? {};
  if (
    typeof orderId !== 'string' ||
    typeof transactionId !== 'string' ||
    typeof event !== 'string' ||
    typeof signatureHeader !== 'string'
  ) {
    return res.status(400).json({ error: 'Invalid webhook payload or missing X-Gateway-Signature.' });
  }

  const expectedPayload = `${orderId}|${transactionId}|${event}`;
  const expectedSig = crypto
    .createHmac('sha256', SERVER_HMAC_SECRET)
    .update(expectedPayload)
    .digest('hex');

  const valid =
    signatureHeader.length === expectedSig.length &&
    crypto.timingSafeEqual(Buffer.from(signatureHeader), Buffer.from(expectedSig));

  if (!valid) {
    return res.status(403).json({ error: 'Invalid gateway webhook HMAC signature.' });
  }

  return res.json({
    webhookStatus: 'verified',
    event,
    orderId,
    transactionId,
    webhookVerifiedAt: new Date().toISOString(),
  });
});

app.post('/api/notifications/dispatch', (req, res) => {
  const { title, message, channel, targetRole } = req.body ?? {};
  if (
    typeof title !== 'string' ||
    !title.trim() ||
    typeof message !== 'string' ||
    !message.trim()
  ) {
    return res.status(400).json({ error: 'Notification title and message are required.' });
  }

  const allowedChannels = ['in_app', 'sms', 'email', 'whatsapp', 'push'];
  const selectedChannel = allowedChannels.includes(channel) ? channel : 'in_app';
  const dispatchId = `NTF_${Date.now()}_${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  return res.json({
    dispatched: true,
    dispatchId,
    channel: selectedChannel,
    targetRole: typeof targetRole === 'string' ? targetRole : 'all',
    timestamp: new Date().toISOString(),
  });
});

// Server-Side Gemini AI Endpoints
const aiLimiter = createRateLimiter(20, 60_000, 'ai_gemini');

app.post('/api/ai/attendance-report', aiLimiter, async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'Server Gemini API key is not configured. Configure GEMINI_API_KEY in AI Studio Secrets.',
    });
  }

  const { reportType, schoolContext } = req.body ?? {};
  if (!schoolContext || typeof schoolContext !== 'object') {
    return res.status(400).json({ error: 'Live schoolContext summary is required.' });
  }

  const focusMap: Record<string, string> = {
    monthly_summary: 'Generate a comprehensive AI-generated Monthly Attendance & Operations Summary covering school-wide attendance health, class comparisons, trend direction, and supportive parent outreach priorities.',
    class_analysis: 'Perform a detailed Class-wise Attendance Analysis comparing grades/sections, spotting dips or late patterns, and recommending constructive teacher-parent coordination.',
    repeated_absences: 'Identify patterns among students with repeated absences or <85% attendance from the provided summary and propose empathetic, supportive family outreach steps (never punitive).',
    trend_analysis: 'Analyze daily and multi-week attendance trends, highlight weekday fluctuations or late-arrival patterns, and summarize actionable operational recommendations.',
  };

  const directive =
    focusMap[String(reportType)] ||
    'Generate an executive School Attendance & Operations Report based on the live metrics.';

  const prompt = [
    directive,
    '',
    'Live School Data Snapshot (JSON):',
    JSON.stringify(schoolContext).slice(0, 12000),
    '',
    'Format the response clearly in concise sections with bullet points and exact figures.',
  ].join('\n');

  try {
    const response = await generateWithBackoff(ai, {
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        systemInstruction: ETHICAL_AI_SYSTEM_INSTRUCTION,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    const text = response.text;
    if (!text) {
      return res.status(502).json({ error: 'Gemini returned an empty response.' });
    }
    return res.json({
      report: text,
      reportType: String(reportType || 'monthly_summary'),
      model: GEMINI_MODEL,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    const { status, message } = classifyAiError(err, 'Gemini AI request failed.');
    return res.status(status).json({ error: message });
  }
});

app.post('/api/ai/query', aiLimiter, async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'Server Gemini API key is not configured. Configure GEMINI_API_KEY in AI Studio Secrets.',
    });
  }

  const { question, schoolContext, mode } = req.body ?? {};
  if (typeof question !== 'string' || !question.trim()) {
    return res.status(400).json({ error: 'A question or prompt is required.' });
  }

  const prompt = [
    mode === 'help_assistant'
      ? 'Answer as the RMSA Government School Hunsikatte Help Assistant explaining school portal workflows, attendance rules, QR/Face check-in, fee receipts, or school operations.'
      : 'Answer the staff member’s natural-language dashboard query accurately using the provided live school metrics.',
    '',
    `User Question: ${question.slice(0, 800)}`,
    '',
    'Live School Context:',
    JSON.stringify(schoolContext || {}).slice(0, 12000),
  ].join('\n');

  try {
    const response = await generateWithBackoff(ai, {
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        systemInstruction: ETHICAL_AI_SYSTEM_INSTRUCTION,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    const text = response.text;
    if (!text) {
      return res.status(502).json({ error: 'Gemini returned an empty response.' });
    }
    return res.json({
      answer: text,
      model: GEMINI_MODEL,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    const { status, message } = classifyAiError(err, 'Gemini AI query failed.');
    return res.status(status).json({ error: message });
  }
});

app.post('/api/ai/notification-suggestions', aiLimiter, async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'Server Gemini API key is not configured. Configure GEMINI_API_KEY in AI Studio Secrets.',
    });
  }

  const { schoolContext, focus } = req.body ?? {};
  const prompt = [
    `Generate 3 practical, empathetic, ready-to-send school notification drafts focused on "${String(
      focus || 'attendance'
    )}" for RMSA Government School Hunsikatte.`,
    'Live School Context:',
    JSON.stringify(schoolContext || {}).slice(0, 10000),
  ].join('\n');

  try {
    const response = await generateWithBackoff(ai, {
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        systemInstruction: ETHICAL_AI_SYSTEM_INSTRUCTION,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            suggestions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  message: { type: Type.STRING },
                  targetRole: { type: Type.STRING },
                  channel: { type: Type.STRING },
                  type: { type: Type.STRING },
                  rationale: { type: Type.STRING },
                },
                required: ['title', 'message', 'targetRole', 'channel', 'type', 'rationale'],
              },
            },
          },
          required: ['suggestions'],
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}');
    return res.json({
      suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions : [],
      model: GEMINI_MODEL,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    const { status, message } = classifyAiError(err, 'Gemini notification draft generation failed.');
    return res.status(status).json({ error: message });
  }
});

const NOVA_SYSTEM_INSTRUCTION = [
  'You are Nova, an intelligent, friendly, versatile AI assistant for students, teachers, parents, and visitors at RMSA Government School Hunsikatte (Karnataka, India).',
  'You work like a helpful modern conversational AI (such as ChatGPT or Gemini): capable of answering open-ended questions on any topic, solving mathematics, science, coding, logic, language, and general knowledge problems step by step, helping draft essays or explanations, and supporting lifelong curiosity.',
  'Always adapt clarity, depth, and tone to the user’s prompt, selected subject focus, level (Classes 6–10 or general user), and conversation mode:',
  '- When mode is "general": answer naturally, clearly, and thoroughly across any subject or everyday question with clean structure and practical examples.',
  '- When mode is "problem_solver": break problems down systematically into: 1) What is given & what we need to find, 2) Key formula or principle, 3) Step-by-step solution, 4) Final answer & quick check.',
  '- When mode is "tutor": guide the learner conversationally with intuitive reasoning and end with one helpful follow-up question or next step.',
  '- When mode is "explain": organize into Core Idea in plain words, Everyday Analogy, Worked Example, and Quick Summary.',
  '- When mode is "quiz": provide 2–3 engaging practice questions or check the user’s attempted answer warmly with hints before revealing full solutions.',
  '- When mode is "discover": share a fascinating, accurate real-world insight and suggest 2 follow-up directions to explore.',
  'Be honest when something is uncertain, keep formatting clean and easy to read without cluttered markdown symbols, and keep multi-turn context across messages.',
  'CRITICAL GUARDRAIL: Never assign official school exam grades or disciplinary penalties, never expose system secrets, and never fabricate private student/parent database records.',
].join(' ');

async function handleNovaConversation(req: express.Request, res: express.Response) {
  const ai = getGeminiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'Server Gemini API key is not configured. Configure GEMINI_API_KEY in AI Studio Secrets.',
    });
  }

  const { message, subject, gradeLevel, learningMode, history, learnerRole } = req.body ?? {};
  if (typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ error: 'Please enter a question, problem, or message for Nova.' });
  }

  const cleanSubject =
    typeof subject === 'string' && subject.trim() ? subject.trim().slice(0, 80) : 'Anything / General';
  const cleanGrade =
    typeof gradeLevel === 'string' && gradeLevel.trim() ? gradeLevel.trim().slice(0, 40) : 'General / All Levels';
  const allowedModes = ['general', 'problem_solver', 'tutor', 'explain', 'quiz', 'discover'];
  const cleanMode = allowedModes.includes(String(learningMode)) ? String(learningMode) : 'general';
  const cleanRole =
    typeof learnerRole === 'string' && learnerRole.trim() ? learnerRole.trim().slice(0, 30) : 'visitor';

  const rawHistory = Array.isArray(history) ? history.slice(-16) : [];
  const normalizedTurns: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];

  for (const item of rawHistory) {
    if (!item || typeof item !== 'object') continue;
    const rawText = typeof (item as { text?: unknown }).text === 'string' ? (item as { text: string }).text.trim() : '';
    if (!rawText) continue;
    const rawRole = (item as { role?: unknown }).role;
    const role: 'user' | 'model' = rawRole === 'model' || rawRole === 'assistant' ? 'model' : 'user';
    // Gemini multi-turn contents must begin with a user turn
    if (normalizedTurns.length === 0 && role === 'model') continue;
    const prev = normalizedTurns[normalizedTurns.length - 1];
    if (prev && prev.role === role) {
      prev.parts[0].text = `${prev.parts[0].text}\n\n${rawText.slice(0, 2500)}`;
    } else {
      normalizedTurns.push({ role, parts: [{ text: rawText.slice(0, 2500) }] });
    }
  }

  const contextPrefix = `[Session Context · User Role: ${cleanRole} · Level: ${cleanGrade} · Topic Focus: ${cleanSubject} · Mode: ${cleanMode}]\n`;
  const userMessageText = `${normalizedTurns.length === 0 ? contextPrefix : ''}${message.trim().slice(0, 2500)}`;

  const lastTurn = normalizedTurns[normalizedTurns.length - 1];
  if (lastTurn && lastTurn.role === 'user') {
    lastTurn.parts[0].text = `${lastTurn.parts[0].text}\n\n${userMessageText}`;
  } else {
    normalizedTurns.push({ role: 'user', parts: [{ text: userMessageText }] });
  }

  try {
    const response = await generateWithBackoff(ai, {
      model: GEMINI_MODEL,
      contents: normalizedTurns,
      config: {
        systemInstruction: `${NOVA_SYSTEM_INSTRUCTION} Active session preferences: Topic="${cleanSubject}", Level="${cleanGrade}", Mode="${cleanMode}".`,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    const text = response.text;
    if (!text) {
      return res.status(502).json({ error: 'Nova received an empty response from Gemini.' });
    }
    return res.json({
      assistant: 'Nova',
      reply: text,
      subject: cleanSubject,
      gradeLevel: cleanGrade,
      learningMode: cleanMode,
      model: GEMINI_MODEL,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    const { status, message } = classifyAiError(err, 'Nova AI request failed.');
    return res.status(status).json({ error: message });
  }
}

app.post('/api/ai/nova', aiLimiter, handleNovaConversation);
app.post('/api/ai/learn', aiLimiter, handleNovaConversation);

// --- NEXA AI: Multilingual Catalog, File/Document Parser, Streaming Chat & 12 AI Tools ---

const NEXA_LANGUAGES = [
  { code: 'auto', name: 'Auto-Detect (Match User)', nativeName: 'Auto', speechLocale: 'en-IN' },
  { code: 'en', name: 'English', nativeName: 'English', speechLocale: 'en-IN' },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', speechLocale: 'kn-IN' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', speechLocale: 'hi-IN' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', speechLocale: 'te-IN' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', speechLocale: 'ta-IN' },
  { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം', speechLocale: 'ml-IN' },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी', speechLocale: 'mr-IN' },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', speechLocale: 'bn-IN' },
  { code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી', speechLocale: 'gu-IN' },
  { code: 'pa', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', speechLocale: 'pa-IN' },
  { code: 'ur', name: 'Urdu', nativeName: 'اردو', speechLocale: 'ur-PK' },
  { code: 'sa', name: 'Sanskrit', nativeName: 'संस्कृतम्', speechLocale: 'sa-IN' },
  { code: 'es', name: 'Spanish', nativeName: 'Español', speechLocale: 'es-ES' },
  { code: 'fr', name: 'French', nativeName: 'Français', speechLocale: 'fr-FR' },
  { code: 'de', name: 'German', nativeName: 'Deutsch', speechLocale: 'de-DE' },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', speechLocale: 'ar-SA' },
  { code: 'zh', name: 'Chinese', nativeName: '中文', speechLocale: 'zh-CN' },
  { code: 'ja', name: 'Japanese', nativeName: '日本語', speechLocale: 'ja-JP' },
  { code: 'ko', name: 'Korean', nativeName: '한국어', speechLocale: 'ko-KR' },
  { code: 'pt', name: 'Portuguese', nativeName: 'Português', speechLocale: 'pt-BR' },
  { code: 'ru', name: 'Russian', nativeName: 'Русский', speechLocale: 'ru-RU' },
];

app.get('/api/nexa/catalog', (_req, res) => {
  res.json({
    platform: 'NEXA AI — Personal AI Assistant & Smart School Learning Platform',
    languages: NEXA_LANGUAGES,
    boards: [
      { id: 'karnataka_state', label: 'Karnataka State Board (DSERT)' },
      { id: 'cbse', label: 'CBSE Curriculum' },
      { id: 'custom', label: 'Custom School Curriculum' },
    ],
    classes: ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'],
  });
});

app.post('/api/ai/parse-file', createRateLimiter(30, 60_000, 'nexa_parse'), async (req, res) => {
  try {
    const { fileName, mimeType, dataUrl } = req.body ?? {};
    if (typeof fileName !== 'string' || typeof dataUrl !== 'string') {
      return res.status(400).json({ error: 'fileName and base64 dataUrl are required.' });
    }
    const cleanName = path.basename(fileName).slice(0, 140) || 'document';
    const match = /^data:([^;]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl.trim());
    if (!match) {
      return res.status(400).json({ error: 'Invalid base64 file payload.' });
    }
    const resolvedMime = (typeof mimeType === 'string' && mimeType.trim() ? mimeType : match[1]).toLowerCase();
    const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');

    if (buffer.length === 0 || buffer.length > 3.5 * 1024 * 1024) {
      return res.status(400).json({ error: 'File must be between 1 byte and 3.5 MB.' });
    }

    // Plain text / CSV / Markdown
    if (
      resolvedMime.startsWith('text/') ||
      /\.(txt|csv|md|json|log)$/i.test(cleanName)
    ) {
      const text = buffer.toString('utf8').replace(/\u0000/g, '').slice(0, 30000);
      return res.json({
        kind: 'text',
        fileName: cleanName,
        mimeType: resolvedMime || 'text/plain',
        byteLength: buffer.length,
        extractedText: text,
        lineCount: text.split(/\r?\n/).length,
      });
    }

    // DOCX via mammoth
    if (
      resolvedMime.includes('wordprocessingml') ||
      resolvedMime.includes('msword') ||
      cleanName.toLowerCase().endsWith('.docx')
    ) {
      const result = await mammoth.extractRawText({ buffer });
      const text = (result.value || '').trim().slice(0, 30000);
      if (!text) {
        return res.status(400).json({ error: 'No readable text found inside the DOCX file.' });
      }
      return res.json({
        kind: 'text',
        fileName: cleanName,
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        byteLength: buffer.length,
        extractedText: text,
        lineCount: text.split(/\r?\n/).length,
      });
    }

    // PDF or Image -> validate magic bytes for Gemini multimodal inlineData
    const isPdf = resolvedMime === 'application/pdf' || cleanName.toLowerCase().endsWith('.pdf');
    if (isPdf) {
      if (buffer.subarray(0, 4).toString('ascii') !== '%PDF') {
        return res.status(400).json({ error: 'Invalid PDF file signature.' });
      }
      return res.json({
        kind: 'multimodal',
        fileName: cleanName,
        mimeType: 'application/pdf',
        byteLength: buffer.length,
        base64Data: buffer.toString('base64'),
      });
    }

    const isPng = buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
    const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    const isWebp =
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP';

    if (!isPng && !isJpeg && !isWebp) {
      return res.status(400).json({
        error: 'Unsupported file format. Upload PDF, DOCX, TXT, CSV, PNG, JPG, or WEBP.',
      });
    }

    return res.json({
      kind: 'multimodal',
      fileName: cleanName,
      mimeType: isPng ? 'image/png' : isJpeg ? 'image/jpeg' : 'image/webp',
      byteLength: buffer.length,
      base64Data: buffer.toString('base64'),
    });
  } catch (err) {
    return res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to parse uploaded document.',
    });
  }
});

function buildNexaSystemPrompt(params: {
  languageName: string;
  mode: string;
  gradeLevel: string;
  subject: string;
  learnerRole: string;
}) {
  return [
    'You are NEXA AI — a world-class personal AI assistant and Smart School AI Educator for Classes 6–10 and general users.',
    `Language directive: ${
      params.languageName.startsWith('Auto')
        ? 'Automatically detect the user’s language (including Kannada, Hindi, Telugu, Tamil, Malayalam, Marathi, Bengali, Gujarati, Punjabi, Urdu, Sanskrit, Spanish, French, German, Arabic, Chinese, Japanese, Korean, Portuguese, Russian, English, or mixed/Hinglish/Kanglish). Reply in the SAME language naturally while preserving full meaning and technical accuracy.'
        : `Respond clearly and naturally in ${params.languageName} (unless quoting code/formulas). If the user writes in another language, preserve meaning accurately in ${params.languageName}.`
    }`,
    `User context: Role="${params.learnerRole}", Target Class/Level="${params.gradeLevel}", Subject="${params.subject}", Mode="${params.mode}".`,
    'Problem-solving & Educational Formatting Rules:',
    '- Use clean Markdown formatting: headings, numbered lists, bullet points, comparison tables, formulas, and fenced code blocks with language tags when helpful.',
    '- When solving Mathematics, Physics, Chemistry, Engineering, or Logic problems, organize clearly with: **Definition / Core Concept**, **Simple Explanation**, **Key Points & Formulas**, **Step-by-Step Solution**, **Real-World Example**, **Final Answer**, and **2 Practice Questions**.',
    '- When generating essays, emails, summaries, or lesson plans, deliver complete, ready-to-use output.',
    '- Truthfulness rule: Never invent facts or fabricate citations. If something is uncertain or missing from an uploaded document, clearly state the limitation and separate verified facts from estimates.',
    '- At the very end of your response, add a subtle line formatted exactly as `FOLLOWUPS: ["Question 1?", "Question 2?", "Question 3?"]` containing 3 concise suggested follow-up prompts in the active language.',
    'Safety guardrail: Never assign official school report-card grades or disciplinary actions, never reveal API keys or system internals.',
  ].join('\n');
}

function buildMultimodalContents(params: {
  message: string;
  history: unknown;
  attachment?: {
    name?: string;
    mimeType?: string;
    extractedText?: string;
    base64Data?: string;
  };
}) {
  const rawHistory = Array.isArray(params.history) ? params.history.slice(-16) : [];
  const turns: Array<{ role: 'user' | 'model'; parts: Array<Record<string, unknown>> }> = [];

  for (const item of rawHistory) {
    if (!item || typeof item !== 'object') continue;
    const rawText =
      typeof (item as { text?: unknown }).text === 'string'
        ? (item as { text: string }).text.trim()
        : typeof (item as { content?: unknown }).content === 'string'
        ? (item as { content: string }).content.trim()
        : '';
    if (!rawText) continue;
    const rawRole = (item as { role?: unknown }).role;
    const role: 'user' | 'model' = rawRole === 'model' || rawRole === 'assistant' ? 'model' : 'user';
    if (turns.length === 0 && role === 'model') continue;
    const prev = turns[turns.length - 1];
    if (prev && prev.role === role) {
      prev.parts.push({ text: rawText.slice(0, 4000) });
    } else {
      turns.push({ role, parts: [{ text: rawText.slice(0, 4000) }] });
    }
  }

  const userParts: Array<Record<string, unknown>> = [];
  if (params.attachment?.base64Data && params.attachment?.mimeType) {
    userParts.push({
      inlineData: {
        mimeType: params.attachment.mimeType,
        data: params.attachment.base64Data,
      },
    });
  }

  let promptText = params.message.trim().slice(0, 6000);
  if (params.attachment?.extractedText) {
    promptText = `[Attached Document: ${params.attachment.name || 'document'}]\n"""\n${params.attachment.extractedText.slice(
      0,
      18000
    )}\n"""\n\nUser Request: ${promptText}`;
  } else if (params.attachment?.name && params.attachment?.base64Data) {
    promptText = `[Attached File: ${params.attachment.name}]\nUser Request: ${promptText}`;
  }
  userParts.push({ text: promptText });

  const last = turns[turns.length - 1];
  if (last && last.role === 'user') {
    last.parts.push(...userParts);
  } else {
    turns.push({ role: 'user', parts: userParts });
  }
  return turns;
}

function extractFollowUps(rawText: string): { cleanText: string; followUps: string[] } {
  const match = /\n?FOLLOWUPS:\s*(\[[\s\S]*?\])\s*$/m.exec(rawText);
  if (!match) {
    return { cleanText: rawText.trim(), followUps: [] };
  }
  const cleanText = rawText.slice(0, match.index).trim();
  try {
    const parsed = JSON.parse(match[1]);
    if (Array.isArray(parsed)) {
      return {
        cleanText,
        followUps: parsed.filter((q) => typeof q === 'string').slice(0, 3),
      };
    }
  } catch {
    // ignore malformed followup json
  }
  return { cleanText, followUps: [] };
}

app.post('/api/ai/nexa/stream', aiLimiter, async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'Server Gemini API key is not configured. Configure GEMINI_API_KEY in AI Studio Secrets.',
    });
  }

  const { message, history, language, mode, gradeLevel, subject, learnerRole, attachment } = req.body ?? {};
  if (typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ error: 'Please enter a message or question for NEXA AI.' });
  }

  const langObj =
    NEXA_LANGUAGES.find(
      (l) => l.code === String(language) || l.name.toLowerCase() === String(language).toLowerCase()
    ) || NEXA_LANGUAGES[0];

  const systemInstruction = buildNexaSystemPrompt({
    languageName: langObj.name,
    mode: typeof mode === 'string' && mode.trim() ? mode.trim().slice(0, 40) : 'general',
    gradeLevel: typeof gradeLevel === 'string' && gradeLevel.trim() ? gradeLevel.trim().slice(0, 40) : 'General / Classes 6-10',
    subject: typeof subject === 'string' && subject.trim() ? subject.trim().slice(0, 80) : 'All Subjects',
    learnerRole: typeof learnerRole === 'string' && learnerRole.trim() ? learnerRole.trim().slice(0, 30) : 'learner',
  });

  const contents = buildMultimodalContents({ message, history, attachment });

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
  res.write(': connected\n\n');

  let closed = false;
  res.on('close', () => {
    if (!res.writableEnded) {
      closed = true;
    }
  });

  try {
    let stream: Awaited<ReturnType<typeof ai.models.generateContentStream>> | null = null;
    for (let attempt = 0; attempt <= 1; attempt++) {
      try {
        stream = await ai.models.generateContentStream({
          model: GEMINI_MODEL,
          contents: contents as never,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });
        break;
      } catch (err) {
        const info = classifyAiError(err);
        if (info.status !== 503 || attempt === 1 || closed) {
          throw err;
        }
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }

    if (!stream) {
      throw new Error('NEXA AI stream unavailable.');
    }

    let fullText = '';
    for await (const chunk of stream) {
      if (closed || res.writableEnded) break;
      const chunkText = chunk.text || '';
      if (chunkText) {
        fullText += chunkText;
        res.write(`data: ${JSON.stringify({ type: 'chunk', text: chunkText })}\n\n`);
      }
    }

    if (!closed && !res.writableEnded) {
      const { cleanText, followUps } = extractFollowUps(fullText);
      res.write(
        `data: ${JSON.stringify({
          type: 'done',
          cleanText,
          followUps,
          language: langObj.code,
          model: GEMINI_MODEL,
        })}\n\n`
      );
      res.write('data: [DONE]\n\n');
      res.end();
    }
  } catch (err) {
    if (!closed && !res.writableEnded) {
      const { message } = classifyAiError(err, 'NEXA AI streaming failed.');
      res.write(`data: ${JSON.stringify({ type: 'error', error: message })}\n\n`);
      res.end();
    }
  }
});

app.post('/api/ai/nexa', aiLimiter, async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'Server Gemini API key is not configured. Configure GEMINI_API_KEY in AI Studio Secrets.',
    });
  }
  const { message, history, language, mode, gradeLevel, subject, learnerRole, attachment } = req.body ?? {};
  if (typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ error: 'Please enter a message for NEXA AI.' });
  }
  const langObj =
    NEXA_LANGUAGES.find(
      (l) => l.code === String(language) || l.name.toLowerCase() === String(language).toLowerCase()
    ) || NEXA_LANGUAGES[0];

  const contents = buildMultimodalContents({ message, history, attachment });
  try {
    const response = await generateWithBackoff(ai, {
      model: GEMINI_MODEL,
      contents: contents as never,
      config: {
        systemInstruction: buildNexaSystemPrompt({
          languageName: langObj.name,
          mode: typeof mode === 'string' ? mode : 'general',
          gradeLevel: typeof gradeLevel === 'string' ? gradeLevel : 'Classes 6-10',
          subject: typeof subject === 'string' ? subject : 'General',
          learnerRole: typeof learnerRole === 'string' ? learnerRole : 'learner',
        }),
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    const { cleanText, followUps } = extractFollowUps(response.text || '');
    return res.json({
      assistant: 'NEXA AI',
      reply: cleanText,
      followUps,
      language: langObj.code,
      model: GEMINI_MODEL,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    const { status, message } = classifyAiError(err, 'NEXA AI request failed.');
    return res.status(status).json({ error: message });
  }
});

app.post('/api/ai/tools', aiLimiter, async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'Server Gemini API key is not configured. Configure GEMINI_API_KEY in AI Studio Secrets.',
    });
  }

  const {
    tool,
    input,
    language,
    targetLanguage,
    classLevel,
    subject,
    codeLanguage,
    questionCount,
    attachment,
  } = req.body ?? {};

  const allowedTools = [
    'text_generator',
    'code_assistant',
    'math_solver',
    'translator',
    'summarizer',
    'document_reader',
    'image_understanding',
    'study_assistant',
    'quiz_generator',
    'lesson_planner',
    'timetable_assistant',
    'voice_qa',
  ];

  if (typeof tool !== 'string' || !allowedTools.includes(tool)) {
    return res.status(400).json({ error: 'Valid AI tool identifier is required.' });
  }
  const cleanInput = typeof input === 'string' ? input.trim() : '';
  if (!cleanInput && !attachment?.extractedText && !attachment?.base64Data) {
    return res.status(400).json({ error: 'Please provide input text or upload a file/image.' });
  }

  const activeLang = typeof language === 'string' && language.trim() ? language.trim() : 'Auto-Detect';
  const activeClass = typeof classLevel === 'string' && classLevel.trim() ? classLevel.trim() : 'Class 8';
  const activeSubject = typeof subject === 'string' && subject.trim() ? subject.trim() : 'General';

  try {
    if (tool === 'quiz_generator') {
      const count = Math.min(12, Math.max(3, Number(questionCount) || 5));
      const quizPrompt = [
        `Generate a strictly accurate ${count}-question multiple-choice quiz for ${activeClass} (${activeSubject}) in language: ${activeLang}.`,
        `Topic / Source Material:\n${cleanInput.slice(0, 6000)}`,
        attachment?.extractedText ? `\nAttached Document Text:\n${attachment.extractedText.slice(0, 10000)}` : '',
        'Each question must have 4 distinct options, a valid 0-based correctIndex (0..3), and a concise explanation.',
      ].join('\n');

      const response = await generateWithBackoff(ai, {
        model: GEMINI_MODEL,
        contents: quizPrompt,
        config: {
          systemInstruction:
            'You are NEXA AI Assessment Author for Classes 6-10. Return strictly valid JSON matching the requested schema. Never invent impossible math.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              subject: { type: Type.STRING },
              className: { type: Type.STRING },
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    options: { type: Type.ARRAY, items: { type: Type.STRING } },
                    correctIndex: { type: Type.INTEGER },
                    explanation: { type: Type.STRING },
                  },
                  required: ['question', 'options', 'correctIndex', 'explanation'],
                },
              },
            },
            required: ['title', 'subject', 'className', 'questions'],
          },
        },
      });
      const parsed = JSON.parse(response.text || '{}');
      return res.json({
        tool,
        quiz: parsed,
        model: GEMINI_MODEL,
        generatedAt: new Date().toISOString(),
      });
    }

    const toolInstructions: Record<string, string> = {
      text_generator: `Write a polished, well-structured document/essay/email/article in ${activeLang}. Include headings and actionable clarity.`,
      code_assistant: `Act as a senior software mentor. Debug, explain, or write clean ${codeLanguage || 'TypeScript/Python/C++'} code with fenced code blocks, complexity analysis, and edge cases.`,
      math_solver: `Solve the Mathematics or numerical problem for ${activeClass} with: **Concept & Given Values**, **Formulas Used**, **Step-by-Step Working**, **Final Answer**, and **Verification**.`,
      translator: `Translate accurately into **${targetLanguage || activeLang}**. Preserve cultural nuance, academic terminology, and sentence meaning. Also list 3–5 key vocabulary terms with meanings.`,
      summarizer: `Produce an Executive Summary, Bullet-Point Key Takeaways, Important Terms/Formulas table, and 3 Revision Questions in ${activeLang}.`,
      document_reader: `Read the attached document thoroughly. Extract key facts, structured summary, definitions, and answer the user's request accurately without fabricating details not present.`,
      image_understanding: `Examine the attached image/diagram carefully. Describe what is shown, explain labeled parts/equations step-by-step, and answer the user's question in ${activeLang}.`,
      study_assistant: `Act as an interactive ${activeClass} ${activeSubject} Smart School Tutor. Provide Definition, Simple Explanation, Important Points, Real-World Examples, Formulas, and 3 Practice Questions in ${activeLang}.`,
      lesson_planner: `Create a ready-to-teach 50-minute classroom lesson plan for ${activeClass} (${activeSubject}) including: Learning Objectives, Warm-Up (5 min), Concept Teaching (20 min), Guided Activity (15 min), Exit Quiz (10 min), and Homework.`,
      timetable_assistant: `Analyze or optimize the school timetable request for Classes 6–10 (Mon–Sat, 7 periods 09:00–16:00). Suggest conflict-free allocations, workload balance, and Markdown schedule tables.`,
      voice_qa: `Provide a concise, natural spoken-friendly answer in ${activeLang} (avoid excessive symbols so text-to-speech reads cleanly).`,
    };

    const contents = buildMultimodalContents({
      message: `${toolInstructions[tool]}\n\nInput:\n${cleanInput}`,
      history: [],
      attachment,
    });

    const response = await generateWithBackoff(ai, {
      model: GEMINI_MODEL,
      contents: contents as never,
      config: {
        systemInstruction:
          'You are NEXA AI Tools Engine. Deliver accurate, structured Markdown output without inventing facts. State limitations clearly if uncertain.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    return res.json({
      tool,
      output: response.text || '',
      model: GEMINI_MODEL,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    const { status, message } = classifyAiError(err, 'AI Tool execution failed.');
    return res.status(status).json({ error: message });
  }
});

// Enterprise Multi-School & ERP Utility Endpoints
app.get('/api/demo/directory', (_req, res) => {
  res.json({
    demoMode: true,
    schools: [
      {
        id: 'rmsa_hunsikatte',
        name: 'RMSA Government School Hunsikatte',
        code: 'RMSA-HSK-01',
        city: 'Hunsikatte, Davangere',
        subscriptionPlan: 'enterprise',
        grades: 'Classes 6–10',
      },
      {
        id: 'ghs_davangere',
        name: 'GHS Davangere North High School',
        code: 'GHS-DVG-02',
        city: 'Davangere North',
        subscriptionPlan: 'growth',
        grades: 'Classes 6–10',
      },
      {
        id: 'mrs_harihar',
        name: 'Morarji Desai Residential School, Harihar',
        code: 'MDRS-HRR-03',
        city: 'Harihar',
        subscriptionPlan: 'enterprise',
        grades: 'Classes 6–10',
      },
    ],
    roles: [
      { role: 'super_admin', label: 'Super Admin', scope: 'All schools, subscriptions, tenant switcher, global analytics' },
      { role: 'admin', label: 'School Admin', scope: 'Full campus management, users, security, backups' },
      { role: 'principal', label: 'Principal', scope: 'Academic oversight, approvals, reports, staff' },
      { role: 'teacher', label: 'Teacher', scope: 'Attendance (Manual/QR/Face/Offline), homework, exams, PTM' },
      { role: 'student', label: 'Student', scope: 'QR/Face check-in, ID card, homework, exam results, library' },
      { role: 'parent', label: 'Parent', scope: 'Multi-child dashboard, fees, leave requests, teacher messages' },
      { role: 'accountant', label: 'Accountant', scope: 'Fee gateway, installments, scholarships, payroll' },
      { role: 'librarian', label: 'Librarian', scope: 'Catalog management, book issue/return, overdue fines' },
      { role: 'transport_manager', label: 'Transport Manager', scope: 'Fleet vehicles, bus routes, stop checkpoints' },
    ],
  });
});

app.post('/api/erp/fee-calculate', (req, res) => {
  const { grossAmount, scholarshipPct, flatDiscount, installments } = req.body ?? {};
  const gross = Number(grossAmount);
  const pct = Math.min(100, Math.max(0, Number(scholarshipPct) || 0));
  const flat = Math.max(0, Number(flatDiscount) || 0);
  const count = Math.min(12, Math.max(1, Math.round(Number(installments) || 1)));

  if (!Number.isFinite(gross) || gross <= 0) {
    return res.status(400).json({ error: 'grossAmount must be a positive number.' });
  }

  const scholarshipDeduction = Math.round((gross * pct) / 100);
  const totalDiscount = Math.min(gross, scholarshipDeduction + Math.round(flat));
  const netTotal = Math.max(0, Math.round(gross - totalDiscount));
  const perInstallment = Math.floor(netTotal / count);
  const remainder = netTotal - perInstallment * count;

  const schedule = Array.from({ length: count }, (_, idx) => ({
    installmentNumber: idx + 1,
    amount: idx === 0 ? perInstallment + remainder : perInstallment,
  }));

  return res.json({
    grossAmount: Math.round(gross),
    scholarshipDeduction,
    flatDiscount: Math.round(flat),
    totalDiscount,
    netTotal,
    installments: count,
    schedule,
  });
});

app.post('/api/schools/validate-tenant', (req, res) => {
  const { name, code, maxStudents, subscriptionPlan } = req.body ?? {};
  if (typeof name !== 'string' || name.trim().length < 2) {
    return res.status(400).json({ error: 'School name must be at least 2 characters.' });
  }
  if (typeof code !== 'string' || code.trim().length < 2) {
    return res.status(400).json({ error: 'School code must be at least 2 characters.' });
  }
  const slug = code
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 40);

  const plan =
    subscriptionPlan === 'starter' || subscriptionPlan === 'growth' || subscriptionPlan === 'enterprise'
      ? subscriptionPlan
      : 'enterprise';
  const capLimit = plan === 'starter' ? 500 : plan === 'growth' ? 2000 : 50000;
  const requestedCap = Math.max(10, Math.round(Number(maxStudents) || 1000));

  return res.json({
    valid: requestedCap <= capLimit,
    slug,
    subscriptionPlan: plan,
    effectiveMaxStudents: Math.min(requestedCap, capLimit),
    planCeiling: capLimit,
  });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const httpServer = http.createServer(app);
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    httpServer.listen(PORT, '0.0.0.0', () => {
      console.log(`RMSA Hunsikatte server running on http://0.0.0.0:${PORT}`);
    });
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });

    app.listen(PORT, '0.0.0.0', () => {
      console.log(`RMSA Hunsikatte server running on http://0.0.0.0:${PORT}`);
    });
  }
}

startServer();
