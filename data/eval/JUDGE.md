# Judge instructions

You are labeling task names from EgoVerse, a dataset of egocentric human demonstrations for robot learning. For each target task you get a search query, a written definition, and a pool of candidate labels exactly as they are stored in the dataset.

For each target, list:

- `S` (same task): candidate labels that name exactly the target task as defined. Ignore wording, capitalization, underscores or spaces, articles, singular or plural, -ing forms, British spelling, protocol prefixes such as `freeform_`, `flagship_` or `EgoWAM_`, status suffixes such as `_failure` or `_retired`, and minor modifiers such as dirty, remaining, more, all or the colors and sizes of the object.
- `C` (contains): candidate labels that name a compound activity of two or more steps where one step is the target task, for example `clean_table_and_wash_dishes` for washing dishes.

Every candidate you do not list counts as different: a related but different action, a different object, a more specific or more general object than the definition allows, or a different destination. Follow the definition when it says what is different. Judge from the label text alone, carefully, one candidate at a time; when a label is ambiguous, leave it out.

Answer with JSON only, using candidate strings exactly as given:

```json
{"targets": {"wash-dishes": {"S": ["wash_dishes", "wash dishes"], "C": ["clean_table_and_wash_dishes"]}}}
```
