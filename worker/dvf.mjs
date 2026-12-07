import { json } from './http.mjs';

const DVF_CITY = '38185';
// Opt-in cache: only successful public DVF responses, never credentials or errors.
// A short TTL limits staleness when the D1 dataset is refreshed.
const DVF_CACHE_SECONDS = 300;

async function dvfCached(cache, key, build) {
  if (!cache) return build();
  try {
    const hit = await cache.match(key);
    if (hit) return hit;
  } catch {
    /* Cache outages must not break D1 reads. */
  }
  const response = await build();
  if (response.status === 200) {
    try {
      const stored = new Response(response.clone().body, response);
      stored.headers.set('Cache-Control', `public, max-age=${DVF_CACHE_SECONDS}`);
      await cache.put(key, stored);
    } catch {
      /* Cache writes are best effort. */
    }
  }
  return response;
}

const DVF_COVERAGE = `SELECT min(start_date) AS start, max(end_date) AS end,
  (SELECT count(*) FROM commune) AS communes FROM coverage`;

// Reclasser chaque mutation à la lecture de D1 : aucun recalcul par LLM.
// Un prix ne peut être attribué à un appartement que si la mutation a une
// seule ligne au total, même si les autres lignes sont hors de Grenoble.
const DVF_SALES = `
WITH candidates AS MATERIALIZED (
  SELECT m.id, m.date, m.amount_cents, count(*) AS line_count,
         sum(r.commune_code = ?1 AND r.property_type = 'Appartement') AS apartment_lines,
         max(CASE WHEN r.commune_code = ?1 AND r.property_type = 'Appartement'
                  THEN r.built_area END) AS area,
         max(CASE WHEN r.commune_code = ?1 AND r.property_type = 'Appartement'
                  THEN r.longitude END) AS x,
         max(CASE WHEN r.commune_code = ?1 AND r.property_type = 'Appartement'
                  THEN r.latitude END) AS y
  FROM mutation AS m INDEXED BY mutation_date
  CROSS JOIN dvf_row AS r INDEXED BY dvf_row_mutation ON m.id = r.mutation_id
  WHERE m.date BETWEEN ?2 AND ?3 AND m.nature = 'Vente'
  GROUP BY m.id HAVING apartment_lines > 0
),
sales AS MATERIALIZED (
  SELECT date,
         CASE WHEN line_count = 1 AND apartment_lines = 1
                        AND amount_cents > 0 AND area > 0
              THEN amount_cents / (100.0 * area) END AS price,
         CASE WHEN line_count = 1 AND apartment_lines = 1
                        AND amount_cents > 0 AND area > 0 THEN area END AS area,
         CASE WHEN apartment_lines = 1 THEN x END AS x,
         CASE WHEN apartment_lines = 1 THEN y END AS y
  FROM candidates
),
edges AS MATERIALIZED (
  SELECT value ->> 0 AS polygon, value ->> 1 AS ax, value ->> 2 AS ay,
         value ->> 3 AS bx, value ->> 4 AS by
  FROM json_each(?4)
),
scoped AS MATERIALIZED (
  SELECT *, substr(date, 1, 7) AS month, 0 AS sector FROM sales
  UNION ALL
  SELECT *, substr(date, 1, 7), 1 FROM sales
  WHERE x BETWEEN ?5 AND ?6 AND y BETWEEN ?7 AND ?8 AND 1 = (
    SELECT count(*) FROM (
      SELECT polygon FROM edges
      GROUP BY polygon
      HAVING sum(CASE WHEN (ay > y) <> (by > y)
                           AND x < (bx - ax) * (y - ay) / (by - ay) + ax
                      THEN 1 ELSE 0 END) % 2 = 1
        AND sum(CASE WHEN x BETWEEN min(ax,bx) AND max(ax,bx)
                           AND y BETWEEN min(ay,by) AND max(ay,by)
                           AND (bx-ax)*(y-ay) = (by-ay)*(x-ax)
                      THEN 1 ELSE 0 END) = 0
    )
  )
),
samples AS (
  SELECT sector, '' AS month, price, area FROM scoped
  UNION ALL SELECT sector, month, price, area FROM scoped WHERE sector = CAST(?9 AS INTEGER)
),
ranked AS MATERIALIZED (
  SELECT *, count(price) OVER part AS price_size,
         count(area) OVER part AS area_size,
         row_number() OVER (part ORDER BY price IS NULL, price) AS price_rank,
         row_number() OVER (part ORDER BY area IS NULL, area) AS area_rank
  FROM samples WINDOW part AS (PARTITION BY sector, month)
),
reference AS (
  SELECT avg(price) AS median FROM ranked
  WHERE sector = 0 AND month = ''
    AND price_rank IN ((price_size + 1) / 2, (price_size + 2) / 2)
)
SELECT sector, month, count(*) AS count, count(price) AS price_count,
       avg(price) FILTER (WHERE price_rank IN ((price_size + 1) / 2,
                                               (price_size + 2) / 2)) AS median,
       avg(area) FILTER (WHERE area_rank IN ((area_size + 1) / 2,
                                             (area_size + 2) / 2)) AS area,
       sum(price < 2500) AS p0, sum(price >= 2500 AND price < 3500) AS p1,
       sum(price >= 3500 AND price < 4500) AS p2, sum(price >= 4500 AND price < 5500) AS p3,
       sum(price >= 5500) AS p4,
       sum(area < 30) AS a0, sum(area >= 30 AND area < 50) AS a1,
       sum(area >= 50 AND area < 70) AS a2, sum(area >= 70 AND area < 90) AS a3,
       sum(area >= 90) AS a4,
       sum(price < reference.median) AS below
FROM ranked CROSS JOIN reference
GROUP BY sector, month ORDER BY sector, month`;

// Opt-in local-only materialization; retain the original SQL as fallback.
const DVF_SALES_PRECOMPUTED = `WITH sales AS MATERIALIZED (
  SELECT date,price,area,x,y FROM dvf_sales_precomputed
  WHERE date BETWEEN ?2 AND ?3
),
edges AS MATERIALIZED (
  SELECT value ->> 0 AS polygon, value ->> 1 AS ax, value ->> 2 AS ay,
         value ->> 3 AS bx, value ->> 4 AS by
  FROM json_each(?4)
),
scoped AS MATERIALIZED (
  SELECT *, substr(date, 1, 7) AS month, 0 AS sector FROM sales
  UNION ALL
  SELECT *, substr(date, 1, 7), 1 FROM sales
  WHERE x BETWEEN ?5 AND ?6 AND y BETWEEN ?7 AND ?8 AND 1 = (
    SELECT count(*) FROM (
      SELECT polygon FROM edges
      GROUP BY polygon
      HAVING sum(CASE WHEN (ay > y) <> (by > y)
                           AND x < (bx - ax) * (y - ay) / (by - ay) + ax
                      THEN 1 ELSE 0 END) % 2 = 1
        AND sum(CASE WHEN x BETWEEN min(ax,bx) AND max(ax,bx)
                           AND y BETWEEN min(ay,by) AND max(ay,by)
                           AND (bx-ax)*(y-ay) = (by-ay)*(x-ax)
                      THEN 1 ELSE 0 END) = 0
    )
  )
),
samples AS (
  SELECT sector, '' AS month, price, area FROM scoped
  UNION ALL SELECT sector, month, price, area FROM scoped WHERE sector = CAST(?9 AS INTEGER)
),
ranked AS MATERIALIZED (
  SELECT *, count(price) OVER part AS price_size,
         count(area) OVER part AS area_size,
         row_number() OVER (part ORDER BY price IS NULL, price) AS price_rank,
         row_number() OVER (part ORDER BY area IS NULL, area) AS area_rank
  FROM samples WINDOW part AS (PARTITION BY sector, month)
),
reference AS (
  SELECT avg(price) AS median FROM ranked
  WHERE sector = 0 AND month = ''
    AND price_rank IN ((price_size + 1) / 2, (price_size + 2) / 2)
)
SELECT sector, month, count(*) AS count, count(price) AS price_count,
       avg(price) FILTER (WHERE price_rank IN ((price_size + 1) / 2,
                                               (price_size + 2) / 2)) AS median,
       avg(area) FILTER (WHERE area_rank IN ((area_size + 1) / 2,
                                             (area_size + 2) / 2)) AS area,
       sum(price < 2500) AS p0, sum(price >= 2500 AND price < 3500) AS p1,
       sum(price >= 3500 AND price < 4500) AS p2, sum(price >= 4500 AND price < 5500) AS p3,
       sum(price >= 5500) AS p4,
       sum(area < 30) AS a0, sum(area >= 30 AND area < 50) AS a1,
       sum(area >= 50 AND area < 70) AS a2, sum(area >= 70 AND area < 90) AS a3,
       sum(area >= 90) AS a4,
       sum(price < reference.median) AS below
FROM ranked CROSS JOIN reference
GROUP BY sector, month ORDER BY sector, month`;

function dvfDate(value) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}

function dvfGeometry(geometry) {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  const edges = [];
  let west = Infinity,
    east = -Infinity,
    south = Infinity,
    north = -Infinity;
  for (const [part, rings] of polygons.entries()) {
    for (const ring of rings) {
      for (let i = 1; i < ring.length; i++) {
        const [ax, ay] = ring[i - 1];
        const [bx, by] = ring[i];
        west = Math.min(west, ax);
        east = Math.max(east, ax);
        south = Math.min(south, ay);
        north = Math.max(north, ay);
        if (ax !== bx || ay !== by) edges.push([part, ax, ay, bx, by]);
      }
    }
  }
  return [JSON.stringify(edges), west, east, south, north];
}

const dvfHasPrices = row => row?.price_count > 0;

function dvfSummary(row) {
  const hasPrices = dvfHasPrices(row);
  return {
    count: row?.count ?? 0,
    priceCount: row?.price_count ?? 0,
    median: hasPrices ? row.median : null,
    area: hasPrices ? row.area : null,
    below: hasPrices && row.below !== null ? (100 * row.below) / row.price_count : null,
    priceBins: hasPrices ? [row.p0, row.p1, row.p2, row.p3, row.p4] : [],
    areaBins: hasPrices ? [row.a0, row.a1, row.a2, row.a3, row.a4] : [],
  };
}

export const DVF_ROUTES = [
  '/api/dvf/coverage',
  '/api/dvf/grenoble',
  '/api/dvf/sector',
  '/api/dvf/history',
];

export async function dvfApi(request, env, loadContours) {
  const cache = env.DVF_CACHE_ENABLED === 'true' ? globalThis.caches?.default : null;
  const url = new URL(request.url);
  const [coveragePath, cityPath, sectorPath, historyPath] = DVF_ROUTES;
  const path = url.pathname;
  if (request.method !== 'GET' || !DVF_ROUTES.includes(path))
    return json({ error: 'Page introuvable.' }, 404);
  if (!env.DATAVIZ_DB) return json({ error: 'Données indisponibles.' }, 503);
  // Fast path: a validated response is already cached, so skip even the
  // coverage query. Only explicit date ranges can use this canonical key.
  const explicitFrom = url.searchParams.get('from');
  const explicitTo = url.searchParams.get('to');
  const explicitSector = url.searchParams.get('sector');
  if (cache && explicitFrom && explicitTo && dvfDate(explicitFrom) && dvfDate(explicitTo)) {
    const cacheUrl = new URL(path, url.origin);
    cacheUrl.search = new URLSearchParams({
      from: explicitFrom,
      to: explicitTo,
      sector: explicitSector ?? '',
    }).toString();
    try {
      const hit = await cache.match(new Request(cacheUrl));
      if (hit) return hit;
    } catch {
      /* Continue with the database on cache failure. */
    }
  }
  try {
    const db = env.DATAVIZ_DB;
    const { start, end, communes } = await db.prepare(DVF_COVERAGE).first();
    if (!dvfDate(start) || !dvfDate(end) || start > end)
      return json({ error: 'Couverture indisponible.' }, 503);
    if (path === coveragePath) return json({ start, end, communes, city: DVF_CITY });
    const from = url.searchParams.get('from') ?? start;
    const to = url.searchParams.get('to') ?? end;
    const sector = url.searchParams.get('sector');
    if (
      !dvfDate(from) ||
      !dvfDate(to) ||
      from > to ||
      from < start ||
      to > end ||
      (sector !== null && !/^38185\d{4}$/.test(sector)) ||
      (path === sectorPath && sector === null) ||
      (path === cityPath && sector !== null)
    )
      return json({ error: 'Période ou secteur invalide.' }, 400);

    let geometry = ['[]', null, null, null, null];
    if (sector !== null) {
      const contours = await loadContours();
      const feature = contours.features.find(item => item.properties.CODE_IRIS === sector);
      if (!feature) return json({ error: 'Secteur introuvable.' }, 404);
      geometry = dvfGeometry(feature.geometry);
    }
    const scope = Number(sector !== null);
    const keyUrl = new URL(path, url.origin);
    keyUrl.search = new URLSearchParams({ from, to, sector: sector ?? '' }).toString();
    const key = new Request(keyUrl);
    return dvfCached(cache, key, async () => {
      const { results } = await db
        .prepare(env.DVF_PRECOMPUTED_ENABLED === 'true' ? DVF_SALES_PRECOMPUTED : DVF_SALES)
        .bind(DVF_CITY, from, to, ...geometry, scope)
        .all();
      const reference = results.find(row => row.sector === 0 && !row.month);
      const current = results.find(row => row.sector === scope && !row.month);
      const months = new Map(
        results.filter(row => row.sector === scope && row.month).map(row => [row.month, row]),
      );
      const history = [];
      for (
        const date = new Date(from.slice(0, 7) + '-01T00:00:00Z');
        date.toISOString().slice(0, 7) <= to.slice(0, 7);
        date.setUTCMonth(date.getUTCMonth() + 1)
      ) {
        const month = date.toISOString().slice(0, 7);
        const row = months.get(month);
        history.push({
          month,
          count: row?.count ?? 0,
          median: dvfHasPrices(row) ? row.median : null,
        });
      }
      const period = { from, to, sector, source: 'dvf' };
      if (path === historyPath) return json({ ...period, history });
      return json({
        ...period,
        ...dvfSummary(current),
        referenceMedian: dvfSummary(reference).median,
        history,
      });
    });
  } catch {
    return json({ error: 'Données indisponibles.' }, 503);
  }
}
