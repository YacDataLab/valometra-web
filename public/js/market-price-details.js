import { median } from './format.js';
import { AREA_BREAKS, MIN_IRIS_SALES } from './market-iris.js';

export const MIN_PRICE_SPREAD_SALES = 20;

function quantile(sorted, fraction) {
  const offset = (sorted.length - 1) * fraction;
  const lower = Math.floor(offset);
  return sorted[lower] + (sorted[Math.ceil(offset)] - sorted[lower]) * (offset - lower);
}

export function priceDetails(rows, completePeriod) {
  const valid = rows.filter(
    row =>
      Number.isFinite(row.surface) &&
      row.surface > 0 &&
      Number.isFinite(row.price) &&
      row.price > 0 &&
      Number.isFinite(row.price / row.surface),
  );
  const bands = Array.from({ length: AREA_BREAKS.length + 1 }, () => []);
  const prices = valid.map(row => {
    const price = row.price / row.surface;
    const band = AREA_BREAKS.findIndex(limit => row.surface < limit);
    bands[band < 0 ? AREA_BREAKS.length : band].push(price);
    return price;
  });
  const sizes = bands.map((band, index) => ({
    from: AREA_BREAKS[index - 1],
    to: AREA_BREAKS[index],
    count: band.length,
    price: band.length >= MIN_IRIS_SALES ? median(band) : null,
  }));
  const enough = completePeriod && prices.length >= MIN_PRICE_SPREAD_SALES;
  if (enough) prices.sort((left, right) => left - right);
  return {
    count: prices.length,
    sizes,
    spread: enough ? [quantile(prices, 0.25), quantile(prices, 0.5), quantile(prices, 0.75)] : null,
  };
}
