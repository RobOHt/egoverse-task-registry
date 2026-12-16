import { describe, expect, it } from 'vitest';
import { normalizeLabel } from '../src/core/normalize';
import { parseSteps } from '../src/core/steps';

const steps = (label: string) => parseSteps(normalizeLabel(label).key).map((s) => s.text);

describe('parseSteps', () => {
  it('reads a single verb and object', () => {
    const [s] = parseSteps('wash dish');
    expect(s).toMatchObject({ verb: 'wash', object: 'dish', head: 'dish', complement: '' });
  });

  it('keeps the prepositional tail apart from the object', () => {
    const [s] = parseSteps(normalizeLabel('put the credit cards into the card holder').key);
    expect(s).toMatchObject({ verb: 'put', object: 'credit card', head: 'card', complement: 'into card holder' });
  });

  it('shares an object between coordinated verbs', () => {
    expect(steps('wash_and_dry_dishes')).toEqual(['wash dish', 'dry dish']);
  });

  it('splits compound labels into their steps', () => {
    expect(steps('clean_kitchen_counter_and_wash_dishes')).toEqual(['clean kitchen counter', 'wash dish']);
    expect(steps('clear_table_and_wash_dishes')).toEqual(['clear table', 'wash dish']);
    expect(steps('open, take out, and arrange the luggage')).toEqual(['open luggage', 'take out luggage', 'arrange luggage']);
  });

  it('reuses the verb for coordinated objects', () => {
    expect(steps('add salt and pepper')).toEqual(['add salt', 'add pepper']);
    expect(steps('wash cups and plates')).toEqual(['wash cup', 'wash plate']);
  });

  it('recognises phrasal verbs, including a trailing particle', () => {
    expect(parseSteps('put away dish')[0]).toMatchObject({ verb: 'put away', object: 'dish' });
    expect(parseSteps('put dish away')[0]).toMatchObject({ verb: 'put away', object: 'dish' });
    expect(parseSteps('pick up toy')[0]).toMatchObject({ verb: 'pick up', object: 'toy' });
  });

  it('returns a verbless step for noun phrase labels', () => {
    expect(parseSteps('carpentry')).toEqual([{ verb: null, object: 'carpentry', head: 'carpentry', complement: '', text: 'carpentry' }]);
    expect(parseSteps('cup on saucer')[0]).toMatchObject({ verb: null, object: 'cup', complement: 'on saucer' });
  });

  it('attaches a coordinated noun and its shared destination', () => {
    expect(steps('place_and_organize_the_pasta_boxes_and_bags_onto_the_shelf')).toEqual([
      'place pasta box', 'organize pasta box onto shelf', 'organize bag onto shelf',
    ]);
  });

  it('resolves a pronoun object to the previous step', () => {
    expect(steps('Place food in a zip-top bag and seal it')).toEqual(['place food in zip top bag', 'seal zip top bag']);
  });

  it('handles empty input', () => {
    expect(parseSteps('')).toEqual([]);
  });
});

describe('destinations', () => {
  it('only treats place phrases as destinations', async () => {
    const { destinationHead, taskKeyForStep, EMPTY_DECISIONS } = await import('../src/core/registry');
    expect(destinationHead('into card holder')).toBe('holder');
    expect(destinationHead('out of canvas bag')).toBe('bag');
    expect(destinationHead('by color')).toBeNull();
    expect(destinationHead('with cloth')).toBeNull();
    const [s] = parseSteps(normalizeLabel('Sort LEGOs into containers by color').key);
    expect(taskKeyForStep(s, EMPTY_DECISIONS)).toBe('sort|lego|container');
  });
});

describe('generic heads and compatible destinations', () => {
  it('reads the noun before a generic head', () => {
    expect(parseSteps('clean kitchen area')[0].head).toBe('kitchen');
    expect(parseSteps('clean area')[0].head).toBe('area');
  });

  it('never lets a missing destination conflict with one', async () => {
    const { compatibleTaskIds } = await import('../src/core/registry');
    const ids = new Map([['hang|laundry', 1], ['hang|laundry|rack', 2], ['hang|laundry|line', 3], ['hang|shirt|hanger', 4], ['sort|stationery', 5], ['sort|stationery|container', 6], ['sort|stationery|bin', 7]]);
    expect(compatibleTaskIds(['hang|laundry'], ids).sort()).toEqual([1, 2, 3]);
    expect(compatibleTaskIds(['sort|stationery|container'], ids).sort()).toEqual([5, 6]);
    expect(compatibleTaskIds(['hang|shirt'], ids)).toEqual([4]);
  });
});
