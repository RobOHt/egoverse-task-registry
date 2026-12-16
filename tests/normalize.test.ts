import { describe, expect, it } from 'vitest';
import { normalizeLabel, nounLemma, tokenize, verbLemma } from '../src/core/normalize';

const key = (s: string) => normalizeLabel(s).key;

describe('normalizeLabel: spelling variants of one task compare equal', () => {
  it.each([
    ['wash_dishes', 'wash dish'],
    ['wash dishes', 'wash dish'],
    ['Wash_dishes', 'wash dish'],
    ['washing_dishes', 'wash dish'],
    ['wash_the_dishes', 'wash dish'],
    ['wash_the_dish', 'wash dish'],
    ['fold_clothes', 'fold clothes'],
    ['folding_the_clothes', 'fold clothes'],
    ['Fold_clothes', 'fold clothes'],
    ['ironing_clothes', 'iron clothes'],
    ['ironing clothes', 'iron clothes'],
    ['iron clothes', 'iron clothes'],
    ['prepare_onions', 'prepare onion'],
    ['Prepare_onion', 'prepare onion'],
    ['preparing_onions', 'prepare onion'],
    ['Put credit cards into the card holder', 'put credit card into card holder'],
    ['put the credit cards into the card holder', 'put credit card into card holder'],
    ['Fold and stack T-shirts', 'fold and stack tshirt'],
    ['fold_and_stack_the_t_shirts', 'fold and stack tshirt'],
    ['place the t-shirt on the hanger', 'place tshirt on hanger'],
    ['place_the_t_shirt_on_the_hanger', 'place tshirt on hanger'],
    ['write a sentence on the whiteboard', 'write sentence on whiteboard'],
    ['write_a_sentence_on_the_whiteboard', 'write sentence on whiteboard'],
    ['Sort LEGOs into containers by color', 'sort lego into container by color'],
    ['organise_stationary', 'organize stationery'],
    ['organize_stationery', 'organize stationery'],
  ])('%s → %s', (raw, expected) => {
    expect(key(raw)).toBe(expected);
  });

  it('moves the freeform and flagship protocol prefixes to a tag', () => {
    const a = normalizeLabel('freeform_folding_clothes');
    const b = normalizeLabel('flagship_folding_clothes');
    expect(a.key).toBe('fold clothes');
    expect(a.protocol).toBe('freeform');
    expect(b.key).toBe('fold clothes');
    expect(b.protocol).toBe('flagship');
    expect(normalizeLabel('fold_clothes').protocol).toBeNull();
  });

  it('treats egowam as a protocol prefix and strips status words', () => {
    expect(normalizeLabel('EgoWAM_bag_groceries')).toMatchObject({ key: 'bag groceries', protocol: 'egowam' });
    expect(normalizeLabel('cup_on_saucer_failure')).toMatchObject({ key: 'cup on saucer', tags: ['failure'] });
    expect(normalizeLabel('wireless_earbuds_retired')).toMatchObject({ key: 'wireless earbud', tags: ['retired'] });
    expect(normalizeLabel('test').key).toBe('test');
  });

  it('drops aspect verbs in front of the real action', () => {
    expect(key('continue_assembling_pump_bottles')).toBe('assemble pump bottle');
    expect(key('finish washing the dishes')).toBe('wash dish');
    expect(key('finish_the_wood')).toBe('finish wood');
  });

  it('keeps a bare protocol word as a label instead of emptying it', () => {
    expect(key('freeform')).toBe('freeform');
  });

  it('turns commas and ampersands into step boundaries', () => {
    expect(key('open, take out, and arrange the luggage')).toBe('open and take out and arrange luggage');
    expect(key('salt & pepper')).toBe('salt and pepper');
  });

  it('does not singularize plural-only and uncountable nouns', () => {
    expect(key('fold_clothes')).toBe('fold clothes');
    expect(key('fold shorts')).toBe('fold shorts');
    expect(key('hem trousers')).toBe('hem trousers');
    expect(key('organize stationery')).toBe('organize stationery');
    expect(key('wash the glass')).toBe('wash glass');
  });

  it('keeps noun phrase labels that name no action', () => {
    expect(key('carpentry')).toBe('carpentry');
    expect(key('cup_on_saucer')).toBe('cup on saucer');
    expect(key('paper_craft')).toBe('paper craft');
  });

  it('rewrites action nouns as verb phrases', () => {
    expect(key('dishwashing')).toBe('wash dish');
    expect(key('dish_washing')).toBe('wash dish');
    expect(key('food_preparation')).toBe('prepare food');
    expect(key('shelf_stocking')).toBe('stock shelf');
    expect(key('vehicle_cleaning')).toBe('clean vehicle');
    expect(key('gift_wrapping')).toBe('wrap gift');
    expect(key('watch_repair')).toBe('repair watch');
  });

  it('reads two juxtaposed -ing verbs as two activities', () => {
    expect(key('arranging_organising')).toBe('arrange and organize');
  });

  it('explains the rewrites it applied', () => {
    const n = normalizeLabel('Washing_the_dishes');
    expect(n.steps).toContain('lowercased');
    expect(n.steps).toContain('separators to spaces');
    expect(n.steps.some((s) => s.includes('"the"'))).toBe(true);
    expect(n.steps).toContain('washing → wash');
    expect(n.steps).toContain('dishes → dish');
  });

  it('is idempotent', () => {
    for (const raw of ['Washing_the_dishes', 'Fold and stack T-shirts', 'freeform_unload_dishwasher', 'clean_kitchen_counter_and_wash_dishes']) {
      const once = key(raw);
      expect(key(once)).toBe(once);
    }
  });
});

describe('token helpers', () => {
  it('joins single letter prefixes', () => {
    expect(tokenize('T-Shirt')).toEqual(['tshirt']);
    expect(tokenize('t_shirts')).toEqual(['tshirts']);
    expect(tokenize('put a cup')).toEqual(['put', 'a', 'cup']);
  });

  it('lemmatizes verbs only when they read as verbs', () => {
    expect(verbLemma('cutting')).toEqual(['cut']);
    expect(verbLemma('making')).toEqual(['make']);
    expect(verbLemma('folds')).toEqual(['fold']);
    expect(verbLemma('cleanup')).toEqual(['clean', 'up']);
    expect(verbLemma('dishwashing')).toBeNull();
    expect(verbLemma('kitchen')).toBeNull();
  });

  it('singularizes regular and irregular plurals', () => {
    expect(nounLemma('dishes')).toBe('dish');
    expect(nounLemma('knives')).toBe('knife');
    expect(nounLemma('potatoes')).toBe('potato');
    expect(nounLemma('batteries')).toBe('battery');
    expect(nounLemma('legos')).toBe('lego');
    expect(nounLemma('clothes')).toBe('clothes');
    expect(nounLemma('glass')).toBe('glass');
    expect(nounLemma('lens')).toBe('lens');
  });
});
