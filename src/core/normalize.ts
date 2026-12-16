import pluralize from 'pluralize';
import {
  ASPECT_VERBS, COMPOUND_NOMINALS, COMPOUND_VERBS, DETERMINERS, NOMINALIZATIONS, PLURALIA_TANTUM, PREPOSITIONS, PROTOCOL_PREFIXES,
  SINGULAR_S, SPELLING, STATUS_TAGS, STEP_SPLITTERS, VERBS, VERB_FORMS,
} from './lexicon';

/** Collection protocol prefix, e.g. "freeform", "flagship" or "egowam". */
export type Protocol = string;

export interface NormalizedLabel {
  /** The label exactly as stored. */
  raw: string;
  /** Normalized form used to compare labels, e.g. "wash dish" for "Washing_the_dishes". */
  key: string;
  tokens: string[];
  /** Collection protocol prefix that was stripped from the label, if any. */
  protocol: Protocol | null;
  /** Status words that were stripped from the end of the label, e.g. ["retired"]. */
  tags: string[];
  /** Human readable list of the rewrites that were applied, for explaining a mapping. */
  steps: string[];
}

const NO_SINGULAR = new Set(['data', 'media', 'criteria', 'stationery', 'dough', 'pasta', 'rice', 'laundry', 'luggage', 'cutlery', 'furniture', 'equipment', 'hardware', 'software', 'jewelry', 'pottery', 'glassware', 'silverware', 'kitchenware', 'tableware', 'produce', 'clothing', 'bedding']);

/** Lowercase, unify separators, keep commas as step boundaries, and join single letter prefixes ("t shirt" to "tshirt"). */
export function tokenize(raw: string): string[] {
  let s = raw.normalize('NFKC').toLowerCase().trim();
  s = s.replace(/['’`]s\b/g, '').replace(/['’`]/g, '');
  s = s.replace(/&/g, ' and ').replace(/\+/g, ' and ');
  s = s.replace(/[,;:]+/g, ' , ');
  s = s.replace(/[^\p{L}\p{N}\s,_\-/]/gu, ' ');
  const parts = s.split(/[\s_\-/]+/).filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    const t = parts[i];
    const next = parts[i + 1];
    if (t.length === 1 && t >= 'b' && t <= 'z' && next !== undefined && /^\p{L}/u.test(next) && !STEP_SPLITTERS.has(next)) {
      out.push(t + next);
      i++;
      continue;
    }
    out.push(t);
  }
  return out;
}

/** Base form of a verb token, or null when the token does not read as a verb. */
export function verbLemma(token: string): string[] | null {
  if (COMPOUND_VERBS[token]) return COMPOUND_VERBS[token];
  if (VERB_FORMS[token]) return [VERB_FORMS[token]];
  if (VERBS.has(token)) return [token];
  if (token.endsWith('ing') && token.length > 5) {
    const stem = token.slice(0, -3);
    const candidates = [stem, `${stem}e`];
    if (stem.length > 2 && stem[stem.length - 1] === stem[stem.length - 2]) candidates.push(stem.slice(0, -1));
    for (const c of candidates) if (VERBS.has(c)) return [c];
  }
  if (token.endsWith('es') && VERBS.has(token.slice(0, -2))) return [token.slice(0, -2)];
  if (token.endsWith('s') && !token.endsWith('ss') && VERBS.has(token.slice(0, -1))) return [token.slice(0, -1)];
  return null;
}

const nounCache = new Map<string, string>();

/** Singular form of a noun token, leaving uncountable and plural-only nouns alone. */
export function nounLemma(token: string): string {
  if (token.length <= 3 || /\d/.test(token)) return token;
  if (PLURALIA_TANTUM.has(token) || SINGULAR_S.has(token) || NO_SINGULAR.has(token)) return token;
  if (!token.endsWith('s')) return token;
  let lemma = nounCache.get(token);
  if (lemma === undefined) {
    lemma = pluralize.singular(token);
    nounCache.set(token, lemma);
  }
  return lemma;
}

/**
 * Normalize a task label so that spelling variants of one task compare equal.
 * The rules are deliberately conservative: they never change meaning, only form
 * (case, separators, articles, plurals, -ing forms, British spelling, protocol prefixes).
 */
export function normalizeLabel(raw: string): NormalizedLabel {
  const steps: string[] = [];
  let tokens = tokenize(raw);
  if (raw !== raw.toLowerCase()) steps.push('lowercased');
  if (/[_\-]/.test(raw)) steps.push('separators to spaces');

  tokens = tokens.map((t) => {
    const fixed = SPELLING[t];
    if (fixed && fixed !== t) { steps.push(`${t} → ${fixed}`); return fixed; }
    return t;
  });

  let protocol: Protocol | null = null;
  if (tokens.length > 1 && PROTOCOL_PREFIXES.has(tokens[0])) {
    protocol = tokens[0];
    tokens = tokens.slice(1);
    steps.push(`protocol prefix "${protocol}" moved to a tag`);
  }
  const tags: string[] = [];
  while (tokens.length > 1 && STATUS_TAGS.has(tokens[tokens.length - 1])) {
    tags.unshift(tokens.pop() as string);
  }
  if (tags.length) steps.push(`status ${tags.map((t) => `"${t}"`).join(', ')} moved to a tag`);
  // "continue assembling bottles" is the assembling step.
  tokens = tokens.filter((t, i) => {
    const drop = ASPECT_VERBS.has(t) && (i === 0 || STEP_SPLITTERS.has(tokens[i - 1])) && !!tokens[i + 1]?.endsWith('ing') && !!verbLemma(tokens[i + 1]);
    if (drop) steps.push(`dropped "${t}"`);
    return !drop;
  });

  const dropped = tokens.filter((t) => DETERMINERS.has(t));
  if (dropped.length) steps.push(`dropped ${[...new Set(dropped)].map((d) => `"${d}"`).join(', ')}`);
  tokens = tokens.filter((t) => !DETERMINERS.has(t));

  const out: string[] = [];
  let segmentStart = true;
  let lastWasBareVerb = false;
  for (const t of tokens) {
    if (t === ',') {
      if (out.length && out[out.length - 1] !== 'and') out.push('and');
      segmentStart = true;
      lastWasBareVerb = false;
      continue;
    }
    if (STEP_SPLITTERS.has(t)) {
      if (!(t === 'and' && out[out.length - 1] === 'and')) out.push(t === '&' || t === '+' ? 'and' : t);
      segmentStart = true;
      lastWasBareVerb = false;
      continue;
    }
    if (segmentStart && COMPOUND_NOMINALS[t]) {
      steps.push(`${t} → ${COMPOUND_NOMINALS[t].join(' ')}`);
      out.push(...COMPOUND_NOMINALS[t]);
      segmentStart = false;
      lastWasBareVerb = false;
      continue;
    }
    if (segmentStart || (lastWasBareVerb && t.endsWith('ing'))) {
      const verb = verbLemma(t);
      if (verb) {
        if (!segmentStart) out.push('and'); // "arranging organising" is two activities
        if (verb.join(' ') !== t) steps.push(`${t} → ${verb.join(' ')}`);
        out.push(...verb);
        segmentStart = false;
        lastWasBareVerb = true;
        continue;
      }
    }
    const noun = nounLemma(t);
    if (noun !== t) steps.push(`${t} → ${noun}`);
    out.push(noun);
    segmentStart = false;
    lastWasBareVerb = false;
  }
  while (out.length && STEP_SPLITTERS.has(out[out.length - 1])) out.pop();
  while (out.length && STEP_SPLITTERS.has(out[0])) out.shift();
  const verbal = verbalizeNominals(out, steps);
  return { raw, key: verbal.join(' '), tokens: verbal, protocol, tags, steps };
}

/**
 * Rewrite noun phrase segments that end in an action noun as verb phrases:
 * "shelf stocking" → "stock shelf", "food preparation" → "prepare food".
 * Segments that already start with a verb are left alone.
 */
function verbalizeNominals(tokens: string[], steps: string[]): string[] {
  const segments: string[][] = [[]];
  const joins: string[] = [];
  for (const t of tokens) {
    if (STEP_SPLITTERS.has(t)) { joins.push(t); segments.push([]); } else segments[segments.length - 1].push(t);
  }
  const rewritten = segments.map((seg) => {
    if (seg.length < 2 || VERBS.has(seg[0])) return seg;
    let end = seg.findIndex((t) => PREPOSITIONS.has(t));
    if (end === -1) end = seg.length;
    if (end < 2) return seg;
    const last = seg[end - 1];
    const verb = NOMINALIZATIONS[last]?.split(' ') ?? (last.endsWith('ing') ? verbLemma(last) : null);
    if (!verb) return seg;
    const next = [...verb, ...seg.slice(0, end - 1), ...seg.slice(end)];
    steps.push(`"${seg.slice(0, end).join(' ')}" → "${[...verb, ...seg.slice(0, end - 1)].join(' ')}"`);
    return next;
  });
  const out: string[] = [];
  rewritten.forEach((seg, i) => {
    if (i > 0) out.push(joins[i - 1]);
    out.push(...seg);
  });
  return out;
}

/** Readable title for a normalized key, e.g. "wash dish" to "Wash dish". */
export function titleCase(key: string): string {
  return key ? key[0].toUpperCase() + key.slice(1) : key;
}
