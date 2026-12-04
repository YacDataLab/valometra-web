import assert from 'node:assert/strict';
const { chromium } = await import('playwright');
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM || undefined, headless: true });
try {
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const marketRequests = [];
    let failing = false;
    await page.route('**/data/market.json', async route => {
      marketRequests.push(route.request().url());
      await route.abort();
    });
    await page.route('**/api/dvf/**', async route => {
      const url = new URL(route.request().url());
      if (failing) return route.fulfill({ status: 503, body: 'Unavailable' });
      if (url.pathname.endsWith('/coverage')) return route.fulfill({ json: {start:'2025-07-01',end:'2026-06-30'} });
      return route.fulfill({ json: {source:'dvf', count:47, priceCount:4, median:2506.78, area:34.5, below:50, referenceMedian:2750, priceBins:[2,1,1,0,0],areaBins:[2,0,1,1,0],history:[{month:'2026-01',count:47,median:null}]} });
    });
    await page.goto((process.env.VALOMETRA_URL || 'http://127.0.0.1:18758') + '/#market');
    await page.locator('#atlas-data').waitFor({ state: 'visible', timeout: 15000 });
    assert.equal(marketRequests.length, 0, 'Marché ne doit pas charger market.json');
    assert.equal(await page.locator('#atlas-efficient').isHidden(), true);
    assert.equal(await page.locator('#atlas-dpe').isHidden(), true);
    assert.equal(await page.locator('#atlas-details').isHidden(), true);
    failing = true;
    await page.evaluate(() => { const field=document.querySelector('#atlas-from'); field.value='2026-01-01'; field.dispatchEvent(new Event('change', {bubbles:true})); });
    await page.locator('#atlas-status').getByText(/indisponibles/i).waitFor({timeout:15000});
    assert.equal(await page.locator('#atlas-data').isHidden(), true);
    await page.locator('#atlas-retry').waitFor({ state: 'visible' });
    failing = false;
    await page.locator('#atlas-retry').click();
    await page.locator('#atlas-data').waitFor({ state: 'visible', timeout: 15000 });
    failing = true;
    await page.locator('#atlas-retry').waitFor({ state: 'hidden' });
    await page.evaluate(() => { const field=document.querySelector('#atlas-from'); field.value='2026-02-01'; field.dispatchEvent(new Event('change', {bubbles:true})); });
    await page.locator('#atlas-retry').waitFor({ state: 'visible' });
    failing = false;
    await page.evaluate(() => { const field=document.querySelector('#atlas-from'); field.value='2025-07-01'; field.dispatchEvent(new Event('change', {bubbles:true})); });
    await page.locator('#atlas-data').waitFor({ state: 'visible', timeout: 15000 });
    assert.equal(await page.locator('#atlas-data').isVisible(), true);
    assert.equal(marketRequests.length, 0);
    console.log('PASS', width, 'D1 only / outage / recovery');
    await page.close();
  }
} finally { await browser.close(); }