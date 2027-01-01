const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';
process.env.PORT = '5006';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test_db';
process.env.JWT_SECRET = 'test_jwt_secret_at_least_8_chars';
process.env.JWT_EXPIRES_IN = '1h';

const { prisma } = require('../src/config/database');
const app = require('../src/app');

// In-memory store for isolated security tests
const store = {
  users: [
    {
      id: 'donor-user-1',
      email: 'donor@example.com',
      passwordHash: 'hashed',
      role: 'DONOR',
      isActive: true,
      donorProfile: { id: 'donor-prof-1', userId: 'donor-user-1', organizationName: 'Donor Corp' },
    },
    {
      id: 'vol-user-1',
      email: 'volunteer@example.com',
      passwordHash: 'hashed',
      role: 'VOLUNTEER',
      isActive: true,
      volunteerProfile: { id: 'vol-prof-1', userId: 'vol-user-1' },
    },
    {
      id: 'admin-user-1',
      email: 'admin@example.com',
      passwordHash: 'hashed',
      role: 'ADMIN',
      isActive: true,
    },
  ],
  donations: [],
};

// Stub Prisma methods for isolated execution without a live DB
prisma.$queryRaw = async () => [{ 1: 1 }];
prisma.$transaction = async (fn) => fn(prisma);
prisma.user.findUnique = async ({ where, include }) => {
  const user = store.users.find((u) => u.id === where.id || u.email === where.email);
  if (!user) return null;
  return { ...user };
};
prisma.donorProfile.findUnique = async ({ where }) => {
  return store.users.find((u) => u.id === where.userId)?.donorProfile || null;
};
prisma.volunteerProfile.findUnique = async ({ where }) => {
  return store.users.find((u) => u.id === where.userId)?.volunteerProfile || null;
};

function createTestServer() {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${port}`,
        close: () => new Promise((res) => server.close(res)),
      });
    });
  });
}

test('Security & Boundary Enforcement Suite', async (t) => {
  const { server, baseUrl, close } = await createTestServer();

  t.after(async () => {
    await close();
  });

  await t.test('1. Enforces mandatory HTTP security headers on all responses', async () => {
    const res = await fetch(`${baseUrl}/api/v1/health`);
    assert.equal(res.status, 200);

    // Verify security headers
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.equal(res.headers.get('x-permitted-cross-domain-policies'), 'none');
    assert.ok(res.headers.get('content-security-policy'));
    assert.ok(res.headers.get('permissions-policy'));

    // Verify x-powered-by header is hidden
    assert.equal(res.headers.get('x-powered-by'), null);
  });

  await t.test('2. Rejects forged, unsigned, or tampered JWT tokens', async () => {
    // 2a. Forged token with invalid signature
    const forgedToken = jwt.sign(
      { userId: 'admin-user-1', role: 'ADMIN' },
      'wrong-secret-key-1234567890'
    );
    const res1 = await fetch(`${baseUrl}/api/v1/admin/dashboard`, {
      headers: { Authorization: `Bearer ${forgedToken}` },
    });
    assert.equal(res1.status, 401);
    const body1 = await res1.json();
    assert.equal(body1.success, false);

    // 2b. Malformed token string
    const res2 = await fetch(`${baseUrl}/api/v1/admin/dashboard`, {
      headers: { Authorization: 'Bearer totally.invalid.token' },
    });
    assert.equal(res2.status, 401);

    // 2c. Expired token
    const expiredToken = jwt.sign(
      { userId: 'admin-user-1', role: 'ADMIN' },
      process.env.JWT_SECRET,
      { expiresIn: '-1s' }
    );
    const res3 = await fetch(`${baseUrl}/api/v1/admin/dashboard`, {
      headers: { Authorization: `Bearer ${expiredToken}` },
    });
    assert.equal(res3.status, 401);
  });

  await t.test('3. Enforces strict role boundary isolation (RBAC)', async () => {
    const donorToken = jwt.sign(
      { userId: 'donor-user-1', role: 'DONOR' },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );
    const volunteerToken = jwt.sign(
      { userId: 'vol-user-1', role: 'VOLUNTEER' },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );

    // Donor cannot access volunteer endpoints (403 Forbidden)
    const volRes = await fetch(`${baseUrl}/api/v1/deliveries/available`, {
      headers: { Authorization: `Bearer ${donorToken}` },
    });
    assert.equal(volRes.status, 403);

    // Volunteer cannot create donations (403 Forbidden - DONOR role required)
    const createDonationRes = await fetch(`${baseUrl}/api/v1/donations`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${volunteerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: 'Unauthorized Batch',
        foodCategory: 'Cooked',
        quantity: 10,
        unit: 'servings',
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
        pickupAddress: '123 Fake Street',
        packagingInfo: 'Boxes',
        storageRequirements: 'Keep warm',
      }),
    });
    assert.equal(createDonationRes.status, 403);

    // Donor cannot access admin audit logs (403 Forbidden - ADMIN role required)
    const adminRes = await fetch(`${baseUrl}/api/v1/admin/audit-logs`, {
      headers: { Authorization: `Bearer ${donorToken}` },
    });
    assert.equal(adminRes.status, 403);
  });

  await t.test('4. Rejects injection & invalid payload shapes cleanly with 400 Bad Request', async () => {
    const donorToken = jwt.sign(
      { userId: 'donor-user-1', role: 'DONOR' },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );

    // Negative quantity rejection
    const resNegativeQty = await fetch(`${baseUrl}/api/v1/donations`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${donorToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: 'Test Batch',
        foodCategory: 'Cooked',
        quantity: -50,
        unit: 'kg',
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
        pickupAddress: '42 Main St',
        packagingInfo: 'Boxes',
        storageRequirements: 'Keep cool',
      }),
    });
    assert.equal(resNegativeQty.status, 400);
    const body = await resNegativeQty.json();
    assert.equal(body.success, false);
    assert.ok(
      body.message.includes('Validation') ||
      (body.errors && JSON.stringify(body.errors).includes('Quantity must be greater than 0'))
    );

    // Past expiry rejection
    const resPastExpiry = await fetch(`${baseUrl}/api/v1/donations`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${donorToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: 'Expired Food',
        foodCategory: 'Cooked',
        quantity: 10,
        unit: 'kg',
        expiresAt: new Date(Date.now() - 3600000).toISOString(),
        pickupAddress: '42 Main St',
        packagingInfo: 'Boxes',
        storageRequirements: 'Keep cool',
      }),
    });
    assert.equal(resPastExpiry.status, 400);
  });

  await t.test('5. Protects private catalog endpoints and validates admin UUID params', async () => {
    const delRes = await fetch(`${baseUrl}/api/v1/catalog/deliveries`);
    assert.equal(delRes.status, 401);

    const reqRes = await fetch(`${baseUrl}/api/v1/catalog/requests`);
    assert.equal(reqRes.status, 401);

    const adminToken = jwt.sign(
      { userId: 'admin-user-1', role: 'ADMIN' },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );

    const badBlock = await fetch(`${baseUrl}/api/v1/admin/users/not-a-uuid/block`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ reason: 'test' }),
    });
    assert.equal(badBlock.status, 400);

    const badDelete = await fetch(`${baseUrl}/api/v1/admin/users/not-a-uuid`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(badDelete.status, 400);
  });

  await t.test('6. Detects true image magic bytes and rejects spoofed payloads', () => {
    const { detectImageFormatFromBuffer } = require('../src/utils/imageValidator');

    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const webp = Buffer.from('RIFF\x24\x00\x00\x00WEBP', 'binary');
    const spoofed = Buffer.from('<html><script>alert(1)</script></html>', 'utf8');

    assert.equal(detectImageFormatFromBuffer(jpeg), 'jpeg');
    assert.equal(detectImageFormatFromBuffer(png), 'png');
    assert.equal(detectImageFormatFromBuffer(webp), 'webp');
    assert.equal(detectImageFormatFromBuffer(spoofed), null);
  });

  await t.test('7. Rejects cross-origin cookie-authenticated mutations (CSRF guard)', async () => {
    const donorToken = jwt.sign(
      { userId: 'donor-user-1', role: 'DONOR' },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );

    const res = await fetch(`${baseUrl}/api/v1/auth/logout`, {
      method: 'POST',
      headers: {
        Origin: 'https://evil.example.com',
        Cookie: `auth_token=${donorToken}`,
      },
    });
    assert.equal(res.status, 403);
  });

  await t.test('8. Attaches X-Response-Time header and blocks storage path traversal', async () => {
    const res = await fetch(`${baseUrl}/api/v1/health`);
    assert.ok(res.headers.get('x-response-time'));

    const { deleteStoredImage } = require('../src/utils/storage');
    assert.equal(await deleteStoredImage('/etc/passwd'), false);
    assert.equal(await deleteStoredImage('https://res.cloudinary.com/demo/image.jpg'), false);
  });
});
