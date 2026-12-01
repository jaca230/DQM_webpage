import React, { useEffect, useMemo, useRef, useState } from 'react';
import { matchingPlots, plotTitle, plotTree } from './plotSelection';
function GroupCheckbox({ checked, partial, ...props }) {
  const input = useRef(null);
  useEffect(() => { if (input.current) input.current.indeterminate = partial; }, [partial]);
  return <input {...props} ref={input} type="checkbox" checked={checked} />;
}
function Branch({ node, selected, onToggle, level, searching }) {
  const [open, setOpen] = useState(level < 2);
  const count = node.ids.filter(id => selected.has(id)).length;
  const children = [...node.children.values()].sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
  useEffect(() => { setOpen(searching || level < 2); }, [searching, level]);
  const expanded = open;
  const label = node.target?.kind === 'atar' ? plotTitle(node.target) : node.label;
  const selectionLabel = node.target ? plotTitle(node.target) : label;
  return <li>
    <div className={`plot-tree-row ${node.target ? 'plot-tree-leaf' : 'plot-tree-group'}`}>
      {children.length ? <button type="button" className="plot-tree-toggle" aria-label={`${expanded ? 'Collapse' : 'Expand'} ${node.label}`} aria-expanded={expanded} onClick={() => setOpen(!expanded)}>{expanded ? '▾' : '▸'}</button> : <span className="plot-tree-toggle" />}
      <label title={node.target ? node.target.name : node.path}>
        <GroupCheckbox aria-label={`Select ${selectionLabel}`} checked={count === node.ids.length} partial={count > 0 && count < node.ids.length} onChange={() => onToggle(node.ids, count !== node.ids.length)} />
        <span>{label}</span><small>{node.ids.length === 1 ? '' : `${count}/${node.ids.length}`}</small>
      </label>
    </div>
    {children.length > 0 && expanded && <ul>{children.map(child => <Branch key={child.path} node={child} selected={selected} onToggle={onToggle} level={level + 1} searching={searching} />)}</ul>}
  </li>;
}
export default function PlotGroupSelector({ targets, selected, onChange }) {
  const [search, setSearch] = useState('');
  const matches = useMemo(() => matchingPlots(targets, search), [targets, search]);
  const tree = useMemo(() => plotTree(matches), [matches]);
  const selection = new Set(selected);
  const toggle = (ids, add) => {
    const next = new Set(selected);
    ids.forEach(id => add ? next.add(id) : next.delete(id)); onChange([...next]);
  };
  return <div className="plot-selector">
    <label className="plot-search">Find plots or groups<input type="search" placeholder="PulseIntegrals/hdsoc, SAMPIC noise, module-0…" value={search} onChange={event => setSearch(event.target.value)} /></label>
    <div className="plot-selection-tools"><span>{matches.length} shown · {selected.length} selected</span>
      <button type="button" disabled={!matches.length} onClick={() => toggle(matches.map(target => target.id), true)}>Select shown</button>
      <button type="button" disabled={!selected.length} onClick={() => onChange([])}>Clear selection</button></div>
    <ul className="plot-tree" aria-label="Plot groups">{[...tree.children.values()].map(node => <Branch key={node.path} node={node} selected={selection} onToggle={toggle} level={0} searching={Boolean(search.trim())} />)}</ul>
    {!matches.length && <p className="plot-empty">No matching plots.</p>}
  </div>;
}
