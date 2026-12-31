import test from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml } from '../utils/escapeHtml.js';
import { parseLocation, buildPath } from '../utils/router.js';

test('Frontend Utility, Routing & XSS Protection Suite', async (t) => {
  await t.test('1. Escapes HTML special characters to prevent DOM XSS in map popups', () => {
    const payload = `<img src=x onerror="alert('xss')"> & 'test'`;
    const safe = escapeHtml(payload);
    assert.equal(safe.includes('<'), false);
    assert.equal(safe.includes('>'), false);
    assert.equal(safe.includes('"'), false);
    assert.equal(safe.includes("'"), false);
    assert.equal(safe, '&lt;img src=x onerror=&quot;alert(&#39;xss&#39;)&quot;&gt; &amp; &#39;test&#39;');
    assert.equal(escapeHtml(null), '');
    assert.equal(escapeHtml(undefined), '');
  });

  await t.test('2. Parses static routes cleanly including trailing slashes', () => {
    assert.deepEqual(parseLocation('/'), { page: 'landing', param: null });
    assert.deepEqual(parseLocation('/listings'), { page: 'listings', param: null });
    assert.deepEqual(parseLocation('/listings/'), { page: 'listings', param: null });
    assert.deepEqual(parseLocation('/donor'), { page: 'donor-dashboard', param: null });
    assert.deepEqual(parseLocation('/ngo'), { page: 'ngo-dashboard', param: null });
    assert.deepEqual(parseLocation('/volunteer'), { page: 'volunteer-dashboard', param: null });
    assert.deepEqual(parseLocation('/admin'), { page: 'admin-dashboard', param: null });
    assert.deepEqual(parseLocation('/notifications'), { page: 'notifications', param: null });
    assert.deepEqual(parseLocation('/leaderboard'), { page: 'leaderboard', param: null });
    assert.deepEqual(parseLocation('/settings'), { page: 'settings', param: null });
    assert.deepEqual(parseLocation('/login'), { page: 'login', param: null });
    assert.deepEqual(parseLocation('/signup'), { page: 'signup', param: null });
  });

  await t.test('3. Parses and builds donation detail deep links safely', () => {
    const id = '123e4567-e89b-12d3-a456-426614174000';
    assert.equal(buildPath('details', id), `/donations/${id}`);
    assert.deepEqual(parseLocation(`/donations/${id}`), { page: 'details', param: id });
  });

  await t.test('4. Falls back unknown paths to landing page', () => {
    assert.deepEqual(parseLocation('/does/not/exist'), { page: 'landing', param: null });
    assert.equal(buildPath('unknown-page'), '/');
  });
});
