import { useEffect, useState } from 'react';
import { checkTaskName } from '../../../src/core/contract';
import { ask, BASE_ABS, FLAG, fmt, taskLabels, workbenchRules, type Data } from '../data';
import type { WorkerResponse } from '../worker';
import { Badge, CopyButton, Kpi, LabelFlags } from '../ui';

type Nearest = Extract<WorkerResponse, { type: 'nearest' }>;

export function TaskPage({ data, id }: { data: Data; id: number }) {
  const task = data.tasks[id];
  const [related, setRelated] = useState<{ taskId: number; score: number }[] | null>(null);

  useEffect(() => {
    if (!task) return;
    setRelated(null);
    ask<Nearest>({ type: 'nearest', texts: [task.name], base: BASE_ABS, k: 9 })
      .then((r) => setRelated(r.results[0].filter((x) => x.taskId !== id).slice(0, 8)))
      .catch(() => setRelated([]));
  }, [task, id]);

  if (!task) return <div className="panel">No task with id {id}. <a href="#/search">Search</a></div>;
  const labels = taskLabels(data, task);
  const single = labels.filter((l) => l.flags & FLAG.single);
  const compound = labels.filter((l) => !(l.flags & FLAG.single));
  const hiddenEpisodes = single.filter((l) => !(l.flags & FLAG.indexed)).reduce((a, l) => a + l.episodes, 0);
  const [verb, object, dest] = task.key.split('|');

  return (
    <div className="stack">
      <section>
        <div className="eyebrow"><a href="#/search">Search</a> / task</div>
        <div className="row" style={{ justifyContent: 'space-between', marginTop: 6 }}>
          <h1>{task.name}</h1>
          <Badge tone="accent">{task.category}</Badge>
        </div>
        <p className="muted" style={{ marginTop: 8 }}>
          Task key <code>{task.key}</code>
          {verb === 'activity' ? ' (an activity label that names no single manipulation)' : <> : verb <b>{verb}</b>, object <b>{object || 'none'}</b>{dest && <>, destination <b>{dest}</b></>}.</>}
        </p>
      </section>
      <section className="grid k4">
        <Kpi label="Episodes labeled only with this task" value={fmt(task.singleEpisodes)} />
        <Kpi label="Spellings" value={single.length} note="distinct labels that mean only this task" />
        <Kpi label="Episodes semantic search cannot see" value={fmt(hiddenEpisodes)} note="under labels missing from the workbench index" tone={hiddenEpisodes ? 'alert' : undefined} />
        <Kpi label="Episodes in compound labels" value={fmt(task.compoundEpisodes)} note={`${compound.length} labels where this is one step`} />
      </section>
      <section className="panel">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2>Spellings</h2>
          <div className="row" style={{ gap: 8 }}>
            <CopyButton text={workbenchRules(single.map((l) => l.raw))} label="Copy as workbench rules" done="Copied: paste into Custom rules with match any" />
            <a className="button" href={`#/search?q=${encodeURIComponent(task.name)}`}>Compare search</a>
          </div>
        </div>
        <div className="scroll" style={{ marginTop: 12 }}>
          <table>
            <thead><tr><th>Label as stored</th><th>Contract</th><th className="n">Episodes</th></tr></thead>
            <tbody>
              {single.map((l) => {
                const issues = checkTaskName(l.raw).filter((i) => i.severity !== 'info');
                return (
                  <tr key={l.index}>
                    <td><span className="label-text">{l.raw}</span> <LabelFlags flags={l.flags} /></td>
                    <td>{issues.length ? issues.map((i) => <Badge key={i.code} tone={i.severity === 'error' ? 'bad' : 'warn'} title={i.message}>{i.code.replace(/_/g, ' ')}</Badge>) : <span className="faint small">ok</span>}</td>
                    <td className="n">{fmt(l.episodes)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      {compound.length > 0 && (
        <section className="panel">
          <h2>Compound labels that include this task</h2>
          <div className="scroll" style={{ marginTop: 12, maxHeight: 300 }}>
            <table>
              <thead><tr><th>Label</th><th>Other steps</th><th className="n">Episodes</th></tr></thead>
              <tbody>
                {compound.slice(0, 300).map((l) => (
                  <tr key={l.index}>
                    <td className="label-text">{l.raw}</td>
                    <td className="small">{l.taskIds.filter((t) => t !== task.id).map((t) => <a key={t} href={`#/task/${t}`} style={{ marginRight: 8 }}>{data.tasks[t].name}</a>)}</td>
                    <td className="n">{fmt(l.episodes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <section className="panel">
        <h2>Nearby tasks</h2>
        <p className="small muted" style={{ marginTop: 6 }}>Closest task names by meaning. They are kept as separate tasks because the verb, the object or the destination differs.</p>
        <div className="row" style={{ gap: 6, marginTop: 10 }}>
          {related === null ? <span className="small muted">Loading the model to find nearby tasks</span> : related.map((r) => (
            <a key={r.taskId} className="badge" href={`#/task/${r.taskId}`}>{data.tasks[r.taskId].name} <span className="faint">{r.score.toFixed(2)}</span></a>
          ))}
        </div>
      </section>
    </div>
  );
}
