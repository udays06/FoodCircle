import test from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml } from '../utils/escapeHtml.js';
import { parseLocation, buildPath } from '../utils/router.js';
import { calculateFoodImpact } from '../utils/impactCalculator.js';
import { suggestFoodCategory } from '../utils/foodCategorySuggest.js';
import { buildCsv } from '../utils/csvExport.js';
import { translate, LANGUAGES } from '../i18n/translations.js';
import { getDonationMedia } from '../utils/categoryMedia.js';

test('Frontend Utility, Routing, i18n, Media & Security Suite', async (t) => {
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

  await t.test('5. Computes transparent food waste impact estimates accurately', () => {
    const result = calculateFoodImpact(100, 'servings');
    assert.equal(result.isEstimate, true);
    assert.equal(result.estimatedKg, 45);
    assert.equal(result.estimatedMeals, 100);
    assert.equal(result.estimatedCo2Kg, 112.5);
    assert.equal(result.estimatedWaterLiters, 45000);

    const kgResult = calculateFoodImpact(20, 'kg');
    assert.equal(kgResult.estimatedKg, 20);
    assert.equal(kgResult.estimatedCo2Kg, 50);

    const zero = calculateFoodImpact(-10, 'kg');
    assert.equal(zero.estimatedKg, 0);
  });

  await t.test('6. Suggests food category with mandatory manual confirmation flag', () => {
    const bakery = suggestFoodCategory({ title: 'Artisan whole-grain bread loaves' });
    assert.equal(bakery.suggestedCategory, 'Bakery & Bread');
    assert.equal(bakery.requiresManualConfirmation, true);

    const dairy = suggestFoodCategory({ fileName: 'fresh-milk-yogurt.jpg' });
    assert.equal(dairy.suggestedCategory, 'Dairy & Beverages');

    assert.equal(suggestFoodCategory({}), null);
  });

  await t.test('7. Neutralizes spreadsheet formula injection in CSV exports', () => {
    const csv = buildCsv(
      [{ label: 'Name', key: 'name' }],
      [{ name: '=SUM(A1:A5)' }, { name: 'Normal Batch' }]
    );
    assert.ok(csv.includes("'=SUM(A1:A5)"));
    assert.ok(csv.includes('Normal Batch'));
  });

  await t.test('8. Supports English, Kannada, and Telugu translations with fallback', () => {
    assert.deepEqual(LANGUAGES.map((l) => l.code), ['en', 'kn', 'te']);
    assert.equal(translate('en', 'ctaDonate'), 'Donate Food');
    assert.notEqual(translate('kn', 'ctaDonate'), 'Donate Food');
    assert.notEqual(translate('te', 'ctaDonate'), 'Donate Food');
    assert.equal(translate('kn', 'non_existent_key'), 'non_existent_key');
  });

  await t.test('9. Prioritizes donor photo and transparently labels illustrative fallback media', () => {
    const uploaded = getDonationMedia({ imageUrl: 'https://cdn.example.com/meal.jpg', category: 'Cooked Meals' });
    assert.equal(uploaded.isIllustrative, false);
    assert.equal(uploaded.src, 'https://cdn.example.com/meal.jpg');

    const produce = getDonationMedia({ category: 'Fresh Produce' });
    assert.equal(produce.isIllustrative, true);
    assert.equal(produce.src, '/images/cat-produce-bakery.jpg');

    const cooked = getDonationMedia({ category: 'Cooked Meals' });
    assert.equal(cooked.isIllustrative, true);
    assert.equal(cooked.src, '/images/cat-cooked-meals.jpg');
  });
});
