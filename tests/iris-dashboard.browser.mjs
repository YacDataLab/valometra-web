import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.VALOMETRA_URL || 'http://127.0.0.1:18743';
const artifacts = process.env.VALOMETRA_CAPTURES;
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM || undefined,
  args: ['--no-sandbox'],
});
const layer = '.leaflet-overlay-pane path';
const picker = '#iris-picker';
const readyCode = '381850102';
const ign = /data\.geopf\.fr\/wmts/;
const irisJson = '**/data/iris-grenoble-carte.geojson';

async function open(page) {
  await page.route('**/vendor/leaflet/leaflet.js', async route => {
    const response = await route.fetch();
    const source = await response.text();
    await route.fulfill({
      response,
      body: source + '\nL.Map.addInitHook(function () { window.testMarketMap = this; });',
    });
  });
  await page.goto(origin + '/?couleur=iris#market');
  await page
    .locator(picker + ' option')
    .nth(70)
    .waitFor({ state: 'attached' });
}

const change = (page, selector, value) =>
  page.locator(selector).evaluate((field, next) => {
    field.value = next;
    field.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);

const view = page =>
  page.evaluate(() => [window.testMarketMap.getCenter(), window.testMarketMap.getZoom()]);

function checkEqual(page, selector, expected) {
  return page.waitForFunction(
    ([id, value]) => document.querySelector(id)?.textContent.trim() === value,
    [selector, expected],
  );
}

async function capture(page, name) {
  if (!artifacts) return;
  await page.waitForFunction(
    () => {
      const map = window.testMarketMap;
      const area = map.getContainer().getBoundingClientRect();
      const zoom = Math.round(map.getZoom()).toString();
      const tiles = [...map.getPane('tilePane').querySelectorAll('img.leaflet-tile')].filter(
        image => {
          const tile = image.getBoundingClientRect();
          return (
            new URL(image.src).searchParams.get('TILEMATRIX') === zoom &&
            tile.top < area.bottom &&
            tile.bottom > area.top &&
            tile.left < area.right &&
            tile.right > area.left
          );
        },
      );
      return (
        tiles.length > 0 &&
        [...tiles].every(
          image =>
            image.classList.contains('leaflet-tile-loaded') &&
            image.naturalWidth > 0 &&
            Number(getComputedStyle(image).opacity) === 1,
        )
      );
    },
    undefined,
    { timeout: 30000 },
  );
  await page.screenshot({ path: join(artifacts, name + '.png'), fullPage: true });
}

try {
  if (artifacts) await mkdir(artifacts, { recursive: true });
  for (const width of [1440, 390]) {
    const context = await browser.newContext({
      viewport: { width, height: width === 1440 ? 1000 : 844 },
      ignoreHTTPSErrors: true,
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
      acceptDownloads: true,
    });
    const page = await context.newPage();
    const failures = [];
    page.on('pageerror', error => failures.push(error.message));
    await open(page);
    assert.equal(await page.locator(layer).count(), 70);
    assert.equal(await page.locator('#market-map .notice').count(), 0);
    assert.equal(await page.locator(layer + '[fill-opacity="0"]').count(), 70);
    assert.equal(await page.locator('#visible-only').isDisabled(), true);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
    );
    const initialView = await view(page);
    await page.locator(picker).selectOption(readyCode);
    await checkEqual(page, '#iris-heading', 'IRIS ' + readyCode);
    assert.notEqual(await page.locator('#iris-median').textContent(), '—');
    assert.equal(await page.locator(layer + '[stroke-width="3"]').count(), 1);
    assert.deepEqual(await view(page), initialView);
    const row = page.locator('#market-iris-rows tr').filter({ hasText: readyCode });
    assert.equal(
      await page.locator('#iris-count').textContent(),
      await row.locator('td').first().textContent(),
    );
    assert.equal(
      await page.locator('#iris-median').textContent(),
      await row.locator('td').last().textContent(),
    );
    await capture(page, width + '-clair-selection');
    await page.locator('#theme-toggle').click();
    await capture(page, width + '-sombre-selection');
    await page.locator('#iris-close').press('Enter');
    assert.equal(await page.locator('#iris-summary').isHidden(), true);
    assert.equal(
      await page.locator(picker).evaluate(node => node === document.activeElement),
      true,
    );
    assert.equal(await page.locator(layer + '[stroke-width="3"]').count(), 0);
    await capture(page, width + '-sombre-ferme');

    const spot = await page.locator('#market-map').evaluate(map => {
      const area = map.getBoundingClientRect();
      for (let y = area.top + 10; y < area.bottom - 10; y += 6) {
        for (let x = area.left + 10; x < area.right - 10; x += 6) {
          if (document.elementFromPoint(x, y)?.matches('.leaflet-overlay-pane path'))
            return { x, y };
        }
      }
      return null;
    });
    assert.ok(spot, 'un polygone transparent doit recevoir un clic dans sa surface');
    await page.mouse.click(spot.x, spot.y);
    assert.equal(await page.locator('#iris-summary').isVisible(), true);
    assert.deepEqual(await view(page), initialView);
    await page.locator(picker).selectOption(readyCode);
    if (width === 1440 && artifacts) {
      await page.evaluate(() => window.testMarketMap.zoomIn(2, { animate: false }));
      const zoomedView = await view(page);
      await page.locator(picker).selectOption('381850103');
      assert.deepEqual(await view(page), zoomedView);
      await capture(page, '1440-sombre-detail-ign');
      await page.locator(picker).selectOption(readyCode);
    }
    await change(page, '#from-date', '2026-01-01');
    await change(page, '#max-price', '1');
    await change(page, '#min-area', '10');
    await checkEqual(page, '#iris-count', '0');
    await checkEqual(page, '#iris-period', 'Du 01/01/2026 au 30/06/2026');
    assert.match(await page.locator('#iris-result-status').textContent(), /Aucune vente/);
    await page.locator('#theme-toggle').click();
    await capture(page, width + '-clair-sans-vente');

    await page.locator('#reset-market').click();
    assert.equal(await page.locator('#iris-dashboard').isHidden(), true);
    assert.equal(await page.locator('#visible-only').isEnabled(), true);
    await change(page, '#market-town', '38421');
    await change(page, '#map-color', 'iris');
    assert.equal(await page.locator('#map-color').inputValue(), 'm2');
    assert.ok((await page.locator(layer).count()) > 0);
    const download = page.waitForEvent('download');
    await page.locator('#export-market').click();
    assert.equal((await download).suggestedFilename(), 'valometra-ventes-selection.csv');
    assert.deepEqual(failures, []);
    console.log(width + ' px : carte, panneau, clavier, filtres, export et autres communes OK');
    await context.close();
  }

  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage();
  await page.route(ign, route => route.abort());
  let release;
  const gate = new Promise(resolve => {
    release = resolve;
  });
  await page.route(irisJson, async route => {
    await gate;
    await route.continue();
  });
  await page.goto(origin + '/?couleur=iris#market');
  await page.getByText('Chargement des zones IRIS…', { exact: true }).waitFor();
  await change(page, '#map-color', 'm2');
  const response = page.waitForResponse(response =>
    response.url().endsWith('iris-grenoble-carte.geojson'),
  );
  release();
  await response;
  await change(page, '#map-color', 'price');
  assert.equal(await page.locator('#iris-dashboard').isHidden(), true);
  assert.equal(await page.locator(layer + '[fill-opacity="0"]').count(), 0);
  await context.close();

  const errors = await browser.newContext({ serviceWorkers: 'block' });
  const errorPage = await errors.newPage();
  await errorPage.route(ign, route => route.abort());
  await errorPage.route(irisJson, route => route.abort(), { times: 1 });
  await errorPage.goto(origin + '/?couleur=iris#market');
  await errorPage.getByText('Données IRIS indisponibles.', { exact: false }).waitFor();
  assert.equal(await errorPage.locator(picker).isDisabled(), true);
  await change(errorPage, '#map-color', 'm2');
  await change(errorPage, '#map-color', 'iris');
  await errorPage
    .locator(picker + ' option')
    .nth(70)
    .waitFor({ state: 'attached' });
  assert.equal(await errorPage.locator(picker).isEnabled(), true);
  await errors.close();
  console.log('Réponse tardive, erreur de chargement et nouvelle tentative OK');
} finally {
  await browser.close();
}
