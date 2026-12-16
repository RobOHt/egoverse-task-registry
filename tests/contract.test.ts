import { describe, expect, it } from 'vitest';
import { checkLab, checkOperator, checkScene, checkTaskName, isPlaceholder } from '../src/core/contract';

const codes = (issues: { code: string }[]) => issues.map((i) => i.code).sort();

describe('contract checks (EgoVerse CONTRIBUTING_DATA.md §6.3)', () => {
  it('accepts a conforming task_name', () => {
    expect(checkTaskName('fold_clothes')).toEqual([]);
    expect(checkTaskName('object_in_container')).toEqual([]);
  });

  it('rejects the placeholders the EgoVerse validator rejects', () => {
    for (const p of ['unknown', 'None', ' TBD ', 'n/a', '?', '...', '']) expect(isPlaceholder(p)).toBe(true);
    expect(codes(checkTaskName('unknown'))).toEqual(['placeholder']);
    expect(checkScene('unknown')[0].severity).toBe('error');
  });

  it('flags whitespace and non printable characters as errors', () => {
    expect(codes(checkTaskName(' fold_clothes'))).toContain('whitespace');
    expect(codes(checkTaskName('fold\tclothes'))).toContain('non_printable');
  });

  it('warns on capitals, spaces and trial descriptions', () => {
    expect(codes(checkTaskName('Sort LEGOs into containers by color'))).toEqual(['not_lowercase', 'spaces']);
    expect(codes(checkTaskName('put the credit cards into the card holder'))).toEqual(['spaces', 'trial_description']);
    expect(codes(checkTaskName('place_and_organize_the_pasta_boxes_and_bags_onto_the_shelf'))).toEqual(['trial_description']);
    expect(codes(checkTaskName('Wash_dishes'))).toEqual(['not_lowercase']);
  });

  it('notes protocol prefixes', () => {
    expect(codes(checkTaskName('freeform_do_dishes'))).toEqual(['protocol_prefix']);
  });

  it('flags numeric scenes and operators that name the source', () => {
    expect(codes(checkScene('17'))).toEqual(['numeric']);
    expect(checkScene('kitchen')).toEqual([]);
    expect(codes(checkOperator('ABC', ['abc', 'scale']))).toEqual(['source_as_operator']);
    expect(checkOperator('ppl_fa35205ce8a46bb9', ['abc'])).toEqual([]);
  });

  it('enforces the lab pattern', () => {
    expect(checkLab('mecka')).toEqual([]);
    expect(codes(checkLab('Mecka AI'))).toEqual(['lab_format']);
  });
});
