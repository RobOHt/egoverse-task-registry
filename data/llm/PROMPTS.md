# Language model prompts

These are the exact instructions used for the three labeling batches. Requests are in `data/llm/requests/`, the model's answers in `data/llm/responses/`, and `npm run llm:merge` validates and merges them into `data/llm/verb-groups.json`, `data/llm/object-synonyms.json` and `data/llm/nominals.json`, which the build applies with plain code (`src/core/registry.ts`).

The model only sees aggregated task text (label strings and episode counts). It never sees video, operators or episode ids.

## 1. Verb groups (`verb-groups-N.json`)

You are building a task taxonomy for robot learning data. Each item is an object noun (`head`, for example `dish`) with the verbs that appear with it in task labels, the number of episodes for each verb, and up to two example labels.

For each object, group the verbs that name the same task when applied to that object.

- Two verbs belong together only if a robot policy for one would be trained and evaluated the same way as for the other: the same physical manipulation with the same goal.
- Inflection, phrasing and near synonyms in context are the same task: "clean dishes", "wash dishes", "do the dishes" and "scrub dishes" are one task; "put" and "place" an object somewhere are one task.
- Different physical goals are different tasks even when related: washing, drying, putting away, loading and unloading dishes are five tasks; folding, hanging and ironing clothes are three; preparing food (cutting, mixing) and cooking it (heat) are two.
- Directional opposites are different tasks: load and unload, pack and unpack, put on and take off, open and close.
- When unsure, keep verbs apart. A wrong split only means two entries in the registry; a wrong merge puts the wrong episodes in someone's training set.
- The canonical verb of a group is its most common verb.
- Only output groups with two or more verbs. Every verb you output must appear in the request for that head, and a verb may be in at most one group.

Answer with JSON only:

```json
{"heads": {"dish": {"groups": [{"canonical": "wash", "verbs": ["wash", "clean", "do", "scrub", "clean up"]}], "notes": "dry, put away, load, unload, organize and store kept apart"}}}
```

Include every head from the request, with `"groups": []` when nothing should be merged.

## 2. Object synonyms (`object-synonyms.json`)

Each item is an object noun from task labels with its episode count and most common verbs. Group nouns that refer to the same kind of object for the purpose of a manipulation task, so that "fold clothing" and "fold clothes" become one task.

- Merge spelling variants and true synonyms: `clothing` and `clothes`, `tshirt` and `tee`.
- Do not merge a specific object into a general one: `onion` is not `vegetable`, `tshirt` is not `shirt`, `mug` is not `cup`, `plate` is not `dish`.
- Do not merge different objects that share a word: `dish` (dishware) is not a `dish` of food, so leave `dish` alone.
- When unsure, keep nouns apart.

Answer with JSON only: `{"groups": [{"canonical": "clothes", "nouns": ["clothes", "clothing", "garment"]}]}`, where the canonical noun is the most common one.

## 3. Noun phrase labels (`nominals.json`)

Each item is a task label that names no action, with its episode count and up to three raw example labels. `commonTasks` lists the most common verb phrase tasks in the dataset for context.

Map each item to one of:

- `{"phrase": "..."}`: a short verb phrase for the manipulation task the label clearly denotes, in lowercase with a base form verb, for example `cup on saucer` → `place cup on saucer`, `object in container` → `put object in container`. Only do this when the examples make the task unambiguous; prefer the wording of a matching entry in `commonTasks`.
- `{"activity": "..."}`: a short activity name when the label names a trade or a broad activity rather than one task, for example `carpentry`, `bakery work`, `domestic task` → `household chores`.

Answer with JSON only: `{"items": {"cup on saucer": {"phrase": "place cup on saucer"}, "carpentry": {"activity": "carpentry"}}}`, with one entry for every item in the request.
