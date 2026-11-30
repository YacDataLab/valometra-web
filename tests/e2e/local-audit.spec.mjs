import { test, expect } from '@playwright/test';

const base = process.env.AUDIT_BASE_URL || 'http://127.0.0.1:18728';
const sizes = [
  { name: 'desktop-1440', width: 1440, height: 900 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'mobile-390', width: 390, height: 844 },
  { name: 'small-mobile-320', width: 320, height: 720 },
];
const routes = ['estimate', 'market', 'statistiques', 'method'];
for (const size of sizes) {
  test.describe(size.name, () => {
    test.use({ viewport: { width: size.width, height: size.height } });
    for (const route of routes) {
      test(`${route}: capture, navigation, console et debordement`, async ({ page }, testInfo) => {
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        const response = await page.goto(`${base}/#${route}`, { waitUntil: 'domcontentloaded' });
        expect(response?.status()).toBe(200);
        await expect(page.locator(`#${route}`)).toBeVisible();
        await page.waitForTimeout(route === 'market' || route === 'statistiques' ? 1400 : 350);
        await page.screenshot({ path: testInfo.outputPath(`${size.name}-${route}.png`), fullPage: true, animations: 'disabled' });
        const overflow = await page.evaluate(() => ({ document: document.documentElement.scrollWidth, viewport: innerWidth }));
        expect(overflow.document, `Debordement horizontal sur ${route}: ${JSON.stringify(overflow)}`).toBeLessThanOrEqual(overflow.viewport + 2);
        expect(errors, `Erreurs JS sur ${route}`).toEqual([]);
      });
    }
    test('theme clair/sombre et retour', async ({ page }, testInfo) => {
      await page.goto(base);
      const button = page.locator('#theme-toggle');
      await expect(button).toBeVisible();
      await button.click();
      await page.screenshot({ path: testInfo.outputPath(`${size.name}-dark.png`), fullPage: true });
      await button.click();
      await page.screenshot({ path: testInfo.outputPath(`${size.name}-light.png`), fullPage: true });
    });
    test('marche: filtres, reset et captures', async ({ page }, testInfo) => {
      await page.goto(`${base}/#market`, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('#market')).toBeVisible();
      await expect.poll(() => page.locator('#market-town option').count(), { timeout: 15000 }).toBeGreaterThan(1);
      await page.locator('#min-area').fill('40');
      await page.locator('#max-area').fill('65');
      await page.locator('#max-area').dispatchEvent('change');
      await page.waitForTimeout(600);
      await page.screenshot({ path: testInfo.outputPath(`${size.name}-filtered.png`), fullPage: true });
      expect(await page.locator('#min-area').inputValue()).toBe('40');
      expect(await page.locator('#max-area').inputValue()).toBe('65');
      await page.locator('#map-color').selectOption('surface');
      await page.screenshot({ path: testInfo.outputPath(`${size.name}-map-surface.png`), fullPage: true });
      await page.locator('#reset-market').click();
      await expect(page.locator('#min-area')).toHaveValue('');
      await expect(page.locator('#max-area')).toHaveValue('');
      await page.screenshot({ path: testInfo.outputPath(`${size.name}-reset.png`), fullPage: true });
    });
  });
}
