import { $ } from './dom.js';

const TILES =
  'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&FORMAT=image/png&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}';
let map, leafletPromise, selected, preview, tooltip;
const shapes = new Map();

export function loadLeaflet() {
  leafletPromise ??= Promise.all([
    loadAsset('link', { rel: 'stylesheet', href: 'vendor/leaflet/leaflet.css' }),
    loadAsset('script', { src: 'vendor/leaflet/leaflet.js' }),
  ]).catch(error => {
    leafletPromise = undefined;
    throw error;
  });
  return leafletPromise;
}

function loadAsset(tag, attributes) {
  const selector = attributes.href
    ? 'link[href="vendor/leaflet/leaflet.css"]'
    : 'script[src="vendor/leaflet/leaflet.js"]';
  const existing = document.head.querySelector(selector);
  if (existing?.dataset.loaded === 'true') return Promise.resolve();
  return new Promise((resolve, reject) => {
    const element = existing ?? Object.assign(document.createElement(tag), attributes);
    element.addEventListener(
      'load',
      () => {
        element.dataset.loaded = 'true';
        resolve();
      },
      { once: true },
    );
    element.addEventListener(
      'error',
      () => {
        element.remove();
        reject(new Error('Leaflet indisponible.'));
      },
      { once: true },
    );
    if (!existing) document.head.append(element);
  });
}

function styleShape(code, active = false) {
  const shape = shapes.get(code);
  if (!shape) return;
  const pressed = code === selected;
  shape.setStyle({
    fill: true,
    fillOpacity: pressed ? 0.18 : active ? 0.09 : 0,
    color: pressed ? '#0891B2' : active ? '#0E7490' : '#475569',
    opacity: pressed ? 1 : active ? 0.95 : 0.65,
    weight: pressed ? 2.8 : active ? 2 : 1.3,
    fillColor: '#67E8F9',
  });
  shape.getElement()?.setAttribute('aria-pressed', String(pressed));
}

function closePreview() {
  if (!preview) return;
  tooltip.remove();
  styleShape(preview.feature.properties.CODE_IRIS);
  preview = undefined;
}

export function highlightIris(code) {
  closePreview();
  const previous = selected;
  selected = code;
  styleShape(previous);
  styleShape(code);
  shapes.get(code)?.bringToFront();
}

export function focusIris(code) {
  shapes.get(code)?.getElement()?.focus({ preventScroll: true });
}

export function initMap(contours, onSelect, previewContent) {
  if (map) {
    map.invalidateSize({ pan: false });
    return;
  }
  map = L.map('market-map', { scrollWheelZoom: true, zoomControl: false, zoomSnap: 0.25 });
  L.control.zoom({ position: 'topright' }).addTo(map);
  tooltip = L.tooltip({
    direction: 'auto',
    offset: [8, 0],
    opacity: 1,
    className: 'atlas-preview',
  });
  map.on('movestart', closePreview);
  const tiles = L.tileLayer(TILES, {
    maxZoom: 19,
    attribution:
      '© <a href="https://www.ign.fr/" target="_blank" rel="noopener">IGN</a> · Plan IGN',
  }).addTo(map);
  const districts = L.geoJSON(contours, { style: { fill: true, fillOpacity: 0 } }).addTo(map);
  const bounds = districts.getBounds();
  const drawer = document.querySelector('.market-drawer');
  const mobile = matchMedia('(max-width: 720px)').matches;
  const padding = mobile
    ? [0, Math.round(map.getContainer().clientHeight * 0.46)]
    : [drawer.offsetWidth + 18, 0];
  map.fitBounds(bounds.pad(0.08), {
    animate: false,
    maxZoom: 15,
    paddingTopLeft: mobile ? [0, 0] : padding,
    paddingBottomRight: mobile ? padding : [0, 0],
  });
  map.setMaxBounds(map.getBounds().extend(bounds.pad(0.35)));
  map.setMinZoom(map.getZoom());

  districts.eachLayer(shape => {
    const code = shape.feature.properties.CODE_IRIS;
    shapes.set(code, shape);
    const path = shape.getElement();
    path.setAttribute('tabindex', '0');
    path.setAttribute('role', 'button');
    path.setAttribute('aria-label', 'Secteur ' + code);
    const show = position => {
      if (preview !== shape) closePreview();
      preview = shape;
      styleShape(code, true);
      tooltip.setContent(previewContent(code));
      tooltip.setLatLng(position ?? shape.getCenter()).addTo(map);
    };
    shape.on('click', event => {
      onSelect(code);
      if (matchMedia('(hover: none)').matches) show(event.latlng);
    });
    shape.on('mouseover', event => {
      if (matchMedia('(any-hover: hover)').matches) show(event.latlng);
    });
    shape.on('mouseout', () => {
      if (preview === shape && matchMedia('(any-hover: hover)').matches) closePreview();
    });
    path.addEventListener('focus', () => {
      if (path.matches(':focus-visible')) show();
    });
    path.addEventListener('blur', () => {
      if (preview === shape) closePreview();
    });
    path.addEventListener('keydown', event => {
      if (event.key === 'Escape') closePreview();
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      event.stopPropagation();
      shape.fire('click');
    });
    styleShape(code);
  });

  let failedTiles = false;
  tiles.on('loading', () => {
    failedTiles = false;
  });
  tiles.on('tileerror', () => {
    failedTiles = true;
    $('atlas-tiles-status').hidden = false;
  });
  tiles.on('load', () => {
    $('atlas-tiles-status').hidden = !failedTiles;
  });
}
