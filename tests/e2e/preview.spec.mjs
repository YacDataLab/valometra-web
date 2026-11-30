import { expect, test } from '@playwright/test';

test('la Preview du commit affiche l’accueil Valometra', async ({ page, request }) => {
  const { PREVIEW_URL, PREVIEW_SHA } = process.env;
  expect(PREVIEW_URL, 'PREVIEW_URL doit pointer sur la Preview').toBeTruthy();
  expect(PREVIEW_SHA, 'PREVIEW_SHA doit identifier le commit testé').toMatch(/^[0-9a-f]{40}$/);

  const preview = new URL(PREVIEW_URL);
  const revision = new URL('/__preview_sha.txt', preview);
  revision.searchParams.set('sha', PREVIEW_SHA);
  await expect
    .poll(
      async () => {
        try {
          const response = await request.get(revision.href, { timeout: 5_000 });
          return response.ok() ? (await response.text()).trim() : `HTTP ${response.status()}`;
        } catch (error) {
          return String(error);
        }
      },
      { timeout: 75_000, message: `La Preview doit servir le commit ${PREVIEW_SHA}` },
    )
    .toBe(PREVIEW_SHA);

  const response = await page.goto(preview.href);
  expect(response?.status()).toBe(200);
  expect(new URL(page.url()).origin).toBe(preview.origin);
  await expect(page).toHaveTitle(/^Valometra\b/);
  await expect(
    page.getByRole('banner').getByRole('link', { name: 'Valometra, accueil', exact: true }),
  ).toBeVisible();

  const currentRevision = await request.get(revision.href);
  expect(currentRevision.ok()).toBeTruthy();
  expect((await currentRevision.text()).trim()).toBe(PREVIEW_SHA);
});
