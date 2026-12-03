import { median } from './format.js';
import { irisAtPoint } from './iris.js';

export const IRIS_TOWN = '38185';
export const MIN_IRIS_SALES = 10;
// Marché protège le prix et la surface d'une vente isolée. Les analyses détaillées gardent leurs seuils.
export const MIN_MARKET_AGGREGATE = 2;

export function salesCoverage(count) {
  if (!count) return 'Aucune donnée';
  if (count < MIN_IRIS_SALES) return 'Très peu de données';
  return count < 20 ? 'Données limitées' : 'Données plus nombreuses';
}
export const PRICE_BREAKS = [2500, 3500, 4500, 5500];
export const AREA_BREAKS = [30, 50, 70, 90];
export const DPE_CLASSES = [...'ABCDEFG'];

export function createIrisIndex(contours) {
  const assignments = new WeakMap();
  return rows => {
    const groups = new Map();
    for (const row of rows) {
      if (
        row.code !== IRIS_TOWN ||
        !Number.isFinite(row.lon) ||
        !Number.isFinite(row.lat) ||
        !Number.isFinite(row.price) ||
        !Number.isFinite(row.surface) ||
        row.price <= 0 ||
        row.surface <= 0 ||
        !Number.isFinite(row.price / row.surface)
      )
        continue;
      if (!assignments.has(row)) assignments.set(row, irisAtPoint([row.lon, row.lat], contours));
      const code = assignments.get(row);
      if (!code) continue;
      if (!groups.has(code)) groups.set(code, []);
      groups.get(code).push(row);
    }
    return groups;
  };
}

export function createIrisSummary(contours) {
  const index = createIrisIndex(contours);
  return rows =>
    new Map(
      [...index(rows)].map(([code, sales]) => [
        code,
        {
          count: sales.length,
          median:
            sales.length >= MIN_IRIS_SALES
              ? median(sales.map(row => row.price / row.surface))
              : null,
        },
      ]),
    );
}

export function irisPeriod(rows, from = '', to = '') {
  const dates = rows
    .filter(row => row.code === IRIS_TOWN)
    .map(row => row.date)
    .sort();
  const start = dates[0];
  const end = dates.at(-1);
  const periodStart = from > start ? from : start;
  const periodEnd = to && to < end ? to : end;
  return periodStart && periodEnd && periodStart <= periodEnd
    ? [periodStart, periodEnd]
    : [null, null];
}

export function summarizeSales(rows, start, end, breaks = PRICE_BREAKS, minimum = MIN_IRIS_SALES) {
  const sales = rows.filter(row => row.date >= start && row.date <= end);
  const count = sales.length;
  const prices = sales.map(row => row.price / row.surface);
  const summary = {
    count,
    median: count >= minimum ? median(prices) : null,
    area: count ? median(sales.map(row => row.surface)) : null,
    distribution: [],
  };
  if (count < minimum) return summary;
  summary.distribution = histogram(prices, breaks);
  return summary;
}

function histogram(values, breaks) {
  const bins = Array(breaks.length + 1).fill(0);
  for (const value of values) {
    const index = breaks.findIndex(limit => value < limit);
    bins[index < 0 ? breaks.length : index]++;
  }
  return asDistribution(bins, values.length);
}

export function asDistribution(bins, count) {
  // Attribue les points d'arrondi restants aux plus grands restes.
  const percentages = bins.map(value => Math.floor((value * 100) / count));
  const missing = 100 - percentages.reduce((total, value) => total + value, 0);
  const ranking = bins.map((value, index) => ({ index, remainder: (value * 100) % count }));
  ranking.sort((a, b) => b.remainder - a.remainder);
  for (const { index } of ranking.slice(0, missing)) percentages[index]++;
  return bins.map((value, index) => ({
    count: value,
    percent: percentages[index],
  }));
}

export function compareMedian(local, reference) {
  return local === null || reference === null ? null : (local / reference - 1) * 100;
}

export function sectorMetrics(rows, start, end, referenceMedian, minimum = MIN_IRIS_SALES) {
  const sales = rows.filter(row => row.date >= start && row.date <= end);
  const known = sales.filter(row => DPE_CLASSES.includes(row.dpe));
  const efficient = known.filter(row => ['A', 'B', 'C'].includes(row.dpe)).length;
  const enough = sales.length >= minimum;
  const hasSales = sales.length > 0;
  const belowCount =
    referenceMedian === null || !hasSales
      ? null
      : sales.filter(row => row.price / row.surface < referenceMedian).length;
  const dpe = DPE_CLASSES.map(grade => known.filter(row => row.dpe === grade).length);
  dpe.push(sales.length - known.length);
  const monthly = new Map();
  if (hasSales)
    for (
      const date = new Date(start.slice(0, 7) + '-01T00:00:00Z');
      date.toISOString().slice(0, 7) <= end.slice(0, 7);
      date.setUTCMonth(date.getUTCMonth() + 1)
    )
      monthly.set(date.toISOString().slice(0, 7), 0);
  if (hasSales)
    for (const row of sales) {
      const month = row.date.slice(0, 7);
      monthly.set(month, monthly.get(month) + 1);
    }
  return {
    below: enough && belowCount !== null ? (100 * belowCount) / sales.length : null,
    belowCount,
    efficient: known.length >= MIN_IRIS_SALES ? (100 * efficient) / known.length : null,
    efficientCount: efficient,
    known: known.length,
    area: enough
      ? histogram(
          sales.map(row => row.surface),
          AREA_BREAKS,
        )
      : [],
    dpe: enough ? asDistribution(dpe, sales.length) : [],
    monthly,
  };
}
