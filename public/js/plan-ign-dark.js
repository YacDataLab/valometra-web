const BACKGROUND = '#101923';
const URBAN = '#1B2A34';

function fillColor(source, id) {
  if (source === 'fond_opaque') return BACKGROUND;
  if (source.startsWith('hydro')) return '#17384B';
  if (source.startsWith('ocs_vegetation') || /vert|bois|parc/.test(id)) return '#20382F';
  if (source === 'bati_surf') return '#304652';
  if (source === 'routier_surf') return '#344653';
  return URBAN;
}

function lineColor(source, id) {
  if (source.startsWith('hydro')) return '#47718A';
  if (source.startsWith('ferre')) return '#78838E';
  if (source.startsWith('routier')) {
    if (id.includes('filet extérieur')) return BACKGROUND;
    return /autoroute|principale|regionale/.test(id) ? '#607987' : '#344653';
  }
  if (source.startsWith('bati')) return '#455C68';
  return '#334853';
}

// Seule la peinture change. Géométries, filtres, symboles et plages de zoom restent ceux de l’IGN.
export function darkenIgnStyle(style) {
  const layers = style.layers.map(layer => {
    const source = layer['source-layer'] ?? '';
    const id = layer.id.toLowerCase();
    const paint = { ...layer.paint };
    if (layer.type === 'fill') {
      if (paint['fill-color'] !== undefined) paint['fill-color'] = fillColor(source, id);
      if (paint['fill-outline-color'] !== undefined) paint['fill-outline-color'] = '#344653';
    }
    if (layer.type === 'line' && paint['line-color'] !== undefined)
      paint['line-color'] = lineColor(source, id);
    if (layer.type === 'symbol' && layer.layout?.['text-field']) {
      paint['text-color'] = source.includes('hydro')
        ? '#A7D0E0'
        : source.includes('ocs')
          ? '#B8D7BD'
          : source.includes('localite')
            ? '#E6EEF2'
            : '#C7D7E0';
      paint['text-halo-color'] = BACKGROUND;
      paint['text-halo-width'] = 1.15;
    }
    return { ...layer, paint };
  });
  return {
    ...style,
    layers: [
      { id: 'valometra-background', type: 'background', paint: { 'background-color': BACKGROUND } },
      ...layers.filter(layer => layer.type !== 'symbol'),
      ...layers.filter(layer => layer.type === 'symbol'),
    ],
  };
}
