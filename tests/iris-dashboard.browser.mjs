import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createIrisSummary } from '../public/js/market-iris.js';
import { securityHeaders } from '../worker/security.mjs';
import { decodeMarket } from '../public/js/store.js';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.VALOMETRA_URL || 'http://127.0.0.1:18758';
const artifacts = process.env.VALOMETRA_CAPTURES;
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const contours = JSON.parse(
  await readFile(new URL('../public/data/iris-grenoble-carte.geojson', import.meta.url)),
);
const summary = createIrisSummary(contours)(
  decodeMarket(JSON.parse(await readFile(new URL('../public/data/market.json', import.meta.url)))),
);
const empty = contours.features.find(feature => !summary.has(feature.properties.CODE_IRIS))
  .properties.CODE_IRIS;
const path = '#market-map .leaflet-overlay-pane path';
const basemap = /data\.geopf\.fr\/annexes\/ressources\/vectorTiles\/styles/;

async function capture(page, name) {
  if (!artifacts) return;
  await page.locator('#market-map[data-basemap="ready"]').waitFor({ timeout: 30000 });
  await page.screenshot({ path: join(artifacts, name + '.png') });
}

async function captureStats(page, width) {
  if (artifacts)
    await page.screenshot({ path: join(artifacts, width + '-statistiques.png'), fullPage: true });
}

async function instrument(page) {
  await page.route(
    url => url.origin === origin && url.pathname === '/',
    async route => {
      const response = await route.fetch();
      await route.fulfill({ response, headers: { ...response.headers(), ...securityHeaders } });
    },
  );
  await page.route('**/vendor/leaflet/leaflet.js', async route => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body:
        (await response.text()) + '\nL.Map.addInitHook(function () { window.testMap = this; });',
    });
  });
}

const centerZoom = page =>
  page.evaluate(() => [window.testMap.getCenter(), window.testMap.getZoom()]);
const exactText = (page, selector, text) =>
  page.waitForFunction(
    ([selector, text]) => document.querySelector(selector)?.textContent === text,
    [selector, text],
  );

const findSectorPoint = page =>
  page.locator('#market-map').evaluate(map => {
    const area = map.getBoundingClientRect();
    let fallback;
    for (let y = area.top + 6; y < area.bottom - 6; y += 6) {
      for (let x = area.left + 6; x < area.right - 6; x += 6) {
        const element = document.elementFromPoint(x, y);
        if (!element?.matches('.leaflet-overlay-pane path')) continue;
        const name = element.getAttribute('aria-label');
        if (name === 'Secteur 381850102') return { x, y, name };
        fallback ??= { x, y, name };
      }
    }
    return fallback;
  });

try {
  if (artifacts) await mkdir(artifacts, { recursive: true });
  for (const width of [1440, 768, 390, 320]) {
    const context = await browser.newContext({
      viewport: { width, height: width === 1440 ? 900 : 844 },
      ignoreHTTPSErrors: true,
      locale: 'fr-FR',
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await instrument(page);
    await page.goto(origin + '/#market');
    await page.locator('#atlas-data').waitFor();
    await page.locator(path).first().waitFor();
    assert.equal(await page.locator(path + '[fill-opacity="0"]').count(), 70);
    assert.equal(await page.locator(path + '[aria-pressed="true"]').count(), 0);
    assert.equal(
      await page
        .locator('#market select, #market table, .leaflet-marker-pane img, .leaflet-popup')
        .count(),
      0,
    );
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
    );
    assert.equal((await page.locator('#iris-count').textContent()).replace(/\s/g, ''), '2450');
    await capture(page, width + '-grenoble');
    const original = await centerZoom(page);
    await page.locator('#atlas-toggle').click();
    assert.equal(await page.locator('#atlas-toggle').getAttribute('aria-expanded'), 'false');
    await capture(page, width + '-panneau-reduit');

    const hit = await findSectorPoint(page);
    assert.ok(hit, 'une surface transparente doit recevoir un clic');
    await page.mouse.move(hit.x, hit.y);
    const hovered = page.getByRole('button', { name: hit.name, exact: true });
    assert.equal(await hovered.getAttribute('stroke-width'), '2');
    assert.equal(await hovered.getAttribute('stroke'), '#8CE0CE');
    assert.equal(await hovered.getAttribute('fill-opacity'), '0.16');
    await page.locator('.atlas-preview').waitFor();
    assert.match(
      await page.locator('.atlas-preview').textContent(),
      /vente[s]? prise[s]? en compte/,
    );
    await exactText(page, '#iris-heading', 'Vue générale de Grenoble');
    assert.equal(await hovered.getAttribute('aria-pressed'), 'false');
    await capture(page, width + '-survol');
    if (width === 390) {
      await page.mouse.move(2, 2);
      await page.locator('.atlas-preview').waitFor({ state: 'hidden' });
      assert.equal(await hovered.getAttribute('fill-opacity'), '0');
      await page.mouse.move(hit.x, hit.y);
    }
    await page.mouse.click(hit.x, hit.y);
    await exactText(page, '#iris-heading', hit.name);
    assert.equal(await hovered.getAttribute('aria-pressed'), 'true');
    assert.equal(await hovered.getAttribute('fill-opacity'), '0.24');
    assert.equal(await hovered.getAttribute('stroke'), '#B6F3E5');
    await page.mouse.move(2, 2);
    assert.equal(await hovered.getAttribute('fill-opacity'), '0.24');

    assert.deepEqual(await centerZoom(page), original);

    const reliable = page.getByRole('button', { name: 'Secteur 381850102', exact: true });
    await reliable.press('Enter');
    await exactText(page, '#iris-heading', 'Secteur 381850102');
    await exactText(page, '#iris-count', '66');
    assert.equal((await page.locator('#iris-median').textContent()).replace(/\s/g, ''), '3208€/m²');
    assert.equal(await page.locator('#atlas-distribution li').count(), 5);
    assert.equal(await page.locator('#atlas-months li').count(), 12);
    assert.equal(await page.locator(path + '[fill-opacity="0.24"]').count(), 1);
    assert.equal(await page.locator(path + '[fill-opacity="0"]').count(), 69);
    assert.match(await page.locator('#atlas-below dd').textContent(), /%/);
    await page.getByRole('tab', { name: 'Prix' }).press('ArrowRight');
    assert.equal(
      await page.getByRole('tab', { name: 'Logements' }).getAttribute('aria-selected'),
      'true',
    );
    assert.equal(await page.locator('#atlas-areas li').count(), 5);
    assert.equal(await page.locator('#atlas-dpe li').count(), 8);
    await exactText(page, '#iris-heading', 'Secteur 381850102');
    await capture(page, width + '-logements');
    await page.getByRole('tab', { name: 'Prix' }).click();
    assert.equal(await page.locator('#atlas-comparison-card').isVisible(), true);
    assert.deepEqual(await centerZoom(page), original);
    await page.locator('#atlas-distribution li').first().click();
    await exactText(page, '#iris-heading', 'Secteur 381850102');
    await capture(page, width + '-iris');
    await page.locator('#atlas-months li').last().scrollIntoViewIfNeeded();
    assert.ok(await page.locator('#atlas-month-chart').evaluate(node => node.offsetHeight < 250));
    assert.match(
      await page.locator('#atlas-months button').first().getAttribute('aria-label'),
      /juil.*vente/,
    );
    const monthBar = page.locator('#atlas-months button').first();
    await monthBar.press('Enter');
    assert.equal(await monthBar.getAttribute('aria-pressed'), 'true');
    await capture(page, width + '-volumes');
    await page.locator('#theme-toggle').click();
    assert.equal(await page.locator('html').getAttribute('data-vm-theme'), 'sombre');
    await capture(page, width + '-iris-theme-sombre');
    await page.locator('#theme-toggle').click();

    if (width === 1440) {
      await page.getByRole('button', { name: 'Secteur 381850609', exact: true }).press('Enter');
      await exactText(page, '#iris-count', '6');
      assert.match(await page.locator('#iris-median').textContent(), /€/);
      assert.match(await page.locator('#atlas-efficient dd span').textContent(), /sur 4/);
      await page.getByText('Qualité des données', { exact: false }).first().click();
      assert.match(await page.locator('#atlas-quality-energy').textContent(), /4 sur 6/);
      await page.getByRole('button', { name: 'Secteur 381850610', exact: true }).press('Enter');
      await exactText(page, '#iris-count', '1');
      assert.equal(await page.locator('#iris-median').textContent(), '—');
      assert.equal(await page.locator('#atlas-dpe-status').isVisible(), true);
      await reliable.press('Enter');
    }
    await page.locator('#atlas-from').fill('2026-01-01');
    await page.locator('#atlas-from').dispatchEvent('change');
    assert.notEqual(await page.locator('#iris-count').textContent(), '66');
    await exactText(page, '#iris-heading', 'Secteur 381850102');
    await page.getByRole('button', { name: 'Secteur ' + empty, exact: true }).press('Space');
    await exactText(page, '#iris-count', '0');
    assert.equal(await page.locator('#atlas-dpe-status').isVisible(), true);
    assert.equal(await page.locator('#atlas-distribution li').count(), 0);
    assert.equal(
      await page.locator('#iris-result-status').textContent(),
      'Aucune vente disponible.',
    );
    await capture(page, width + '-iris-vide');
    await page.locator('#iris-close').click();
    await exactText(page, '#iris-heading', 'Vue générale de Grenoble');
    assert.equal(await page.locator(path + '[aria-pressed="true"]').count(), 0);
    assert.deepEqual(await centerZoom(page), original);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator(path + '[fill-opacity="0"]').count(), 70);

    await reliable.press('Enter');
    if (artifacts) {
      await page.evaluate(() => window.testMap.zoomIn(2, { animate: false }));
      await capture(page, width + '-rues-et-batiments');
    }
    await page.locator('#atlas-details').click();
    await exactText(page, '#market-sector-name', 'Secteur 381850102');
    assert.match(await page.locator('#market-price-spread').textContent(), /période complète/);
    assert.equal(await page.locator('#from-date').inputValue(), '2026-01-01');
    assert.equal(await page.locator('#market-size-prices tr').count(), 5);
    await captureStats(page, width);
    await page.goto(origin + '/?commune=38185#statistiques');
    await page.locator('#sales-table tr').first().waitFor();
    assert.equal(await page.locator('#market-town').inputValue(), '38185');
    const download = page.waitForEvent('download');
    await page.locator('#export-market').click();
    assert.equal((await download).suggestedFilename(), 'valometra-ventes-selection.csv');
    assert.deepEqual(errors, []);
    console.log(width + ' px : clic, clavier, survol, transparence, dates, export et états OK');
    await context.close();
  }

  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage();
  await page.route(basemap, route => route.abort());
  await page.route('**/data/iris-grenoble-carte.geojson', route => route.abort(), { times: 1 });
  await page.goto(origin + '/#market');
  await page.getByText('Données ou carte indisponibles.', { exact: false }).waitFor();
  await page.goto(origin + '/#estimate');
  await page.goto(origin + '/#market');
  await page.locator('#atlas-data').waitFor();
  await page.locator(path).first().waitFor();
  await page.locator('#atlas-tiles-status').waitFor();
  assert.equal(await page.locator(path).count(), 70);
  await context.close();

  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    serviceWorkers: 'block',
  });
  const touch = await mobile.newPage();
  await touch.route(basemap, route => route.abort());
  await touch.goto(origin + '/#market');
  await touch.locator('#atlas-data').waitFor();
  await touch.locator(path).first().waitFor();
  await touch.locator('#atlas-toggle').tap();
  const tap = await findSectorPoint(touch);
  assert.ok(tap);
  await touch.touchscreen.tap(tap.x, tap.y);
  await exactText(touch, '#iris-heading', tap.name);
  await touch.locator('.atlas-preview').waitFor();
  await mobile.close();
  console.log('Appui tactile et aperçu sur mobile OK');

  const city = await browser.newPage({ serviceWorkers: 'block' });
  await city.goto(origin + '/?secteur=grenoble#statistiques');
  await city.locator('#market-size-prices tr').last().waitFor();
  assert.deepEqual(
    (await city.locator('#market-size-prices td:nth-child(2)').allTextContents()).map(Number),
    [296, 571, 777, 474, 332],
  );
  assert.match(await city.locator('#market-price-spread').textContent(), /moitié centrale/);
  await city.close();

  const noMap = await browser.newPage({ serviceWorkers: 'block' });
  await noMap.route('**/vendor/leaflet/leaflet.js', route => route.abort());
  await noMap.goto(origin + '/#market');
  await noMap.locator('#atlas-data').waitFor();
  await noMap.locator('#atlas-tiles-status').waitFor();
  assert.equal((await noMap.locator('#iris-count').textContent()).replace(/\s/g, ''), '2450');
  await noMap.close();

  const navigation = await browser.newContext({ serviceWorkers: 'block' });
  const nav = await navigation.newPage();
  await nav.route(basemap, route => route.abort());
  await nav.goto(origin + '/#estimation');
  const marketLink = nav.locator('.site-nav a[href="#market"]');
  await marketLink.hover();
  await marketLink.click();
  await nav.locator('#atlas-data').waitFor();
  await nav.locator('.site-nav a[href="#statistiques"]').click();
  await nav.locator('#sales-table tr').first().waitFor();
  await marketLink.click();
  await nav.locator('#atlas-data').waitFor();
  await navigation.close();
  console.log('Navigation entre les vues avec transition OK');
  console.log('Panne des contours, relance et panne de tuiles OK');

  const dvfOrigin = process.env.VALOMETRA_DVF_URL;
  if (dvfOrigin) {
    for (const width of [1440, 390]) {
      const connected = await browser.newContext({
        httpCredentials: { username: 'guillaume', password: 'fixture-one' },
        viewport: { width, height: 900 },
        serviceWorkers: 'block',
        reducedMotion: 'reduce',
        locale: 'fr-FR',
      });
      const page = await connected.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.route(basemap, route => route.abort());
      await page.goto(dvfOrigin + '/#market');
      await exactText(page, '#atlas-source', 'Source · Demandes de valeurs foncières');
      await exactText(page, '#iris-count', '11');
      await page.getByRole('button', { name: 'Secteur 381850401', exact: true }).press('Enter');
      await exactText(page, '#iris-heading', 'Secteur 381850401');
      await exactText(page, '#atlas-source', 'Source · Demandes de valeurs foncières');
      await exactText(page, '#iris-count', '10');
      assert.equal(
        (await page.locator('#iris-median').textContent()).replace(/\s/g, ''),
        '3100€/m²',
      );
      assert.equal(await page.locator('#atlas-distribution li').count(), 5);
      assert.equal(await page.locator('#atlas-months li').count(), 12);
      await exactText(page, '#atlas-known', 'classements non fournis');
      await page.locator('#atlas-from').fill('2026-02-01');
      await page.locator('#atlas-from').dispatchEvent('change');
      await exactText(page, '#atlas-source', 'Source · Demandes de valeurs foncières');
      await exactText(page, '#iris-count', '0');
      await exactText(page, '#iris-median', '—');

      await page.route('**/api/dvf/**', route => route.abort());
      await page.reload();
      await page
        .getByText('Source · Ventes d’appartements du jeu Valometra.', { exact: false })
        .waitFor();
      await page.waitForFunction(
        () => document.querySelector('#iris-count')?.textContent.replace(/\s/g, '') === '2450',
      );
      assert.deepEqual(errors, []);
      await connected.close();
      console.log(width + ' px : Worker D1, dates, secteur, données absentes et repli OK');
    }
  }
} finally {
  await browser.close();
}
