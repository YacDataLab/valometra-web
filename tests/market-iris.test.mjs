import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parseMarket } from '../public/js/format.js';
import {
  compareMedian,
  createIrisSummary,
  irisPeriod,
  summarizeSales,
} from '../public/js/market-iris.js';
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
  const full = [
    ...summarize([
      ...rows,
      unrelated,
      invalid,
      { ...first, price: -1 },
      { ...first, lon: NaN },
    ]).values(),
  ];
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
  assert.equal(
    districts.reduce((sum, district) => sum + district.count, 0),
    grenoble.length,
  );
  assert.equal(districts.length, 66);
  assert.equal(districts.filter(district => district.median !== null).length, 62);
  assert.deepEqual(parseMarket('?couleur=iris'), { couleur: 'iris' });
});

test('le panneau distingue zéro vente, neuf ventes et le seuil de dix', () => {
  const period = irisPeriod(market, '2026-01-01', '2027-01-01');
  assert.deepEqual(period, ['2026-01-01', '2026-06-30']);
  assert.deepEqual(irisPeriod(market, '2026-07-01', ''), [null, null]);
  const ratios = [1000, 2499, 2500, 3000, 3499, 3500, 4000, 4499, 4500, 7000];
  const rows = ratios.map((value, i) => ({
    price: value * (i + 20),
    surface: i + 20,
    date: '2026-01-01',
  }));
  const next = { ...rows[0], date: '2026-07-01' };
  const full = summarizeSales([...rows, next], ...period);
  assert.deepEqual(full, {
    count: 10,
    median: 3499.5,
    area: 24.5,
    distribution: [
      { count: 2, percent: 20 },
      { count: 3, percent: 30 },
      { count: 3, percent: 30 },
      { count: 2, percent: 20 },
    ],
  });
  assert.equal(summarizeSales(rows.slice(1), ...period).median, null);
  assert.deepEqual(summarizeSales(rows.slice(1), ...period).distribution, []);
  assert.equal(summarizeSales(rows, '2026-05-01', '2026-06-30').count, 0);
  assert.equal(compareMedian(null, 3000), null);
  assert.equal(compareMedian(3750, 3000), 25);
  const rounded = summarizeSales([...rows, rows[0]], ...period).distribution;
  assert.equal(
    rounded.reduce((sum, bin) => sum + bin.percent, 0),
    100,
  );
});

test('une vente sur une frontière reste sans affectation', () => {
  const point = [5.7, 45.1];
  const localContours = {
    features: [
      {
        properties: { CODE_IRIS: '381850101' },
        geometry: {
          type: 'Polygon',
          coordinates: [[point, [5.8, 45.1], [5.8, 45.2], [5.7, 45.2], point]],
        },
      },
    ],
  };
  const sale = { ...market[0], lon: point[0], lat: point[1] };
  assert.deepEqual(createIrisSummary(localContours)([sale]), new Map());
});
