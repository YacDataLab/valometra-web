import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import worker from '../dist/server/index.js';
import protectedWorker from '../worker/test-access.mjs';

function fixture() {
  const database = new DatabaseSync(':memory:');
  database.exec(readFileSync(new URL('../data-platform/schema.sql', import.meta.url), 'utf8'));
  database.exec(readFileSync(new URL('./dvf-fixture.sql', import.meta.url), 'utf8'));

  return {
    database,
    DATAVIZ_DB: {
      prepare(sql) {
        const statement = database.prepare(sql);
        return {
          first: async () => statement.get(),
          bind: (...params) => ({
            all: async () => ({
              results: statement.all(Object.fromEntries(params.map((value, i) => [i + 1, value]))),
            }),
          }),
        };
      },
    },
  };
}

const fetchMarket = (path, env) =>
  worker.fetch(new Request('https://example.test/api/dvf/' + path), env);

test('couverture et agrégations DVF sur le schéma SQLite réel', async () => {
  const env = fixture();
  const coverage = await fetchMarket('coverage', env);
  assert.deepEqual(await coverage.json(), {
    start: '2021-07-01',
    end: '2026-06-30',
    communes: 2,
    city: '38185',
  });
  const result = await fetchMarket('grenoble?from=2026-01-01&to=2026-03-31', env);
  assert.equal(result.status, 200);
  const city = await result.json();
  assert.equal(city.count, 15);
  assert.equal(city.priceCount, 11);
  assert.equal(city.median, 3000);
  assert.equal(city.area, 50);
  assert.equal(
    city.priceBins.reduce((a, b) => a + b),
    11,
  );
  assert.deepEqual(city.history, [
    { month: '2026-01', count: 14, median: 3100 },
    { month: '2026-02', count: 0, median: null },
    { month: '2026-03', count: 1, median: 2500 },
  ]);
  const limited = await fetchMarket('history?from=2026-03-01&to=2026-03-31', env);
  assert.deepEqual((await limited.json()).history, [{ month: '2026-03', count: 1, median: 2500 }]);
  assert.equal((await fetchMarket('grenoble?from=2026-02-31', env)).status, 400);
  assert.equal((await fetchMarket('grenoble?sector=381850102', env)).status, 400);
  assert.equal((await fetchMarket('sector?sector=381859999', env)).status, 404);
  assert.equal((await fetchMarket('coverage', {})).status, 503);
});

test('la classification se recalcule après ajout de lignes DVF hors de la sélection', async () => {
  const env = fixture();
  const contours = JSON.parse(readFileSync('public/data/iris-grenoble-carte.geojson', 'utf8'));
  const { irisAtPoint } = await import('../public/js/iris.js');
  const code = irisAtPoint([5.72, 45.18], contours);
  const before = await fetchMarket('grenoble?from=2026-01-01&to=2026-03-31', env);
  assert.equal((await before.json()).priceCount, 11);
  env.database.exec(`
    INSERT INTO dvf_row VALUES
      (2026, 201, 'sale1', '38169', '1', 'B', 'Dépendance', NULL, NULL, NULL, NULL, NULL);
    INSERT INTO mutation VALUES ('new-sale', '2026-02-12', 'Vente', 15000000);
    INSERT INTO dvf_row VALUES
      (2026, 202, 'new-sale', '38185', '1', 'C', 'Appartement', 50, NULL, 2, 5.72, 45.18),
      (2026, 203, 'new-sale', '38169', '1', 'D', NULL, NULL, NULL, NULL, NULL, NULL);
  `);
  const after = await fetchMarket('grenoble?from=2026-01-01&to=2026-03-31', env);
  const result = await after.json();
  assert.equal(result.count, 16);
  assert.equal(result.priceCount, 10);
  assert.equal(result.history[1].count, 1);
  assert.equal(
    result.priceBins.reduce((sum, count) => sum + count, 0),
    10,
  );
  const sector = await fetchMarket(`sector?sector=${code}&from=2026-01-01&to=2026-03-31`, env);
  const scoped = await sector.json();
  assert.equal(scoped.count, 14);
  assert.equal(scoped.priceCount, 9);
  assert.equal(scoped.median, 3200);
  assert.equal(
    scoped.priceBins.reduce((sum, count) => sum + count, 0),
    9,
  );
});

test('la géométrie du secteur exclut les ventes sans coordonnées', async () => {
  const env = fixture();
  const contours = JSON.parse(readFileSync('public/data/iris-grenoble-carte.geojson', 'utf8'));
  const { irisAtPoint } = await import('../public/js/iris.js');
  const sector = irisAtPoint([5.72, 45.18], contours);
  assert.ok(sector);
  const response = await fetchMarket('sector?sector=' + sector, env);
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.count, 13);
  assert.equal(result.priceCount, 10);
  assert.equal(result.median, 3100);
  assert.equal(result.referenceMedian, 3000);
  assert.equal(result.below, 40);
});

test('le Worker de test protège aussi les statistiques', async () => {
  const env = {
    ...fixture(),
    TEST_PASSWORD_OWNER: 'fixture-one',
    TEST_PASSWORD_YACINE: 'fixture-two',
  };
  const url = 'https://example.test/api/dvf/coverage';
  assert.equal((await protectedWorker.fetch(new Request(url), env)).status, 401);
  const request = new Request(url, {
    headers: { Authorization: 'Basic ' + Buffer.from('guillaume:fixture-one').toString('base64') },
  });
  const response = await protectedWorker.fetch(request, env);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
});
