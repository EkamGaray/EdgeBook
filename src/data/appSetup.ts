// The choices made when the app was first set up (PRODUCT.md decision 31):
// whether the start was the example or empty, and whether Add trade asks
// the extra (ICT) trade fields. Home always shows the bias per pair and the
// session clock. Saved with the app's data.

export type StartChoice = 'example' | 'empty';

export type AppSetup = {
  completed: boolean; // false until the first-start flow is finished
  start: StartChoice;
  extraFields: boolean; // key level, HTF DOL, entry type, followed HTF bias, model, SMT
  exampleLabels: boolean; // label untouched example items "EXAMPLE"
  gettingStartedHidden: boolean;
};

// A new device: the first-start flow runs.
export const NEW_DEVICE_SETUP: AppSetup = {
  completed: false,
  start: 'example',
  extraFields: true,
  exampleLabels: false,
  gettingStartedHidden: false,
};

// Data saved before the flow existed: the app as it was, nothing new shown.
export const EARLIER_USER_SETUP: AppSetup = {
  completed: true,
  start: 'example',
  extraFields: true,
  exampleLabels: false,
  gettingStartedHidden: true,
};

export function isAppSetup(v: unknown): v is AppSetup {
  if (typeof v !== 'object' || v === null) return false;
  const s = v as Record<string, unknown>;
  return (
    (s.start === 'example' || s.start === 'empty') &&
    ['completed', 'extraFields', 'exampleLabels', 'gettingStartedHidden'].every(
      (key) => typeof s[key] === 'boolean',
    )
  );
}
