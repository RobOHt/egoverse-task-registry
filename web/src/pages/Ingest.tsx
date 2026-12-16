import { useMemo, useState } from 'react';
import { buildIndex, mapLabel, parsePasted, type Decision, type MapResult } from '../../../src/core/mapper';
import { describeTaskKey } from '../../../src/core/registry';
import { ask, BASE_ABS, FLAG, fmt, type Data } from '../data';
import type { WorkerResponse } from '../worker';
import { Badge, download, Spinner } from '../ui';

type Nearest = Extract<WorkerResponse, { type: 'nearest' }>;

const MESSY = [
  'Washing_the_dishes', 'dish washing', 'clean the dishes', 'wash and put away dishes', 'freeform_fold_towels', 'Fold the T-Shirts',
  'EgoWAM_cup_on_saucer_failure', ' fold_clothes', 'clean_the_kitchen_and_wash_dishes', 'tidy up the desk', 'Sort LEGOs by colour',
  'organise_stationary', 'pack_green_peppers', 'shelf_stocking', 'unknown', 'iron the shirts', 'put the earbuds into the charging case',
  'hand wash clothes', 'continue_assembling_pump_bottles', 'calibrate the tactile glove',
].join('\n');

const DECISION: Record<Decision, { text: string; tone: 'good' | 'accent' | 'violet' | 'warn' | 'bad' }> = {
  known: { text: 'already in the dataset', tone: 'good' },
  respelled: { text: 'new spelling of a known task', tone: 'good' },
  rules: { text: 'known task by reviewed rules', tone: 'accent' },
  partial: { text: 'compound, partly new', tone: 'violet' },
  new: { text: 'new task, needs review', tone: 'warn' },
  rejected: { text: 'rejected by the contract', tone: 'bad' },
};

export function Ingest({ data }: { data: Data }) {
  const liveOnlySample = useMemo(() => data.labels
    .filter((l) => (l[2] & FLAG.live) && !(l[2] & FLAG.indexed))
    .slice(0, 40)
    .map((l) => `${l[0]}\t${l[1]}`).join('\n'), [data]);
  const [text, setText] = useState(MESSY);
  const [october, setOctober] = useState(false);
  // What the registry knew from the October semantic index alone: its labels and the tasks they define.
  const octoberIndex = useMemo(() => {
    const labels = data.labels.filter((l) => l[2] & FLAG.indexed);
    const ids = new Set(labels.flatMap((l) => l[3]));
    return buildIndex(labels, data.tasks.filter((t) => ids.has(t.id)));
  }, [data]);
  const [rows, setRows] = useState<(MapResult & { episodes: number | null })[] | null>(null);
  const [near, setNear] = useState<Map<string, { taskId: number; score: number }[]>>(new Map());
  const [nearStatus, setNearStatus] = useState<string | null>(null);

  const run = () => {
    const items = parsePasted(text);
    const index = october ? octoberIndex : data.index;
    const mapped = items.map((i) => ({ ...mapLabel(i.label, index, data.decisions), episodes: i.episodes }));
    setRows(mapped);
    setNear(new Map());
    const open = [...new Set(mapped.filter((r) => r.decision === 'new' || r.decision === 'partial').map((r) => r.key || r.raw))];
    if (open.length) {
      setNearStatus('Finding the nearest known tasks for review');
      // In the October simulation, only tasks the October index already knew can be suggested.
      const known = october ? new Set(octoberIndex.taskIds.values()) : null;
      ask<Nearest>({ type: 'nearest', texts: open, base: BASE_ABS, k: 12 }, setNearStatus)
        .then((r) => {
          setNear(new Map(open.map((t, i) => [t, r.results[i].filter((x) => !known || known.has(x.taskId)).slice(0, 3)])));
          setNearStatus(null);
        })
        .catch(() => setNearStatus(null));
    }
  };

  const counts = useMemo(() => {
    const c: Record<Decision, number> = { known: 0, respelled: 0, rules: 0, partial: 0, new: 0, rejected: 0 };
    rows?.forEach((r) => { c[r.decision]++; });
    return c;
  }, [rows]);
  const errors = rows?.filter((r) => r.issues.some((i) => i.severity === 'error')).length ?? 0;
  const warnings = rows?.filter((r) => r.issues.some((i) => i.severity === 'warning')).length ?? 0;

  const csv = () => {
    const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const lines = [['proposed_task_name', 'episodes', 'decision', 'mapped_tasks', 'mapped_task_keys', 'new_task_keys', 'issues', 'why'].join(',')];
    rows?.forEach((r) => lines.push([
      esc(r.raw), r.episodes ?? '', r.decision, esc(r.taskIds.map((id) => data.tasks[id].name).join(' | ')),
      esc(r.taskIds.map((id) => data.tasks[id].key).join(' | ')), esc(r.newTaskKeys.join(' | ')),
      esc(r.issues.map((i) => i.code).join(' ')), esc(r.reasons.join('; ')),
    ].join(',')));
    download('task-name-mapping.csv', `${lines.join('\n')}\n`);
  };

  return (
    <div className="stack">
      <section>
        <h1>Ingest mapper</h1>
        <p className="lede">
          Step 2 of the EgoVerse ingest runbook is &ldquo;map each vendor-proposed task_name to an existing task, or add a new task name
          if none fits&rdquo;, done today by reading a notebook groupby. Paste the task names from a delivery, one per line with an optional
          episode count, and get the mapping with the reason for every decision and the §6.3 contract checks.
        </p>
      </section>
      <section className="panel stack" style={{ gap: 12 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <label htmlFor="names"><b>Proposed task names</b></label>
          <div className="row" style={{ gap: 6 }}>
            <button type="button" className="chip" onClick={() => { setText(MESSY); setOctober(false); }}>Sample: a messy delivery</button>
            <button type="button" className="chip" onClick={() => { setText(liveOnlySample); setOctober(true); }}>Sample: labels that arrived after the October index</button>
          </div>
        </div>
        <textarea id="names" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
        <label className="row small" style={{ gap: 8 }}>
          <input type="checkbox" checked={october} onChange={(e) => setOctober(e.target.checked)} />
          Map against the October semantic index only, as if these names were arriving at ingest after {data.meta.index.generatedAt.slice(0, 10)}
        </label>
        <div className="row">
          <button className="primary" type="button" onClick={run}>Map task names</button>
          {rows && <button type="button" onClick={csv}>Download mapping CSV</button>}
          {nearStatus && <Spinner text={nearStatus} />}
        </div>
      </section>

      {rows && (
        <section className="panel stack" style={{ gap: 12 }}>
          <div className="row" style={{ gap: 8 }}>
            <Badge tone="good">{counts.known + counts.respelled} known or respelled</Badge>
            <Badge tone="accent">{counts.rules} mapped by reviewed rules</Badge>
            <Badge tone="violet">{counts.partial} compound, partly new</Badge>
            <Badge tone="warn">{counts.new} new, need review</Badge>
            <Badge tone="bad">{counts.rejected} rejected</Badge>
            <span className="faint small">·</span>
            <Badge tone="bad">{errors} with contract errors</Badge>
            <Badge tone="warn">{warnings} with contract warnings</Badge>
          </div>
          <div className="scroll" style={{ maxHeight: 640 }}>
            <table>
              <thead><tr><th>Proposed name</th><th>Decision</th><th>Task</th><th>Why</th></tr></thead>
              <tbody>
                {rows.map((r, i) => {
                  const d = DECISION[r.decision];
                  const suggestions = near.get(r.key || r.raw);
                  return (
                    <tr key={i}>
                      <td>
                        <span className="label-text">{JSON.stringify(r.raw)}</span>
                        {r.episodes !== null && <div className="faint small num">{fmt(r.episodes)} episodes</div>}
                        <div className="row" style={{ gap: 4, marginTop: 4 }}>
                          {r.issues.filter((x) => x.severity !== 'info').map((x) => <Badge key={x.code} tone={x.severity === 'error' ? 'bad' : 'warn'} title={x.message}>{x.code.replace(/_/g, ' ')}</Badge>)}
                        </div>
                      </td>
                      <td><Badge tone={d.tone}>{d.text}</Badge></td>
                      <td className="small">
                        {r.taskIds.map((id) => <div key={id}><a href={`#/task/${id}`}>{data.tasks[id].name}</a></div>)}
                        {r.newTaskKeys.map((k) => <div key={k} style={{ color: 'var(--warn)' }}>new: {describeTaskKey(k)}</div>)}
                        {suggestions && suggestions.length > 0 && (
                          <div className="why" style={{ marginTop: 4 }}>
                            nearest: {suggestions.map((s) => <a key={s.taskId} href={`#/task/${s.taskId}`} style={{ marginRight: 6 }}>{data.tasks[s.taskId].name} ({s.score.toFixed(2)})</a>)}
                          </div>
                        )}
                      </td>
                      <td className="why">{r.reasons.map((x, j) => <div key={j}>{x}</div>)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
