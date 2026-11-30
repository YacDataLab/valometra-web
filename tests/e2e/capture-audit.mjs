import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [baseURL, output] = process.argv.slice(2);
if (!baseURL || !output) {
  console.error('Usage : node tests/e2e/capture-audit.mjs <url locale> <dossier>');
  process.exit(2);
}
await mkdir(output, { recursive: true });
const download = promisify(execFile);
const tilesByUrl = new Map();

function fetchIgnTile(url) {
  if (!tilesByUrl.has(url)) {
    tilesByUrl.set(
      url,
      download('curl', ['--fail', '--silent', '--show-error', '--max-time', '8', '--', url], {
        encoding: 'buffer',
      }),
    );
  }
  return tilesByUrl.get(url);
}
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM || undefined,
});
try {
  for (const [width, height] of [
    [320, 720],
    [390, 844],
    [768, 1024],
    [1440, 900],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    // Bound the live IGN requests so a network outage cannot hang the capture.
    await page.route('https://data.geopf.fr/wmts?**', async route => {
      try {
        const { stdout } = await fetchIgnTile(route.request().url());
        await route.fulfill({ contentType: 'image/png', body: stdout });
      } catch {
        await route.abort();
      }
    });
    for (const route of ['estimate', 'market', 'statistiques', 'method']) {
      const response = await page.goto(new URL(`/#${route}`, baseURL).href);
      if (response && !response.ok()) throw new Error(`Navigation impossible pour ${route}`);
      await page.locator(`#${route}`).waitFor();
      if (route === 'estimate') await page.locator('#estimate-button:not([disabled])').waitFor();
      if (route === 'statistiques') await page.locator('#sales-table tr').first().waitFor();
      if (route === 'market') {
        await page.locator('.leaflet-overlay-pane path').first().waitFor();
        const tiles = page.locator('.leaflet-tile-container img');
        await tiles.first().waitFor({ state: 'attached' });
        await page.waitForFunction(() =>
          [...document.querySelectorAll('.leaflet-tile-container img')].every(img => img.complete),
        );
        const outcomes = await tiles.evaluateAll(imgs => imgs.map(img => img.naturalWidth > 0));
        console.log(
          `${width} px : ${outcomes.filter(Boolean).length}/${outcomes.length} tuiles IGN chargées.`,
        );
      }
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: join(output, `${width}-${route}.png`), fullPage: true });
    }
    await page.close();
  }
} finally {
  await browser.close();
}
