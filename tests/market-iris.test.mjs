import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parseMarket } from '../public/js/format.js';
import { createIrisSummary } from '../public/js/market-iris.js';
import { decodeMarket } from '../public/js/store.js';

const contours = JSON.parse(
  readFileSync(new URL('../public/data/iris-grenoble-carte.geojson', import.meta.url)),
);
const market = decodeMarket(
  JSON.parse(readFileSync(new URL('../public/data/market.json', import.meta.url))),
);

test('les zones utilisent la médiane au m² du lot filtré', () => {
  const summarize = createIrisSummary(contours);
  const first = market[0];
  const rows = Array.from({ length: 10 }, (_, i) => ({
    ...first,
    surface: 20,
    price: 20000 + i * 2000,
  }));
  const unrelated = { ...first, code: '99999' };
  const invalid = { ...first, surface: 0 };
  const full = [...summarize([...rows, unrelated, invalid]).values()];
  assert.deepEqual(full, [{ count: 10, median: 1450 }]);
  assert.deepEqual([...summarize(rows.slice(0, 9)).values()], [{ count: 9, median: null }]);
  assert.deepEqual(summarize([]), new Map());
});

test('les ventes réelles couvrent Grenoble et la couche peut être partagée', () => {
  const grenoble = market.filter(row => row.code === '38185');
  const dates = grenoble.map(row => row.date).sort();
  const codes = contours.features.map(feature => feature.properties.CODE_IRIS);
  const districts = [...createIrisSummary(contours)(market).values()];
  assert.equal(market.length, 4620);
  assert.equal(grenoble.length, 2450);
  assert.deepEqual([dates[0], dates.at(-1)], ['2025-07-01', '2026-06-30']);
  assert.ok(dates.every(date => /^\d{4}-\d{2}-\d{2}$/.test(date)));
  assert.equal(codes.length, 70);
  assert.equal(new Set(codes).size, 70);
  assert.ok(codes.every(code => /^38185\d{4}$/.test(code)));
  assert.equal(districts.reduce((sum, district) => sum + district.count, 0), grenoble.length);
  assert.equal(districts.length, 66);
  assert.equal(districts.filter(district => district.median !== null).length, 62);
  assert.deepEqual(parseMarket('?couleur=iris'), { couleur: 'iris' });
});
