import { expect, it } from 'vitest';
import { indexMemories, neighbors, parseDot } from './graph';

it('keeps entity types separate, counts each source once and forgets its edges', () => {
  const note = parseDot('Memory: An exhibit\nPeople: June, june\nTopics: Art, art\nProjects: June');
  const first = { id: '1', ...note };
  const second = { id: '2', text: 'Another', tags: ['art'], entities: [{ type: 'Person', name: 'June' }] };
  const graph = indexMemories([first, second]);
  const [person, project] = neighbors(graph, graph.nodes.get('Topic:art'));
  expect(person.notes).toEqual([first, second]);
  expect(project.notes).toEqual([first]);
  expect(indexMemories([second]).nodes.has('Project:june')).toBe(false);
});

it('rejects unexpected fields and prevents summaries from creating decision votes', () => {
  expect(parseDot('Memory: Example\nTopics: graph\nChose: Speed')).toBeNull();
  expect(parseDot('Memory: Example\nTopics:')).toBeNull();
  expect(parseDot('Memory: Trial: next week\nTopics: graph')).toEqual({
    text: 'Trial: next week', tags: ['graph'], kind: 'Dot summary', entities: [],
  });
});
