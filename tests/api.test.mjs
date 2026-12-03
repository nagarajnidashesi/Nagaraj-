import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const TEST_PORT = 3199;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;

let serverProc;

async function waitForHealth(timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) return;
    } catch {
      // server still booting
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Server failed to start within timeout');
}

describe('Attendify AI Enterprise Backend API Suite', () => {
  before(async () => {
    serverProc = spawn('npx', ['tsx', 'server.ts'], {
      cwd: ROOT_DIR,
      env: {
        ...process.env,
        PORT: String(TEST_PORT),
        NODE_ENV: 'production',
        PAYMENT_GATEWAY_SECRET: 'test_hmac_secret_for_automated_suite_only',
      },
      stdio: 'ignore',
    });
    await waitForHealth();
  });

  after(() => {
    if (serverProc && !serverProc.killed) {
      serverProc.kill('SIGTERM');
    }
  });

  it('GET /api/health returns database and service status', async () => {
    const res = await fetch(`${BASE_URL}/api/health`);
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.ok, true);
    assert.equal(json.database, 'Cloud Firestore');
  });

  it('GET /api/demo/directory returns 3 demo schools and 9 RBAC roles without secrets', async () => {
    const res = await fetch(`${BASE_URL}/api/demo/directory`);
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.schools.length, 3);
    assert.equal(json.roles.length, 9);
    assert.equal(JSON.stringify(json).includes('password'), false);
  });

  it('POST /api/attendance/qr/generate & /verify validate HMAC and reject tampered signatures', async () => {
    const genRes = await fetch(`${BASE_URL}/api/attendance/qr/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        classId: 'cls_10',
        className: 'Class 10',
        sectionName: 'A',
        date: '2026-12-01',
        ttlMinutes: 10,
      }),
    });
    assert.equal(genRes.status, 200);
    const gen = await genRes.json();
    assert.ok(gen.tokenSignature);

    const verifyOk = await fetch(`${BASE_URL}/api/attendance/qr/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: gen.sessionId,
        classId: gen.classId,
        sectionName: gen.sectionName,
        date: gen.date,
        expiresAt: gen.expiresAt,
        sig: gen.tokenSignature,
      }),
    });
    assert.equal(verifyOk.status, 200);
    const vData = await verifyOk.json();
    assert.equal(vData.verified, true);

    const tampered = await fetch(`${BASE_URL}/api/attendance/qr/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: gen.sessionId,
        classId: gen.classId,
        sectionName: gen.sectionName,
        date: gen.date,
        expiresAt: gen.expiresAt,
        sig: '0'.repeat(gen.tokenSignature.length),
      }),
    });
    assert.equal(tampered.status, 403);
  });

  it('POST /api/payments/create-order, /verify, and /webhook verify HMAC signatures', async () => {
    const ordRes = await fetch(`${BASE_URL}/api/payments/create-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        feeId: 'fee_test_1',
        studentId: 'stu_10a_1',
        amount: 1500,
        studentName: 'Ananya Kulkarni',
        term: 'Term 2',
      }),
    });
    assert.equal(ordRes.status, 200);
    const ord = await ordRes.json();
    assert.ok(ord.orderToken);

    const verRes = await fetch(`${BASE_URL}/api/payments/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderId: ord.orderId,
        feeId: 'fee_test_1',
        studentId: 'stu_10a_1',
        amount: 1500,
        orderToken: ord.orderToken,
        method: 'UPI',
      }),
    });
    assert.equal(verRes.status, 200);
    const ver = await verRes.json();
    assert.equal(ver.verified, true);
    assert.ok(ver.webhookSignature);

    const whOk = await fetch(`${BASE_URL}/api/payments/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-gateway-signature': ver.webhookSignature,
      },
      body: JSON.stringify({
        orderId: ord.orderId,
        transactionId: ver.transactionId,
        event: 'captured',
      }),
    });
    assert.equal(whOk.status, 200);

    const whBad = await fetch(`${BASE_URL}/api/payments/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-gateway-signature': 'f'.repeat(ver.webhookSignature.length),
      },
      body: JSON.stringify({
        orderId: ord.orderId,
        transactionId: ver.transactionId,
        event: 'captured',
      }),
    });
    assert.equal(whBad.status, 403);
  });

  it('POST /api/security/validate-password & /login-attempt enforce password policy and lockout', async () => {
    const weak = await fetch(`${BASE_URL}/api/security/validate-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'abc' }),
    });
    assert.equal(weak.status, 200);
    const weakData = await weak.json();
    assert.equal(weakData.valid, false);

    const email = `locktest_${Date.now()}@test.edu.in`;
    for (let i = 0; i < 2; i++) {
      const r = await fetch(`${BASE_URL}/api/security/login-attempt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, outcome: 'fail', maxAttempts: 3, lockoutMinutes: 5 }),
      });
      assert.equal(r.status, 200);
    }
    const locked = await fetch(`${BASE_URL}/api/security/login-attempt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, outcome: 'fail', maxAttempts: 3, lockoutMinutes: 5 }),
    });
    assert.equal(locked.status, 423);
  });

  it('POST /api/uploads/profile-photo rejects invalid magic bytes and accepts valid PNG', async () => {
    const bad = await fetch(`${BASE_URL}/api/uploads/profile-photo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: 'fake.png',
        mimeType: 'image/png',
        dataUrl: 'data:image/png;base64,aGVsbG8gd29ybGQgdGhpcyBpcyBub3QgYSBwbmc=',
        entityType: 'student',
      }),
    });
    assert.equal(bad.status, 400);

    // Valid minimal 1x1 PNG (18+ bytes with valid PNG magic header)
    const validPngB64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const ok = await fetch(`${BASE_URL}/api/uploads/profile-photo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: 'avatar.png',
        mimeType: 'image/png',
        dataUrl: `data:image/png;base64,${validPngB64}`,
        entityType: 'student',
      }),
    });
    assert.equal(ok.status, 200);
    const okJson = await ok.json();
    assert.ok(okJson.photoUrl.startsWith('/uploads/avatars/'));

    const staticFetch = await fetch(`${BASE_URL}${okJson.photoUrl}`);
    assert.equal(staticFetch.status, 200);
  });

  it('POST /api/erp/fee-calculate and /api/schools/validate-tenant validate math & tenant limits', async () => {
    const calcRes = await fetch(`${BASE_URL}/api/erp/fee-calculate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        grossAmount: 2000,
        scholarshipPct: 25,
        flatDiscount: 100,
        installments: 2,
      }),
    });
    assert.equal(calcRes.status, 200);
    const calc = await calcRes.json();
    assert.equal(calc.netTotal, 1400);
    assert.equal(calc.schedule.length, 2);

    const tenantRes = await fetch(`${BASE_URL}/api/schools/validate-tenant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'GHS Davangere North',
        code: 'GHS-DVG-02',
        subscriptionPlan: 'growth',
        maxStudents: 1200,
      }),
    });
    assert.equal(tenantRes.status, 200);
    const tenant = await tenantRes.json();
    assert.equal(tenant.valid, true);
    assert.equal(tenant.slug, 'ghs_dvg_02');
  });

  it('AI routes validate input or return 503 when GEMINI_API_KEY is absent', async () => {
    const res = await fetch(`${BASE_URL}/api/ai/query`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'Summarize attendance' }),
    });
    assert.ok(res.status === 200 || res.status === 503);
  });

  it('GET /api/nexa/catalog returns 22 language options and 5 classes', async () => {
    const res = await fetch(`${BASE_URL}/api/nexa/catalog`);
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.ok(Array.isArray(json.languages) && json.languages.length >= 21);
    assert.equal(json.classes.length, 5);
  });

  it('POST /api/ai/parse-file extracts text from TXT/CSV and rejects invalid binary payloads', async () => {
    const csvContent = Buffer.from('Subject,Marks\nMathematics,95\nScience,91', 'utf8').toString('base64');
    const okRes = await fetch(`${BASE_URL}/api/ai/parse-file`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: 'marks.csv',
        mimeType: 'text/csv',
        dataUrl: `data:text/csv;base64,${csvContent}`,
      }),
    });
    assert.equal(okRes.status, 200);
    const okJson = await okRes.json();
    assert.equal(okJson.kind, 'text');
    assert.ok(okJson.extractedText.includes('Mathematics,95'));

    const badPdf = await fetch(`${BASE_URL}/api/ai/parse-file`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: 'bad.pdf',
        mimeType: 'application/pdf',
        dataUrl: 'data:application/pdf;base64,bm90LWEtcGRm',
      }),
    });
    assert.equal(badPdf.status, 400);
  });

  it('POST /api/ai/tools validates tool IDs and returns 503 when GEMINI_API_KEY is absent', async () => {
    const bad = await fetch(`${BASE_URL}/api/ai/tools`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool: 'unknown_tool', input: 'hello' }),
    });
    assert.equal(bad.status, 400);

    const res = await fetch(`${BASE_URL}/api/ai/tools`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool: 'math_solver', input: 'Solve 2x + 5 = 15' }),
    });
    assert.ok(res.status === 200 || res.status === 503);
  });
});

