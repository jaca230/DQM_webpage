const detectorNames = { sampic: 'SAMPIC', hdsoc: 'HDSoC', wfd5: 'WFD5', musip: 'MuSiP' };
const atarNames = { noise: 'Noise RMS', baseline: 'Baseline', occupancy: 'Occupancy', 'hits-per-event': 'Hit multiplicity', persistence: 'Waveform persistence', 'amplitude-by-channel': 'Amplitude by channel', 'charge-vs-amplitude': 'Charge versus amplitude' };
export function plotPath(target) {
  const path = target.path || (target.kind === 'atar' ? `ATAR/SAMPIC/${target.name}` : target.name);
  // Online SAMPIC module IDs are crate * 4 + FEB; preserve the source name as
  // an additional search key while displaying the actual hardware hierarchy.
  return path.replace(/^(PulseIntegrals\/sampic)\/module-(\d+)/, (_, family, module) => `${family}/crate-${Math.floor(Number(module) / 4)}/feb-${Number(module) % 4}`)
    .replace(/(PulseIntegrals\/sampic.*)\/submodule-(\d+)/, '$1/sampic-$2');
}
export function plotTitle(target) {
  if (target.kind === 'atar') return `SAMPIC ATAR ${atarNames[target.name] || target.name.replaceAll('-', ' ')}`;
  return target.label || target.name;
}
export function configurationType(target) {
  if (!target.configuration) return '';
  return `${target['configuration-type'] || target.kind}:${Object.keys(target.configuration).sort().join(',')}`;
}
export function compatibleSelection(targets) {
  return targets.length > 0 && targets.every(target => configurationType(target) && configurationType(target) === configurationType(targets[0]));
}
export function commonValue(targets, key) {
  if (!targets.length) return undefined;
  const value = targets[0].configuration?.[key];
  return targets.every(target => Object.is(target.configuration?.[key], value)) ? value : undefined;
}
export function matchingPlots(targets, search) {
  const terms = search.trim().toLowerCase().replace(/^pulseintegral\//, 'pulseintegrals/').split(/\s+/).filter(Boolean);
  return targets.filter(target => {
    const path = plotPath(target);
    const aliases = path.replace(/\/crate-\d+/, '').replace(/(feb|crate|sampic)-(\d+)/g, '$1$2');
    const text = `${path} ${aliases} ${plotTitle(target)} ${target.name}`.toLowerCase();
    return terms.every(term => text.includes(term));
  });
}
export function groupLabel(segment) {
  if (segment === 'PulseIntegrals') return 'Pulse integrals';
  if (segment === 'ATAR') return 'ATAR monitors';
  if (segment === 'global') return 'Global';
  if (/^feb-/.test(segment)) return segment.replace('feb-', 'FEB ');
  if (/^sampic-/.test(segment)) return segment.replace('sampic-', 'SAMPIC ');
  if (/^crate-/.test(segment)) return segment.replace('crate-', 'Crate ');
  return detectorNames[segment] || segment.replace(/^(module|submodule|channel)-/, (_, name) => `${name[0].toUpperCase()}${name.slice(1)} `);
}
export function plotTree(targets) {
  const root = { path: '', children: new Map(), ids: [] };
  for (const target of targets) {
    const segments = plotPath(target).split('/').filter(Boolean);
    if (segments.at(-1) === 'pulse_integral') segments.pop();
    let node = root;
    for (const segment of segments) {
      node.ids.push(target.id);
      const path = node.path ? `${node.path}/${segment}` : segment;
      if (!node.children.has(segment)) node.children.set(segment, { path, label: groupLabel(segment), children: new Map(), ids: [] });
      node = node.children.get(segment);
    }
    node.ids.push(target.id); node.target = target;
  }
  return root;
}
