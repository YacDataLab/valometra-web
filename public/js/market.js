// Explorateur du marché : filtres, statistiques, carte, graphiques, classement et tableau.
import { $ } from './dom.js';
import * as F from './format.js';
import { config } from './config.js';
import { loadMarketSectors, state } from './store.js';
import { IRIS_TOWN, irisPeriod, MIN_IRIS_SALES } from './market-iris.js';
import { MIN_PRICE_SPREAD_SALES, priceDetails } from './market-price-details.js';
import { combobox, segmented, syncChoice } from './ui.js';

const { esc, money, num, median, measure, binEdge, frDate } = F;

let filtered = [],
  page = 0;
let sector, sectorRows, coverage;

function getBase(ignoreTown = false) {
  const town = ignoreTown ? '' : $('market-town').value,
    dpe = $('market-dpe').value;
  const rows = sector && !ignoreTown ? sectorRows : state.market;
  return rows.filter(
    r =>
      (!town || r.code === town) &&
      (!$('min-area').value || r.surface >= +$('min-area').value) &&
      (!$('max-area').value || r.surface <= +$('max-area').value) &&
      (!$('min-price').value || r.price >= +$('min-price').value) &&
      (!$('max-price').value || r.price <= +$('max-price').value) &&
      (!$('from-date').value || r.date >= $('from-date').value) &&
      (!$('to-date').value || r.date <= $('to-date').value) &&
      (!dpe || (dpe === 'missing' ? !r.dpe : r.dpe === dpe)),
  );
}
const MARKET_FIELDS = {
  commune: 'market-town',
  smin: 'min-area',
  smax: 'max-area',
  pmin: 'min-price',
  pmax: 'max-price',
  du: 'from-date',
  au: 'to-date',
  dpe: 'market-dpe',
};
// Reflète les filtres dans l'URL pour pouvoir partager une vue du marché.
function syncMarketUrl() {
  const url = new URL(location.href),
    values = {};
  for (const [key, id] of Object.entries(MARKET_FIELDS)) {
    values[key] = $(id).value;
    url.searchParams.delete(key);
  }
  for (const [key, value] of F.marketQuery(values)) {
    url.searchParams.set(key, value);
  }
  history.replaceState(history.state, '', url);
}
function applyMarketLink() {
  const shared = F.parseMarket(location.search);
  for (const [key, value] of Object.entries(shared)) {
    if (!Object.hasOwn(MARKET_FIELDS, key)) continue;
    const field = $(MARKET_FIELDS[key]);
    // Une commune absente de la liste ou une valeur inconnue laisse le filtre vide.
    field.value = value;
    if (field.value !== String(value)) field.value = '';
    syncChoice(field);
  }
}

function renderMarket() {
  if (!state.metadata) return;
  syncMarketUrl();
  filtered = getBase();
  const local = Boolean(sector && sector !== 'grenoble');
  const reliable = filtered.length && (!local || filtered.length >= MIN_IRIS_SALES);
  $('market-hist-panel').hidden = local && !reliable;
  renderPriceDetails();
  const prices = filtered.map(r => r.price),
    m2 = filtered.map(r => r.price / r.surface);
  $('market-stats').innerHTML =
    `<div class="stat"><b>${num(filtered.length)}</b><span>ventes prises en compte</span></div><div class="stat"><b>${reliable ? money(median(m2)) : '—'}</b><span>prix médian / m²</span></div><div class="stat"><b>${reliable ? money(median(prices)) : '—'}</b><span>prix médian</span></div>`;
  if (!$('market-hist-panel').hidden) drawHistogram();
  drawTrend();
  renderRanking();
  page = 0;
  renderTable();
}
function drawTrend() {
  const { monthlyMedian, frMonth } = F,
    series = monthlyMedian(filtered),
    points = series.filter(m => m.reliable),
    box = $('market-trend');
  $('trend-note').textContent =
    'Chaque point est la médiane d’un mois, affichée à partir de 10 ventes. Sur un an seulement, ce n’est pas une tendance : les variations restent à lire avec prudence.';
  if (points.length < 2) {
    box.textContent = 'Pas assez de ventes par mois pour tracer une courbe avec ces filtres.';
    return;
  }
  const W = 600,
    H = 220,
    pad = { l: 64, r: 16, t: 16, b: 34 },
    months = series.map(m => m.month),
    values = points.map(m => m.median),
    lo = Math.min(...values) * 0.95,
    hi = Math.max(...values) * 1.05,
    x = m => pad.l + (months.indexOf(m) / Math.max(1, months.length - 1)) * (W - pad.l - pad.r),
    y = v => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b),
    line = points.map(m => `${x(m.month).toFixed(1)},${y(m.median).toFixed(1)}`).join(' '),
    ticks = [lo, (lo + hi) / 2, hi];
  box.innerHTML =
    `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Prix médian au m² par mois : de ${money(points[0].median)} en ${frMonth(points[0].month)} à ${money(points.at(-1).median)} en ${frMonth(points.at(-1).month)}.">` +
    ticks
      .map(
        v =>
          `<line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text class="axis" x="${pad.l - 8}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${num(v)}</text>`,
      )
      .join('') +
    `<polyline class="trend-line" points="${line}"/>` +
    points
      .map(
        m =>
          `<circle class="trend-dot" cx="${x(m.month).toFixed(1)}" cy="${y(m.median).toFixed(1)}" r="4"><title>${frMonth(m.month)} : ${money(m.median)}/m², ${m.count} ventes</title></circle>`,
      )
      .join('') +
    [months[0], months.at(-1)]
      .map(
        (m, i) =>
          `<text class="axis" x="${x(m).toFixed(1)}" y="${H - 10}" text-anchor="${i ? 'end' : 'start'}">${frMonth(m)}</text>`,
      )
      .join('') +
    `</svg>`;
}

function renderRanking() {
  const selected = $('market-town').value;
  $('town-ranking').innerHTML = F.communeRanking(getBase(true))
    .map(
      t =>
        `<tr${t.code === selected ? ' class="selected"' : ''}><td><button type="button" class="link" data-code="${esc(t.code)}">${esc(t.town)}</button></td><td>${num(t.count)}${t.reliable ? '' : '<small>peu de ventes</small>'}</td><td>${money(t.median)}</td></tr>`,
    )
    .join('');
}
$('town-ranking').addEventListener('click', event => {
  const button = event.target.closest('button[data-code]');
  if (!button) return;
  clearSector();
  $('market-town').value = button.dataset.code;
  syncChoice($('market-town'));
  renderMarket();
  $('market-stats').scrollIntoView({ behavior: 'smooth', block: 'start' });
});
function drawHistogram() {
  const key = $('hist-measure').value,
    values = filtered.map(r => measure(r, key));
  if (!values.length) {
    $('market-hist').textContent = 'Aucune vente pour ces filtres.';
    return;
  }
  const max = Math.max(...values),
    step = Math.ceil(max / 10) || 1,
    counts = Array(10).fill(0);
  values.forEach(v => counts[Math.min(9, Math.floor(v / step))]++);
  const largest = Math.max(...counts);
  $('market-hist').setAttribute(
    'aria-label',
    `Histogramme de ${values.length} ventes, ${key === 'm2' ? 'prix au mètre carré' : key === 'price' ? 'prix total' : 'surface'}.`,
  );
  $('market-hist').innerHTML = counts
    .map(
      (n, i) =>
        `<div class="hist-bin" title="${num(i * step)} à ${num((i + 1) * step)} : ${n} ventes"><span>${n || ''}</span><div class="bar" style="height:${(n / largest) * 112}px"></div><span>${binEdge(i * step)}</span></div>`,
    )
    .join('');
}
function renderTable() {
  const rows = [...filtered].sort((a, b) => b.date.localeCompare(a.date)),
    pages = Math.max(1, Math.ceil(rows.length / 15));
  page = Math.min(page, pages - 1);
  $('sales-table').innerHTML =
    rows
      .slice(page * 15, page * 15 + 15)
      .map(
        r =>
          `<tr><td>${esc(frDate(r.date))}</td><td>${esc(r.town)}</td><td>${num(r.surface)} m²</td><td>${money(r.price)}</td><td>${money(r.price / r.surface)}</td><td>${esc(r.dpe || '—')}</td></tr>`,
      )
      .join('') || '<tr><td colspan="6">Aucune vente ne correspond aux filtres.</td></tr>';
  $('page-sales').textContent = `Page ${page + 1} / ${pages}`;
  $('table-count').textContent = `${filtered.length} ventes`;
  $('prev-sales').disabled = page === 0;
  $('next-sales').disabled = page === pages - 1;
}
for (const id of [
  'market-town',
  'min-area',
  'max-area',
  'min-price',
  'max-price',
  'from-date',
  'to-date',
  'market-dpe',
])
  $(id).addEventListener('change', () => {
    if (id === 'market-town') clearSector();
    renderMarket();
  });
$('hist-measure').addEventListener('change', drawHistogram);
$('prev-sales').onclick = () => {
  page--;
  renderTable();
};
$('next-sales').onclick = () => {
  page++;
  renderTable();
};
$('reset-market').onclick = () => {
  clearSector();
  for (const id of ['market-town', 'min-area', 'max-area', 'min-price', 'max-price', 'market-dpe'])
    $(id).value = '';
  syncChoice($('market-town'));
  syncChoice($('market-dpe'));
  $('from-date').value = config.marketStart;
  $('to-date').value = config.referenceDate;
  syncChoice($('hist-measure'));
  renderMarket();
};
$('export-market').onclick = () => {
  const rows = [
    ['date', 'commune', 'surface_m2', 'prix_eur', 'prix_m2', 'dpe'],
    ...filtered.map(r => [
      r.date,
      r.town,
      r.surface,
      r.price,
      Math.round(r.price / r.surface),
      r.dpe,
    ]),
  ];
  const csv =
    '\ufeff' +
    rows.map(r => r.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(';')).join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })),
    a = document.createElement('a');
  a.href = url;
  a.download = 'valometra-ventes-selection.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
// Appelé une fois les communes connues : liste des communes et filtres issus d'un lien partagé.
export function initMarket(towns) {
  $('market-town').insertAdjacentHTML(
    'beforeend',
    towns.map(town => `<option value="${town.code}">${esc(town.name)}</option>`).join(''),
  );
  combobox($('market-town'));
  combobox($('market-dpe'), { filterable: false });
  segmented($('hist-measure'));
  applyMarketLink();
}

function clearSector() {
  sector = undefined;
  sectorRows = undefined;
  $('market-sector').hidden = true;
  const url = new URL(location.href);
  url.searchParams.delete('secteur');
  history.replaceState(history.state, '', url);
}

$('market-sector-clear').onclick = () => {
  clearSector();
  renderMarket();
  $('market-town').parentElement.querySelector('[role="combobox"]')?.focus();
};

export async function showStatistics() {
  if (!state.metadata) return;
  const currentUrl = location.href;
  const code = new URL(currentUrl).searchParams.get('secteur');
  sector = undefined;
  sectorRows = undefined;
  $('market-sector').hidden = true;
  applyMarketLink();
  if (code === 'grenoble' || /^38185\d{4}$/.test(code ?? '')) {
    const { index, contours } = await loadMarketSectors();
    if (location.href !== currentUrl) return;
    if (
      code === 'grenoble' ||
      contours.features.some(feature => feature.properties.CODE_IRIS === code)
    ) {
      sector = code;
      const cityRows = [...index.values()].flat();
      coverage = irisPeriod(cityRows);
      sectorRows = code === 'grenoble' ? cityRows : (index.get(code) ?? []);
      $('market-town').value = IRIS_TOWN;
      syncChoice($('market-town'));
      $('market-sector').hidden = false;
      $('market-sector-name').textContent =
        code === 'grenoble' ? 'Grenoble entière' : 'Secteur ' + code;
    }
  }
  renderMarket();
}

function renderPriceDetails() {
  const panel = $('market-price-details');
  panel.hidden = !sector;
  if (!sector) return;
  const [first, last] = coverage;
  const start = $('from-date').value || first;
  const end = $('to-date').value || last;
  const complete = start <= first && end >= last;
  const { count, sizes, spread } = priceDetails(filtered, complete);
  $('market-size-prices').replaceChildren(
    ...sizes.map(({ from, to, count, price }) => {
      const row = document.createElement('tr');
      row.insertCell().textContent =
        from === undefined
          ? 'Moins de ' + to + ' m²'
          : to === undefined
            ? from + ' m² et plus'
            : from + ' à moins de ' + to + ' m²';
      row.insertCell().textContent = num(count);
      row.insertCell().textContent = price === null ? 'Trop peu de ventes' : money(price) + '/m²';
      return row;
    }),
  );
  $('market-price-spread').textContent = spread
    ? 'La moitié centrale des prix observés se situe entre ' +
      money(spread[0]) +
      '/m² et ' +
      money(spread[2]) +
      '/m². Le prix médian est de ' +
      money(spread[1]) +
      '/m².'
    : !complete
      ? 'Choisissez la période complète pour afficher les écarts de prix.'
      : 'Il faut au moins ' + MIN_PRICE_SPREAD_SALES + ' ventes pour afficher les écarts de prix.';
  const coveredStart = start > first ? start : first;
  const coveredEnd = end < last ? end : last;
  $('market-data-summary').textContent =
    num(count) +
    ' ventes prises en compte. ' +
    (coveredStart <= coveredEnd
      ? 'Du ' + frDate(coveredStart) + ' au ' + frDate(coveredEnd) + '.'
      : 'La période choisie ne couvre aucune donnée publiée.');
}
