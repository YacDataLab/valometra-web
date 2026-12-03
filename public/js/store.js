import { createIrisIndex } from './market-iris.js';

// État partagé entre les modules de l'application et accès aux données.
// `lastInputs` et `lastPrediction` : entrées et résultat de la dernière estimation affichée.
export const state = { metadata: null, market: [], lastInputs: null, lastPrediction: null };

export function readJson(path, options) {
  return fetch(path, options).then(response => {
    if (!response.ok) throw new Error('Données indisponibles.');
    return response.json();
  });
}

// Le fichier stocke les colonnes une fois, puis les valeurs de chaque vente : plus léger à transférer.
// Chaque vente redevient un objet, pour le reste de l'application.
export function decodeMarket({ columns, rows }) {
  return rows.map(values => Object.fromEntries(columns.map((column, i) => [column, values[i]])));
}

let marketPromise;
// Les ventes ne sont chargées qu'au premier usage (marché ou comparables d'une estimation).
export function loadMarket() {
  marketPromise ??= readJson('data/market.json')
    .then(data => {
      state.market = decodeMarket(data);
    })
    .catch(error => {
      marketPromise = undefined;
      throw error;
    });
  return marketPromise;
}

let sectorsPromise;

export function loadMarketSectors() {
  sectorsPromise ??= Promise.all([loadMarket(), readJson('data/iris-grenoble-carte.geojson')])
    .then(([, contours]) => ({ contours, index: createIrisIndex(contours)(state.market) }))
    .catch(error => {
      sectorsPromise = undefined;
      throw error;
    });
  return sectorsPromise;
}

export function loadDvfMarket(from, to, sector, signal) {
  const query = new URLSearchParams({ from, to });
  if (sector) query.set('sector', sector);
  return readJson('/api/dvf/' + (sector ? 'sector' : 'grenoble') + '?' + query, { signal });
}
