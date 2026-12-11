import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import app from '../app.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { publicUser } from '../controllers/authController.js';

test('authentication rejects invalid input and unauthorized requests before database access', async () => {
  process.env.JWT_SECRET = 'test-secret-only-for-local-tests-123456789';
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    for (const path of ['/api/auth/me', '/api/applicant/dashboard', '/api/provider/dashboard', '/api/users/profile']) {
      assert.equal((await fetch(base + path)).status, 401);
    }
    assert.equal((await fetch(base + '/api/users/profile', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: 'provider' }) })).status, 401);
    const tokens = ['invalid', jwt.sign({}, process.env.JWT_SECRET, { subject: 'invalid-id' }), jwt.sign({}, process.env.JWT_SECRET, { subject: '123456789012345678901234', expiresIn: -1 }), jwt.sign({}, 'wrong-secret', { subject: '123456789012345678901234' })];
    for (const token of tokens) {
      assert.equal((await fetch(base + '/api/auth/me', { headers: { Authorization: `Bearer ${token}` } })).status, 401);
    }
    for (const body of [{}, { name: 'A', email: 'a@example.com', password: 'password123', role: 'admin' }, { name: 'A', email: 'a@example.com', password: 'short', role: 'applicant' }, { name: 'A', email: 'a@example.com', password: '😀'.repeat(19), role: 'applicant' }]) {
      assert.equal((await fetch(base + '/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).status, 400);
    }
    assert.equal((await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: {}, password: 'password123' }) })).status, 400);
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test('role middleware denies cross-role access and permits the correct role', () => {
  for (const role of ['applicant', 'provider']) {
    let status; let passed = false;
    const response = { status(value) { status = value; return this; }, json() {} };
    authorize(role)({ user: { role: role === 'applicant' ? 'provider' : 'applicant' } }, response, () => { passed = true; });
    assert.equal(status, 403); assert.equal(passed, false);
    authorize(role)({ user: { role } }, response, () => { passed = true; });
    assert.equal(passed, true);
  }
});

test('public identity never includes password or embedded private fields', () => {
  const user = publicUser({ _id: '123', name: 'Applicant', email: 'a@example.com', role: 'applicant', password: 'hash', applicantProfile: {} });
  assert.deepEqual(Object.keys(user).sort(), ['_id', 'email', 'name', 'role']);
});
