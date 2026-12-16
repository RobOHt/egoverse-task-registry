// Validate the language model answers, apply the recorded review overrides, and write the merged
// decision files that the build uses. Every merge stays reviewable in data/llm/review.md.
//
//   npm run llm:merge

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { LLM_DIR } from './sources';

const REQ = join(LLM_DIR, 'requests');
const RES = join(LLM_DIR, 'responses');
const readJson = (p: string) => JSON.parse(readFileSync(p, 'utf8'));

interface Group { canonical: string; verbs: string[] }
interface Overrides {
  /** Verb pairs that must never share a group, for any object: [["fold","stack"], ...]. */
  neverMerge: [string, string][];
  /** Verb groups to drop for one object, by canonical verb: { "skirt": ["fold"] }. */
  dropGroups: Record<string, string[]>;
  reasons: Record<string, string>;
}

export function mergeVerbGroups() {
  const overrides: Overrides = existsSync(join(LLM_DIR, 'overrides.json'))
    ? readJson(join(LLM_DIR, 'overrides.json'))
    : { neverMerge: [], dropGroups: {}, reasons: {} };
  const never = new Set(overrides.neverMerge.map(([a, b]) => [a, b].sort().join('|')));
  const heads: Record<string, { groups: Group[] }> = {};
  const problems: string[] = [];
  const review: string[] = ['# Verb group review', '', 'Every merge proposed by the language model, after validation and overrides. Lines marked "rejected" were removed by a rule in `data/llm/overrides.json`.', ''];
  let proposed = 0;
  let kept = 0;
  const files = readdirSync(REQ).filter((f) => f.startsWith('verb-groups-')).sort();
  for (const f of files) {
    const request = readJson(join(REQ, f)) as { heads: { head: string; verbs: { verb: string }[] }[] };
    const resPath = join(RES, f);
    if (!existsSync(resPath)) { problems.push(`missing response ${f}`); continue; }
    const response = readJson(resPath) as { heads: Record<string, { groups: Group[] }> };
    for (const h of request.heads) {
      const allowed = new Set(h.verbs.map((v) => v.verb));
      const entry = response.heads[h.head];
      if (!entry) { problems.push(`${f}: head "${h.head}" missing`); continue; }
      const used = new Set<string>();
      const groups: Group[] = [];
      for (const g of entry.groups ?? []) {
        proposed++;
        const verbs = [...new Set(g.verbs)];
        const bad = verbs.filter((v) => !allowed.has(v) || used.has(v));
        if (bad.length || !verbs.includes(g.canonical) || verbs.length < 2) {
          problems.push(`${f}: head "${h.head}" invalid group ${JSON.stringify(g)}`);
          continue;
        }
        const clash = verbs.flatMap((a) => verbs.filter((b) => a < b && never.has([a, b].join('|'))).map((b) => `${a}/${b}`));
        const dropped = overrides.dropGroups[h.head]?.includes(g.canonical);
        if (clash.length || dropped) {
          const why = clash.length ? `never merge ${clash.join(', ')}` : `dropped for "${h.head}"`;
          review.push(`- ${h.head}: ${verbs.join(' = ')}  (rejected: ${why})`);
          continue;
        }
        verbs.forEach((v) => used.add(v));
        groups.push({ canonical: g.canonical, verbs });
        kept++;
        review.push(`- ${h.head}: ${verbs.join(' = ')}`);
      }
      heads[h.head] = { groups };
    }
  }
  writeFileSync(join(LLM_DIR, 'verb-groups.json'), `${JSON.stringify({ heads }, null, 1)}\n`);
  review.splice(3, 0, `${kept} of ${proposed} proposed groups kept across ${Object.keys(heads).length} objects.`, '');
  writeFileSync(join(LLM_DIR, 'review.md'), `${review.join('\n')}\n`);
  return { heads: Object.keys(heads).length, proposed, kept, problems };
}

export function mergeSynonyms() {
  const path = join(RES, 'object-synonyms.json');
  if (!existsSync(path)) return { groups: 0, problems: ['missing object-synonyms response'] };
  const request = readJson(join(REQ, 'object-synonyms.json')) as { heads: { head: string }[] };
  const allowed = new Set(request.heads.map((h) => h.head));
  const response = readJson(path) as { groups: { canonical: string; nouns: string[] }[] };
  const used = new Set<string>();
  const groups: { canonical: string; nouns: string[] }[] = [];
  const problems: string[] = [];
  for (const g of response.groups) {
    const nouns = [...new Set(g.nouns)];
    if (nouns.some((n) => !allowed.has(n) || used.has(n)) || !nouns.includes(g.canonical) || nouns.length < 2) {
      problems.push(`invalid synonym group ${JSON.stringify(g)}`);
      continue;
    }
    nouns.forEach((n) => used.add(n));
    groups.push({ canonical: g.canonical, nouns });
  }
  writeFileSync(join(LLM_DIR, 'object-synonyms.json'), `${JSON.stringify({ groups }, null, 1)}\n`);
  return { groups: groups.length, problems };
}

export function mergeNominals() {
  const path = join(RES, 'nominals.json');
  if (!existsSync(path)) return { items: 0, problems: ['missing nominals response'] };
  const request = readJson(join(REQ, 'nominals.json')) as { items: { text: string }[] };
  const response = readJson(path) as { items: Record<string, { phrase?: string; activity?: string }> };
  const items: Record<string, { phrase?: string; activity?: string }> = {};
  const problems: string[] = [];
  for (const { text } of request.items) {
    const v = response.items[text];
    if (!v || (!v.phrase && !v.activity) || (v.phrase && v.activity)) { problems.push(`nominal "${text}" missing or ambiguous`); continue; }
    items[text] = v.phrase ? { phrase: v.phrase.trim().toLowerCase() } : { activity: v.activity!.trim().toLowerCase() };
  }
  writeFileSync(join(LLM_DIR, 'nominals.json'), `${JSON.stringify({ items }, null, 1)}\n`);
  return { items: Object.keys(items).length, problems };
}

const vg = mergeVerbGroups();
const os = mergeSynonyms();
const nm = mergeNominals();
writeFileSync(join(LLM_DIR, 'summary.json'), `${JSON.stringify({ verbGroups: { objects: vg.heads, proposed: vg.proposed, kept: vg.kept }, objectSynonymGroups: os.groups, nominals: nm.items }, null, 1)}
`);
console.log(JSON.stringify({ verbGroups: vg, objectSynonyms: os, nominals: nm }, null, 1));
