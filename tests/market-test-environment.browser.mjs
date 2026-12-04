import assert from 'node:assert/strict';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.VALOMETRA_URL || 'http://127.0.0.1:18758';
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM || undefined,
});

try {
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    let apiRequests = 0;
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/api/dvf/**', async route => {
      apiRequests++;
      const url = new URL(route.request().url());
      if (url.pathname.endsWith('/coverage')) {
        return route.fulfill({
          json: { start: '2021-07-01', end: '2026-06-30', communes: 39 },
        });
      }
      return route.fulfill({
        json: {
          source: 'dvf', count: 47, priceCount: 4, median: 2506.78,
          area: 34.5, below: 50, referenceMedian: 2750,
          priceBins: [2, 1, 1, 0, 0], areaBins: [2, 0, 1, 1, 0],
          history: [{ month: '2026-01', count: 47, median: null }],
        },
      });
    });
    try {
      await page.goto(origin + '/#market');
      await page.locator('#atlas-data').waitFor({ state: 'visible', timeout: 20000 });
      assert.equal(await page.locator('#market').isVisible(), true);
      assert.ok(apiRequests >= 1, 'Marché doit demander la couverture à l’API D1');
      assert.deepEqual(errors, [], 'aucune erreur JavaScript non gérée');
      console.log('PASS Marché API smoke', width);
    } catch (error) {
      await page.screenshot({ path: 'test-results/market-' + width + '.png', fullPage: true }).catch(() => {});
      throw error;
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
