// Checks for the EgoVerse metadata contract (CONTRIBUTING_DATA.md §6.3 and
// egomimic/rldb/zarr/required_metadata.py in github.com/GaTech-RL2/EgoVerse).
// Errors are rules the EgoVerse validator itself enforces; warnings are the
// written guidance for task_name ("a short, stable, lowercase name for the task
// category, e.g. fold_clothes, not a one-off trial description").

export type Severity = 'error' | 'warning' | 'info';

export interface Issue {
  code: string;
  severity: Severity;
  message: string;
}

/** Placeholder values rejected by required_metadata.py (compared case-insensitively after strip). */
export const PLACEHOLDERS = new Set([
  '', 'unknown', 'none', 'null', 'n/a', 'na', 'tbd', 'todo', 'debug', 'test', 'placeholder', 'template', 'missing', 'nil',
  'nan', '-', '?', '...',
]);

const LAB_RE = /^[a-z0-9][a-z0-9_-]*$/;
const TRIAL_WORDS = new Set(['the', 'a', 'an', 'my', 'your', 'this', 'that', 'some']);

export function isPlaceholder(value: string): boolean {
  return PLACEHOLDERS.has(value.trim().toLowerCase());
}

function baseChecks(field: string, value: string): Issue[] {
  const issues: Issue[] = [];
  if (isPlaceholder(value)) {
    issues.push({ code: 'placeholder', severity: 'error', message: `${field} "${value}" is a placeholder, which the EgoVerse validator rejects (§6.3).` });
    return issues;
  }
  if (value !== value.trim()) issues.push({ code: 'whitespace', severity: 'error', message: `${field} has leading or trailing whitespace (§6.3).` });
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(value)) issues.push({ code: 'non_printable', severity: 'error', message: `${field} contains non printable characters (§6.3).` });
  return issues;
}

/** Contract and style checks for a vendor proposed task_name. */
export function checkTaskName(value: string): Issue[] {
  const issues = baseChecks('task_name', value);
  if (issues.some((i) => i.code === 'placeholder')) return issues;
  const words = value.trim().split(/[\s_]+/).filter(Boolean);
  if (/^\d+$/.test(value.trim())) issues.push({ code: 'numeric', severity: 'error', message: 'task_name is only a number.' });
  if (/[A-Z]/.test(value)) issues.push({ code: 'not_lowercase', severity: 'warning', message: 'task_name should be lowercase, like fold_clothes (§6.3).' });
  if (/\s/.test(value.trim())) issues.push({ code: 'spaces', severity: 'warning', message: 'task_name uses spaces; the convention is snake_case, like fold_clothes.' });
  const lowered = words.map((w) => w.toLowerCase());
  if (words.length > 6 || lowered.some((w) => TRIAL_WORDS.has(w))) {
    issues.push({ code: 'trial_description', severity: 'warning', message: 'Reads like a trial description; keep task_name to the task category and put details in task_description (§6.3).' });
  }
  if (/^(freeform|flagship)[_\s]/i.test(value.trim())) {
    issues.push({ code: 'protocol_prefix', severity: 'info', message: 'Starts with a protocol prefix; the registry stores it as a tag so the task still matches its plain name.' });
  }
  return issues;
}

/** Checks for a scene value. */
export function checkScene(value: string): Issue[] {
  const issues = baseChecks('scene', value);
  if (!issues.length && /^\d+$/.test(value.trim())) {
    issues.push({ code: 'numeric', severity: 'warning', message: 'scene is only a number, which cannot be filtered or held out meaningfully.' });
  }
  return issues;
}

/** Checks for an operator value. `labs` lets the check catch operator values that just name the source. */
export function checkOperator(value: string, labs: string[] = []): Issue[] {
  const issues = baseChecks('operator', value);
  if (!issues.length && labs.some((l) => l.toLowerCase() === value.trim().toLowerCase())) {
    issues.push({ code: 'source_as_operator', severity: 'warning', message: 'operator names the data source rather than a per collector ID (§6.3), so "no shared operators" splits cannot separate its episodes.' });
  }
  return issues;
}

/** Checks for a lab value. */
export function checkLab(value: string): Issue[] {
  const issues = baseChecks('lab', value);
  if (!issues.length && !LAB_RE.test(value)) issues.push({ code: 'lab_format', severity: 'error', message: 'lab must match ^[a-z0-9][a-z0-9_-]*$ (§6.3).' });
  return issues;
}
