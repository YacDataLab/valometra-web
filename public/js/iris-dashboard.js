import { $ } from './dom.js';
import { frDate, money, num } from './format.js';
import { focusIris, highlightIris, initMap } from './map.js';
import {
  asDistribution,
  compareMedian,
  createIrisIndex,
  irisPeriod,
  PRICE_BREAKS,
  AREA_BREAKS,
  DPE_CLASSES,
  MIN_IRIS_SALES,
  sectorMetrics,
  summarizeSales,
} from './market-iris.js';
import { loadDvfMarket, loadMarket, readJson, state } from './store.js';

const from = $('atlas-from');
const to = $('atlas-to');
const toggle = $('atlas-toggle');
let loading, index, sales, selectedIris, pending, coverage, localPeriod;
let initialized = false;
const recentDvf = new Map();

function setExpanded(expanded) {
  toggle.setAttribute('aria-expanded', String(expanded));
  toggle.textContent = expanded ? 'Réduire' : 'Développer';
  $('atlas-body').hidden = !expanded;
}

toggle.onclick = () => setExpanded(toggle.getAttribute('aria-expanded') === 'false');

function selectIris(code) {
  selectedIris = code;
  highlightIris(code);
  setExpanded(true);
  refresh();
}

const tabs = [...document.querySelectorAll('.atlas-tabs [role="tab"]')];

function activateTab(target, focus = false) {
  for (const tab of tabs) {
    const active = tab === target;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    $(tab.getAttribute('aria-controls')).hidden = !active;
  }
  if (focus) target.focus();
}

for (const tab of tabs) {
  tab.onclick = () => activateTab(tab);
  tab.addEventListener('keydown', event => {
    const targets = {
      ArrowLeft: tabs.find(item => item !== tab),
      ArrowRight: tabs.find(item => item !== tab),
      Home: tabs[0],
      End: tabs.at(-1),
    };
    if (!Object.hasOwn(targets, event.key)) return;
    event.preventDefault();
    activateTab(targets[event.key], true);
  });
}

function distributionLabel(breaks, unit, position) {
  const low = breaks[position - 1];
  const high = breaks[position];
  if (!low) return 'Moins de ' + num(high) + ' ' + unit;
  if (!high) return num(low) + ' ' + unit + ' et plus';
  return num(low) + ' à moins de ' + num(high) + ' ' + unit;
}

function renderRing(id, value, sample) {
  const ring = $(id);
  ring.querySelector('.atlas-ring-value').setAttribute('stroke-dasharray', (value ?? 0) + ' 100');
  const label = ring.querySelector('dd span');
  label.textContent = value === null ? '—' : num(value) + ' %';
  label.setAttribute('aria-label', value === null ? 'Non disponible' : label.textContent);
  ring.title = value === null ? 'Non disponible · ' + sample : sample;
}

function renderBars(id, bins, labelFor, maximum) {
  const list = $(id);
  $(id + '-empty').hidden = Boolean(bins.length);
  list.replaceChildren(
    ...bins.map((bin, position) => {
      const row = document.createElement('li');
      const label = document.createElement('span');
      label.className = 'atlas-bar-label';
      label.textContent = labelFor(position);
      const value = document.createElement('span');
      value.textContent =
        num(bin.count) + (bin.percent === undefined ? '' : ' · ' + bin.percent + ' %');
      const bar = document.createElement('progress');
      bar.max = maximum;
      bar.value = bin.count;
      bar.setAttribute('aria-hidden', 'true');
      row.title = label.textContent + ' · ' + value.textContent;
      row.append(label, value, bar);
      return row;
    }),
  );
}

const monthFormat = new Intl.DateTimeFormat('fr-FR', {
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

function render(result, metrics, referenceMedian, live = false) {
  $('iris-heading').textContent = selectedIris
    ? 'Secteur ' + selectedIris
    : 'Vue générale de Grenoble';
  $('atlas-source').textContent = live
    ? 'Source · Demandes de valeurs foncières'
    : 'Source · Ventes d’appartements du jeu Valometra';
  $('atlas-method').textContent = live
    ? 'Ventes retenues avec une seule ligne, un prix et une surface renseignés. Les ventes sans localisation précise contribuent uniquement aux chiffres de Grenoble.'
    : 'Jeu Valometra non exhaustif. Les lignes publiées ne permettent pas de vérifier le dédoublonnage par vente.';
  $('iris-close').hidden = !selectedIris;
  $('atlas-instruction').hidden = Boolean(selectedIris);
  const median = result.median === null ? '—' : money(result.median) + '/m²';
  $('iris-median').textContent = median;
  $('iris-count').textContent = result.count === null ? '—' : num(result.count);
  const periodLabel = 'Du ' + frDate(from.value) + ' au ' + frDate(to.value);
  $('atlas-announcement').textContent =
    $('iris-heading').textContent +
    '. ' +
    periodLabel +
    '. ' +
    (result.count === null ? 'Nombre indisponible' : num(result.count)) +
    ' ventes. ' +
    (result.median === null ? 'Prix médian indisponible.' : 'Prix médian : ' + median);
  const insufficient = $('iris-result-status');
  insufficient.hidden = result.median !== null;
  insufficient.textContent = result.count
    ? 'Échantillon insuffisant pour le prix médian.'
    : result.count === null
      ? 'Données indisponibles pour cette période.'
      : 'Aucune vente disponible.';
  $('atlas-period').textContent = periodLabel;
  $('atlas-area').textContent = result.count < MIN_IRIS_SALES ? '—' : num(result.area) + ' m²';
  $('atlas-dpe-status').hidden = metrics.efficient !== null;
  $('atlas-known').textContent = live ? 'DPE non renseignés' : num(metrics.known) + ' DPE connus';
  $('atlas-dpe-status').textContent = live
    ? 'Les diagnostics énergétiques ne figurent pas dans cette source.'
    : 'DPE A à C indisponible sous 10 diagnostics valides.';
  renderRing(
    'atlas-below',
    metrics.below,
    'Part strictement sous la médiane de Grenoble sur la même période',
  );
  renderRing(
    'atlas-efficient',
    metrics.efficient,
    live ? 'DPE non renseignés' : num(metrics.known) + ' DPE connus · 10 requis',
  );
  const difference = selectedIris ? compareMedian(result.median, referenceMedian) : null;
  $('atlas-comparison-card').hidden = !selectedIris;
  $('atlas-comparison').textContent =
    difference === null
      ? '—'
      : new Intl.NumberFormat('fr-FR', {
          maximumFractionDigits: 1,
          signDisplay: 'exceptZero',
          style: 'percent',
        }).format(difference / 100);
  renderBars(
    'atlas-distribution',
    result.distribution,
    i => distributionLabel(PRICE_BREAKS, '€', i),
    result.count,
  );
  renderBars(
    'atlas-areas',
    metrics.area,
    i => distributionLabel(AREA_BREAKS, 'm²', i),
    result.count,
  );
  renderBars(
    'atlas-dpe',
    metrics.dpe,
    i => DPE_CLASSES[i] ?? 'DPE manquant ou invalide',
    result.count,
  );
  const months = [...metrics.monthly];
  renderBars(
    'atlas-months',
    months.map(([, count]) => ({ count })),
    i => monthFormat.format(new Date(months[i][0] + '-01T00:00:00Z')),
    Math.max(1, ...metrics.monthly.values()),
  );
}

function updatePeriod(event) {
  for (const field of [from, to])
    field.value = [
      field.min,
      field.value || (field === from ? field.min : field.max),
      field.max,
    ].sort()[1];
  if (from.value > to.value) {
    const other = event?.target === to ? from : to;
    other.value = event.target.value;
  }
  refresh();
}

async function refresh() {
  pending?.abort();
  const controller = new AbortController();
  pending = controller;
  const period = [from.value, to.value];
  const hasFallback = localPeriod && period[0] >= localPeriod[0] && period[1] <= localPeriod[1];
  const local = hasFallback ? (selectedIris ? (index.get(selectedIris) ?? []) : sales) : [];
  const reference = summarizeSales(hasFallback ? sales : [], ...period);
  const localResult = summarizeSales(local, ...period);
  const localMetrics = sectorMetrics(local, ...period, reference.median);
  render(
    hasFallback ? localResult : { ...localResult, count: null },
    localMetrics,
    reference.median,
  );
  if (!coverage || period[0] < coverage.start || period[1] > coverage.end) return;

  try {
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(4000)]);
    const key = [...period, selectedIris].join('/');
    const cached = recentDvf.get(key);
    const dvf =
      cached?.expires > Date.now()
        ? cached.value
        : await loadDvfMarket(...period, selectedIris, signal);
    if (controller.signal.aborted || $('market').hidden) return;
    if (dvf.source !== 'dvf') return;
    if (cached?.value !== dvf) {
      if (recentDvf.size >= 24) recentDvf.delete(recentDvf.keys().next().value);
      recentDvf.set(key, { value: dvf, expires: Date.now() + 60_000 });
    }
    const distribution = bins => (bins.length ? asDistribution(bins, dvf.count) : []);
    render(
      { ...dvf, distribution: distribution(dvf.priceBins) },
      {
        below: dvf.below,
        efficient: null,
        known: 0,
        dpe: [],
        area: distribution(dvf.areaBins),
        monthly: new Map(dvf.history.map(({ month, count }) => [month, count])),
      },
      dvf.referenceMedian,
      true,
    );
  } catch {
    // Le panneau conserve les statistiques locales déjà affichées.
  }
}

from.onchange = to.onchange = updatePeriod;
$('iris-close').onclick = () => {
  const previous = selectedIris;
  selectIris(null);
  focusIris(previous);
};

export function showMarketError() {
  $('atlas-status').textContent =
    'Données ou carte indisponibles. Rouvrez l’onglet Marché pour réessayer.';
}

export async function showMarket() {
  $('atlas-status').textContent = 'Chargement des données…';
  try {
    loading ??= readJson('data/iris-grenoble-carte.geojson');
    const [contours, , scope] = await Promise.all([
      loading,
      loadMarket().catch(() => undefined),
      coverage ??
        readJson('/api/dvf/coverage', { signal: AbortSignal.timeout(2000) }).catch(() => null),
    ]);
    if ($('market').hidden) return;
    coverage = scope?.start && scope?.end ? scope : null;
    if (!sales && state.market.length) {
      index = createIrisIndex(contours)(state.market);
      const localSales = [...index.values()].flat();
      if (localSales.length) {
        sales = localSales;
        localPeriod = irisPeriod(sales);
      }
    }
    if (!initialized) {
      const [start, end] = localPeriod ?? [coverage?.start, coverage?.end];
      if (!start || !end) throw new Error('Données indisponibles.');
      from.value = start;
      to.value = end;
      initialized = true;
    }
    const [start, end] = localPeriod ?? [coverage.start, coverage.end];
    for (const field of [from, to]) {
      field.min = coverage && coverage.start < start ? coverage.start : start;
      field.max = coverage && coverage.end > end ? coverage.end : end;
    }
    initMap(contours, selectIris);
    $('atlas-data').hidden = false;
    $('atlas-status').textContent = '';
    updatePeriod();
  } catch {
    loading = undefined;
    showMarketError();
  }
}
