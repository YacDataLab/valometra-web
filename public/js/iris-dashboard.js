import { $ } from './dom.js';
import { frDate, money, num } from './format.js';
import { focusIris, highlightIris, initMap } from './map.js';
import {
  compareMedian,
  createIrisIndex,
  irisPeriod,
  PRICE_BREAKS,
  summarizeSales,
} from './market-iris.js';
import { readJson, state } from './store.js';

const from = $('atlas-from');
const to = $('atlas-to');
const toggle = $('atlas-toggle');
let loading, index, sales, selectedIris, reference;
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

function distributionLabel(position) {
  const low = PRICE_BREAKS[position - 1];
  const high = PRICE_BREAKS[position];
  if (!low) return 'Moins de ' + num(high) + ' €';
  if (!high) return num(low) + ' € et plus';
  return num(low) + ' à moins de ' + num(high) + ' €';
}

function render() {
  const period = [from.value, to.value];
  const result = selectedIris
    ? summarizeSales(index.get(selectedIris) ?? [], ...period)
    : reference;
  $('iris-heading').textContent = selectedIris
    ? 'IRIS ' + selectedIris
    : 'Vue générale de Grenoble';
  $('iris-close').hidden = !selectedIris;
  $('atlas-instruction').hidden = Boolean(selectedIris);
  const median = result.median === null ? '—' : money(result.median) + '/m²';
  $('iris-median').textContent = median;
  $('iris-count').textContent = num(result.count);
  const periodLabel = 'Du ' + frDate(from.value) + ' au ' + frDate(to.value);
  $('atlas-announcement').textContent =
    $('iris-heading').textContent +
    '. ' +
    periodLabel +
    '. ' +
    num(result.count) +
    ' ventes. ' +
    (result.median === null ? 'Prix médian indisponible.' : 'Prix médian : ' + median);
  const insufficient = $('iris-result-status');
  insufficient.hidden = result.median !== null;
  insufficient.textContent = result.count
    ? 'Échantillon insuffisant pour le prix médian.'
    : 'Aucune vente disponible.';
  $('atlas-area').textContent = result.area === null ? '—' : num(result.area) + ' m²';
  const difference = selectedIris ? compareMedian(result.median, reference.median) : null;
  $('atlas-comparison-card').hidden = !selectedIris;
  $('atlas-comparison').textContent =
    difference === null
      ? '—'
      : new Intl.NumberFormat('fr-FR', {
          maximumFractionDigits: 1,
          signDisplay: 'exceptZero',
          style: 'percent',
        }).format(difference / 100);
  $('atlas-distribution-empty').hidden = Boolean(result.distribution.length);
  $('atlas-distribution').replaceChildren(
    ...result.distribution.map((bin, position) => {
      const row = document.createElement('li');
      const label = document.createElement('span');
      label.textContent = distributionLabel(position);
      const value = document.createElement('span');
      value.textContent = num(bin.count) + ' · ' + bin.percent + ' %';
      const bar = document.createElement('progress');
      bar.max = result.count;
      bar.value = bin.count;
      bar.setAttribute('aria-hidden', 'true');
      row.append(label, value, bar);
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
  reference = summarizeSales(sales, from.value, to.value);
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
    loading ??= readJson('data/iris-grenoble-carte.geojson');
    const contours = await loading;
    if ($('market').hidden) return;
    if (!initialized) {
      index = createIrisIndex(contours)(state.market);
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
    initMap(contours, selectIris);
    $('atlas-data').hidden = false;
    $('atlas-status').textContent = '';
    updatePeriod();
  } catch {
    loading = undefined;
    showMarketError();
  }
}
