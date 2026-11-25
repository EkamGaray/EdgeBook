import { chooseSetup, draftFromEntry, entryFromDraft, type TradeDraft } from './journal';
import { newScreenshotId } from './screenshots';
const draft: TradeDraft = {
  pair: 'eur/usd',
  date: '2028-02-29',
  result: '-1',
  direction: 'long',
  session: null,
  processWin: true,
  htfQuality: null,
  htfNote: '',
  setups: ['CRT'],
  keyLevel: '',
  htfDol: [],
  entryType: '',
  followedHtfBias: null,
  model: null,
  smt: null,
  mistakes: null,
  emotions: '',
  emotionInfluence: null,
  emotionNote: '',
  reflection: 'Waited for confirmation.',
  playbookSetupId: null,
  triggers: [],
  confirmations: [],
  screenshots: [],
  accountId: 'funded',
  amount: '',
};
it('keeps outcome separate from process and missing mistakes unknown', () => {
  const entry = entryFromDraft(draft, 'stable-id');
  expect(entry).toMatchObject({
    id: 'stable-id',
    source: 'journal',
    pair: 'EUR/USD',
    resultR: -1,
    processWin: true,
    mistakeTypes: null,
    smt: null,
  });
});
it('distinguishes explicit no mistake and breakeven from unknown', () => {
  expect(entryFromDraft({ ...draft, result: '0', mistakes: [] }, 'a')).toMatchObject({
    resultR: 0,
    mistakeTypes: [],
  });
  expect(entryFromDraft({ ...draft, result: '', processWin: null }, 'b')).toMatchObject({
    resultR: null,
    processWin: null,
  });
});
it.each(['2026-02-29', '2026-04-31', 'not a date'])('rejects impossible dates: %s', (date) => {
  expect(() => entryFromDraft({ ...draft, date }, 'a')).toThrow(/real date/);
});
it.each(['abc', 'Infinity', '1,5', '0x12'])('rejects invalid R: %s', (result) => {
  expect(() => entryFromDraft({ ...draft, result }, 'a')).toThrow(/number/);
});
it('retains hidden metadata and identity when editing', () => {
  const previous = { ...entryFromDraft(draft, 'stable'), plannedRR: 3, notionTradeId: 'N1' };
  expect(entryFromDraft({ ...draft, result: '2' }, previous.id, previous)).toMatchObject({
    id: 'stable',
    plannedRR: 3,
    notionTradeId: 'N1',
    resultR: 2,
  });
});

describe('manual assessments', () => {
  it('keeps HTF quality and emotion influence separate from the result', () => {
    const entry = entryFromDraft(
      {
        ...draft,
        result: '-1',
        htfQuality: 'well-justified',
        htfNote: ' Weekly DOL clear ',
        emotionInfluence: 'yes',
        emotionNote: 'Rushed the entry',
      },
      'a',
    );
    expect(entry).toMatchObject({
      resultR: -1,
      processWin: true,
      htfQuality: 'well-justified',
      htfNote: 'Weekly DOL clear',
      emotionInfluence: 'yes',
      emotionNote: 'Rushed the entry',
    });
  });

  it('drops an explanation when the assessment is set back to not assessed', () => {
    expect(entryFromDraft({ ...draft, htfNote: 'stale', emotionNote: 'stale' }, 'a')).toMatchObject(
      { htfQuality: null, htfNote: '', emotionInfluence: null, emotionNote: '' },
    );
  });

  it('saves context fields typed in the form', () => {
    expect(
      entryFromDraft(
        { ...draft, session: 'London', keyLevel: ' 4H FVG ', smt: false, emotions: ' Calm ' },
        'a',
      ),
    ).toMatchObject({ session: 'London', keyLevel: '4H FVG', smt: false, emotions: 'Calm' });
    expect(entryFromDraft(draft, 'b')).toMatchObject({ keyLevel: null, smt: null, session: null });
  });
});

describe('draftFromEntry', () => {
  it('round-trips an entry through the form unchanged', () => {
    const entry = entryFromDraft(
      { ...draft, session: 'NY', htfQuality: 'questionable', htfNote: 'Against weekly structure' },
      'a',
    );
    expect(entryFromDraft(draftFromEntry(entry, '2026-11-01', 'main'), 'a', entry)).toEqual(entry);
  });

  it('starts a new trade on today with everything unknown', () => {
    expect(draftFromEntry(undefined, '2026-11-01', 'main')).toMatchObject({
      date: '2026-11-01',
      processWin: null,
      htfQuality: null,
      emotionInfluence: null,
      mistakes: null,
      setups: [],
      htfDol: [],
      followedHtfBias: null,
      model: null,
      accountId: 'main',
      amount: '',
    });
  });
});

describe('account and amount (decision 33)', () => {
  it('saves the account and an optional amount, keeping blank as not recorded', () => {
    expect(entryFromDraft(draft, 'a')).toMatchObject({ accountId: 'funded', amount: null });
    expect(entryFromDraft({ ...draft, amount: ' -45,50 ' }, 'a').amount).toBe(-45.5);
    expect(entryFromDraft({ ...draft, amount: '+120' }, 'a').amount).toBe(120);
  });

  it('refuses an amount that is not a number, and a trade without an account', () => {
    expect(() => entryFromDraft({ ...draft, amount: '$50' }, 'a')).toThrow(/amount/);
    expect(() => entryFromDraft({ ...draft, amount: '1e999' }, 'a')).toThrow();
    expect(() => entryFromDraft({ ...draft, accountId: '' }, 'a')).toThrow(/account/);
  });

  it('keeps an existing trade in its own account when edited', () => {
    const entry = entryFromDraft({ ...draft, amount: '80' }, 'a');
    expect(draftFromEntry(entry, '2026-11-01', 'main')).toMatchObject({
      accountId: 'funded',
      amount: '80',
    });
  });
});

describe('Trade Log fields (decision 20)', () => {
  it('saves chosen lists trimmed and without repeats, and keeps unknown answers unknown', () => {
    const entry = entryFromDraft(
      {
        ...draft,
        setups: [' 4H CRT', '4H CRT', 'SMT DXY', ''],
        htfDol: ['PWL'],
        entryType: ' 15M OB ',
        followedHtfBias: true,
        mistakes: ['FOMO / Chase'],
      },
      'a',
    );
    expect(entry).toMatchObject({
      setups: ['4H CRT', 'SMT DXY'],
      htfDol: ['PWL'],
      entryType: '15M OB',
      followedHtfBias: true,
      model: null,
      mistakeTypes: ['FOMO / Chase'],
    });
    expect(draftFromEntry(entry, '2026-11-01', 'main')).toMatchObject({
      setups: ['4H CRT', 'SMT DXY'],
      entryType: '15M OB',
    });
  });
});

it('keeps triggers and confirmations only with a Playbook setup', () => {
  const tagged = { ...draft, triggers: [' 4H CRT ', '4H CRT'], confirmations: ['OB'] };
  expect(entryFromDraft({ ...tagged, playbookSetupId: 'setup-a' }, 'id')).toMatchObject({
    playbookSetupId: 'setup-a',
    triggers: ['4H CRT'],
    confirmations: ['OB'],
  });
  expect(entryFromDraft(tagged, 'id')).toMatchObject({
    playbookSetupId: null,
    triggers: [],
    confirmations: [],
  });
});

describe('chooseSetup', () => {
  const onA = {
    ...draft,
    playbookSetupId: 'a',
    triggers: ['Purge', 'Old label'],
    confirmations: ['OB'],
  };

  it('clears the tags when another setup or none is chosen', () => {
    const onB = chooseSetup(onA, 'b');
    expect(onB).toMatchObject({ playbookSetupId: 'b', triggers: [], confirmations: [] });
    const none = chooseSetup(onA, null);
    expect(chooseSetup(none, 'b')).toMatchObject({ triggers: [], confirmations: [] });
    expect(entryFromDraft(onB, 'id')).toMatchObject({ triggers: [], confirmations: [] });
  });

  it('keeps the tags, also removed labels, when the same setup is chosen', () => {
    expect(chooseSetup(onA, 'a')).toBe(onA);
  });
});

it('keeps up to four screenshots, without repeats, and refuses more or bad ids', () => {
  const a = newScreenshotId(1, 0.1);
  const b = newScreenshotId(2, 0.2);
  expect(entryFromDraft({ ...draft, screenshots: [a, b, a] }, 'id').screenshots).toEqual([a, b]);
  const five = [1, 2, 3, 4, 5].map((n) => newScreenshotId(n, 0.3));
  expect(() => entryFromDraft({ ...draft, screenshots: five }, 'id')).toThrow('at most 4');
  expect(() => entryFromDraft({ ...draft, screenshots: ['x.png'] }, 'id')).toThrow('screenshot');
});
