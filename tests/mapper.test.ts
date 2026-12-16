import { describe, expect, it } from 'vitest';
import { buildIndex, mapLabel, parsePasted } from '../src/core/mapper';
import { analyzeLabel, EMPTY_DECISIONS, type Decisions } from '../src/core/registry';

const decisions: Decisions = {
  verbGroups: { dish: { clean: 'wash', scrub: 'wash', do: 'wash', wash: 'wash' } },
  nominals: { 'cup on saucer': { phrase: 'place cup on saucer' }, carpentry: { activity: 'carpentry' } },
  objectSynonyms: { clothing: 'clothes' },
};

function fixture(labels: string[]) {
  const keys = new Map<string, number>();
  const rows = labels.map((raw) => {
    const ids = analyzeLabel(raw, decisions).taskKeys.map((k) => {
      if (!keys.has(k)) keys.set(k, keys.size);
      return keys.get(k)!;
    });
    return [raw, 10, 0, ids] as [string, number, number, number[]];
  });
  const tasks = [...keys.entries()].map(([key, id]) => ({ id, key }));
  return { index: buildIndex(rows, tasks), tasks };
}

describe('mapLabel', () => {
  const { index, tasks } = fixture(['wash_dishes', 'fold_clothes', 'cup_on_saucer', 'dry_dishes', 'carpentry']);
  const taskName = (id: number) => tasks.find((t) => t.id === id)!.key;

  it('recognises a label that already exists', () => {
    expect(mapLabel('wash_dishes', index, decisions).decision).toBe('known');
  });

  it('maps a new spelling of a known label', () => {
    const r = mapLabel('Washing the dishes', index, decisions);
    expect(r.decision).toBe('respelled');
    expect(r.sameAs).toBe('wash_dishes');
    expect(r.taskIds.map(taskName)).toEqual(['wash|dish']);
  });

  it('maps through a reviewed verb group and explains it', () => {
    const r = mapLabel('clean the dishes', index, decisions);
    expect(r.decision).toBe('rules');
    expect(r.taskIds.map(taskName)).toEqual(['wash|dish']);
    expect(r.reasons.join(' ')).toContain('reviewed verb group');
  });

  it('maps through an object synonym', () => {
    const r = mapLabel('fold clothing', index, decisions);
    expect(r.taskIds.map(taskName)).toEqual(['fold|clothes']);
  });

  it('maps a noun phrase label through the nominal map', () => {
    const r = mapLabel('EgoWAM_cup_on_saucer_failure', index, decisions);
    expect(r.decision).toBe('respelled');
    expect(r.taskIds.map(taskName)).toEqual(['place|cup|saucer']);
  });

  it('keeps a different task apart', () => {
    const r = mapLabel('put away the dishes', index, decisions);
    expect(r.decision).toBe('new');
    expect(r.newTaskKeys).toEqual(['put away|dish']);
  });

  it('splits a compound label into known and new steps', () => {
    const r = mapLabel('wash and put away dishes', index, decisions);
    expect(r.decision).toBe('partial');
    expect(r.taskIds.map(taskName)).toEqual(['wash|dish']);
    expect(r.newTaskKeys).toEqual(['put away|dish']);
  });

  it('reports contract issues alongside the mapping', () => {
    const r = mapLabel('Sort LEGOs into containers by color', index, decisions);
    expect(r.issues.map((i) => i.code)).toEqual(['not_lowercase', 'spaces']);
    expect(mapLabel('unknown', index, EMPTY_DECISIONS).issues[0].code).toBe('placeholder');
  });
});

describe('parsePasted', () => {
  it('reads one label per line with optional counts', () => {
    expect(parsePasted('wash_dishes\t120\nfold clothes, 7\n\n  put away dishes  \n')).toEqual([
      { label: 'wash_dishes', episodes: 120 },
      { label: 'fold clothes', episodes: 7 },
      { label: '  put away dishes', episodes: null },
    ]);
  });
});

describe('mapLabel contract gate', () => {
  it('rejects placeholders the EgoVerse validator rejects instead of queueing them as new tasks', () => {
    const { index } = (() => {
      const rows: [string, number, number, number[]][] = [['wash_dishes', 1, 0, [0]]];
      return { index: buildIndex(rows, [{ id: 0, key: 'wash|dish' }]) };
    })();
    const r = mapLabel('unknown', index, EMPTY_DECISIONS);
    expect(r.decision).toBe('rejected');
    expect(mapLabel(' wash_dishes', index, EMPTY_DECISIONS).decision).toBe('rejected');
  });
});

describe('mapLabel destinations', () => {
  it('maps a known task at a new destination to the known task', () => {
    const rows: [string, number, number, number[]][] = [['hang_laundry', 1, 0, [0]]];
    const index = buildIndex(rows, [{ id: 0, key: 'hang|laundry' }]);
    const r = mapLabel('hang laundry on the radiator', index, EMPTY_DECISIONS);
    expect(r.decision).toBe('rules');
    expect(r.taskIds).toEqual([0]);
    expect(r.reasons.join(' ')).toContain('new destination (radiator)');
  });
});
