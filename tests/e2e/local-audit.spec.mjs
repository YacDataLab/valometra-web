import { expect, test } from '@playwright/test';

const viewports = [
  { width: 320, height: 720 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
];
const tile = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+Wk0sAAAAASUVORK5CYII=',
  'base64',
);
const ign = 'https://data.geopf.fr/wmts?**';
const fulfillTile = route => route.fulfill({ contentType: 'image/png', body: tile });

test.beforeEach(async ({ page }) => {
  await page.route(ign, fulfillTile);
});

async function openRoute(page, route) {
  const response = await page.goto(`/#${route}`);
  expect(response?.status()).toBe(200);
  await expect(page.locator(`#${route}`)).toBeVisible();
  if (route === 'market') {
    await expect(page.locator('#market-map')).toHaveAttribute('data-tile-state', 'ready');
    await expect(page.locator('#market-map .leaflet-overlay-pane path').first()).toBeVisible();
  }
  if (route === 'statistiques') await expect(page.locator('#sales-table tr').first()).toBeVisible();
  if (route === 'estimate') await expect(page.locator('#estimate-button')).toBeEnabled();
}

for (const viewport of viewports) {
  test.describe(`${viewport.width} px`, () => {
    test.use({ viewport });
    for (const route of ['estimate', 'market', 'statistiques', 'method']) {
      test(`${route} tient dans la fenêtre`, async ({ page }, testInfo) => {
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await openRoute(page, route);
        await page.evaluate(() => document.fonts.ready);
        await expect
          .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
          .toBeLessThanOrEqual(viewport.width);
        const nav = page.getByRole('navigation').first();
        for (const link of await nav.getByRole('link').all()) {
          const box = await link.boundingBox();
          expect(box?.x).toBeGreaterThanOrEqual(0);
          expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
        }
        expect(errors).toEqual([]);
        await testInfo.attach(`${viewport.width}-${route}`, {
          body: await page.screenshot({ fullPage: true, animations: 'disabled' }),
          contentType: 'image/png',
        });
      });
    }

    test('renvoie les filtres et remet la mesure de carte à zéro', async ({ page }) => {
      await openRoute(page, 'market');
      await page.locator('#min-area').fill('40');
      await page.locator('#max-area').fill('65');
      await page.locator('#max-area').press('Tab');
      await expect(page).toHaveURL(/smin=40.*smax=65/);
      await page.getByRole('radio', { name: 'Surface', exact: true }).click();
      await expect(page.getByRole('radio', { name: 'Surface', exact: true })).toHaveAttribute(
        'aria-checked',
        'true',
      );
      await page.getByRole('button', { name: 'Réinitialiser' }).click();
      await expect(page.locator('#min-area')).toHaveValue('');
      await expect(page.locator('#max-area')).toHaveValue('');
      await expect(page.getByRole('radio', { name: 'Prix au m²', exact: true })).toHaveAttribute(
        'aria-checked',
        'true',
      );
    });

    test('les tableaux et graphiques restent lisibles', async ({ page }) => {
      await openRoute(page, 'statistiques');
      const region = page.getByRole('region', { name: 'Ventes sélectionnées' });
      await expect(region.getByRole('columnheader', { name: 'Prix', exact: true })).toBeAttached();
      await expect(page.locator('.trend .axis').first()).toBeVisible();
      if (viewport.width < 400) {
        await expect(page.locator('#sales-scroll')).toBeVisible();
        await expect(region).toHaveAttribute('tabindex', '0');
        await region.focus();
        await page.keyboard.press('ArrowRight');
        await expect.poll(() => region.evaluate(node => node.scrollLeft)).toBeGreaterThan(0);
        await expect(page.locator('.hist-bin')).toHaveCount(5);
      }
    });
  });
}

test('navigation et thème utilisables au clavier', async ({ page }) => {
  await openRoute(page, 'estimate');
  const method = page.getByRole('link', { name: 'Méthode', exact: true }).first();
  await method.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#method')).toBeVisible();
  const toggle = page.locator('#theme-toggle');
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('data-vm-theme', 'sombre');
});

test('une panne IGN est visible et le fond récupère après nouvelle tentative', async ({ page }) => {
  await page.route(ign, route => route.abort());
  await page.goto('/#market');
  await expect(page.locator('#market-map')).toHaveAttribute('data-tile-state', 'error');
  await expect(page.locator('#map-status')).toContainText('fond IGN');
  await expect(page.locator('.leaflet-overlay-pane path').first()).toBeVisible();
  await page.route(ign, fulfillTile);
  await page.getByRole('button', { name: 'Recharger la carte' }).click();
  await expect(page.locator('#market-map')).toHaveAttribute('data-tile-state', 'ready');
});

test('une feuille Leaflet indisponible peut être rechargée', async ({ page }) => {
  await page.route('**/leaflet.css', route => route.abort(), { times: 1 });
  await page.goto('/#market');
  await expect(page.locator('#map-status')).toContainText('carte est indisponible');
  await page.getByRole('button', { name: 'Recharger la carte' }).click();
  await expect(page.locator('#market-map')).toHaveAttribute('data-tile-state', 'ready');
});
