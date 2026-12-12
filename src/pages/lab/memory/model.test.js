import { expect, it } from 'vitest';
import { predict, topics, forget, snapshot } from './model';

const a = { id: 'a', text: 'First', tags: ['photos', 'cloud'], chose: 'Privacy', over: 'Speed' };
const b = { id: 'b', text: 'Second', tags: ['photos'], chose: 'Speed', over: 'Privacy' };
const options = ['Speed', 'Privacy'];

it('weights shared topics only once and abstains when evidence conflicts or is missing', () => {
  const notes = [a, b, { id: 'other', tags: ['photos'], chose: 'Cost', over: 'Speed' }];
  expect(predict(notes, topics('PHOTOS photos, cloud'), options)).toEqual({
    guess: 'Privacy', scores: [1, 2], sources: ['a', 'b'],
  });
  expect(predict(notes, ['photos'], options).guess).toBeNull();
  expect(predict(notes, ['unrelated'], options).guess).toBeNull();
});

it('forgets evidence and dependent trials without losing independent user decisions', () => {
  const trials = [{ id: 'b', sources: ['a'] }, { id: 'c', sources: ['b'] }];
  expect(forget({ notes: [a, b], trials }, 'a')).toEqual({ notes: [b], trials: [trials[1]] });
});

it('exports only reviewed fields and uses snapshot-local numbers', () => {
  const pack = JSON.parse(snapshot([{ ...b, privateDetail: 'excluded' }]));
  expect(pack.entries).toEqual([{ entry: 1, text: 'Second', tags: ['photos'], chose: 'Speed', over: 'Privacy' }]);
});
