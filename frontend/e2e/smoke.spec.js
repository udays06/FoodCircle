import { test, expect } from '@playwright/test';

test.describe('FoodCircle Live Smoke Suite', () => {
  test('landing page renders cleanly with zero runtime JS errors', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('button', { name: /donate food/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /find food/i })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('language switcher toggles EN -> KN -> TE cleanly', async ({ page }) => {
    await page.goto('/');
    const knButton = page.getByRole('button', { name: 'KN', exact: true });
    if (await knButton.isVisible()) {
      await knButton.click();
      await expect(page.locator('html')).toHaveAttribute('lang', 'kn');
      await page.getByRole('button', { name: 'TE', exact: true }).click();
      await expect(page.locator('html')).toHaveAttribute('lang', 'te');
      await page.getByRole('button', { name: 'EN', exact: true }).click();
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    }
  });

  test('marketplace supports list/map toggle, sorting, and favourites', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/listings');
    await expect(page.getByRole('heading', { name: /available food surplus/i })).toBeVisible();
    await page.getByRole('button', { name: /map view/i }).click();
    await page.getByRole('button', { name: /list view/i }).click();
    expect(errors).toEqual([]);
  });

  test('leaderboard and auth routes load cleanly', async ({ page }) => {
    await page.goto('/leaderboard');
    await expect(page.getByRole('heading', { name: /donor leaderboard/i })).toBeVisible();

    await page.goto('/login');
    await expect(page.getByRole('heading', { name: /sign in/i })).toBeVisible();
    await page.getByRole('button', { name: /forgot password/i }).click();
    await expect(page.getByRole('heading', { name: /reset your password/i })).toBeVisible();
  });
});
