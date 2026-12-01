import { median } from './format.js';
import { irisAtPoint } from './iris.js';

export const IRIS_TOWN = '38185';
export const MIN_IRIS_SALES = 10;
export const PRICE_BREAKS = [2500, 3500, 4500];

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

export function summarizeSales(rows, start, end, breaks = PRICE_BREAKS) {
  const sales = rows.filter(row => row.date >= start && row.date <= end);
  const count = sales.length;
  const prices = sales.map(row => row.price / row.surface);
  const summary = {
    count,
    median: count >= MIN_IRIS_SALES ? median(prices) : null,
    area: count ? median(sales.map(row => row.surface)) : null,
    distribution: [],
  };
  if (count < MIN_IRIS_SALES) return summary;
  const bins = Array(breaks.length + 1).fill(0);
  for (const price of prices) {
    const index = breaks.findIndex(limit => price < limit);
    bins[index < 0 ? breaks.length : index]++;
  }
  // Attribue les points d'arrondi restants aux plus grands restes.
  const percentages = bins.map(value => Math.floor((value * 100) / count));
  const missing = 100 - percentages.reduce((total, value) => total + value, 0);
  const ranking = bins.map((value, index) => ({ index, remainder: (value * 100) % count }));
  ranking.sort((a, b) => b.remainder - a.remainder);
  for (const { index } of ranking.slice(0, missing)) percentages[index]++;
  summary.distribution = bins.map((value, index) => ({
    count: value,
    percent: percentages[index],
  }));
  return summary;
}

export function compareMedian(local, reference) {
  return local === null || reference === null ? null : (local / reference - 1) * 100;
}
