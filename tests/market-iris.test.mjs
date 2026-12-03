import { priceDetails } from '../public/js/market-price-details.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parseMarket } from '../public/js/format.js';
import {
  compareMedian,
  createIrisSummary,
  irisPeriod,
  MIN_MARKET_AGGREGATE,
  PRICE_BREAKS,
  salesCoverage,
  summarizeSales,
  sectorMetrics,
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
      { count: 1, percent: 10 },
      { count: 1, percent: 10 },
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

test('les anneaux utilisent des dénominateurs distincts et les mois vides sont comptés', () => {
  const sales = Array.from({ length: 12 }, (_, i) => ({
    price: i < 6 ? 120000 : 240000,
    surface: 60,
    date: i < 6 ? '2026-01-15' : '2026-03-15',
    dpe: i < 4 ? 'C' : i < 10 ? 'D' : i === 10 ? '' : 'invalide',
  }));
  const metrics = sectorMetrics(sales, '2026-01-01', '2026-03-31', 3000);
  assert.equal(metrics.below, 50);
  assert.equal(metrics.efficient, 40);
  assert.equal(metrics.known, 10);
  assert.equal(metrics.dpe.at(-1).count, 2);
  assert.equal(metrics.area[2].count, 12);
  assert.deepEqual(
    [...metrics.monthly],
    [
      ['2026-01', 6],
      ['2026-02', 0],
      ['2026-03', 6],
    ],
  );
  const low = sectorMetrics(sales.slice(1), '2026-01-01', '2026-03-31', null);
  assert.equal(low.efficient, null);
  assert.equal(low.below, null);
});

test('les prix par taille respectent les bornes et les seuils', () => {
  const sales = (surface, count) =>
    Array.from({ length: count }, (_, i) => ({
      surface,
      price: surface * (1000 + 100 * i),
    }));
  const result = priceDetails(
    [
      ...sales(29.9, 1),
      ...sales(30, 9),
      ...sales(50, 10),
      ...sales(70, 1),
      ...sales(90, 1),
      ...sales(0, 1),
      { surface: 60, price: NaN },
    ],
    true,
  );
  assert.equal(result.count, 22);
  assert.deepEqual(
    result.sizes.map(band => band.count),
    [1, 9, 10, 1, 1],
  );
  assert.deepEqual(
    result.sizes.map(band => band.price),
    [null, null, 1450, null, null],
  );
  assert.equal(priceDetails([], true).spread, null);
});

test('la moitié centrale des prix est calculée sur la période complète à partir de 20 ventes', () => {
  const rows = Array.from({ length: 21 }, (_, i) => ({ surface: 50, price: 50 * (i + 1) }));
  assert.equal(priceDetails(rows.slice(0, 19), true).spread, null);
  assert.equal(priceDetails(rows, false).spread, null);
  assert.deepEqual(priceDetails(rows.slice(0, 20), true).spread, [5.75, 10.5, 15.25]);
  assert.deepEqual(priceDetails(rows, true).spread, [6, 11, 16]);
});

test('les petits groupes restent consultables sans isoler le prix d’une vente', () => {
  const period = ['2025-07-01', '2026-06-30'];
  const rows = [
    { date: '2025-09-01', price: 60000, surface: 30, dpe: 'A' },
    { date: '2025-10-01', price: 120000, surface: 40, dpe: 'G' },
  ];
  assert.equal(
    summarizeSales(rows.slice(0, 1), ...period, PRICE_BREAKS, MIN_MARKET_AGGREGATE).median,
    null,
  );
  assert.equal(summarizeSales(rows, ...period, PRICE_BREAKS, MIN_MARKET_AGGREGATE).median, 2500);
  const energy = sectorMetrics(rows, ...period, 2500, MIN_MARKET_AGGREGATE);
  assert.deepEqual([energy.known, energy.efficientCount, energy.efficient], [2, 1, null]);
  assert.equal(energy.monthly.size, 12);
  assert.deepEqual([0, 9, 10, 19, 20].map(salesCoverage), [
    'Aucune donnée',
    'Très peu de données',
    'Données limitées',
    'Données limitées',
    'Données plus nombreuses',
  ]);
});
