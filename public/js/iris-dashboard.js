import { $ } from './dom.js';
import { frDate, money, num } from './format.js';
import { highlightIris } from './map.js';
import { irisKpis, MIN_IRIS_SALES } from './market-iris.js';

const picker = $('iris-picker');
const detail = $('iris-summary');
const heading = $('iris-heading');
let selectedIrisCode = '';
let stats = new Map();
let codes = [];
let period = [];

export function setIrisDashboard(active, coverage) {
  $('iris-dashboard').hidden = !active;
  if (!active) {
    selectedIrisCode = '';
    detail.hidden = true;
    return;
  }
  period = coverage;
  $('iris-load-status').textContent = 'Chargement des zones IRIS…';
}

function renderSelection() {
  picker.value = selectedIrisCode;
  highlightIris(selectedIrisCode);
  detail.hidden = !selectedIrisCode;
  $('iris-load-status').textContent = selectedIrisCode
    ? ''
    : 'Sélectionnez un IRIS sur la carte ou dans la liste.';
  if (!selectedIrisCode) return;

  const { irisCode, periodStart, periodEnd, saleCount, medianPricePerM2, status, sourceLabel } =
    irisKpis(selectedIrisCode, stats, period);
  heading.textContent = 'IRIS ' + irisCode;
  $('iris-period').textContent = periodStart
    ? 'Du ' + frDate(periodStart) + ' au ' + frDate(periodEnd)
    : 'Aucune période couverte par ces filtres';
  $('iris-count').textContent = num(saleCount);
  $('iris-median').textContent = medianPricePerM2 === null ? '—' : money(medianPricePerM2) + '/m²';
  $('iris-result-status').textContent =
    status === 'empty'
      ? 'Aucune vente disponible.'
      : 'Échantillon insuffisant. La médiane s’affiche à partir de ' + MIN_IRIS_SALES + ' ventes.';
  $('iris-result-status').hidden = status === 'ready';
  $('iris-source-label').textContent = sourceLabel;
}

function select(code) {
  if (!codes.includes(code) && code !== '') return;
  selectedIrisCode = code;
  renderSelection();
}

export const irisView = {
  select,
  ready(nextCodes, nextStats) {
    stats = nextStats;
    if (picker.disabled || codes.join() !== nextCodes.join()) {
      picker.replaceChildren(
        new Option('Sélectionner un IRIS', ''),
        ...nextCodes.map(code => new Option('IRIS ' + code, code)),
      );
    }
    codes = nextCodes;
    picker.disabled = false;
    if (!codes.includes(selectedIrisCode)) selectedIrisCode = '';
    renderSelection();
    $('market-iris-rows').replaceChildren(
      ...codes.map(code => {
        const { count = 0, median = null } = stats.get(code) ?? {};
        const row = document.createElement('tr');
        const label = document.createElement('th');
        label.scope = 'row';
        label.textContent = code;
        row.append(label);
        row.insertCell().textContent = num(count);
        row.insertCell().textContent =
          median === null ? 'Données insuffisantes' : money(median) + '/m²';
        return row;
      }),
    );
    $('market-iris-details').hidden = false;
  },
  error() {
    detail.hidden = true;
    picker.disabled = true;
    $('market-iris-details').hidden = true;
    $('iris-load-status').textContent =
      'Données IRIS indisponibles. Changez de mode de carte puis réessayez.';
  },
};

picker.addEventListener('change', () => select(picker.value));
$('iris-close').addEventListener('click', () => {
  select('');
  picker.focus();
});
