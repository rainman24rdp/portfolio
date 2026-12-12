import { expect, it } from 'vitest';
import fixture from './synthetic.json';
import { readGraph, removeNode, trace } from './directedGraph.js';

it('traces the audited graph and preserves provenance through a JSON restore', () => {
  const original = readGraph(JSON.stringify(fixture));
  expect(trace(original, 'persona-001', 'decision-001')).toEqual([
    ['persona-001', 'works_on', 'project-001', 'synthetic-1'],
    ['project-001', 'records', 'decision-001', 'synthetic-2'],
  ]);
  expect(trace(original, 'decision-001', 'persona-001')).toBeNull();
  const deleted = removeNode(original, 'project-001');
  expect(deleted.nodes).toHaveLength(5);
  expect(deleted.edges.map(row => row[3])).toEqual(['synthetic-4', 'synthetic-5']);
  expect(trace(deleted, 'persona-001', 'decision-001')).toBeNull();
  expect(readGraph(JSON.stringify(original))).toEqual(fixture);
});

it('rejects malformed, dangling, repeated and unrecognized data before replacing anything', () => {
  for (const patch of [
    { schema_version: 2 }, { privateData: true }, { edges: [['a', 'b', 'c', 'd']] },
    { nodes: [...fixture.nodes, fixture.nodes[0]] }, { edges: [fixture.edges[0], fixture.edges[0]] },
    { edges: [['persona-001', 'works_on', 'project-001']] },
  ]) expect(() => readGraph(JSON.stringify({ ...fixture, ...patch }))).toThrow();
});
