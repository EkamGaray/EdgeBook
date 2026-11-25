// The trader's own tap-to-choose lists in Add trade (PRODUCT.md decision 20):
// every list starts empty; the trader adds options with "+ new" and removes
// them with Edit. Removing an option never changes trades that already use it.

export type OptionField =
  'pair' | 'session' | 'result' | 'setup' | 'keyLevel' | 'htfDol' | 'entryType' | 'mistake';

export const OPTION_FIELDS: readonly OptionField[] = [
  'pair',
  'session',
  'result',
  'setup',
  'keyLevel',
  'htfDol',
  'entryType',
  'mistake',
];

export type FieldOptions = Record<OptionField, string[]>;

export const EMPTY_OPTIONS: FieldOptions = {
  pair: [],
  session: [],
  result: [],
  setup: [],
  keyLevel: [],
  htfDol: [],
  entryType: [],
  mistake: [],
};

export const MAX_OPTION_LENGTH = 40;

// What adding an option gives back: the stored value, or why it was refused.
export type AddOutcome = { value: string } | { problem: string };

// "None" is the fixed "no mistake" answer, so it can't be a mistake type.
export const NO_MISTAKE = 'None';

// Trims and checks a new option; results must be a number of R ("+3", "-1").
// Throws a message the form can show.
export function cleanOption(field: OptionField, value: string): string {
  const text = value.trim();
  if (!text) throw new Error('Type something to add.');
  if (text.length > MAX_OPTION_LENGTH) {
    throw new Error(`Keep it under ${MAX_OPTION_LENGTH} characters.`);
  }
  if (field === 'mistake' && text.toLowerCase() === NO_MISTAKE.toLowerCase()) {
    throw new Error('"None" is already the answer for no mistake.');
  }
  if (field === 'result') {
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) {
      throw new Error('A result button needs a number of R, e.g. 3 or -1.');
    }
    return String(Number(text));
  }
  return text;
}

// Adds an option at the end; an option already in the list stays once.
export function addOption(options: FieldOptions, field: OptionField, value: string): FieldOptions {
  const clean = cleanOption(field, value);
  if (options[field].includes(clean)) return options;
  return { ...options, [field]: [...options[field], clean] };
}

export function removeOption(
  options: FieldOptions,
  field: OptionField,
  value: string,
): FieldOptions {
  return { ...options, [field]: options[field].filter((option) => option !== value) };
}

// Long lists show this many chips until "More…" is pressed.
export const SHOWN_AT_FIRST = 8;

// The chips in display order: fixed chips, then every chosen value (also
// values from older trades that are not in the list), then the rest of the
// list, once each. Collapsed, the first SHOWN_AT_FIRST show, but never fewer
// than the fixed and chosen ones, so a choice is never hidden behind "More…".
export function visibleOptions(
  fixed: string[],
  selected: string[],
  options: string[],
  expanded: boolean,
): { shown: string[]; hidden: number } {
  const all = [...new Set([...fixed, ...selected, ...options])];
  const count = expanded
    ? all.length
    : Math.max(SHOWN_AT_FIRST, new Set([...fixed, ...selected]).size);
  return { shown: all.slice(0, count), hidden: Math.max(all.length - count, 0) };
}
