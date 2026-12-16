import { useMemo } from 'react';
import { FLAG, fmt, pct, type Data } from '../data';
import { Bar, Kpi, Meter } from '../ui';

export function Overview({ data }: { data: Data }) {
  const { meta, evaluation } = data;
  const fragmented = useMemo(() => data.tasks
    .map((t) => ({ t, spellings: t.labels.filter((i) => data.labels[i][2] & FLAG.single).length }))
    .filter((x) => x.spellings > 1)
    .sort((a, b) => b.t.singleEpisodes - a.t.singleEpisodes)
    .slice(0, 12), [data]);
  const wash = evaluation?.rows.find((r) => r.id === 'wash-dishes');
  const f = meta.freshness;
  const c = meta.contract;
  const tn = c.taskNames;

  return (
    <div className="stack" style={{ gap: 22 }}>
      <section>
        <div className="eyebrow">EgoVerse task labels, {fmt(meta.live.active)} episodes</div>
        <h1 style={{ marginTop: 6 }}>{fmt(meta.live.distinctTasks)} task labels, far fewer tasks</h1>
        <p className="lede">
          The same task is stored under many names: <code>wash_dishes</code>, <code>wash dishes</code>, <code>Wash_dishes</code>,
          {' '}<code>dishwashing</code>, <code>freeform_do_dishes</code>. This demo gives every task one entry, finds data under every spelling,
          and turns ingest step 2 of the EgoVerse runbook (&ldquo;map each vendor-proposed task_name to an existing task&rdquo;) into code that
          explains each decision.
        </p>
        <div className="row" style={{ marginTop: 16 }}>
          <a className="button" href="#/search?q=wash%20the%20dishes" style={{ background: 'var(--accent)', color: '#fff', borderColor: 'var(--accent)' }}>Compare a search</a>
          <a className="button" href="#/ingest">Map a delivery&rsquo;s task names</a>
          <a className="button" href="#/method">How it works</a>
        </div>
      </section>

      <section className="grid k4">
        <Kpi label="Distinct task labels in the live database" value={fmt(meta.live.distinctTasks)} note={`for ${fmt(meta.live.active)} active episodes`} />
        <Kpi label="Canonical tasks in this registry" value={fmt(meta.registry.tasks)} note={`from the ${fmt(meta.registry.labels)} labels in this snapshot; ${fmt(meta.registry.tasksWithSeveralSpellings)} have several spellings`} tone="good" />
        <Kpi label="Age of the workbench semantic index" value={`${meta.index.ageDays} days`} note={`generated ${meta.index.generatedAt.slice(0, 10)} with ${fmt(meta.index.labels)} labels`} tone="alert" />
        <Kpi label="Common labels semantic search cannot see" value={`${f.topMissing} of ${f.topLabels}`} note={`of today's most common labels, holding ${fmt(f.topMissingEpisodes)} episodes`} tone="alert" />
      </section>

      {evaluation && (
        <section className="panel">
          <h2>Thirty common tasks, judged independently</h2>
          <p className="muted" style={{ marginTop: 6 }}>
            For each task a researcher searches the way the Research Workbench does today (semantic task search, its own index and model,
            threshold 0.60) and through this registry. A separate model judged {fmt(evaluation.summary.judgedLabels)} pooled labels against a written
            definition of each task. Shares are weighted by episodes.
          </p>
          <div className="grid k2" style={{ marginTop: 16 }}>
            <div className="stack" style={{ gap: 8 }}>
              <h3>Share of the task&rsquo;s episodes returned (recall)</h3>
              <Meter label="Workbench search" value={evaluation.summary.workbench.recall} color="#9aa3b2" />
              <Meter label="Task registry" value={evaluation.summary.registry.recall} color="var(--accent)" />
            </div>
            <div className="stack" style={{ gap: 8 }}>
              <h3>Share of returned episodes that are the task (precision)</h3>
              <Meter label="Workbench search" value={evaluation.summary.workbench.precision} color="#9aa3b2" />
              <Meter label="Task registry" value={evaluation.summary.registry.precision} color="var(--accent)" />
            </div>
          </div>
          <p style={{ marginTop: 14 }}>
            The workbench search returns <b>{pct(evaluation.summary.workbench.recall)}</b> of the matching episodes at <b>{pct(evaluation.summary.workbench.precision)}</b> precision;
            the registry returns <b>{pct(evaluation.summary.registry.recall)}</b> at <b>{pct(evaluation.summary.registry.precision)}</b>.
            {' '}<a href="#/method">Per task results and method</a>
          </p>
        </section>
      )}

      {wash && (
        <section className="panel">
          <h2>Example: a training set for &ldquo;wash the dishes&rdquo;</h2>
          <p className="muted" style={{ marginTop: 6 }}>
            {fmt(wash.relevantEpisodes)} episodes in this snapshot are judged to be washing dishes, under {wash.relevantLabels} different labels.
          </p>
          <div className="grid k2" style={{ marginTop: 14 }}>
            <div>
              <h3>Workbench semantic search</h3>
              <div style={{ marginTop: 8 }}>
                <Bar parts={[
                  { value: wash.workbench.correctEpisodes, color: 'var(--good)', label: 'washing dishes' },
                  { value: Math.round(wash.workbench.episodes * wash.workbench.judgedShare) - wash.workbench.correctEpisodes, color: 'var(--bad)', label: 'other tasks' },
                  { value: wash.relevantEpisodes - wash.workbench.correctEpisodes, color: '#c3c8d1', label: 'missed' },
                ]} />
              </div>
              <p className="small muted" style={{ marginTop: 8 }}>
                Misses {wash.examples.missedByWorkbench.slice(0, 2).map((e) => <code key={e.label}>{e.label}</code>).reduce((a: React.ReactNode[], b, i) => (i ? [...a, ' and ', b] : [b]), [])}
                {wash.examples.wrongInWorkbench.length > 0 && <> and includes {wash.examples.wrongInWorkbench.slice(0, 2).map((e) => <code key={e.label}>{e.label}</code>).reduce((a: React.ReactNode[], b, i) => (i ? [...a, ', ', b] : [b]), [])}</>}.
              </p>
            </div>
            <div>
              <h3>Task registry</h3>
              <div style={{ marginTop: 8 }}>
                <Bar parts={[
                  { value: wash.registry.correctEpisodes, color: 'var(--good)', label: 'washing dishes' },
                  { value: Math.round(wash.registry.episodes * wash.registry.judgedShare) - wash.registry.correctEpisodes, color: 'var(--bad)', label: 'other tasks' },
                  { value: wash.relevantEpisodes - wash.registry.correctEpisodes, color: '#c3c8d1', label: 'missed' },
                ]} />
              </div>
              <p className="small muted" style={{ marginTop: 8 }}><a href="#/search?q=wash%20the%20dishes">Open this comparison live</a></p>
            </div>
          </div>
        </section>
      )}

      <section className="grid k2">
        <div className="panel">
          <h2>Most used tasks with several spellings</h2>
          <p className="muted small" style={{ marginTop: 6 }}>Each row is one canonical task; spellings are distinct labels that mean only that task.</p>
          <table style={{ marginTop: 10 }}>
            <thead><tr><th>Task</th><th className="n">Spellings</th><th className="n">Episodes</th></tr></thead>
            <tbody>
              {fragmented.map(({ t, spellings }) => (
                <tr key={t.id}>
                  <td><a href={`#/task/${t.id}`}>{t.name}</a></td>
                  <td className="n">{spellings}</td>
                  <td className="n">{fmt(t.singleEpisodes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="panel">
          <h2>Against the EgoVerse metadata contract</h2>
          <p className="muted small" style={{ marginTop: 6 }}>
            CONTRIBUTING_DATA.md §6.3 asks for a short, stable, lowercase task_name category and rejects placeholders.
            Counts are over the labels and catalog values in this snapshot.
          </p>
          <ul style={{ marginTop: 10, paddingLeft: 18, display: 'grid', gap: 8 }}>
            <li><b className="num">{fmt(c.catalog.scene.placeholder.episodes)}</b> episodes carry scene <code>unknown</code>, a placeholder the validator rejects, and {fmt(c.catalog.scene.numeric.episodes)} more have a bare number as their scene.</li>
            <li><b className="num">{fmt(c.catalog.operator.sourceAsOperator.episodes)}</b> episodes have an operator value that names their data source instead of a collector, so a &ldquo;no shared operators&rdquo; split cannot separate them.</li>
            {tn.not_lowercase && <li><b className="num">{fmt(tn.not_lowercase.labels)}</b> task labels ({fmt(tn.not_lowercase.episodes)} episodes) are not lowercase, and {fmt(tn.spaces?.labels ?? 0)} use spaces instead of snake_case.</li>}
            {tn.trial_description && <li><b className="num">{fmt(tn.trial_description.labels)}</b> labels ({fmt(tn.trial_description.episodes)} episodes) read like trial descriptions rather than a task category.</li>}
            {tn.status_tag && <li><b className="num">{fmt(tn.status_tag.episodes)}</b> episodes have a status word such as <code>_failure</code> or <code>_retired</code> inside the task name.</li>}
            <li>Only <b className="num">{fmt(c.catalog.licensedEpisodes)}</b> of {fmt(meta.live.active)} episodes carry a license value.</li>
          </ul>
        </div>
      </section>
    </div>
  );
}
