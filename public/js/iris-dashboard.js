import { $ } from './dom.js';
import { frDate, marketQuery, money, num, parseMarket } from './format.js';
import { focusIris, highlightIris, initMap, loadLeaflet } from './map.js';
import {
  asDistribution,
  compareMedian,
  createIrisIndex,
  irisPeriod,
  PRICE_BREAKS,
  AREA_BREAKS,
  DPE_CLASSES,
  MIN_IRIS_SALES,
  MIN_MARKET_AGGREGATE,
  salesCoverage,
  sectorMetrics,
  summarizeSales,
} from './market-iris.js';
import { loadDvfMarket, loadMarket, loadMarketSectors, readJson } from './store.js';

const from = $('atlas-from');
const to = $('atlas-to');
const toggle = $('atlas-toggle');
let index = new Map(),
  sales = [];
let selectedIris, pending, coverage, localPeriod, loading, liveDisplayed;
let initialized = false;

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
  void refresh();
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

function renderRing(id, value, sample, countLabel) {
  const ring = $(id);
  ring.querySelector('.atlas-ring-value').setAttribute('stroke-dasharray', (value ?? 0) + ' 100');
  const label = ring.querySelector('dd span');
  label.textContent = countLabel ?? (value === null ? '—' : num(value) + ' %');
  label.setAttribute(
    'aria-label',
    value === null && countLabel === undefined
      ? 'Non disponible'
      : sample + ' · ' + label.textContent,
  );
  ring.title = sample;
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

function previewContent(code) {
  if (liveDisplayed) {
    const content = document.createElement('span');
    const title = document.createElement('strong');
    title.textContent = 'Secteur ' + code;
    content.append(title, 'Sélectionner pour afficher les chiffres DVF.');
    return content;
  }
  const available = localPeriod && from.value >= localPeriod[0] && to.value <= localPeriod[1];
  const { count, median } = summarizeSales(
    index.get(code) ?? [],
    from.value,
    to.value,
    PRICE_BREAKS,
    MIN_MARKET_AGGREGATE,
  );
  const content = document.createElement('span');
  const title = document.createElement('strong');
  title.textContent = 'Secteur ' + code;
  const price = document.createElement('span');
  price.textContent = !available
    ? 'Prix indisponible dans le jeu Valometra pour cette période.'
    : median === null
      ? count
        ? 'Prix au m² masqué pour une vente isolée'
        : 'Aucune vente disponible'
      : money(median) + '/m²';
  const sales = document.createElement('span');
  sales.textContent = available
    ? num(count) + (count === 1 ? ' vente prise en compte' : ' ventes prises en compte')
    : '';
  content.append(title, price, sales);
  return content;
}

function render(result, metrics, reference, live = false) {
  liveDisplayed = live;
  const details = new URL(location.href);
  details.search = '';
  for (const [key, value] of marketQuery({
    ...parseMarket(location.search),
    commune: '38185',
    du: from.value,
    au: to.value,
    couleur: '',
  }))
    details.searchParams.set(key, value);
  details.searchParams.set('secteur', selectedIris ?? 'grenoble');
  details.hash = 'statistiques';
  $('atlas-details').href = details.href;
  $('iris-heading').textContent = selectedIris
    ? 'Secteur ' + selectedIris
    : 'Vue générale de Grenoble';
  $('iris-close').hidden = !selectedIris;
  $('atlas-instruction').hidden = Boolean(selectedIris);
  const median = result.median === null ? '—' : money(result.median) + '/m²';
  $('iris-median').textContent = median;
  $('iris-count').textContent = result.count === null ? '—' : num(result.count);
  $('atlas-count-label').textContent = live
    ? result.count === 1
      ? 'transaction avec appartement'
      : 'transactions avec appartement'
    : result.count === 1
      ? 'vente prise en compte'
      : 'ventes prises en compte';
  const periodLabel = 'Du ' + frDate(from.value) + ' au ' + frDate(to.value);
  $('atlas-announcement').textContent =
    $('iris-heading').textContent +
    '. ' +
    periodLabel +
    '. ' +
    (result.count === null
      ? 'Nombre de ventes indisponible. '
      : num(result.count) +
        (live ? ' transactions avec appartement. ' : ' ventes prises en compte. ')) +
    (result.median === null ? 'Prix médian indisponible.' : 'Prix médian : ' + median);
  const insufficient = $('iris-result-status');
  insufficient.hidden = result.median !== null;
  insufficient.textContent =
    result.count === null
      ? 'Données indisponibles pour cette période.'
      : !result.count
        ? 'Aucune vente disponible.'
        : live
          ? 'Prix indisponible : aucune vente avec un prix au m² exploitable.'
          : 'Prix et surface masqués pour une vente isolée.';
  const priceSampleLabel = $('atlas-price-sample');
  priceSampleLabel.hidden = !live || !result.priceCount;
  priceSampleLabel.textContent = live
    ? 'Prix calculé sur ' +
      num(result.priceCount) +
      (result.priceCount === 1 ? ' vente exploitable.' : ' ventes exploitables.')
    : '';
  $('atlas-period').textContent = periodLabel;
  $('atlas-area').textContent =
    result.area === null || (!live && result.count < MIN_MARKET_AGGREGATE)
      ? '—'
      : num(result.area) + ' m²';
  $('atlas-dpe-status').hidden = !live && metrics.known > 0;
  $('atlas-dpe-status').textContent = live
    ? 'Les diagnostics énergétiques ne sont pas encore raccordés à ce panneau.'
    : 'Aucun classement énergétique disponible.';
  $('atlas-source').textContent = live
    ? 'Source · Demandes de valeurs foncières'
    : 'Source · Ventes d’appartements du jeu Valometra. Les données ne couvrent pas toutes les ventes.';
  $('atlas-method').textContent = live
    ? 'D1 · Chaque transaction comportant un appartement est comptée une seule fois. Le prix au m² utilise uniquement les transactions composées d’une seule ligne, avec prix et surface valides. Une autre ligne, même hors de Grenoble, écarte le prix. Les agrégats de prix sont affichés dès la première vente exploitable. Statistiques utilise le jeu Valometra.'
    : 'Jeu Valometra non exhaustif. Les lignes publiées ne permettent pas de vérifier le dédoublonnage par vente.';
  $('atlas-details').textContent = live
    ? 'Voir les prix en détail · jeu Valometra'
    : 'Voir les prix en détail';
  $('atlas-known').textContent = live
    ? 'classements non affichés'
    : result.count === null
      ? 'classements indisponibles'
      : num(metrics.known) + ' sur ' + num(result.count) + ' classées';
  $('atlas-quality-level').textContent =
    result.count === null
      ? 'Données indisponibles'
      : salesCoverage(live ? result.priceCount : result.count);
  $('atlas-quality-prices').textContent =
    result.count === null
      ? periodLabel + ' · données indisponibles.'
      : live
        ? 'Prix · ' +
          num(result.priceCount) +
          ' ventes exploitables sur ' +
          num(result.count) +
          ' transactions avec appartement. ' +
          periodLabel +
          '.'
        : 'Prix · ' +
          num(result.count) +
          (result.count === 1 ? ' vente. ' : ' ventes. ') +
          periodLabel +
          '.';
  $('atlas-quality-energy').textContent =
    live || result.count === null
      ? 'Énergie · classements indisponibles.'
      : 'Énergie · ' +
        num(metrics.known) +
        ' sur ' +
        num(result.count) +
        ' classements connus · ' +
        num(result.count - metrics.known) +
        ' manquants ou invalides. ' +
        salesCoverage(metrics.known) +
        '.';
  const priceSample = live ? result.priceCount : result.count;
  const lowSales = priceSample < MIN_IRIS_SALES;
  renderRing(
    'atlas-below',
    lowSales ? null : metrics.below,
    'Ventes strictement sous la médiane de Grenoble sur la même période',
    lowSales && metrics.belowCount !== null && priceSample >= MIN_MARKET_AGGREGATE
      ? num(metrics.belowCount) + ' sur ' + num(priceSample)
      : undefined,
  );
  renderRing(
    'atlas-efficient',
    metrics.efficient,
    live
      ? 'Classements énergétiques non fournis par cette source'
      : num(metrics.efficientCount) +
          ' ventes classées A, B ou C parmi ' +
          num(metrics.known) +
          ' classements connus',
    result.count >= MIN_MARKET_AGGREGATE && metrics.known > 0 && metrics.known < MIN_IRIS_SALES
      ? num(metrics.efficientCount) + ' sur ' + num(metrics.known)
      : undefined,
  );
  const chartBins = bins => (lowSales ? bins.map(({ count }) => ({ count })) : bins);
  const difference = selectedIris ? compareMedian(result.median, reference.median) : null;
  $('atlas-comparison-card').hidden = !selectedIris;
  $('atlas-comparison-count').textContent =
    num(result.count) +
    ' ventes dans ce secteur · ' +
    (reference.count === null
      ? 'référence Grenoble, secteur compris.'
      : num(reference.count) + ' à Grenoble, secteur compris.');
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
    chartBins(result.distribution),
    i => distributionLabel(PRICE_BREAKS, '€', i),
    priceSample,
  );
  renderBars(
    'atlas-areas',
    chartBins(metrics.area),
    i => distributionLabel(AREA_BREAKS, 'm²', i),
    priceSample,
  );
  renderBars(
    'atlas-dpe',
    chartBins(metrics.dpe),
    i => DPE_CLASSES[i] ?? 'Classement manquant ou invalide',
    result.count,
  );
  renderMonths(metrics.monthly);
}

function renderMonths(monthly) {
  const peak = Math.max(1, ...monthly.values());
  $('atlas-month-chart').hidden = !monthly.size;
  $('atlas-months-empty').hidden = Boolean(monthly.size);
  $('atlas-month-scale').replaceChildren(
    ...[peak, 0].map(value => {
      const label = document.createElement('span');
      label.textContent = num(value);
      return label;
    }),
  );
  $('atlas-months').replaceChildren(
    ...[...monthly].map(([month, count]) => {
      const date = new Date(month + '-01T00:00:00Z');
      const label = monthFormat.format(date) + ' · ' + num(count) + ' vente(s)';
      const row = document.createElement('li');
      const bar = document.createElement('button');
      bar.type = 'button';
      bar.title = label;
      bar.setAttribute('aria-label', label);
      bar.dataset.count = num(count);
      bar.setAttribute('aria-pressed', 'false');
      bar.onclick = () => {
        const previous = $('atlas-months').querySelector('[aria-pressed="true"]');
        previous?.setAttribute('aria-pressed', 'false');
        if (previous !== bar) bar.setAttribute('aria-pressed', 'true');
      };
      bar.style.setProperty('--month-height', (100 * count) / peak + '%');
      const caption = document.createElement('span');
      caption.textContent = [
        'Juil',
        'Aoû',
        'Sep',
        'Oct',
        'Nov',
        'Déc',
        'Jan',
        'Fév',
        'Mar',
        'Avr',
        'Mai',
        'Juin',
      ][(date.getUTCMonth() + 6) % 12];
      caption.setAttribute('aria-hidden', 'true');
      row.append(bar, caption);
      return row;
    }),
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
  void refresh();
}

async function refresh() {
  pending?.abort();
  const controller = new AbortController();
  pending = controller;
  const period = [from.value, to.value];
  const hasFallback = localPeriod && period[0] >= localPeriod[0] && period[1] <= localPeriod[1];
  const local = hasFallback ? (selectedIris ? (index.get(selectedIris) ?? []) : sales) : [];
  const reference = summarizeSales(
    hasFallback ? sales : [],
    ...period,
    PRICE_BREAKS,
    MIN_MARKET_AGGREGATE,
  );
  const localResult = summarizeSales(local, ...period, PRICE_BREAKS, MIN_MARKET_AGGREGATE);
  const localMetrics = sectorMetrics(local, ...period, reference.median, MIN_MARKET_AGGREGATE);
  render(hasFallback ? localResult : { ...localResult, count: null }, localMetrics, {
    ...reference,
    count: hasFallback ? reference.count : null,
  });
  if (!coverage || period[0] < coverage.start || period[1] > coverage.end) return;

  try {
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(4000)]);
    const dvf = await loadDvfMarket(...period, selectedIris, signal);
    if (controller.signal.aborted || $('market').hidden) return;
    if (dvf.source !== 'dvf') return;
    const distribution = bins => (bins.length ? asDistribution(bins, dvf.priceCount) : []);
    render(
      { ...dvf, distribution: distribution(dvf.priceBins) },
      {
        below: dvf.below,
        efficient: null,
        known: 0,
        efficientCount: 0,
        belowCount: dvf.below === null ? null : Math.round((dvf.below * dvf.priceCount) / 100),
        dpe: [],
        area: distribution(dvf.areaBins),
        monthly: new Map(dvf.history.map(({ month, count }) => [month, count])),
      },
      { median: dvf.referenceMedian, count: null },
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
    const [data, scope] = await Promise.all([
      loadMarketSectors().catch(() => null),
      coverage ??
        readJson('/api/dvf/coverage', { signal: AbortSignal.timeout(2000) }).catch(() => null),
    ]);
    if ($('market').hidden) return;
    coverage = scope?.start && scope?.end ? scope : null;
    if (data) {
      index = data.index;
      sales = [...index.values()].flat();
      localPeriod = irisPeriod(sales);
    }
    const [start, end] = localPeriod ?? [coverage?.start, coverage?.end];
    if (!start || !end) throw new Error('Données indisponibles.');
    if (!initialized) {
      from.value = start;
      to.value = end;
      initialized = true;
    }
    for (const field of [from, to]) {
      field.min = coverage && coverage.start < start ? coverage.start : start;
      field.max = coverage && coverage.end > end ? coverage.end : end;
    }
    updatePeriod();
    $('atlas-data').hidden = false;
    $('atlas-status').textContent = '';
    loading ??= data
      ? Promise.resolve(data.contours)
      : readJson('data/iris-grenoble-carte.geojson');
    void Promise.all([loading, loadLeaflet()])
      .then(([contours]) => {
        if (!$('market').hidden) initMap(contours, selectIris, previewContent);
      })
      .catch(() => {
        loading = undefined;
        const status = $('atlas-tiles-status');
        status.textContent = 'Carte indisponible. Les chiffres de Grenoble restent consultables.';
        status.hidden = false;
      });
  } catch {
    showMarketError();
  }
}
