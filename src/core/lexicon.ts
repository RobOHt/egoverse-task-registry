// Word lists used by the normalizer and the step parser.
// Kept small and explicit so every rule is reviewable and covered by tests.

/** Determiners and possessives that carry no task meaning. */
export const DETERMINERS = new Set(['the', 'a', 'an', 'some', 'my', 'your', 'his', 'her', 'their', 'its', 'our', 'this', 'that', 'these', 'those']);

/** Collection protocol prefixes used in EgoVerse task names (flagship tasks vs open ended capture). */
export const PROTOCOL_PREFIXES = new Set(['freeform', 'flagship', 'egowam']);

/** Status words that some labels carry at the end; they describe the episode, not the task. */
export const STATUS_TAGS = new Set(['failure', 'failed', 'success', 'successful', 'retired', 'deprecated', 'debug', 'test']);

/** Verbs that only mark the phase of another action when a gerund follows ("continue assembling"). */
export const ASPECT_VERBS = new Set(['continue', 'start', 'finish', 'begin', 'keep', 'resume', 'complete']);

/** British spellings seen in task labels, mapped to the American form used as canonical. */
export const SPELLING: Record<string, string> = {
  organise: 'organize', organised: 'organized', organising: 'organizing', organises: 'organizes',
  colour: 'color', colours: 'colors', coloured: 'colored', grey: 'gray', aluminium: 'aluminum',
  tyre: 'tire', tyres: 'tires', mould: 'mold', centre: 'center', metre: 'meter', litre: 'liter',
  stationary: 'stationery', // the label set uses both for writing supplies
  favourite: 'favorite', jewellery: 'jewelry', moisturiser: 'moisturizer', sanitiser: 'sanitizer',
  recognise: 'recognize', catalogue: 'catalog', programme: 'program',
};

/** Nouns that are plural in form but should not be singularized. */
export const PLURALIA_TANTUM = new Set([
  'clothes', 'pants', 'trousers', 'shorts', 'jeans', 'leggings', 'pajamas', 'pyjamas', 'scissors', 'tongs', 'pliers',
  'tweezers', 'goggles', 'sunglasses', 'binoculars', 'headphones', 'earphones', 'groceries', 'belongings', 'electronics',
  'series', 'species', 'news', 'mathematics', 'physics', 'logistics',
]);

/** Words ending in s that are singular already. */
export const SINGULAR_S = new Set(['glass', 'grass', 'dress', 'press', 'process', 'bus', 'gas', 'lens', 'canvas', 'cactus', 'plus', 'status', 'chassis', 'mattress', 'compass', 'brass', 'harness', 'boss', 'moss', 'floss', 'gloss', 'mess', 'chess', 'cross', 'class', 'pass', 'bonus', 'atlas', 'iris', 'tennis', 'abacus', 'octopus', 'hummus', 'asparagus', 'citrus', 'hibiscus', 'walrus', 'virus', 'campus', 'circus', 'focus', 'apparatus', 'analysis', 'axis', 'basis', 'thesis', 'crisis', 'debris', 'species', 'series', 'this', 'his', 'its', 'us', 'yes', 'is', 'was', 'has', 'does', 'gas', 'atlas']);

/**
 * Base verbs that commonly open a task label. A label whose first word is in this set is read as
 * "verb + object"; otherwise it is read as a noun phrase (for example "carpentry" or "cup on saucer").
 */
export const VERBS = new Set([
  'add', 'adjust', 'align', 'apply', 'arrange', 'assemble', 'attach', 'bag', 'bake', 'balance', 'bend', 'blend', 'blow', 'boil',
  'bolt', 'braid', 'break', 'brew', 'bring', 'brush', 'build', 'bundle', 'button', 'calibrate', 'cap', 'carry', 'carve', 'charge',
  'check', 'chop', 'clamp', 'clean', 'clear', 'clip', 'close', 'coil', 'collect', 'color', 'comb', 'combine', 'connect', 'cook',
  'cool', 'copy', 'core', 'count', 'cover', 'crack', 'crush', 'cut', 'debone', 'decant', 'decorate', 'deliver', 'detach', 'dice',
  'dig', 'dip', 'disassemble', 'disconnect', 'dismantle', 'dispense', 'display', 'distribute', 'divide', 'do', 'drain', 'draw',
  'dress', 'drill', 'drink', 'drive', 'drop', 'dry', 'dust', 'eat', 'empty', 'engrave', 'erase', 'examine', 'extract', 'fasten',
  'feed', 'file', 'fill', 'fillet', 'find', 'finish', 'fit', 'fix', 'flatten', 'flip', 'fold', 'fry', 'garnish', 'gather', 'get',
  'give', 'glaze', 'glue', 'grab', 'grate', 'grease', 'grill', 'grind', 'groom', 'hammer', 'hand', 'handle', 'hang', 'harvest',
  'heat', 'hem', 'hold', 'hook', 'inflate', 'insert', 'inspect', 'install', 'iron', 'join', 'knead', 'knit', 'knot', 'label', 'lace',
  'laminate', 'lay', 'level', 'lift', 'light', 'line', 'load', 'lock', 'loosen', 'lower', 'lubricate', 'make', 'mark', 'mash',
  'match', 'measure', 'melt', 'mend', 'mix', 'mop', 'mount', 'move', 'mow', 'nail', 'oil', 'open', 'operate', 'order', 'organize',
  'pack', 'package', 'paint', 'pair', 'paste', 'pat', 'peel', 'perform', 'pick', 'pin', 'pipe', 'place', 'plant', 'plate', 'play',
  'plug', 'polish', 'portion', 'position', 'pot', 'pour', 'prep', 'prepare', 'press', 'prime', 'print', 'process', 'prune', 'pull',
  'pump', 'push', 'put', 'rake', 'rearrange', 'reassemble', 'refill', 'reorganize', 'repair', 'replace', 'reposition', 'restock',
  'retrieve', 'return', 'rinse', 'roll', 'rotate', 'rub', 'sand', 'saw', 'scan', 'scoop', 'scrape', 'screw', 'scrub', 'seal',
  'season', 'secure', 'separate', 'serve', 'set', 'sew', 'shake', 'shape', 'sharpen', 'shave', 'shelve', 'shift', 'shred', 'shuffle',
  'sieve', 'sift', 'sign', 'simmer', 'slice', 'slide', 'smooth', 'soak', 'solder', 'sort', 'spell', 'spin', 'spray', 'spread',
  'sprinkle', 'squeeze', 'stack', 'stamp', 'staple', 'start', 'steam', 'stir', 'stitch', 'stock', 'store', 'straighten', 'strain',
  'strip', 'stuff', 'sweep', 'swap', 'swipe', 'take', 'tape', 'test', 'thread', 'throw', 'tidy', 'tie', 'tighten', 'tilt', 'toast',
  'toss', 'trace', 'transfer', 'trim', 'tuck', 'turn', 'twist', 'type', 'unbox', 'unbutton', 'unclip', 'unfold', 'unhang', 'unhook',
  'unlace', 'unload', 'unlock', 'unpack', 'unplug', 'unroll', 'unscrew', 'unstack', 'untangle', 'untie', 'unwrap', 'unzip', 'use',
  'vacuum', 'wash', 'water', 'wax', 'weave', 'weigh', 'weld', 'whisk', 'wind', 'wipe', 'wire', 'wrap', 'write', 'zip',
  'remove', 'rack', 'reheat', 'relabel', 'repack', 'repot', 'replant', 'rewind', 'sauté', 'saute', 'tend', 'check', 'feed', 'bathe',
  'fry', 'marinate', 'microwave', 'roast', 'blanch', 'crimp', 'drape', 'embroider', 'fluff', 'frost', 'ice',
  'declutter', 'reload', 'reshelve', 'disinfect', 'sanitize', 'sterilize', 'shovel', 'trowel', 'spackle', 'caulk', 'grout',
  'tile', 'upholster', 'varnish', 'stain', 'buff', 'hoover', 'launder', 'starch', 'steam', 'darn', 'patch', 'quilt', 'crochet',
  'maintain', 'construct', 'dispose', 'alter', 'weed', 'restore', 'skirt', 'stock', 'groom', 'shop', 'plan', 'stage', 'price', 'size',
  'change', 'preserve', 'burnish', 'shell', 'pluck', 'proof', 'string', 'punch', 'plane', 'create', 'desolder', 'coat', 'dye',
  'transport', 'stretch', 'repackage', 'mask', 'tear', 'deburr', 'tag', 'refine', 'modify', 'interact', 'defrost', 'frame', 'split',
  'shrink', 'mold', 'manage', 'form', 'bevel', 'laminate', 'bead', 'sauté', 'unhang', 'hand',
  'crumble', 'unmold', 'demold', 'tuft', 'score', 'bind', 'moisten', 'solve', 'unpick', 'restring', 'braise', 'transplant', 'hoe',
  'shuck', 'husk', 'protect', 'shorten', 'burn', 'collate', 'insulate', 'unclog', 'airbrush', 'destem', 'mince', 'stick', 'stow',
  'unwind', 'duplicate', 'froth', 'reseal', 'refurbish', 'sculpt', 'till', 'top', 'treat', 'tune', 'update', 'administer',
  'butter', 'chisel', 'photograph', 'preheat', 'reinstall', 'crack', 'dice', 'julienne', 'zest', 'debone', 'devein', 'descale',
]);

/** Gerunds and -s forms that are not reachable by simple suffix rules. */
export const VERB_FORMS: Record<string, string> = {
  making: 'make', taking: 'take', placing: 'place', removing: 'remove', preparing: 'prepare', organizing: 'organize',
  storing: 'store', using: 'use', moving: 'move', closing: 'close', arranging: 'arrange', tying: 'tie', untying: 'untie',
  lying: 'lie', dying: 'dye', dyeing: 'dye', having: 'have', giving: 'give', serving: 'serve', shaving: 'shave', grating: 'grate',
  slicing: 'slice', dicing: 'dice', rinsing: 'rinse', squeezing: 'squeeze', sharpening: 'sharpen', glazing: 'glaze',
  decorating: 'decorate', operating: 'operate', separating: 'separate', assembling: 'assemble', handling: 'handle',
  bundling: 'bundle', coiling: 'coil', filing: 'file', lining: 'line', pasting: 'paste', piping: 'pipe', plating: 'plate',
  pricing: 'price', replacing: 'replace', retrieving: 'retrieve', saving: 'save', scraping: 'scrape', shaping: 'shape',
  sizing: 'size', solving: 'solve', staging: 'stage', stapling: 'staple', tracing: 'trace', typing: 'type', wiping: 'wipe',
  writing: 'write', ironing: 'iron', cutting: 'cut', putting: 'put', setting: 'set', getting: 'get', chopping: 'chop',
  mopping: 'mop', shopping: 'shop', stopping: 'stop', dropping: 'drop', wrapping: 'wrap', unwrapping: 'unwrap', zipping: 'zip',
  unzipping: 'unzip', clipping: 'clip', trimming: 'trim', planning: 'plan', scanning: 'scan', spinning: 'spin', running: 'run',
  sitting: 'sit', hitting: 'hit', knitting: 'knit', fitting: 'fit', splitting: 'split', stirring: 'stir', patting: 'pat',
  plugging: 'plug', unplugging: 'unplug', rubbing: 'rub', scrubbing: 'scrub', grabbing: 'grab', dipping: 'dip', flipping: 'flip',
  peeling: 'peel', folding: 'fold', washing: 'wash', cleaning: 'clean', drying: 'dry', hanging: 'hang', sorting: 'sort',
  packing: 'pack', loading: 'load', unloading: 'unload', stacking: 'stack', cooking: 'cook', baking: 'bake', frying: 'fry',
  pouring: 'pour', mixing: 'mix', sweeping: 'sweep', vacuuming: 'vacuum', dusting: 'dust', polishing: 'polish', sewing: 'sew',
  painting: 'paint', watering: 'water', planting: 'plant', repairing: 'repair', fixing: 'fix', installing: 'install',
  inspecting: 'inspect', labeling: 'label', labelling: 'label', measuring: 'measure', weighing: 'weigh', drilling: 'drill',
  sanding: 'sand', welding: 'weld', soldering: 'solder', wiring: 'wire', tightening: 'tighten', loosening: 'loosen',
  screwing: 'screw', unscrewing: 'unscrew', hammering: 'hammer', gluing: 'glue', taping: 'tape', stuffing: 'stuff',
  emptying: 'empty', filling: 'fill', refilling: 'refill', opening: 'open', unlocking: 'unlock', locking: 'lock', turning: 'turn',
  pulling: 'pull', pushing: 'push', lifting: 'lift', carrying: 'carry', picking: 'pick', collecting: 'collect', gathering: 'gather',
  inserting: 'insert', attaching: 'attach', detaching: 'detach', connecting: 'connect', disconnecting: 'disconnect',
  checking: 'check', counting: 'count', stocking: 'stock', restocking: 'restock', shelving: 'shelve', tidying: 'tidy',
  untangling: 'untangle', rolling: 'roll', unrolling: 'unroll', kneading: 'knead', whisking: 'whisk', boiling: 'boil',
  steaming: 'steam', grilling: 'grill', roasting: 'roast', toasting: 'toast', brewing: 'brew', seasoning: 'season',
  marinating: 'marinate', garnishing: 'garnish', brushing: 'brush', combing: 'comb', bathing: 'bathe',
  feeding: 'feed', grooming: 'groom', harvesting: 'harvest', pruning: 'prune', raking: 'rake', mowing: 'mow', digging: 'dig',
  weeding: 'weed', laundering: 'launder', unboxing: 'unbox', unpacking: 'unpack', bagging: 'bag', sealing: 'seal',
  stamping: 'stamp', printing: 'print', scooping: 'scoop', spreading: 'spread', sprinkling: 'sprinkle', spraying: 'spray',
  embroidering: 'embroider', weaving: 'weave', stitching: 'stitch', crocheting: 'crochet', quilting: 'quilt', carving: 'carve',
  engraving: 'engrave', mashing: 'mash', grinding: 'grind', crushing: 'crush', shredding: 'shred', mending: 'mend',
  darning: 'darn', patching: 'patch', hemming: 'hem', buttoning: 'button', unbuttoning: 'unbutton', lacing: 'lace',
  unlacing: 'unlace', dressing: 'dress', declutter: 'declutter', decluttering: 'declutter', disinfecting: 'disinfect',
  sanitizing: 'sanitize', sterilizing: 'sterilize', restoring: 'restore', reorganizing: 'reorganize', rearranging: 'rearrange',
  folds: 'fold', washes: 'wash', places: 'place', puts: 'put', takes: 'take', removes: 'remove', cleans: 'clean',
};

/** Particles that combine with a verb into a phrasal verb when they follow it directly. */
export const PHRASAL: Record<string, Set<string>> = {
  put: new Set(['away', 'back', 'on', 'down', 'up', 'together', 'out']),
  pick: new Set(['up']),
  take: new Set(['out', 'off', 'apart', 'down']),
  clean: new Set(['up', 'out']),
  set: new Set(['up', 'out']),
  hang: new Set(['up']),
  wipe: new Set(['down', 'off', 'up']),
  turn: new Set(['on', 'off', 'over']),
  fill: new Set(['up']),
  line: new Set(['up']),
  sort: new Set(['out']),
  lay: new Set(['out', 'down']),
  tidy: new Set(['up']),
  throw: new Set(['away', 'out']),
  cut: new Set(['up', 'out', 'off']),
  chop: new Set(['up']),
  mix: new Set(['up']),
  clear: new Set(['away', 'out', 'off']),
  empty: new Set(['out']),
  break: new Set(['down', 'apart']),
  plug: new Set(['in']),
  pull: new Set(['out', 'off', 'up']),
  hand: new Set(['over']),
  fold: new Set(['up']),
  roll: new Set(['up', 'out']),
  zip: new Set(['up']),
  tie: new Set(['up']),
  wrap: new Set(['up']),
  wash: new Set(['up', 'out']),
  dry: new Set(['off']),
  sweep: new Set(['up']),
  mop: new Set(['up']),
  close: new Set(['up']),
  open: new Set(['up']),
  stack: new Set(['up']),
  load: new Set(['up']),
};

/** Prepositions that end the object phrase of a step. */
export const PREPOSITIONS = new Set([
  'in', 'into', 'on', 'onto', 'from', 'to', 'at', 'for', 'by', 'under', 'over', 'inside', 'off', 'out', 'of', 'with', 'within',
  'without', 'across', 'along', 'around', 'behind', 'below', 'beneath', 'beside', 'between', 'near', 'next', 'through',
  'toward', 'towards', 'upon', 'against', 'above', 'onto', 'via', 'per', 'using', 'inside', 'outside', 'atop', 'away', 'back',
  'up', 'down', 'apart', 'together',
]);

/** Words that split a label into separate steps. */
export const STEP_SPLITTERS = new Set(['and', 'then', 'while', 'plus', 'also', 'after', 'before', '&', '+', ',', ';']);

/** Closed compounds that stand for a verb plus particle when they open a label. */
export const COMPOUND_VERBS: Record<string, string[]> = {
  cleanup: ['clean', 'up'],
  setup: ['set', 'up'],
  pickup: ['pick', 'up'],
  putaway: ['put', 'away'],
  takeout: ['take', 'out'],
};

/**
 * Nouns of action that close a noun phrase label, mapped to their verb, so that
 * "shelf stocking" reads as "stock shelf" and "food preparation" as "prepare food".
 * Gerunds of known verbs are handled by rule; this list covers the other forms.
 */
export const NOMINALIZATIONS: Record<string, string> = {
  preparation: 'prepare', organization: 'organize', installation: 'install', inspection: 'inspect', assembly: 'assemble',
  decoration: 'decorate', arrangement: 'arrange', maintenance: 'maintain', repair: 'repair', construction: 'construct',
  replacement: 'replace', removal: 'remove', disposal: 'dispose', alteration: 'alter', calibration: 'calibrate',
  cleanup: 'clean up', setup: 'set up', packaging: 'package', lamination: 'laminate', management: 'manage', handling: 'handle',
};

/** Closed compounds that name a verb and its object in one word. */
export const COMPOUND_NOMINALS: Record<string, string[]> = {
  dishwashing: ['wash', 'dish'],
  handwashing: ['wash', 'hand'],
  housecleaning: ['clean', 'house'],
  housekeeping: ['clean', 'house'],
  bedmaking: ['make', 'bed'],
};

/** Pronouns that can stand in an object position. */
export const PRONOUNS = new Set(['it', 'them', 'everything', 'all', 'one', 'ones', 'each', 'both', 'itself', 'themselves']);
