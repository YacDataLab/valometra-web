import { $ } from './dom.js';
import { frDate, marketQuery, money, num, parseMarket } from './format.js';
import { focusIris, highlightIris, initMap, loadLeaflet } from './map.js';
import {
  compareMedian,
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
import { loadMarketSectors } from './store.js';

const from = $('atlas-from');
const to = $('atlas-to');
const toggle = $('atlas-toggle');
let index, sales, selectedIris, reference, referenceMetrics;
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
  render();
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
  price.textContent =
    median === null
      ? count
        ? 'Prix au m² masqué pour une vente isolée'
        : 'Aucune vente disponible'
      : money(median) + '/m²';
  const sales = document.createElement('span');
  sales.textContent =
    num(count) + (count === 1 ? ' vente prise en compte' : ' ventes prises en compte');
  content.append(title, price, sales);
  return content;
}

function render() {
  const period = [from.value, to.value];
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
  const result = selectedIris
    ? summarizeSales(index.get(selectedIris) ?? [], ...period, PRICE_BREAKS, MIN_MARKET_AGGREGATE)
    : reference;
  $('iris-heading').textContent = selectedIris
    ? 'Secteur ' + selectedIris
    : 'Vue générale de Grenoble';
  $('iris-close').hidden = !selectedIris;
  $('atlas-instruction').hidden = Boolean(selectedIris);
  const median = result.median === null ? '—' : money(result.median) + '/m²';
  $('iris-median').textContent = median;
  $('iris-count').textContent = num(result.count);
  $('atlas-count-label').textContent =
    result.count === 1 ? 'vente prise en compte' : 'ventes prises en compte';
  const periodLabel = 'Du ' + frDate(from.value) + ' au ' + frDate(to.value);
  $('atlas-announcement').textContent =
    $('iris-heading').textContent +
    '. ' +
    periodLabel +
    '. ' +
    num(result.count) +
    ' ventes prises en compte. ' +
    (result.median === null ? 'Prix médian indisponible.' : 'Prix médian : ' + median);
  const insufficient = $('iris-result-status');
  insufficient.hidden = result.median !== null;
  insufficient.textContent = result.count
    ? 'Prix et surface masqués pour une vente isolée.'
    : 'Aucune vente disponible.';
  $('atlas-period').textContent = periodLabel;
  $('atlas-area').textContent =
    result.count < MIN_MARKET_AGGREGATE ? '—' : num(result.area) + ' m²';
  const metrics = selectedIris
    ? sectorMetrics(
        index.get(selectedIris) ?? [],
        ...period,
        reference.median,
        MIN_MARKET_AGGREGATE,
      )
    : referenceMetrics;
  $('atlas-dpe-status').hidden = metrics.known > 0;
  $('atlas-known').textContent = num(metrics.known) + ' sur ' + num(result.count) + ' classées';
  $('atlas-quality-level').textContent = salesCoverage(result.count);
  $('atlas-quality-prices').textContent =
    'Prix · ' +
    num(result.count) +
    (result.count === 1 ? ' vente. ' : ' ventes. ') +
    periodLabel +
    '.';
  $('atlas-quality-energy').textContent =
    'Énergie · ' +
    num(metrics.known) +
    ' sur ' +
    num(result.count) +
    ' classements connus · ' +
    num(result.count - metrics.known) +
    ' manquants ou invalides. ' +
    salesCoverage(metrics.known) +
    '.';
  const lowSales = result.count < MIN_IRIS_SALES;
  renderRing(
    'atlas-below',
    lowSales ? null : metrics.below,
    'Ventes strictement sous la médiane de Grenoble sur la même période',
    lowSales && metrics.belowCount !== null && result.count >= MIN_MARKET_AGGREGATE
      ? num(metrics.belowCount) + ' sur ' + num(result.count)
      : undefined,
  );
  renderRing(
    'atlas-efficient',
    metrics.efficient,
    num(metrics.efficientCount) +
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
    num(reference.count) +
    ' à Grenoble, secteur compris.';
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
    result.count,
  );
  renderBars(
    'atlas-areas',
    chartBins(metrics.area),
    i => distributionLabel(AREA_BREAKS, 'm²', i),
    result.count,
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
  reference = summarizeSales(sales, from.value, to.value, PRICE_BREAKS, MIN_MARKET_AGGREGATE);
  referenceMetrics = sectorMetrics(
    sales,
    from.value,
    to.value,
    reference.median,
    MIN_MARKET_AGGREGATE,
  );
  render();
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
    const data = await loadMarketSectors();
    if ($('market').hidden) return;
    if (!initialized) {
      index = data.index;
      sales = [...index.values()].flat();
      const [start, end] = irisPeriod(sales);
      if (!start || !end) throw new Error('Données indisponibles.');
      for (const field of [from, to]) {
        field.min = start;
        field.max = end;
      }
      from.value = start;
      to.value = end;
      initialized = true;
    }
    updatePeriod();
    $('atlas-data').hidden = false;
    $('atlas-status').textContent = '';
    void loadLeaflet()
      .then(() => {
        if (!$('market').hidden) initMap(data.contours, selectIris, previewContent);
      })
      .catch(() => {
        const status = $('atlas-tiles-status');
        status.textContent = 'Carte indisponible. Les chiffres de Grenoble restent consultables.';
        status.hidden = false;
      });
  } catch {
    showMarketError();
  }
}
