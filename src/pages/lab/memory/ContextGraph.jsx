import { useMemo, useState } from 'react';
import { indexMemories, neighbors, dotPrompt, parseDot } from './graph';
import './graph.css';

const slots = [[50, 14], [81, 32], [81, 68], [50, 86], [19, 68], [19, 32]];
const layouts = [[], [0], [0, 3], [0, 2, 4], [1, 2, 4, 5], [0, 1, 2, 4, 5], [0, 1, 2, 3, 4, 5]];
const countLabel = n => n === 1 ? '1 memory' : n + ' memories';

export function DotCapture({ data, save }) {
  const [input, setInput] = useState('');
  const [feedback, setFeedback] = useState('');
  const draft = parseDot(input);
  const duplicate = draft && data.notes.some(n => n.text === draft.text);
  return <details className="dot-capture">
    <summary>Paste from Dot</summary>
    <p>Ask Dot for a summary with this prompt. Paste the reply below and correct any names before saving. This is a manual import.</p>
    <pre>{dotPrompt}</pre>
    <button type="button" className="quiet" onClick={async () => {
      try {
        await navigator.clipboard.writeText(dotPrompt);
        setFeedback('Copied');
      } catch { setFeedback('Select and copy the prompt above.'); }
    }}>Copy prompt</button> <span role="status">{feedback}</span>
    <label>Review Dot’s reply<textarea rows={6} maxLength={3000} value={input} onChange={e => setInput(e.target.value)}
      placeholder={'Memory: I met Maya to plan a gallery walk.\nTopics: photos, travel\nPeople: Maya\nProjects: Gallery walk\nPlaces: Chicago'} /></label>
    {input && !draft && <p>Use the labels above. Include a memory up to 1,200 characters and one to five single-word topics.</p>}
    {draft && <p>{duplicate ? 'This memory already exists.' : 'Connect ' + [...draft.tags, ...draft.entities.map(e => e.name)].join(' · ')}</p>}
    <button disabled={!draft || duplicate} onClick={() => save({ ...data, notes: [
      { ...draft, id: crypto.randomUUID(), date: new Date().toISOString() }, ...data.notes,
    ] })}>Add to graph</button>
  </details>;
}

export default function ContextGraph({ notes }) {
  const index = useMemo(() => indexMemories(notes), [notes]);
  const [center, setCenter] = useState('');
  const [edge, setEdge] = useState('');
  const [page, setPage] = useState(0);
  const list = [...index.nodes.values()];
  const focus = index.nodes.get(center) ?? list[0];
  if (!focus) return <p>Save your first memory with two topics to draw a connection.</p>;
  const adjacent = neighbors(index, focus);
  const shown = adjacent.slice(page * 6, page * 6 + 6);
  const chosen = shown.find(node => node.id === edge);
  const evidence = chosen?.notes ?? focus.notes;
  function move(id, nextPage = 0) {
    setCenter(id);
    setEdge('');
    setPage(nextPage);
  }

  return <section className="context-map" aria-label="Context graph">
    <div className="mem-row map-head">
      <h2>Context graph</h2>
      <small>{countLabel(notes.length)} · {list.length} nodes</small>
    </div>
    <div className="map-frame">
      <div className="map-field">
        <div className="map-canvas">
          <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
            {shown.map((node, i) => {
              const [x, y] = slots[layouts[shown.length][i]];
              return <line key={node.id} x1="50" y1="50" x2={x} y2={y}
                stroke={node === chosen ? '#00734e' : '#90b7a9'}
                strokeWidth={Math.min(5, 1 + node.notes.length * 0.7)} vectorEffect="non-scaling-stroke"/>;
            })}
          </svg>
          <button className="map-node map-center" aria-label={'Show all memories for ' + focus.label}
            onClick={() => setEdge('')}><span>{focus.label}</span><small>{focus.type}</small></button>
          {shown.map((node, i) => {
            const [x, y] = slots[layouts[shown.length][i]];
            return <button key={node.id} className="map-node" style={{ left: x + '%', top: y + '%' }}
              title={node.label} aria-label={node.type + ' ' + node.label + ', ' + countLabel(node.notes.length)}
              aria-pressed={node === chosen} onClick={() => setEdge(node === chosen ? '' : node.id)}>
              <span>{node.label}</span><small>{node.type} · {node.notes.length}</small>
            </button>;
          })}
        </div>
        {adjacent.length > 6 && <div className="mem-row map-pages">
          <button className="quiet" disabled={!page} onClick={() => move(focus.id, page - 1)}>Previous</button>
          {page + 1} / {Math.ceil(adjacent.length / 6)}
          <button className="quiet" disabled={(page + 1) * 6 >= adjacent.length} onClick={() => move(focus.id, page + 1)}>Next</button>
        </div>}
      </div>
      <div className="map-panel">
        <label>Explore from<select value={focus.id} onChange={e => move(e.target.value)}>
          {list.map(n => <option key={n.id} value={n.id}>{n.label} · {n.type}</option>)}
        </select></label>
        <div aria-live="polite">
          <h3>{focus.label}{chosen && ' ↔ ' + chosen.label}</h3>
          <p>{chosen ? countLabel(evidence.length) + ' mentioning both.' : adjacent.length
            ? 'Tap a connected node to see the shared memories. Thicker lines mean more shared notes.'
            : 'No shared memories yet. Add another topic to a new note about this node.'}</p>
          {chosen && <button onClick={() => move(chosen.id)}>Explore {chosen.label} →</button>}
        </div>
        <div className="map-evidence" tabIndex={0} aria-label="Source memories" role="region" key={focus.id + edge}>
          {evidence.map(n => <article key={n.id}>
            <small>{n.kind}{n.date && ' · ' + new Date(n.date).toLocaleDateString()}</small>
            <p>{n.text}</p>
            {n.chose && <b>{n.chose} over {n.over}</b>}
          </article>)}
        </div>
      </div>
    </div>
  </section>;
}
