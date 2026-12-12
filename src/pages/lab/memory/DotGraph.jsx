import { useState } from 'react';
import { maxGraphSize, readGraph, removeNode, trace } from './directedGraph.js';
import './dotGraph.css';

function ImportGraph({ graph, onSave }) {
  const [input, setInput] = useState('');
  const [warning, setWarning] = useState('');
  let draft, error;
  if (input.trim()) {
    try { draft = readGraph(input); } catch (e) { error = e.message; }
  }

  async function loadFile(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    setInput('');
    try {
      if (file.size > maxGraphSize) return setWarning('Keep the file under 64 KB.');
      setWarning('');
      setInput(await file.text());
    } catch { setWarning('Unable to read that file. Try pasting JSON instead.'); }
  }

  return <details className="dot-capture" open={!graph}>
    <summary>{graph ? 'Restore from JSON' : 'Import a Dot graph'}</summary>
    <p>Choose a version 1 export or paste it from Messages. Check the IDs and sources before saving. This affects only the Dot graph.</p>
    <label>JSON file<input type="file" accept=".json,application/json" onChange={loadFile}/></label>
    <label>Graph JSON<textarea rows={5} value={input} maxLength={maxGraphSize + 1}
      spellCheck={false} autoCorrect="off" onChange={e => { setWarning(''); setInput(e.target.value); }}/></label>
    {(warning || error) && <p role="alert">{warning || error}</p>}
    {draft && <p>{draft.nodes.length} nodes · {draft.edges.length} sourced relationships</p>}
    <button disabled={!draft} onClick={() => {
      if (!graph || window.confirm('Replace this Dot graph? Any changes since the export will be lost.')) onSave(draft);
    }}>{graph ? 'Replace Dot graph' : 'Save Dot graph'}</button>
  </details>;
}

function Explorer({ graph, onSave }) {
  const { nodes, edges } = graph;
  const types = new Map(nodes);
  const initial = type => nodes.find(n => n[1] === type)?.[0];
  const [from, setFrom] = useState(initial('person') || nodes[0]?.[0]);
  const [to, setTo] = useState(initial('decision') || nodes.at(-1)?.[0]);
  const route = trace(graph, from, to);
  const related = edges.filter(([a, , b]) => a === from || b === from);
  const options = nodes.map(([id]) => <option key={id} value={id}>{id}</option>);
  function node(id) {
    return <button className="path-node" onClick={() => setFrom(id)}>
      <span>{types.get(id)}</span>{id}
    </button>;
  }
  return <>
    <div className="mem-row">
      <h2>Dot graph</h2>
      <small>{nodes.length} nodes · {edges.length} relationships</small>
    </div>
    <p>Follow the arrows to trace a source. Tap a node to explore its other connections.</p>
    {!!nodes.length && <>
      <div className="mem-pair">
        <label>From<select aria-label="From" value={from} onChange={e => setFrom(e.target.value)}>{options}</select></label>
        <label>To<select aria-label="To" value={to} onChange={e => setTo(e.target.value)}>{options}</select></label>
      </div>
      <div className="dot-layout">
        <div className="dot-route" aria-label="Directed path" role="region" aria-live="polite">
          {node(from)}
          {route?.map(([, label, id, source]) => <div key={id}>
            <div className="path-line">
              <b>{label.replaceAll('_', ' ')}</b>
              <small>{source}</small>
            </div>
            {node(id)}
          </div>)}
          {!route && <><p>No directed path in this export.</p>{node(to)}</>}
        </div>
        <div className="dot-relations">
          <h3>{from}</h3>
          <small>{related.length} direct connections</small>
          {related.map(([a, label, b, source]) =>
            <button key={JSON.stringify([a, label, b, source])} className="quiet"
              onClick={() => { setFrom(a); setTo(b); }}>
              <span>{a === from ? '→' : '←'} {label.replaceAll('_', ' ')}</span>
              <b>{a === from ? b : a}</b>
              <small>Source · {source}</small>
            </button>)}
          <button className="quiet" onClick={() => {
            if (window.confirm(`Delete ${from} and its ${related.length} connections? External copies remain.`))
              onSave(removeNode(graph, from));
          }}>Delete node</button>
        </div>
      </div>
    </>}
    <p>Exports contain IDs, types, labels and source references in plain text. They exclude your notes and vault credentials.</p>
    <a download="parm-dot-graph.json" href={'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(graph))}>Export Dot graph</a>
  </>;
}

export default function DotGraph({ graph, onSave }) {
  return <section className="dot-graph">
    {graph && <Explorer graph={graph} onSave={onSave}/>}
    <ImportGraph graph={graph} onSave={onSave}/>
  </section>;
}
