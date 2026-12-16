import { useCallback, useEffect, useMemo, useState } from 'react';
import { analyzeLabel, compatibleTaskIds } from '../../../src/core/registry';
import { ask, BASE_ABS, FLAG, fmt, pct, taskLabels, workbenchRules, type Data, type Task } from '../data';
import type { WorkerResponse } from '../worker';
import { Badge, CopyButton, LabelFlags, queryParam, Spinner } from '../ui';

const THRESHOLD = 0.6;
const EXAMPLES = ['wash the dishes', 'fold laundry', 'iron clothes', 'put the credit cards into the card holder', 'clean the kitchen', 'sort LEGOs into containers by color', 'hang laundry', 'prepare coffee'];

type SearchResponse = Extract<WorkerResponse, { type: 'search' }>;

export function Search({ data }: { data: Data }) {
  const initial = queryParam('q') ?? '';
  const [q, setQ] = useState(initial);
  const [query, setQuery] = useState(initial);
  const [res, setRes] = useState<SearchResponse | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback((text: string) => {
    const t = text.trim();
    if (!t) return;
    setQuery(t);
    setRes(null);
    setError(null);
    setStatus('Starting');
    const hash = `#/search?q=${encodeURIComponent(t)}`;
    if (window.location.hash !== hash) window.history.replaceState(null, '', hash);
    ask<SearchResponse>({ type: 'search', query: t, threshold: 0.3, base: BASE_ABS, k: 8 }, setStatus)
      .then((r) => { setRes(r); setStatus(null); })
      .catch((e) => { setError(String(e.message ?? e)); setStatus(null); });
  }, []);

  useEffect(() => { if (initial) run(initial); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const parsed = useMemo(() => {
    if (!query) return null;
    const a = analyzeLabel(query, data.decisions);
    const exact = a.taskKeys.map((k) => data.index.taskIds.get(k)).filter((x): x is number => x !== undefined);
    const ids = compatibleTaskIds(a.taskKeys, data.index.taskIds);
    return { analysis: a, ids, exact };
  }, [query, data]);

  const taskIds = useMemo(() => {
    if (parsed?.ids.length) return parsed.ids;
    if (res?.tasks.length) return [res.tasks[0].taskId];
    return [];
  }, [parsed, res]);
  const how = parsed?.ids.length ? 'parsed' : res ? 'nearest' : null;
  const tasks = taskIds.map((id) => data.tasks[id]).sort((a, b) => b.singleEpisodes - a.singleEpisodes);
  const primaryIds = parsed?.exact.length ? parsed.exact : tasks.length ? [tasks[0].id] : [];
  const evalRow = data.evaluation?.rows.find((r) => r.query.toLowerCase() === query.toLowerCase());

  return (
    <div className="stack">
      <section>
        <h1>Search by task</h1>
        <p className="lede">
          Type a task the way a researcher would. The left column is this registry; the right column is the Research Workbench&rsquo;s
          semantic task search, run in your browser on its own live index and model, exactly as its page does.
        </p>
      </section>
      <form className="panel tight" onSubmit={(e) => { e.preventDefault(); run(q); }}>
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <input type="search" aria-label="Task to search" placeholder="for example: wash the dishes" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="primary" type="submit">Search</button>
        </div>
        <div className="row" style={{ marginTop: 10, gap: 6 }}>
          {EXAMPLES.map((x) => <button key={x} type="button" className="chip" onClick={() => { setQ(x); run(x); }}>{x}</button>)}
        </div>
      </form>

      {evalRow && (
        <div className="callout">
          Measured for this task against {fmt(evalRow.judged)} independently judged labels:
          the workbench search returns <b>{pct(evalRow.workbench.recall)}</b> of the task&rsquo;s episodes at <b>{pct(evalRow.workbench.precision)}</b> precision,
          the registry <b>{pct(evalRow.registry.recall)}</b> at <b>{pct(evalRow.registry.precision)}</b>.
        </div>
      )}

      {query && (
        <div className="compare">
          <RegistryColumn data={data} tasks={tasks} primaryIds={primaryIds} how={how} related={res?.tasks.filter((t) => !taskIds.includes(t.taskId) && t.score >= 0.55).slice(0, 5) ?? []} />
          <WorkbenchColumn data={data} res={res} status={status} error={error} tasks={tasks} />
        </div>
      )}
    </div>
  );
}

function RegistryColumn({ data, tasks, primaryIds, how, related }: { data: Data; tasks: Task[]; primaryIds: number[]; how: string | null; related: { taskId: number; score: number }[] }) {
  if (!tasks.length) {
    return <div className="panel"><h2>Task registry</h2>{how === null ? <Spinner text="Finding the task" /> : <p className="empty">No task matched.</p>}</div>;
  }
  const primary = primaryIds.map((id) => data.tasks[id]);
  const variants = tasks.filter((t) => !primaryIds.includes(t.id));
  const all = tasks.flatMap((t) => taskLabels(data, t).map((l) => ({ ...l, task: t })));
  const seen = new Set<number>();
  const unique = all.filter((l) => (seen.has(l.index) ? false : (seen.add(l.index), true)));
  const single = unique.filter((l) => l.flags & FLAG.single).sort((a, b) => b.episodes - a.episodes);
  const compound = unique.filter((l) => !(l.flags & FLAG.single)).sort((a, b) => b.episodes - a.episodes);
  const episodes = single.reduce((a, l) => a + l.episodes, 0);
  const hidden = single.filter((l) => !(l.flags & FLAG.indexed)).reduce((a, l) => a + l.episodes, 0);
  return (
    <div className="panel stack" style={{ gap: 14 }}>
      <div>
        <div className="eyebrow">Task registry</div>
        <p className="small muted" style={{ marginTop: 4 }}>
          {how === 'parsed' ? 'The query was read the same way as a label: normalized, split into steps, mapped through the reviewed verb groups.' : 'No task has exactly this wording, so this is the task whose name is closest in meaning.'}
        </p>
      </div>
      <div className="stack" style={{ gap: 10 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2>{primary.map((t, i) => <span key={t.id}>{i > 0 && ' + '}<a href={`#/task/${t.id}`}>{t.name}</a></span>)}</h2>
          <Badge tone="accent">{primary[0]?.category}</Badge>
        </div>
        {variants.length > 0 && (
          <p className="small muted">
            Includes {variants.length === 1 ? 'one variant' : `${variants.length} variants`} with a destination that does not conflict:{' '}
            {variants.slice(0, 6).map((t, i) => <span key={t.id}>{i > 0 && ', '}<a href={`#/task/${t.id}`}>{t.name}</a></span>)}{variants.length > 6 && ` and ${variants.length - 6} more`}.
          </p>
        )}
        <div className="row small" style={{ gap: 16 }}>
          <span><b className="num">{fmt(episodes)}</b> episodes</span>
          <span><b className="num">{single.length}</b> spellings</span>
          {hidden > 0 && <span style={{ color: 'var(--bad)' }}><b className="num">{fmt(hidden)}</b> episodes under labels the semantic index lacks</span>}
        </div>
        <div className="scroll" style={{ maxHeight: 300 }}>
          <table>
            <thead><tr><th>Label as stored</th><th className="n">Episodes</th></tr></thead>
            <tbody>
              {single.map((l) => (
                <tr key={l.index}>
                  <td><span className="label-text">{l.raw}</span> <LabelFlags flags={l.flags} />{!primaryIds.includes(l.task.id) && <span className="why"> · {l.task.name}</span>}</td>
                  <td className="n">{fmt(l.episodes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {compound.length > 0 && (
          <details>
            <summary>Also a step in {compound.length} compound labels ({fmt(compound.reduce((a, l) => a + l.episodes, 0))} episodes)</summary>
            <div className="scroll" style={{ maxHeight: 220, marginTop: 8 }}>
              <table><tbody>{compound.slice(0, 200).map((l) => <tr key={l.index}><td className="label-text">{l.raw}</td><td className="n">{fmt(l.episodes)}</td></tr>)}</tbody></table>
            </div>
          </details>
        )}
        <div className="row" style={{ gap: 8 }}>
          <CopyButton text={workbenchRules(single.map((l) => l.raw))} label="Copy as workbench rules" done="Copied: paste into Custom rules with match any" />
          <CopyButton text={JSON.stringify(single.map((l) => l.raw), null, 1)} label="Copy labels as JSON" done="Copied the label list" />
        </div>
      </div>
      {related.length > 0 && (
        <div>
          <h3>Related but different tasks</h3>
          <div className="row" style={{ gap: 6, marginTop: 8 }}>
            {related.map((r) => <a key={r.taskId} className="badge" href={`#/task/${r.taskId}`}>{data.tasks[r.taskId].name}</a>)}
          </div>
        </div>
      )}
    </div>
  );
}

function WorkbenchColumn({ data, res, status, error, tasks }: { data: Data; res: SearchResponse | null; status: string | null; error: string | null; tasks: Task[] }) {
  const taskSet = new Set(tasks.map((t) => t.id));
  const hits = res?.workbench.filter((h) => h.score >= THRESHOLD) ?? [];
  const verdict = (name: string) => {
    const i = data.labelByRaw.get(name);
    if (i === undefined) return { kind: 'unknown' as const, task: null };
    const ids = data.labels[i][3];
    if (ids.length === 1 && taskSet.has(ids[0])) return { kind: 'same' as const, task: null };
    if (ids.some((x) => taskSet.has(x))) return { kind: 'compound' as const, task: null };
    return { kind: 'different' as const, task: ids.length ? data.tasks[ids[0]] : null };
  };
  const scored = new Map(res?.workbench.map((h) => [h.name, h.score]) ?? []);
  const missing = tasks.flatMap((t) => taskLabels(data, t).filter((l) => l.flags & FLAG.single))
    .filter((l) => !hits.some((h) => h.name === l.raw));
  const same = hits.filter((h) => verdict(h.name).kind === 'same');
  const other = hits.filter((h) => verdict(h.name).kind === 'different');

  return (
    <div className="panel stack" style={{ gap: 14 }}>
      <div>
        <div className="eyebrow">Workbench semantic task search today</div>
        <p className="small muted" style={{ marginTop: 4 }}>
          Same model (all-MiniLM-L6-v2, q8), same index file, same scoring, threshold {THRESHOLD.toFixed(2)}.
          {res && <> Index generated {res.workbenchGeneratedAt.slice(0, 10)} with {fmt(res.workbenchLabels)} labels; counts shown are the index&rsquo;s own.</>}
        </p>
      </div>
      {error && <div className="callout warn">The workbench index could not be loaded: {error}</div>}
      {!res && !error && <Spinner text={status ?? 'Waiting'} />}
      {res && (
        <>
          <div className="row small" style={{ gap: 16 }}>
            <span><b className="num">{hits.length}</b> labels returned</span>
            <span style={{ color: 'var(--good)' }}><b className="num">{same.length}</b> are this task</span>
            <span style={{ color: 'var(--bad)' }}><b className="num">{other.length}</b> are other tasks</span>
            <span className="faint">{res.ms} ms</span>
          </div>
          <div className="scroll" style={{ maxHeight: 300 }}>
            <table>
              <thead><tr><th>Returned label</th><th className="n">Score</th><th className="n">Episodes</th></tr></thead>
              <tbody>
                {hits.slice(0, 300).map((h) => {
                  const v = verdict(h.name);
                  return (
                    <tr key={h.name}>
                      <td>
                        <span className="label-text">{h.name}</span>{' '}
                        {v.kind === 'same' && <Badge tone="good">this task</Badge>}
                        {v.kind === 'compound' && <Badge tone="violet">compound</Badge>}
                        {v.kind === 'different' && <Badge tone="bad" title="The registry maps this label to a different task">{v.task ? v.task.name : 'other task'}</Badge>}
                      </td>
                      <td className="n">{h.score.toFixed(2)}</td>
                      <td className="n">{fmt(h.count)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {missing.length > 0 && (
            <div>
              <h3>Labels of this task it does not return</h3>
              <div className="scroll" style={{ maxHeight: 220, marginTop: 8 }}>
                <table>
                  <tbody>
                    {missing.map((l) => (
                      <tr key={l.index}>
                        <td>
                          <span className="label-text">{l.raw}</span>{' '}
                          {l.flags & FLAG.indexed ? <Badge tone="warn">scored {scored.has(l.raw) ? scored.get(l.raw)!.toFixed(2) : 'below 0.30'}</Badge> : <Badge tone="bad">not in the index</Badge>}
                        </td>
                        <td className="n">{fmt(l.episodes)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
