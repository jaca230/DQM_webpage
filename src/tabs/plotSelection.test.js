import { plotTree, matchingPlots, compatibleSelection, commonValue, plotTitle } from './plotSelection';
const targets = [
  { id: 'a', kind: 'histogram', name: 'PulseIntegrals/hdsoc/module-0/channel-0/pulse_integral', configuration: { bins: 120 } },
  { id: 'b', kind: 'histogram', name: 'PulseIntegrals/hdsoc/module-0/channel-1/pulse_integral', configuration: { bins: 64 } },
  { id: 'c', kind: 'histogram', name: 'PulseIntegrals/sampic/global/pulse_integral', configuration: { bins: 120 } },
  { id: 'd', kind: 'atar', name: 'noise', configuration: { 'long-window-seconds': 120 } },
];
test('path prefix selects an exact detector subtree', () => {
  const matches=matchingPlots(targets,'PulseIntegrals/hdsoc');
  expect(matches.map(target=>target.id)).toEqual(['a','b']);
  const tree=plotTree(matches);
  expect(tree.children.get('PulseIntegrals').children.get('hdsoc').ids).toEqual(['a','b']);
});
test('descriptive detector names are searchable',()=>{
  expect(plotTitle(targets[3])).toBe('SAMPIC ATAR Noise RMS');
  expect(matchingPlots(targets,'SAMPIC noise')).toEqual([targets[3]]);
});
test('same type supports mixed-value editing, while incompatible plots do not',()=>{
  expect(compatibleSelection(targets.slice(0,3))).toBe(true);
  expect(commonValue(targets.slice(0,2),'bins')).toBeUndefined();
  expect(compatibleSelection(targets)).toBe(false);
});

test('SAMPIC module IDs are grouped by crate/FEB and old prefixes remain searchable',()=>{
  const plot={id:'feb',kind:'histogram',name:'PulseIntegrals/sampic/module-4/submodule-2/channel-3/pulse_integral',configuration:{bins:120}};
  const tree=plotTree([plot]);
  expect(tree.children.get('PulseIntegrals').children.get('sampic').children.get('crate-1').children.get('feb-0').ids).toEqual(['feb']);
  expect(matchingPlots([plot],'PulseIntegrals/sampic/feb0')).toEqual([plot]);
  expect(matchingPlots([plot],'PulseIntegrals/sampic/module-4')).toEqual([plot]);
});
