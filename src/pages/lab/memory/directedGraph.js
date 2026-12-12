export const maxGraphSize = 64000;

function validTuple(row, size) {
  return Array.isArray(row) && row.length === size &&
    row.every(value => typeof value === 'string' && /^[\w.:-]{1,100}$/.test(value));
}

export function readGraph(raw) {
  if (new TextEncoder().encode(raw).length > maxGraphSize) throw Error('Keep the file under 64 KB.');
  let graph;
  try { graph = JSON.parse(raw); } catch { throw Error('Paste the JSON object without any surrounding text.'); }
  if (graph?.schema_version !== 1 || !Array.isArray(graph.nodes) || !Array.isArray(graph.edges)
    || Object.keys(graph).length !== 3) throw Error('Expected only schema_version 1, nodes and edges.');
  const ids = new Set();
  for (const node of graph.nodes) {
    if (!validTuple(node, 2) || ids.has(node[0])) throw Error('Check for invalid or repeated node IDs.');
    ids.add(node[0]);
  }
  const seen = new Set();
  for (const edge of graph.edges) {
    if (!validTuple(edge, 4) || !ids.has(edge[0]) || !ids.has(edge[2]))
      throw Error('Each relationship needs two existing nodes, a label and a source ID.');
    const key = JSON.stringify(edge);
    if (seen.has(key)) throw Error('Duplicate relationship and source.');
    seen.add(key);
  }
  return graph;
}

export function removeNode(graph, id) {
  return {
    ...graph,
    nodes: graph.nodes.filter(([key]) => key !== id),
    edges: graph.edges.filter(([a, , b]) => a !== id && b !== id),
  };
}

// Follow only the supplied direction. Keep each original edge for its source ID.
export function trace(graph, start, end) {
  if (start === end) return [];
  const queue = [start];
  const previous = new Map([[start, null]]);
  for (const id of queue) {
    for (const edge of graph.edges) {
      const [from, , to] = edge;
      if (from !== id || previous.has(to)) continue;
      previous.set(to, edge);
      if (to === end) {
        const path = [];
        for (let step = edge; step; step = previous.get(step[0])) path.unshift(step);
        return path;
      }
      queue.push(to);
    }
  }
  return null;
}
