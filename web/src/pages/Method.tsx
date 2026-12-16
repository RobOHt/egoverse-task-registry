import { fmt, pct, REPO_URL, type Data } from '../data';

const file = (path: string) => `${REPO_URL}/blob/main/${path}`;

export function Method({ data }: { data: Data }) {
  const { meta, evaluation } = data;
  const r = meta.registry as Data['meta']['registry'] & { verbGroupObjects?: number; verbGroupsProposed?: number };
  return (
    <div className="stack" style={{ gap: 22 }}>
      <section>
        <h1>Method and evaluation</h1>
        <p className="lede">
          Everything here is reproducible from the repository: one command snapshots the public metadata, one builds the registry,
          one runs the evaluation. Code decides wherever a rule is enough; a language model only answers small, reviewable questions.
        </p>
      </section>

      <section className="steps">
        <div className="step"><b>1. Snapshot</b>Task labels and episode counts from the workbench catalog, its typeahead and its semantic index file. {fmt(r.labels)} labels.</div>
        <div className="step"><b>2. Normalize</b>Case, separators, articles, plurals, -ing forms, British spelling, protocol prefixes and status words. {fmt(r.normalizedKeys)} distinct forms.</div>
        <div className="step"><b>3. Split into steps</b>Verb, object and destination for each step, so <code>clean_table_and_wash_dishes</code> is two tasks.</div>
        <div className="step"><b>4. Reviewed decisions</b>Which verbs mean the same task for an object, decided by a language model and checked: {fmt(r.verbGroups)} groups kept of {fmt(r.verbGroupsProposed ?? r.verbGroups)} proposed.</div>
        <div className="step"><b>5. Registry and search</b>{fmt(r.tasks)} tasks, searchable by meaning in the browser with the same model the workbench uses.</div>
      </section>

      <section className="grid k2">
        <div className="panel">
          <h2>What the language model decides, and what it does not</h2>
          <ul style={{ paddingLeft: 18, marginTop: 10, display: 'grid', gap: 8 }}>
            <li><b>Verb groups.</b> For the {r.verbGroupObjects ?? 383} most common objects, which verbs name the same task: for dishes, wash, clean, do and scrub are one task, while dry, put away, load and unload stay separate. Opposites and different goals are never merged, by rule. <a href={file('data/llm/review.md')}>Every merge</a>.</li>
            <li><b>Noun phrase labels.</b> {r.nominals} labels that name no action, such as <code>cup_on_saucer</code> (read as placing a cup on a saucer) or <code>carpentry</code> (an activity, not a single task).</li>
            <li><b>Object synonyms.</b> Only true synonyms, such as clothes and clothing; {r.objectSynonymGroups} groups.</li>
            <li>Everything else is plain code with tests: normalization, step parsing, destinations, the contract checks and the mapping itself, so new labels at ingest are mapped without a model call. <a href={file('data/llm/PROMPTS.md')}>Prompts</a>, <a href={file('data/llm/overrides.json')}>review overrides</a>.</li>
          </ul>
        </div>
        <div className="panel">
          <h2>How it would run inside a data engine</h2>
          <ul style={{ paddingLeft: 18, marginTop: 10, display: 'grid', gap: 8 }}>
            <li><b>At ingest.</b> The delivery check that already validates zarr stores runs the mapper on each proposed task_name: known and respelled names are mapped automatically, compound and new ones go to a review queue with the nearest tasks attached.</li>
            <li><b>As data.</b> A <code>tasks</code> table (key, name, category) and a <code>task_labels</code> table (raw label, task keys, decision, reviewer) next to <code>app.episodes</code>; episode counts per task come from a group by, or a ClickHouse view at larger scale.</li>
            <li><b>For search.</b> Task names are embedded when a task is created, so the semantic index can never fall behind the labels it searches.</li>
            <li><b>At the source.</b> The capture app&rsquo;s task picker offers registry tasks first, which stops most new spellings before they exist.</li>
            <li><b>For delivery.</b> A customer spec names registry tasks; the cohort is every label mapped to them, pinned by episode hash as the dataset builder already does.</li>
          </ul>
        </div>
      </section>

      {evaluation && (
        <section className="panel">
          <h2>Evaluation on thirty common tasks</h2>
          <p className="muted" style={{ marginTop: 6 }}>
            Tasks were chosen from the most frequent live labels before any result was computed. For each one, the candidates are everything
            either system returns plus near misses (workbench scores down to 0.45 and labels sharing the task&rsquo;s object), {fmt(evaluation.summary.judgedLabels)} labels in all.
            A different model than the one that made the registry decisions judged each candidate against a written definition, from the label text alone,
            without seeing either system&rsquo;s answer (<a href={file('data/eval/JUDGE.md')}>instructions</a>, <a href={file('data/eval/targets.json')}>definitions</a>,
            {' '}<a href={file('data/eval/results.json')}>results</a>). Shares are weighted by episodes, using live counts where the snapshot has them.
          </p>
          <div className="grid k4" style={{ marginTop: 14 }}>
            <div className="panel tight"><div className="small muted">Workbench recall</div><div style={{ fontSize: 24, fontWeight: 680 }} className="num">{pct(evaluation.summary.workbench.recall, 1)}</div></div>
            <div className="panel tight"><div className="small muted">Workbench precision</div><div style={{ fontSize: 24, fontWeight: 680 }} className="num">{pct(evaluation.summary.workbench.precision, 1)}</div></div>
            <div className="panel tight"><div className="small muted">Registry recall</div><div style={{ fontSize: 24, fontWeight: 680, color: 'var(--accent)' }} className="num">{pct(evaluation.summary.registry.recall, 1)}</div></div>
            <div className="panel tight"><div className="small muted">Registry precision</div><div style={{ fontSize: 24, fontWeight: 680, color: 'var(--accent)' }} className="num">{pct(evaluation.summary.registry.precision, 1)}</div></div>
          </div>
          {evaluation.history && evaluation.history.length > 1 && (
            <p className="small muted" style={{ marginTop: 12 }}>
              Registry history: {evaluation.history.map((h, i) => (
                <span key={h.version}>{i > 0 && '; '}<b>{h.version}</b> ({h.rule}) recall {pct(h.recall, 1)}, precision {pct(h.precision, 1)}</span>
              ))}. The v2 rule was added after reading the v1 misses; it is a general rule, not a per task fix, and both runs are kept in <a href={file('data/eval')}>data/eval</a>.
            </p>
          )}
          <div className="scroll" style={{ marginTop: 14, maxHeight: 620 }}>
            <table>
              <thead>
                <tr><th>Task searched</th><th className="n">Judged</th><th className="n">Task episodes</th><th className="n">Workbench recall</th><th className="n">precision</th><th className="n">Registry recall</th><th className="n">precision</th></tr>
              </thead>
              <tbody>
                {evaluation.rows.map((row) => (
                  <tr key={row.id}>
                    <td><a href={`#/search?q=${encodeURIComponent(row.query)}`}>{row.query}</a></td>
                    <td className="n">{fmt(row.judged)}</td>
                    <td className="n">{fmt(row.relevantEpisodes)}</td>
                    <td className="n">{pct(row.workbench.recall)}</td>
                    <td className="n">{pct(row.workbench.precision)}</td>
                    <td className="n" style={{ color: 'var(--accent)' }}>{pct(row.registry.recall)}</td>
                    <td className="n" style={{ color: 'var(--accent)' }}>{pct(row.registry.precision)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h3 style={{ marginTop: 16 }}>Where the registry still misses</h3>
          <ul style={{ paddingLeft: 18, marginTop: 8, display: 'grid', gap: 6 }} className="small">
            {evaluation.rows.filter((row) => row.examples.missedByRegistry.length || row.examples.wrongInRegistry.length).slice(0, 8).map((row) => (
              <li key={row.id}>
                <b>{row.query}</b>:{' '}
                {row.examples.missedByRegistry.slice(0, 3).map((e) => <span key={e.label}><code>{e.label}</code> ({fmt(e.episodes)}) missed; </span>)}
                {row.examples.wrongInRegistry.slice(0, 2).map((e) => <span key={e.label}><code>{e.label}</code> ({fmt(e.episodes)}) included but judged different; </span>)}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="panel">
        <h2>Limits</h2>
        <ul style={{ paddingLeft: 18, marginTop: 10, display: 'grid', gap: 6 }}>
          <li>The snapshot holds {fmt(r.labels)} labels: the {fmt(meta.index.labels)} in the semantic index plus the live labels returned by the catalog and the typeahead queries ({fmt(meta.live.labelsSeen)} live labels in all). The live database has {fmt(meta.live.distinctTasks)}; the rest are rarer labels the snapshot did not query. Counts are live where the snapshot saw the label and from the October index otherwise.</li>
          <li>The registry is flat: &ldquo;prepare onions&rdquo; does not include &ldquo;chop onions&rdquo;, which the judge counted as preparation. A parent and child layer over tasks would fix this.</li>
          <li>Some calls are genuinely ambiguous and the judges themselves differed: one counted <code>iron_cloth</code> as ironing clothes, another left <code>fold_cloth</code> out of folding clothes. The registry keeps cloth and clothes apart, and the labeling model grouped &ldquo;clean up the kitchen&rdquo; with tidying, where the judge did not.</li>
          <li>Labels are judged from their text. A label whose video shows a different task than its name is out of scope here; that is the job of model based QA on the clips.</li>
          <li>Verb groups cover the most common objects; rarer objects fall back to exact verbs, which can split a task in two but never merges two tasks.</li>
          <li>Independent demo: not affiliated with Mecka AI or the EgoVerse consortium, and it only reads public metadata.</li>
        </ul>
      </section>
    </div>
  );
}
