# EgoVerse Task Registry

One name per task for EgoVerse. A canonical task registry built from the task labels people actually typed, a search that finds every spelling of a task, and an ingest mapper that does step 2 of the EgoVerse ingest runbook ("map each vendor-proposed task_name to an existing task") as code that explains every decision.

**Live demo: https://roboht.github.io/egoverse-task-registry/**

![Overview of the registry](docs/uat/01-overview.png)

Independent demo, not affiliated with Mecka AI or the EgoVerse consortium. It reads only metadata that the public EgoVerse Research Workbench serves to every visitor (task label strings and aggregate episode counts).

## What I found using the Research Workbench

I used the public [Research Workbench](https://egoverse-research-workbench.vercel.app/) and Mecka's [Egoverse Explorer](https://partners.mecka.ai/egoverse) the way a researcher building a training set would. On 16 December 2026:

- The live database holds **46,416 distinct task labels** for 824,191 active episodes, and the same task is stored under many of them. Washing dishes alone is `wash_dishes` (39,476 episodes), `wash dishes` (15,143), `dishwashing` (1,375), `freeform_do_dishes` (680), `clean_dishes`, `Wash_dishes` and 40 more.
- Semantic task search runs on a static index (`/semantic/tasks.json`) generated on **10 October 2026** with 28,384 labels. **106 of today's 200 most common labels, holding 133,349 episodes, are not in it**, so searching by meaning can never return them, and the counts it shows are two months old.
- A single similarity threshold cannot separate synonyms from neighbouring tasks. For "wash the dishes" it returns 256 labels: `put_away_dishes` (0.80) and `dry_dishes` (0.76) score above the synonym `dishwashing` (0.70), and `freeform_do_dishes` (0.49) falls under the 0.60 cutoff.
- The data breaks the repository's own metadata contract (CONTRIBUTING_DATA.md §6.3): 17,090 episodes carry the placeholder scene `unknown`, two operator values that name a whole data source cover 53,972 episodes (so a "no shared operators" split cannot separate them), and many task names are capitalized trial descriptions rather than short lowercase categories.

## What it does

| | |
|---|---|
| **Registry** | 30,712 labels in this snapshot map to 11,239 tasks; 3,410 tasks have several spellings. Each label is normalized, split into steps (verb, object, destination), and mapped through reviewed verb groups, so `clean_table_and_wash_dishes` is two tasks and `freeform_do_dishes` is washing dishes. |
| **Side by side search** | Runs the workbench's own semantic search in the browser (its index file, fetched live from its URL, the same model and scoring) next to the registry, and marks which returned labels are the task, which are other tasks, and which labels of the task it cannot see. |
| **Ingest mapper** | Paste a delivery's proposed task names. Each one is known, a new spelling of a known task, a known task by the reviewed rules, a compound that is partly new, new (with the nearest tasks for review), or rejected by the contract, with the reason. Exports a mapping CSV. An "October index only" mode maps the live labels the semantic index lacks against only what that index held, as if they were new at ingest. Of the 40 most common, 32 map to known tasks automatically, 1 compound maps partly, and 7 are new tasks for review. |
| **Contract audit** | Counts placeholder scenes, source-as-operator values, non-lowercase and trial-description task names, status words such as `_failure` inside task names, and missing licenses. |

## Results

Thirty common tasks, chosen from the most frequent live labels before any result was computed. For each one I pooled every label either system returns plus near misses (7,162 labels), and an independent judge (Claude Opus 5.5, a different model from the one that made the registry decisions, without seeing either system's output) marked each label as the task, a compound containing it, or different, from the label text and a written definition. Shares are weighted by episodes.

| | Recall | Precision |
|---|---|---|
| Workbench semantic search (threshold 0.60) | 66.4% | 31.4% |
| Registry v1, exact task keys | 93.8% | 99.4% |
| Registry v2, a missing destination never conflicts with one | **96.6%** | **99.0%** |

The v2 rule was added after reading the v1 misses ("hang laundry on drying rack" was split from "hang laundry"). It is a general rule rather than a per task fix, and both runs are kept in [`data/eval`](data/eval). Per task numbers, examples of misses and the remaining weak spots are on the [Method page](https://roboht.github.io/egoverse-task-registry/#/method).

## How it works

1. **Snapshot** (`npm run fetch`): the workbench catalog, its task typeahead (48 queries, one at a time) and its semantic index file. Labels and counts only.
2. **Normalize** (`src/core/normalize.ts`): case, separators, articles, plurals, -ing forms, British spelling, protocol prefixes (`freeform_`, `flagship_`, `EgoWAM_`) and status words (`_failure`, `_retired`) become tags.
3. **Split into steps** (`src/core/steps.ts`): verb, object and destination for each step, with coordination ("wash and dry dishes") and pronouns ("seal it") resolved.
4. **Reviewed decisions** (`data/llm`): a language model (Claude Sonnet 5.5) answered three small questions in recorded batches, namely which verbs name the same task for each of the 383 most common objects, what 220 noun phrase labels mean, and which object nouns are true synonyms. Every one of the 362 proposed verb groups was reviewed against the written rubric and 19 were rejected by recorded rules (opposites such as load and unload, and different goals such as fold and stack). See [`PROMPTS.md`](data/llm/PROMPTS.md), [`review.md`](data/llm/review.md) and [`overrides.json`](data/llm/overrides.json).
5. **Registry and search** (`npm run build:data`): tasks, categories and freshness numbers, plus task name vectors from the same model the workbench uses (all-MiniLM-L6-v2) so search runs in the browser.

Everything after step 4 is plain code, so a new label at ingest is mapped without a model call.

## How it would run inside a data engine

- **At ingest.** The delivery check that already validates zarr stores runs the mapper on each proposed task_name. Known names and new spellings map automatically; compound and new names go to a review queue with the nearest tasks attached; placeholders are rejected, as the validator already does for scene and operator.
- **As data.** A `tasks` table (key, name, category) and a `task_labels` table (raw label, task keys, decision, reviewer) next to `app.episodes`; counts per task come from a group by, or a ClickHouse view at larger scale.
- **For search.** Task names are embedded when a task is created, so the semantic index cannot fall behind the labels it searches.
- **At the source.** The capture app's task picker offers registry tasks first, which stops most new spellings before they exist.
- **For delivery.** A customer spec names registry tasks, and the cohort is every label mapped to them, pinned by episode hash as the dataset builder already does.

## How it was tested

- **Unit tests** (`npm test`, Vitest): 71 tests over the normalizer, the step parser, destinations, the contract checks and the mapper, using real labels from the dataset.
- **End to end tests** (`npm run e2e`, Playwright with the installed Chrome): 5 tests that drive the deployed site over the real network, including the live workbench index and the model download. They check the overview, the side by side search for "wash the dishes" (the workbench returns its 256 labels and misses `wash dishes`), a task page with contract badges, the ingest mapper's decisions and CSV export, and the October simulation. All 5 pass against https://roboht.github.io/egoverse-task-registry/.
- **Acceptance test by hand** on the live URL in a real browser, through every flow and on a phone sized viewport, with the bugs it found fixed and redeployed (a worker resolving data paths against its own URL, "by color" read as a destination, placeholders queued as new tasks instead of rejected, stale cached data after a deploy, and a layout overflow on phones). Screenshots:

| | |
|---|---|
| ![Overview](docs/uat/01-overview.png) | ![Search](docs/uat/02-search-wash-the-dishes.png) |
| ![Task page](docs/uat/03-task-wash-dishes.png) | ![Ingest mapper](docs/uat/04-ingest-messy-delivery.png) |
| ![October simulation](docs/uat/05-ingest-after-october-index.png) | ![Method](docs/uat/06-method-and-evaluation.png) |

- **Evaluation** (`npm run eval`): the pooled, independently judged comparison above, reproducible from [`data/eval`](data/eval). The workbench baseline is reproduced exactly (same model, same int8 vectors, same scoring): "wash the dishes" returns the same 256 labels as the live workbench UI.

## Run it

```bash
npm install
npm test                 # unit tests
npm run fetch            # refresh the snapshot from the public workbench (about 50 requests, 1.5 s apart)
npm run llm:requests     # write the batches for the language model questions
npm run llm:merge        # validate the answers, apply overrides, write data/llm/*.json
npm run build:data       # build the registry and the task vectors into web/public/data
npm run eval             # score both systems against the judgments
npm run dev              # local app on http://localhost:5173
npm run e2e              # end to end tests against the deployed site (E2E_BASE_URL to override)
npm run deploy           # build and publish to the gh-pages branch
```

The deployed snapshot is from 16 December 2026; the overview shows the age of every source.

## Limits

- The snapshot holds 30,712 labels (the semantic index plus the live labels the catalog and typeahead returned); the live database has 46,416.
- Labels are judged from their text. A label whose video shows a different task is the job of model based QA on the clips.
- The registry is flat: "prepare onions" does not include "chop onions". A parent and child layer over tasks would fix this.
- Some calls are ambiguous and reasonable people (and judges) differ, for example whether `iron_cloth` means clothes or fabric.

Built by Robin Zhong with Claude Code. MIT licensed.
