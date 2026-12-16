import { PHRASAL, PREPOSITIONS, PRONOUNS, STEP_SPLITTERS, VERBS } from './lexicon';

/** One action inside a task label, e.g. "dry dish" inside "wash and dry dish". */
export interface Step {
  /** Base verb, with its particle for phrasal verbs ("put away"); null for noun phrase labels such as "carpentry". */
  verb: string | null;
  /** Object phrase before any preposition, e.g. "dirty dish". */
  object: string;
  /** Last word of the object phrase, used to group steps that act on the same kind of thing. */
  head: string | null;
  /** Prepositional tail, e.g. "into container". */
  complement: string;
  /** The step as text: verb, object and complement. */
  text: string;
}

interface Segment { verb: string | null; object: string[]; complement: string[] }

function readSegment(tokens: string[]): Segment {
  if (!tokens.length) return { verb: null, object: [], complement: [] };
  let i = 0;
  let verb: string | null = null;
  if (VERBS.has(tokens[0])) {
    verb = tokens[0];
    i = 1;
    const particles = PHRASAL[verb];
    if (particles && tokens[1] && particles.has(tokens[1])) {
      verb = `${verb} ${tokens[1]}`;
      i = 2;
    }
  }
  const object: string[] = [];
  while (i < tokens.length && !PREPOSITIONS.has(tokens[i])) object.push(tokens[i++]);
  let complement = tokens.slice(i);
  // "put dish away": a trailing particle belongs to the verb.
  if (verb && complement.length === 1 && PHRASAL[verb.split(' ')[0]]?.has(complement[0]) && !verb.includes(' ')) {
    verb = `${verb} ${complement[0]}`;
    complement = [];
  }
  return { verb, object, complement };
}

/** Nouns too generic to identify an object on their own: "kitchen area" is about the kitchen. */
const GENERIC_HEADS = new Set(['area', 'space', 'zone', 'section', 'region', 'spot']);

function headOf(object: string[]): string | null {
  if (!object.length) return null;
  const last = object[object.length - 1];
  return GENERIC_HEADS.has(last) && object.length > 1 ? object[object.length - 2] : last;
}

function toStep(s: Segment): Step {
  const object = s.object.join(' ');
  const complement = s.complement.join(' ');
  return {
    verb: s.verb,
    object,
    head: headOf(s.object),
    complement,
    text: [s.verb, object, complement].filter(Boolean).join(' '),
  };
}

/**
 * Split a normalized label into its steps.
 *  - "wash and dry dish"        → wash dish, dry dish (a lone verb takes the next object)
 *  - "add salt and pepper"      → add salt, add pepper (a verbless part reuses the previous verb)
 *  - "clean table and wash dish" → clean table, wash dish
 *  - "carpentry"                 → one step without a verb
 */
export function parseSteps(key: string): Step[] {
  const tokens = key.split(' ').filter(Boolean);
  if (!tokens.length) return [];
  const raw: string[][] = [[]];
  for (const t of tokens) {
    if (STEP_SPLITTERS.has(t)) raw.push([]);
    else raw[raw.length - 1].push(t);
  }
  const segments = raw.filter((r) => r.length).map(readSegment);
  const anyVerb = segments.some((s) => s.verb);

  // A segment that is only a verb shares the object of the next segment that has one.
  for (let i = segments.length - 2; i >= 0; i--) {
    const s = segments[i];
    if (s.verb && !s.object.length && !s.complement.length) {
      const donor = segments.slice(i + 1).find((n) => n.object.length || n.complement.length);
      if (donor) { s.object = [...donor.object]; s.complement = [...donor.complement]; }
    }
  }
  // A word that could be a verb but has no object of its own, right after a full step, is another
  // object of that step: "wash cup and plate", "place pasta box and bag onto shelf".
  for (let i = 1; i < segments.length; i++) {
    const s = segments[i];
    const prev = segments[i - 1];
    if (s.verb && !s.verb.includes(' ') && !s.object.length && prev.verb && prev.object.length && !prev.complement.length) {
      s.object = [s.verb];
      s.verb = null;
      if (s.complement.length) prev.complement = [...s.complement];
    }
  }
  // A pronoun object ("seal it") refers back to the previous step's object.
  for (let i = 1; i < segments.length; i++) {
    const s = segments[i];
    if (s.object.length === 1 && PRONOUNS.has(s.object[0])) {
      const prev = segments[i - 1];
      const tail = prev.complement.filter((t) => !PREPOSITIONS.has(t));
      s.object = tail.length ? tail : [...prev.object];
    }
  }
  // A segment without a verb, after one with a verb, is another object of that verb ("salt and pepper").
  if (anyVerb) {
    let lastVerb: string | null = null;
    for (const s of segments) {
      if (s.verb) lastVerb = s.verb;
      else if (lastVerb) s.verb = lastVerb;
    }
  }
  const steps = segments.map(toStep).filter((s) => s.text);
  const seen = new Set<string>();
  return steps.filter((s) => (seen.has(s.text) ? false : (seen.add(s.text), true)));
}
