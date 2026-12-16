// Task categories. The first eleven follow the preferred task list in EgoVerse's
// CONTRIBUTING_DATA.md §2.5 where a verb maps cleanly onto one; the rest cover the
// in-the-wild work that makes up much of the dataset (cooking, cleaning, repair, crafts).

export const CATEGORIES = [
  'Cleaning', 'Cooking and food prep', 'Folding', 'Hanging', 'Sorting', 'Packing', 'Opening and closing', 'Tidying and arranging',
  'Stacking', 'Shelving', 'Loading and unloading', 'Placing and retrieving', 'Clothing care', 'Repair and assembly', 'Crafts and making',
  'Plants and garden', 'Activity', 'Other',
] as const;
export type Category = (typeof CATEGORIES)[number];

const BY_VERB: Record<string, Category> = {};
const add = (c: Category, verbs: string) => verbs.split(' ').forEach((v) => { BY_VERB[v.replace(/_/g, ' ')] = c; });
add('Cleaning', 'wash clean wipe scrub sweep mop vacuum dust rinse disinfect sanitize sterilize clean_up clean_out wipe_down wipe_off hoover launder unclog dry_off wash_up wash_out');
add('Cooking and food prep', 'prepare cook cut chop slice dice peel fry bake boil mix stir whisk knead season grate mash grill roast toast brew steam simmer marinate saute sauté blend crumble shred mince froth heat reheat microwave serve plate garnish portion pour_in braise dress bread butter score proof zest julienne debone devein descale shell shuck husk crack destem core fillet trim_fat stuff glaze frost ice decorate sift sieve strain drain soak');
add('Folding', 'fold unfold fold_up');
add('Hanging', 'hang unhang hang_up');
add('Sorting', 'sort sort_out match pair');
add('Packing', 'pack unpack package bag wrap unwrap box unbox repack repackage wrap_up bundle');
add('Opening and closing', 'open close lock unlock zip unzip cap uncap seal unseal button unbutton screw_on lid zip_up');
add('Tidying and arranging', 'tidy organize arrange rearrange reorganize declutter tidy_up line_up lay_out set set_up straighten');
add('Stacking', 'stack unstack');
add('Shelving', 'shelve stock restock reshelve');
add('Loading and unloading', 'load unload empty fill refill empty_out fill_up');
add('Placing and retrieving', 'put place take remove insert pick_up get retrieve return move transfer put_away put_back store throw throw_away take_out pick grab lift carry bring collect gather drop slide push pull tuck hand give put_on take_off');
add('Clothing care', 'iron sew stitch hem mend darn patch lace unlace tie untie starch steam_press lint_roll shorten');
add('Repair and assembly', 'assemble disassemble reassemble repair fix install reinstall uninstall screw unscrew solder desolder weld drill attach detach connect disconnect tighten loosen bolt nail hammer saw sand plane chisel deburr calibrate replace mount wire refurbish maintain construct build test inspect check measure mark');
add('Crafts and making', 'paint glue draw write embroider knit crochet weave bead string craft make create sculpt mold carve engrave stamp print laminate bind tape cut_out tuft airbrush color label sign');
add('Plants and garden', 'plant water prune harvest rake weed transplant till hoe repot replant mow dig pluck');

export function categoryForTask(key: string): Category {
  const [verb] = key.split('|');
  if (verb === 'activity') return 'Activity';
  return BY_VERB[verb] ?? BY_VERB[verb.split(' ')[0]] ?? 'Other';
}
