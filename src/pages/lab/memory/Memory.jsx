import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../../contexts/useAuth';
import { forget, predict, priorities, related, snapshot, topics } from './model';
import { unlock } from './vault';
import { localInbox, pull } from './inbox';
import './memory.css';
import DotGraph from './DotGraph';
import synthetic from './synthetic.json';
import ContextGraph, { DotCapture } from './ContextGraph';

const example = {
  dotGraph: synthetic,
  notes: [
    { id: '1', entities: [{ type: 'Project', name: 'Archive' }], text: 'Kept the Archive project photos on my laptop instead of using instant cloud sync.', kind: 'Decision', tags: ['photos', 'storage'], chose: 'Privacy', over: 'Speed' },
    { id: '2', text: 'Tested a local index for screenshots.', kind: 'Idea', tags: ['storage', 'search'] },
    { id: '3', entities: [{ type: 'Person', name: 'Maya' }, { type: 'Place', name: 'Chicago' }], text: 'Maya and I delayed photo search for our Chicago trip until we could remove location metadata.', kind: 'Decision', tags: ['photos', 'search'], chose: 'Privacy', over: 'Speed' },
  ], trials: [],
};

function Capture({ twin, data, save, demo }) {
  const [tags, setTags] = useState(demo ? 'photos' : '');
  const [choice, setChoice] = useState(true);
  const [options, setOptions] = useState(priorities.slice(0, 2));
  const keys = topics(tags);
  const matches = related(data.notes, keys);
  function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const text = fields.get('text').trim();
    if (!text || !keys.length) return;
    const entry = { text, tags: keys, id: crypto.randomUUID(), date: new Date().toISOString() };
    if (twin) {
      const trial = { ...entry, options, ...predict(data.notes, keys, options) };
      save({ ...data, trials: [trial, ...data.trials] });
    } else {
      const note = { ...entry, kind: fields.get('kind') };
      if (choice) [note.chose, note.over] = options;
      save({ ...data, notes: [note, ...data.notes] });
    }
  }
  return <form onSubmit={submit}>
    <h2>{twin ? 'Test a decision' : 'Add a memory'}</h2>
    {!twin && <label>Source<select name="kind" onChange={e => setChoice(e.target.value === 'Decision')}>
      {['Decision', 'Idea', 'Conversation', 'Link', 'Document excerpt', 'Photo caption', 'Screenshot text', 'Voice transcript'].map(k => <option key={k}>{k}</option>)}
    </select></label>}
    <label>{twin ? 'What are you deciding?' : 'What should you remember?'}
      <textarea name="text" required maxLength={1200} rows={3}
        defaultValue={demo && twin ? 'Should I wait for on-device photo tagging or use instant cloud tagging?' : ''}
        placeholder={twin ? 'Describe the tradeoff without your answer.' : 'I chose a local photo archive over instant sync.'} />
    </label>
    <label>Topics · up to 10 words<input required maxLength={160} value={tags} placeholder="photos, storage" onChange={e => setTags(e.target.value)} /></label>
    {choice && <div className="mem-pair">{options.map((value, i) =>
      <label key={i}>{twin ? ['Priority A', 'Priority B'][i] : ['I chose', 'Over'][i]}
        <select value={value} onChange={e => setOptions(options.map((v, n) => n === i ? e.target.value : v))}>
          {priorities.map(p => <option key={p}>{p}</option>)}
        </select>
      </label>)}</div>}
    <button disabled={!keys.length || (choice && options[0] === options[1])}>{twin ? 'Lock prediction' : 'Save memory'}</button>
    {!twin && matches.length > 0 && <aside><strong>Related memories</strong>
      {matches.slice(0, 3).map(({ note, shared }) => <p key={note.id}>{shared.join(' · ')} — {note.text}</p>)}</aside>}
  </form>;
}

function Library({ notes, save, data }) {
  const [filter, setFilter] = useState('');
  const [selected, setSelected] = useState([]);
  const tags = [...new Set(notes.flatMap(n => n.tags))];
  const entries = notes.filter(n => selected.includes(n.id));
  const pack = snapshot(entries);
  return <section>
    <h2>Memory library · {notes.length}</h2>
    <p>Filter by topic or select notes to share.</p>
    <div className="mem-tags">{['', ...tags].map(t =>
      <button key={t} aria-pressed={filter === t} onClick={() => setFilter(t)}>
        {t ? t + ' · ' + notes.filter(n => n.tags.includes(t)).length : 'All'}
      </button>)}</div>
    <div className="mem-tree">{notes.filter(n => !filter || n.tags.includes(filter)).map(n =>
      <article key={n.id}>
        <small>{n.kind} {n.date && new Date(n.date).toLocaleDateString()} · {n.tags.join(' / ')}</small>
        <p>{n.text}</p>
        {n.entities?.map((e, i) => <div key={i}>{e.type} · {e.name}</div>)}
        {n.chose && <strong>{n.chose} over {n.over}</strong>}
        <div className="mem-row">
          <label><input type="checkbox" checked={selected.includes(n.id)} onChange={e =>
            setSelected(e.target.checked ? [...selected, n.id] : selected.filter(id => id !== n.id))}/> Include in snapshot</label>
          <button className="quiet" onClick={() => {
            if (window.confirm('Forget this memory and remove tests based on it? Exported copies are unaffected.')) save(forget(data, n.id));
          }}>Forget</button>
        </div>
      </article>)}</div>
    <h2>ChatGPT &amp; OpenClaw</h2>
    <p>Select specific memories above. Review the complete file before sharing. Copies stay outside this vault.</p>
    {entries.length > 0 && <>
      <pre>{pack}</pre>
      <a download="parm-context.json" href={'data:application/json;charset=utf-8,' + encodeURIComponent(pack)}>Download {entries.length} selected</a>
      <p>Attach the file to ChatGPT or point the OpenClaw reader at it. Try “Which tradeoffs have I made before? Cite the entries.”</p>
    </>}
  </section>;
}

function Trials({ data, save }) {
  const scored = data.trials.filter(t => t.actual && t.guess);
  const resolved = data.trials.filter(t => t.actual);
  function resolve(t, actual) {
    const note = { id: t.id, date: new Date().toISOString(), text: t.text, tags: t.tags,
      kind: 'Decision', chose: actual, over: t.options.find(p => p !== actual) };
    save({ ...data, notes: [note, ...data.notes], trials: data.trials.map(row => row.id === t.id ? { ...t, actual } : row) });
  }
  return <section>
    <h2>Decision journal</h2>
    <p>{scored.filter(t => t.guess === t.actual).length} correct out of {scored.length} predictions · {resolved.length - scored.length} abstentions</p>
    <p>Choose independently. Your answer becomes a memory. Predictions stay hidden until then.</p>
    {data.trials.map(t => <article key={t.id}>
      <small>{new Date(t.date).toLocaleString()} · {t.tags.join(' / ')}</small>
      <p>{t.text}</p>
      {t.actual ? <>
        <strong>You chose {t.actual} · {t.guess ? 'Predicted ' + t.guess : 'Abstained'}</strong>
        <p>{t.options.map((p, i) => p + ' ' + t.scores[i]).join(' · ')} — one vote per shared topic from earlier decisions with this pair. Ties abstain.</p>
        {t.sources.map(id => <blockquote key={id}>{data.notes.find(n => n.id === id)?.text}</blockquote>)}
      </> : <div className="mem-row">{t.options.map(p => <button key={p} onClick={() => resolve(t, p)}>Choose {p}</button>)}
        <button className="quiet" onClick={() => save(forget(data, t.id))}>Discard</button></div>}
    </article>)}
  </section>;
}

export default function Memory() {
  const { user } = useAuth();
  return user ? <Workspace key={user.id} user={user} /> : null;
}

function Workspace({ user }) {
  const key = 'parm-labs-v1-' + user.id;
  const twin = useLocation().pathname.includes('digital-twin');
  const [vault, setVault] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [showDot, setShowDot] = useState(false);
  const [version, setVersion] = useState(0);
  const exists = localStorage.getItem(key) !== null;
  useEffect(() => {
    function changed(event) {
      if (!event.key || event.key === key) setVault(null);
    }
    window.addEventListener('storage', changed);
    return () => window.removeEventListener('storage', changed);
  }, [key]);
  useEffect(() => { document.documentElement.scrollTop = 0; }, [twin]);

  async function open(event) {
    event.preventDefault();
    const password = new FormData(event.currentTarget).get('password');
    event.currentTarget.reset();
    setBusy(true);
    setError('');
    try {
      const raw = localStorage.getItem(key);
      const store = await unlock(raw, password);
      const sealed = raw ?? await store.seal(store.data);
      if (localStorage.getItem(key) !== raw) throw new Error();
      if (!raw) localStorage.setItem(key, sealed);
      const current = { ...store, sealed };
      setVault(current);
      setStatus('');
      if (localInbox && current.data.inboxCode) await sync(current, current.data.inboxCode);
    } catch {
      setError('Could not open the vault. Check your passphrase and browser storage.');
    } finally { setBusy(false); }
  }

  async function sync(current, code) {
    setBusy(true);
    setStatus('Checking for approved memories…');
    try {
      const batch = await pull(current.data, code);
      if (batch.count || current.data.inboxCode !== code) {
        await persist(current, batch.data);
      }
      setStatus(`Telegram connected · ${batch.count} new memories`);
      try {
        await batch.acknowledge();
      } catch {
        setStatus('Saved locally. Sync again to clear the agent queue.');
      }
    } catch {
      setStatus('Sync failed. Check the agent, pairing code and browser storage.');
    } finally { setBusy(false); }
  }

  async function persist(current, data) {
    const sealed = await current.seal(data);
    if (localStorage.getItem(key) !== current.sealed) throw new Error();
    localStorage.setItem(key, sealed);
    setVault({ ...current, data, sealed });
  }

  async function save(data) {
    setBusy(true);
    setError('');
    try {
      if (vault.demo) setVault({ data, demo: true });
      else await persist(vault, data);
      setVersion(v => v + 1);
    } catch {
      setError('Change not saved. Check storage or reopen the latest vault.');
    } finally { setBusy(false); }
  }

  return <div className="memory">
    <div className="mem-row"><Link to="/lab">← All experiments</Link>
      {vault && <button disabled={busy} className="quiet" onClick={() => { setVault(null); setError(''); }}>{vault.demo ? 'Exit demo' : 'Lock vault'}</button>}
    </div>
    <small>PARM AI LABS / {twin ? '05' : '03'} · PROTOTYPE</small>
    <h1>{twin ? 'Digital Twin' : 'Personal Memory Engine'}</h1>
    <p>{twin ? 'Can past choices predict your next decision?' : 'Explore how people, places, projects and decisions connect.'}</p>
    <nav className="mem-pair">
      <Link aria-current={!twin ? 'page' : undefined} to="/lab/personal-memory-engine">03 Memory</Link>
      <Link aria-current={twin ? 'page' : undefined} to="/lab/digital-twin">05 Twin</Link>
    </nav>
    {error && <p role="alert">{error}</p>}
    {!vault ? <div className="mem-columns">
      <form onSubmit={open}>
        <h2>{exists ? 'Unlock this browser' : 'Create a private vault'}</h2>
        <p>Encrypted in this browser only. Clearing site data or losing the passphrase loses access. Use a unique passphrase on a trusted device.</p>
        <label>Passphrase · 12+ characters<input required minLength={12} type="password" name="password" autoComplete="off" /></label>
        <button disabled={busy}>{exists ? 'Unlock vault' : 'Create vault'}</button>
      </form>
      <section><h2>Try a fictional example</h2>
        <p>Explore sample notes or select Dot graph to inspect six synthetic nodes. Open Twin to test a privacy versus speed decision. Demo edits disappear on exit.</p>
        <button className="quiet" disabled={busy} onClick={() => { setVault({ demo: true, data: example }); setError(''); }}>Start demo →</button>
      </section>
    </div> : <>
      <p className="mem-banner">{vault.demo ? 'Fictional demo · changes are temporary' : 'Encrypted on this browser · lock when finished'}</p>
      {!vault.demo && !twin && localInbox && <details className="mem-inbox">
        <summary>Telegram inbox · {vault.data.inboxCode ? 'Paired' : 'Connect'}</summary>
        <p>Send the private bot a message, photo, file or voice note. Tap Save in Telegram, then sync here. Approved drafts also sync on unlock.</p>
        {vault.data.inboxCode ? <div className="mem-row">
          <button disabled={busy} onClick={() => sync(vault, vault.data.inboxCode)}>Sync now</button>
          <button className="quiet" disabled={busy} onClick={() => {
            setStatus('');
            save({ ...vault.data, inboxCode: undefined });
          }}>Disconnect</button>
        </div> : <form onSubmit={event => {
          event.preventDefault();
          const code = new FormData(event.currentTarget).get('code').trim();
          event.currentTarget.reset();
          sync(vault, code);
        }}>
          <label>Local pairing code<input type="password" name="code" required autoComplete="off" /></label>
          <p>Run <code>python3 tools/inbox/agent.py --pair</code> on this computer. Keep the code private.</p>
          <button disabled={busy}>Pair and sync</button>
        </form>}
      </details>}
      {!vault.demo && status && <p role="status">{status}</p>}
      {!twin && <fieldset className="map-tools" disabled={busy}>
        <div className="mem-pair">
          <button aria-pressed={!showDot} onClick={() => setShowDot(false)}>Topic map</button>
          <button aria-pressed={showDot} onClick={() => setShowDot(true)}>Dot graph</button>
        </div>
        {showDot ? <DotGraph key={version} graph={vault.data.dotGraph}
          onSave={dotGraph => save({ ...vault.data, dotGraph })}/> : <>
          <ContextGraph key={version} notes={vault.data.notes} />
          <DotCapture key={'dot' + version} data={vault.data} save={save} />
        </>}
      </fieldset>}
      {(twin || !showDot) && <fieldset disabled={busy} className="mem-columns">
        <Capture key={String(twin) + version} twin={twin} data={vault.data} save={save} demo={vault.demo} />
        {twin ? <Trials data={vault.data} save={save}/> : <Library key={version} notes={vault.data.notes} save={save} data={vault.data}/>}
      </fieldset>}
    </>}
  </div>;
}
