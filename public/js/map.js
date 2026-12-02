import { $ } from './dom.js';

const DARK_STYLE = 'https://tiles.openfreemap.org/styles/dark';
const MAPLIBRE = 'https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.1/dist/';
const LEAFLET_ADAPTER =
  'https://cdn.jsdelivr.net/npm/@maplibre/maplibre-gl-leaflet@0.1.4/leaflet-maplibre-gl.js';
const DARK_PAINT = [
  ['background', 'background-color', '#101923'],
  ['water', 'fill-color', '#122433'],
  ['landuse_residential', 'fill-color', '#1B2A34'],
  ['landuse_residential', 'fill-opacity', 1],
  ['building', 'fill-color', '#293B47'],
  ['building', 'fill-outline-color', '#3C505D'],
  ['highway_minor', 'line-color', '#344653'],
  ['highway_major_inner', 'line-color', '#607987'],
  ['highway_major_subtle', 'line-color', '#607987'],
  ['highway_motorway_inner', 'line-color', '#67838F'],
  ['highway_motorway_subtle', 'line-color', '#67838F'],
  ['highway_name_other', 'text-color', '#B4C7D0'],
  ['highway_name_other', 'text-halo-color', '#101923'],
  ['highway_name_motorway', 'text-color', '#C6D9E1'],
  ['water_name', 'text-color', '#9ABFCC'],
  ['water_name', 'text-halo-color', '#101923'],
];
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
  const asset = attributes.href ? 'href' : 'src';
  const selector = tag + '[' + asset + '="' + attributes[asset] + '"]';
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
        reject(new Error('Ressource cartographique indisponible.'));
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
    fillOpacity: pressed ? 0.32 : active ? 0.22 : 0,
    color: pressed ? '#B6F3E5' : active ? '#8CE0CE' : '#638394',
    opacity: pressed ? 1 : active ? 0.95 : 0.65,
    weight: pressed ? 2.8 : active ? 2 : 1.3,
    fillColor: pressed ? '#226B78' : '#287D75',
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

async function addDarkBasemap() {
  const status = $('atlas-tiles-status');
  const container = map.getContainer();
  try {
    await Promise.all([
      loadAsset('link', {
        rel: 'stylesheet',
        href: MAPLIBRE + 'maplibre-gl.css',
        crossOrigin: 'anonymous',
        integrity: 'sha384-uTttxo/aOKbdE5RlD/SPzSDoDmNvGlUYPjONi2MN/b7c9HPSvW07OIuyP7uL6jxK',
      }),
      loadAsset('script', {
        src: MAPLIBRE + 'maplibre-gl.js',
        crossOrigin: 'anonymous',
        integrity: 'sha384-nXMl9YiLoSG5KBPTFgvxVuIqQQcqIvo0bFrvoEaGJC6r7IibIzF1S36Zbf/sKBtL',
      }),
    ]);
    await loadAsset('script', {
      src: LEAFLET_ADAPTER,
      crossOrigin: 'anonymous',
      integrity: 'sha384-tXYNKOHx4T02jMP7YYCtBxPIv1B5gaA5mcVPBzqMp6d7VzWzxJgI2aWF/nJLrQdS',
    });
    const vector = L.maplibreGL({ style: DARK_STYLE, interactive: false });
    vector.addTo(map);
    const renderer = vector.getMaplibreMap();
    renderer.on('style.load', () => {
      for (const [layer, property, value] of DARK_PAINT)
        if (renderer.getLayer(layer)) renderer.setPaintProperty(layer, property, value);
      for (const { id } of renderer.getStyle().layers) {
        if (!id.startsWith('place_')) continue;
        renderer.setPaintProperty(id, 'text-color', '#C2D3DB');
        renderer.setPaintProperty(id, 'text-halo-color', '#101923');
      }
    });
    renderer.on('error', () => {
      status.hidden = false;
    });
    renderer.on('movestart', () => {
      delete container.dataset.basemap;
    });
    renderer.on('idle', () => {
      if (renderer.getStyle()?.layers && renderer.areTilesLoaded()) {
        container.dataset.basemap = 'ready';
      }
    });
  } catch {
    status.hidden = false;
  }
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

  void addDarkBasemap();
}
