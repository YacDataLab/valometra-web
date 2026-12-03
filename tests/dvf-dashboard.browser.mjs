import assert from 'node:assert/strict';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.VALOMETRA_URL || 'http://127.0.0.1:18758';
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM || undefined,
});

try {
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    let priceCount = 7;
    let requests = 0;
    await page.route('**/api/dvf/**', async route => {
      const url = new URL(route.request().url());
      if (url.pathname.endsWith('/coverage')) {
        await route.fulfill({ json: { start: '2021-07-01', end: '2026-06-30', communes: 39 } });
        return;
      }
      requests++;
      await route.fulfill({
        json: {
          source: 'dvf',
          count: 59,
          priceCount,
          median: priceCount > 0 ? 3100 : null,
          area: priceCount > 0 ? 50 : null,
          below: priceCount > 0 ? 100 / priceCount : null,
          referenceMedian: priceCount > 0 ? 3000 : null,
          priceBins: priceCount > 0 ? [0, priceCount, 0, 0, 0] : [],
          areaBins: priceCount > 0 ? [0, priceCount, 0, 0, 0] : [],
          history: [{ month: '2026-01', count: 59, median: null }],
        },
      });
    });
    await page.goto(origin + '/#market');
    await page.locator('#atlas-source').getByText('Demandes de valeurs foncières').waitFor();
    assert.match(
      await page.locator('#atlas-quality-prices').textContent(),
      /7 ventes exploitables sur 59/,
    );
    assert.equal((await page.locator('#iris-count').textContent()).trim(), '59');
    assert.match(await page.locator('#iris-median').textContent(), /3\s*100/);
    assert.match(await page.locator('#atlas-price-sample').textContent(), /sur 7 ventes/);
    assert.equal(await page.locator('#atlas-below dd span').textContent(), '14 %');
    assert.equal(await page.locator('#atlas-efficient dd span').textContent(), '—');
    assert.equal(await page.locator('#atlas-distribution li').count(), 5);
    assert.equal(
      await page.locator('#atlas-distribution li').nth(1).locator('span').last().textContent(),
      '7 · 100 %',
    );
    priceCount = 11;
    await page.locator('#atlas-from').fill('2026-01-01');
    await page.locator('#atlas-from').dispatchEvent('change');
    await page.waitForFunction(() =>
      document
        .querySelector('#atlas-quality-prices')
        ?.textContent.includes('11 ventes exploitables sur 59'),
    );
    assert.ok(requests >= 2, 'the dashboard re-requests D1 after a period change');
    assert.match(await page.locator('#iris-median').textContent(), /3\s*100/);
    priceCount = 0;
    await page.locator('#atlas-from').fill('2026-02-01');
    await page.locator('#atlas-from').dispatchEvent('change');
    await page
      .locator('#iris-result-status')
      .getByText('Prix indisponible', { exact: false })
      .waitFor();
    assert.equal((await page.locator('#iris-count').textContent()).trim(), '59');
    assert.equal((await page.locator('#iris-median').textContent()).trim(), '—');
    assert.equal(await page.locator('#atlas-below dd span').textContent(), '—');
    assert.equal(await page.locator('#atlas-months li').count(), 1);
    await page.close();
  }
} finally {
  await browser.close();
}
