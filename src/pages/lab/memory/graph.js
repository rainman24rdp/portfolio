// Index evidence once per entity per note. Build only the selected neighborhood.
export function indexMemories(notes) {
  const nodes = new Map();
  const memberships = new Map();
  for (const note of notes) {
    const ids = new Set();
    function add(type, value) {
      const label = value.trim().replace(/\s+/g, ' ');
      if (!label) return;
      const id = type + ':' + label.toLowerCase();
      if (ids.has(id)) return;
      ids.add(id);
      if (!nodes.has(id)) nodes.set(id, { id, type, label, notes: [] });
      nodes.get(id).notes.push(note);
    }
    note.tags.forEach(tag => add('Topic', tag));
    if (note.chose) add('Priority', note.chose);
    for (const { type, name } of note.entities ?? []) add(type, name);
    memberships.set(note.id, ids);
  }
  return { nodes, memberships };
}

export function neighbors(index, focus) {
  const connections = new Map();
  for (const note of focus.notes) {
    for (const id of index.memberships.get(note.id)) {
      if (id === focus.id) continue;
      if (!connections.has(id)) connections.set(id, { ...index.nodes.get(id), notes: [] });
      connections.get(id).notes.push(note);
    }
  }
  return [...connections.values()].sort((a, b) => b.notes.length - a.notes.length);
}

export const dotPrompt = 'Summarize one memory as plain text in exactly five lines. Only use details I explicitly shared. Use comma-separated names, up to 5 per field. Leave unknown fields blank. Use single words for topics.\nMemory: ...\nTopics: ...\nPeople: ...\nProjects: ...\nPlaces: ...';

export function parseDot(text) {
  const fields = new Map();
  for (const line of text.trim().split(/\r?\n/)) {
    if (!line.trim()) continue;
    const match = /^(Memory|Topics|People|Projects|Places):\s*(.*)$/i.exec(line.trim());
    if (!match || fields.has(match[1].toLowerCase())) return null;
    fields.set(match[1].toLowerCase(), match[2].trim());
  }
  const memory = fields.get('memory');
  if (!memory || memory.length > 1200) return null;
  const items = key => (fields.get(key) || '').split(',').map(s => s.trim()).filter(Boolean);
  const tags = [...new Set(items('topics').map(s => s.toLowerCase()))];
  if (!tags.length || tags.length > 5 || tags.some(t => !/^[\p{L}\p{N}]{1,40}$/u.test(t))) return null;
  const entities = [];
  for (const [key, type] of [['people', 'Person'], ['projects', 'Project'], ['places', 'Place']]) {
    const names = items(key);
    if (names.length > 5 || names.some(s => s.length > 60)) return null;
    for (const name of names) entities.push({ type, name });
  }
  return { text: memory, tags, entities, kind: 'Dot summary' };
}
