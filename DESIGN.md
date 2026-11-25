# Trading Performance Coach — UI/UX Specification

## Visual direction E (adopted 2026-11-05, replaces the charcoal direction below)

The user chose option "E · Black & white" from six mockups (https://claude.ai/artifact/ESwNtwS5MBR3FDDuW9zZtP), after reference screenshots of dark dashboards. What makes it work, and what every screen follows:

1. **Numbers first, few sentences.** One big bold number per card (`text.hero` / `text.number`) with a small uppercase label; explanations become short captions.
2. **A small picture in every card.** Rings for rates, a sparkline for cumulative R, the Monday–Friday calendar, dots for rule answers, bars for counts (`src/components/visuals.tsx`).
3. **One accent: white.** Near-black layers (`background` → `surface` → `surfaceRaised`), white only for what matters (active tab, selected state, rings, lines), with a soft glow. Green/red stay for results only.
4. **Depth.** Cards float: soft gradient, thin edge lighter at the top, 22 px corners, optional faint corner glow (`Card glow`) for the most important card.
5. **Rhythm.** Mix full-width cards with pairs of tiles instead of one long column of equal blocks; at most two columns on a phone.
6. **Font.** Manrope (bundled via `@expo-google-fonts/manrope`), extra-bold with tight letter-spacing for numbers, medium for text. No serif.
7. **Navigation.** Floating rounded tab bar, icons only (titles stay for screen readers), active tab in a white circle. Home's header holds the greeting, + Add trade and Settings.

Home follows PRODUCT.md decision 18 ("Before you trade"): rule, checklist, To do, this week's bars; the period overview (Total R, rings, last 4 weeks, recurring mistakes) sits at the top of Insights.

Part 1 (branch `redesign`, PR #17): tokens, font, Card/Button/SegmentedControl, visuals, tab bar, RuleCard, Home. Part 2 (branch `redesign-2`): Journal as compact rows with result pills, chips and label/value details; Insights with the interactive cumulative-R chart in the Total R card, comparisons as rows with win-rate bars, mistakes with bars and net R pills, and the 2×2 process grid; Review with the weeks to review in one card; form inputs on the new surfaces.

## Implemented charcoal journal direction — 2026-10-31 (superseded by direction E)

The user approved [this Home / Journal / Add Trade preview](docs/design/journal-preview.png), then asked to remove its blue tint. Black backgrounds, layered charcoal surfaces, subtle neutral gradients, fine grey borders, ivory actions and restrained serif headings now supersede older palette and flat-only prescriptions. Shared tokens apply across screens. Home emphasizes performance and recent trades; the Journal tab replaces the Trades display label. A real Add Trade form supports locally saved entries and reflections. Four navigation destinations and the Home Settings gear remain.

One journal (PRODUCT.md decision 16, replaces the earlier source switch): app-written trades and imported Notion trades are one list, labelled "Written in the app" / "From Notion", and every entry can be edited. Importing adds trades not yet in the journal, recognised by Notion Trade ID; trades already there are never changed. Imported trades that look like app-written ones (same date and pair, same direction when both are known) wait in Settings under "Possible duplicates" for Keep both / Skip; both answers are remembered, and open questions survive later imports.

The preview is illustrative: calculations, unknowns and process categories follow PRODUCT.md, not generated image labels.

## Earlier adopted visual revision — 2026-10-31

The user selected concept 01, Editorial. For Home this supersedes earlier large focus-card, metric-card and chart-last prescriptions: near-black/ivory palette, system serif display headings, sans-serif supporting labels, fine section dividers, unboxed metrics, quiet text actions. Order: editorial headline, honest focus placeholder, timeframe/performance with cumulative chart, metrics with eligible denominators, recent trades, decision patterns, review. No fictional active rule or demo results are inserted. Four-tab navigation remains. Other feature requirements and data rules below still apply.


Source: written with ChatGPT from the user's taste and trading, adopted by the user on 2026-10-30 (see `PRODUCT.md`, decisions 7–10). Where this file and `PRODUCT.md` differ, `PRODUCT.md` wins. Agents build and review screens against this file.

**Platform:** Expo / React Native, iPhone-first, browser-compatible
**Design direction:** Minimal, dark, premium, analytical, calm
**Primary user:** Individual discretionary trader reviewing approximately 54 funded-account trades, with more imported over time
**Priority:** A useful, polished MVP rather than a feature-heavy analytics platform

## 1. Product philosophy

The app answers three questions:

1. **How am I performing?** Results measured in R, separated from process quality.
2. **What patterns appear in my decisions?** Trading context, execution, mistakes, and outcomes.
3. **What am I improving this week?** One mistake, one actionable rule, and a review of whether the rule was followed.

The main workflow is:

**Import trades → inspect performance → review recurring mistakes → choose one rule → track adherence → review and learn.**

Every feature should contribute to this loop.

Do not make the application feel like a prop-firm dashboard, social trading platform, or gamified productivity app.

## 2. Navigation

Use four persistent bottom tabs.

| Tab | Icon | Purpose |
|---|---|---|
| **Home** | House | Current focus, performance snapshot and review status |
| **Trades** | List | Search, filter, inspect and annotate individual trades |
| **Insights** | Chart-line | Explore patterns across trade attributes and results |
| **Review** | Clipboard-check | Conduct weekly reviews and manage improvement rules |

A small gear icon appears in the Home header and opens Settings.

**Why there is no Rules tab:** Only one improvement rule is active at a time. Rule creation, testing, and historical learning belong together in Review. The active rule is also visible on Home.

### Settings contains

- CSV import and import history
- Import preview, field mapping and validation
- Data management and export
- Timezone (default Europe/Amsterdam)
- Trading account information (Funded account only for MVP)
- App preferences and optional theme settings later

Do not put trading analytics, weekly reviews, or improvement rules in Settings.

## 3. Screen specifications

### Screen A — Home

**Purpose:** In five seconds, the trader should understand the current improvement focus and recent performance.

Top-to-bottom layout:

**A1. Header — MVP**

- Small app name: Edgebook
- Subtitle: Funded Account
- Settings gear on the right
- No huge welcome message or decorative banner

**A2. Active Focus — MVP, most prominent card**

A slightly elevated card with a subtle blue accent.

Contents:

- Eyebrow: THIS WEEK'S FOCUS
- Title: Short, specific version of the active rule
- Full rule text, limited to approximately three lines
- Dates the rule applies
- Adherence summary, when assessed: "Followed on X of Y assessed applicable trades"
- Action: "View rule"

If no rule is active, show "No active improvement rule" with a button to open Review.

If a rule is scheduled for next week, label it "Upcoming" rather than presenting it as already active.

This card should be more visually prominent than any profit metric.

**A3. Performance Snapshot — MVP**

Two-column grid of four compact cards:

- Total R
- Average R
- Win rate
- Process win rate

Above the grid, show a timeframe selector: Week / Month / 6 months / All time (changed 2026-11-01 at the user's request), and the total number of trades in the selected range. These are rolling periods that end today: Week is today and the 6 days before it; Month and 6 months start the day after the same date 1 or 6 months ago, clamped to the month's last day (2026-03-31 minus 1 month starts 2026-03-01). The weekly review keeps Monday–Sunday calendar weeks (D2).

Each metric must have its relevant sample count or denominator. For process wins, missing process classifications must not count as failures.

Use large figures but restrained styling. Only actual positive and negative R outcomes receive green/red treatment.

**A4. Cumulative R — MVP**

Placed low on Home (after Decision Patterns and Review Status) so it does not dominate. One clean line chart showing cumulative trade results in R for the selected timeframe.

Requirements:

- Chronological trade order
- Zero reference line
- Simple date or trade-index labels
- Touch interaction to inspect individual values
- No smoothing, gradients or large fills
- Display the trade count and selected period

This is cumulative R, not monetary equity or account balance.

**A4b. Decision Patterns — MVP** (added 2026-10-30)

Compact section with the recurring observations of the selected period, from recorded data only, e.g. "HTF / Bias: 4 of 12 trades with mistakes recorded", and later "Rule broken: 1 of 4 assessed applicable trades". Show the number of trades the counts are based on; trades without recorded mistakes are not counted as mistake-free. Show nothing misleading when data is missing or too small (decision 8).

**A5. Review Status — MVP**

A small card displaying:

- Last completed review and its week
- The current review status
- A clear "Start weekly review" or "Continue review" action

If the previous calendar week has not been reviewed, make the outstanding review prominent without using guilt-based language.

**A6. Recent Trades — Later**

The most recent two or three trades, with a "See all" link.

Do not prioritize this over the active rule and performance summary.

### Screen B — Trades

**Purpose:** Inspect what happened in a specific trade and distinguish execution quality from outcome.

**B1. Header — MVP**

- Title: Trades
- Trade count for the current selection
- Search icon and filter icon

**B2. Search and filters — MVP**

Search by pair, with additional compact filter controls for:

- Date range
- Pair
- Result: Win / Loss / Breakeven
- Process win: Yes / No / Unknown
- Mistake type

Advanced filters such as setup, session, model, SMT and HTF bias can be added later.

Active filters should be visible as removable chips. Provide "Clear filters".

**B3. Trade List — MVP**

Newest trades first.

Each list row displays:

- Pair and direction, e.g. EURUSD · Long
- Date and session
- Trade outcome, e.g. +3R or −1R, aligned right
- Small process indicator: Process win / Process loss / Unassessed
- Optional single mistake indicator

Use compact rows with subtle separators, not oversized individual cards.

Do not color the entire trade row green or red.

**B4. Trade Detail — MVP**

When a trade is opened, show the following sections in this order:

1. **Summary:** pair, direction, date/time, session, result in R, planned RR.
2. **Process evaluation:** prominent Process Win or Process Loss label, independent of result; Unknown if not assessed.
3. **Setup and context:** setup tags, key level, HTF DOL, HTF bias followed, model status, SMT and entry type.
4. **Mistakes:** selected mistake tags, including None when explicitly recorded.
5. **Psychology:** emotions and written reflection, in a readable text area.
6. **Screenshot:** trade screenshot, expandable full-screen when accessible. *(PRODUCT.md decision 9: left out for now; the export only contains file names.)*
7. **Rule adherence:** if a rule was active for that trade, record Followed / Broke / Not applicable / Not assessed.

Allow editing of relevant annotations in MVP, especially mistake tags, process win, reflection and rule adherence. Imported source data should retain its original values unless explicitly edited.

Do not treat a trade with missing information as a trade without mistakes.

**B5. Trade Navigation — Later**

Previous/next trade controls, richer screenshot comparisons, and direct manual creation of trades.

### Screen C — Insights

**Purpose:** Find patterns worth investigating, not automatically declare the cause of trading performance.

Avoid a generic dashboard full of charts. Organize Insights around questions.

**C1. Header — MVP**

- Title: Insights
- Subtitle: "Explore the patterns behind your trades"
- Current date range and eligible trade count
- Compact filter controls

**C2. Performance by context — MVP**

A selector for:

- Pair
- Session
- Direction
- Setup

Show a compact horizontal comparison chart or ranked rows displaying, for each group:

- Number of trades
- Average R
- Win rate

Allow tapping a group to open its underlying trades.

Setups are multi-select labels. A trade containing both CRT and SMT belongs to both groups; categories are therefore overlapping.

**C3. Recurring Mistakes — MVP**

Show mistake types ordered by frequency in the selected period.

For each:

- Mistake name
- Number of tagged trades
- Share of eligible trades
- Optional net R across those tagged trades
- "View trades" action

Never call the net R "R lost because of this mistake." A tagged mistake may occur on a winning trade, and its causal cost is unknown.

Mistake categories overlap, so their trade counts and R totals must not be summed as independent totals.

**C4. SMT Analysis — MVP**

A three-way view:

| SMT | Trades | Win rate | Average R |
|---|---|---|---|
| Yes | n | % | R |
| No | n | % | R |
| Unknown | n | % | R |

Because SMT was only recorded starting September 28, 2026:

- Clearly identify the recording start date.
- Compare Yes versus No only where SMT logging was in use.
- Keep Unknown visible, not merged into No.
- Allow inspection of the underlying trades.
- Display small-sample warnings when applicable.

Below the comparison, show neutral wording such as: "This is an observed relationship, not evidence that SMT caused the difference."

**C5. Process vs Outcome — Later**

A four-quadrant breakdown:

- Good process + win
- Good process + loss
- Poor process + win
- Poor process + loss

This would be a valuable later addition because it reinforces that good trading decisions can lose money and poor decisions can make money.

**C6. Advanced Insights — Later**

Add only when sufficient data exists:

- HTF bias followed versus not followed
- Entry type comparisons
- Setup combinations
- Model versus non-model trades
- Longer-term patterns
- Changes before and after adopting a specific rule

Avoid automatic claims of statistical significance or predictive power.

### Screen D — Review

**Purpose:** Make the weekly coaching cycle the most important workflow in the product.

The Review screen has two internal views: **Current** and **History**.

**D1. Current Focus — MVP**

Show:

- Active rule
- Applicable week
- Adherence progress
- Link to rule details

Do not create a separate top-level Rules screen.

**D2. Weekly Review — MVP**

Primary action: "Review last week".

Default to the most recently completed Monday–Sunday calendar week, using Europe/Amsterdam dates.

Allow the trader to select another week.

The review is a simple guided flow:

**Step 1 — Examine the week**

Show:

- Trades taken
- Net R
- Average R
- Win/loss/breakeven counts
- Process wins out of assessed trades
- Mistake frequency

Provide the week's trade list, including losing trades and profitable trades with poor process.

**Step 2 — Evaluate last week's rule**

If a rule was active:

- Show the exact rule text
- Show Followed / Broke / Not applicable / Not assessed for the week's trades
- Calculate adherence only from assessed applicable trades
- Prompt: "Did this rule improve your decision-making?"
- Record a short learning note

Do not confuse positive P&L with successful rule adherence.

**Step 3 — Identify one mistake**

Display the week's mistake categories and links to supporting trades.

Also allow viewing the last four completed weeks to identify repeated patterns when the current week has too few trades.

The trader selects ONE mistake to work on.

If no recurring mistake is supported by the records, allow selecting a process improvement area without falsely labeling it a repeated mistake.

**Step 4 — Define next week's rule**

A structured rule editor:

- Mistake being addressed
- Trigger: "When [specific situation]..."
- Action: "I will [observable behavior]..."
- Success measure: how compliance will be assessed
- Applicable next calendar week

Example:

"When I have already taken a trade on a setup, I will not re-enter that same setup after being stopped out."

Rules must describe observable actions rather than vague intentions such as "be more disciplined."

A rule must be explicitly confirmed by the trader. The app may suggest candidates later but must not silently prescribe one.

**Step 5 — Save review**

Save:

- Review week
- Identified mistake
- Assessment of previous rule
- Main lesson learned
- Next week's rule

Mark the review Complete and schedule the rule for the following calendar week.

Only one active improvement rule at a time.

**D3. Review History — MVP**

Chronological list of completed reviews:

- Week dates
- Net R and number of trades
- Focus mistake
- Rule tested
- Adherence summary
- Main lesson

Tapping opens the complete saved review.

**D4. Rule History — MVP**

Inside Review, accessible through a secondary "Rules history" action.

Each previous rule records:

- Rule text
- Applicable dates
- Mistake targeted
- Adherence counts
- What the trader learned
- Status: Scheduled / Active / Completed

**D5. Automated Coaching — Later**

The app may summarize historical patterns or propose review questions once enough high-quality data exists.

Any generated coaching must:

- Cite the specific trades behind an observation
- State the timeframe and sample size
- Distinguish facts from hypotheses
- Leave the final rule selection to the trader

An AI chat interface is not required for MVP.

## 3b. Additions from the user's master prompt (2026-10-30)

These extend the screens above. See `PRODUCT.md` decisions 11–12.

- **Three separate judgments per trade.** Outcome (Win / Loss / Breakeven, from R), Process (the imported Process Win: Followed / Broke / Unknown) and **HTF decision quality** (new, manual: Well-justified / Questionable / Not assessed, with an optional explanation). HTF quality is never inferred from the result and never changes Process Win. No combined score.
- **Emotion influence.** Besides the emotions text, a manual field "Did emotion affect the decision?" (Yes / No / Unsure), with an optional explanation. Feeling an emotion is not the same as acting on it.
- **Mistakes can be "Not assessed".** Missing ≠ None.
- **Rule adherence** = Followed ÷ (Followed + Broke). Not Applicable and Not Assessed stay out of the denominator but are shown. With zero assessed applicable trades, show "Not enough assessed trades" instead of 0%. A trade in a rule's period is not automatically a violation.
- **Weeks** run Monday–Sunday in Europe/Amsterdam local dates.
- **Missed opportunities** (later; a second view inside Trades, not a tab): date/time, pair, direction, recognized in real time (Yes/No/Unsure), met model rules (Yes/No/Unsure), reason (Hesitation, Missed entry, Not watching charts, Deliberate pass, No valid setup, Risk restrictions, Other), optional reflection. Distinguish valid missed setup, disciplined pass, hindsight observation and directional idea only. Never in Total R, win rate, average R, trade count or the chart; no hypothetical P&L. May appear in weekly reviews.
- **Pre-market snapshot** (later; small card on Home): date, bias (Longs only / Shorts only / No trade), HTF DOL, key level, optional note; about 30 seconds; timestamped and kept, to compare the plan with actual decisions later. Changing bias is not automatically a mistake.
- **Insights additions** (later): HTF decision quality groups; process vs outcome 2×2 with 0R and Unknown shown separately; rule adherence per rule over time.
- **Data:** imported trade fields stay as imported; assessments, reviews, rules, adherence, missed opportunities and snapshots are stored separately, linked by stable IDs. Re-import must not duplicate trades or overwrite app-made assessments.

## 4. Visual Design System

### Overall direction

A calm, professional, dark analytical interface.

It should feel like a personal research workspace that happens to specialize in trading.

Prioritize typography, spacing and information hierarchy over decorative effects.

### Color tokens

| Element | Hex |
|---|---|
| Main background | `#090909` |
| Primary card surface | `#151515` |
| Elevated/selected surface | `#222222` |
| Subtle border | `#333333` |
| Primary text | `#F1EEE7` |
| Secondary text | `#BCBBB7` |
| Muted text | `#9C9B96` |
| Primary accent ivory | `#EDE7DB` |
| Positive result | `#36C994` |
| Negative result | `#F07178` |
| Neutral indicator | `#B8B6AF` |
| Caution/data limitation | `#E3B86A` |

Rules:

- Ivory is for actions and selected states; charcoal surfaces provide subtle depth without a blue tint.
- Green/red represent actual result polarity, not whether a trader is a good or bad trader.
- Do not use red for every process mistake.
- Avoid bright fills; use accents and muted background tints sparingly.
- Maintain readable contrast and do not use color as the only carrier of meaning.

### Typography

Primary recommendation: **System font**, using SF Pro on iPhone and the platform-native equivalent elsewhere. Inter is a suitable explicit cross-platform alternative.

| Element | Size | Weight |
|---|---:|---|
| Screen heading | 26 px | 700 |
| Featured metric | 28–32 px | 700 |
| Card heading | 17 px | 600 |
| Body | 15 px | 400 |
| Supporting text | 13 px | 400–500 |
| Eyebrow/metadata | 11–12 px | 600 |
| Tab label | 11 px | 500 |

Use tabular figures for all financial and statistical values.

Avoid tiny unreadable analytics labels.

### Layout and spacing

For a typical iPhone viewport around 390 px wide:

- Horizontal screen padding: 16 px
- Gap between cards: 12 px
- Space between major sections: 24 px
- Card internal padding: 16 px
- Card radius: 14 px
- Small chip radius: 8 px or pill shape
- Touch targets: minimum 44 × 44 px
- Charts: approximately 170–200 px tall

Use a consistent spacing scale of 4 / 8 / 12 / 16 / 24 / 32.

A two-column metric grid is appropriate for simple numbers. Complex chart cards should occupy full width.

On the web, center the main content within a narrow, phone-like layout initially; a dedicated wider responsive layout can be added later.

### Icons

Use one consistent outline icon family, such as Lucide.

- Bottom navigation: 20–22 px
- Small actions: 18–20 px
- Keep icon stroke weights consistent
- No decorative icons beside every statistic
- Selected tab: blue icon and label
- Inactive tabs: muted text/icon

### Charts

- One primary chart per visible section
- Use simple lines and horizontal bars
- Label axes and units
- Make zero lines clear
- Never use artificially truncated axes that exaggerate differences
- Avoid 3D charts, gauges, oversized pie charts and neon gradients
- Show sample sizes near chart titles, categories and tooltips

### Reference applications

**Linear:** Adopt its restrained visual hierarchy, dark surfaces, compact controls and reduced visual noise.

**Oura:** Borrow its approach of presenting personal trends and progress with one featured focus rather than overwhelming the user with every metric.

**Apple Stocks:** Borrow the clean presentation of large financial numbers, simple time-range selection and compact interactive charts.

Do not copy their layouts literally. Combine their principles into a trading-specific application.

## 5. Data and Analytics Rules

These are non-negotiable behaviors across the entire app.

**R-based accounting**

- Primary monetary-performance unit is R, not euros or dollars.
- Total R = sum of valid trade results.
- Average R = sum of valid results divided by the number of trades with known results.
- Win rate = profitable trades / trades with known outcomes.
- A 0R trade is breakeven, not a win or loss.
- Clearly display the eligible denominator.

**Process accounting**

- Process Win and Outcome Win are independent.
- Process win rate only includes trades with explicit Yes/No classifications.
- Unknown classifications remain Unknown.
- A −1R process win must be displayed correctly, without a contradictory visual treatment.

**Sample-size honesty** (PRODUCT.md decision 8)

- Every rate, average and breakdown must display the trade count.
- Fewer than 5 trades: no comparative conclusion.
- 5–9 trades: very small sample.
- 10–19 trades: limited sample.
- 20+ trades: descriptive comparison may be useful, but still not causal proof.
- Do not rank strategies as "best" based solely on a tiny sample.
- Prefer "associated with" or "observed" rather than "caused" or "proved".

**Missing information**

- Unknown is not No.
- Explicit "None" mistake tags are different from missing mistake data.
- SMT information before September 28, 2026, must not be silently interpreted as No.
- If an imported screenshot is unavailable, show an unobtrusive unavailable state.

**Trade and review traceability**

- Every insight should link to the trades used to calculate it.
- Review-generated rules retain their historical dates and wording.
- Rule adherence is assessed only for trades within the applicable rule period.
- Historical review records must remain available even after the active rule changes.

**CSV import**

For MVP, provide:

1. Choose CSV.
2. Preview recognized fields and rows.
3. Validate required fields and show issues.
4. Identify potential duplicates before importing.
5. Import valid trades and summarize outcomes.

Re-importing should not silently create duplicates or destroy locally added review and adherence annotations.

## 6. MVP scope and implementation order

The order agreed with the user (PRODUCT.md decision 10) splits this into small tasks: (1) four tabs, design system and Home; (2) Trades list, filters and detail; (3) saving on the device and import preview/duplicates; (4) weekly review and rules; (5) Insights.

**Phase 1 — Foundation**

- Apply visual design system
- Replace five tabs with four
- Establish reusable cards, typography, badges, rows and filters
- Create polished Home and Trades screens
- Preserve existing CSV import and R calculations

**Phase 2 — Core coaching workflow**

- Weekly Review flow
- One active rule with scheduled dates
- Per-trade rule adherence
- Review and rule history
- Home focus card linked to Review

**Phase 3 — Evidence-based insights**

- Pair/session/setup breakdowns
- Mistake frequency
- SMT Yes/No/Unknown analysis
- Consistent sample-size and missing-data handling
- Drill-down from insight to trades

**Phase 4 — Later enhancements**

- Process versus outcome quadrant
- Advanced contextual comparisons
- AI-assisted coaching with evidence links
- Manual trade creation and richer annotations
- Support for multiple traders/accounts

Do not make multi-user accounts, AI chat or broker integrations prerequisites for a working single-user MVP.

## 7. Explicit anti-patterns

Avoid:

- Too many dashboard cards competing for attention
- Showing win rate or P&L as the primary indicator of trading quality
- Oversized empty sections
- Endless scrolling through statistics
- A bottom tab for every feature
- Duplicate navigation paths with different names
- Large profit/loss gradients and glowing effects
- Fake coaching insights from insufficient data
- Treating correlations as causation
- Multiple simultaneous improvement rules
- Automatically interpreting winning trades as good decisions
- Converting missing field values into negative answers
- Ranking trading setups by tiny samples
- Gamification, XP points, streak pressure and achievement badges
- Excessive AI-generated motivational language

## 8. MVP acceptance criteria

The first version is successful when:

1. I can import my existing Funded account trades and verify the imported data.
2. I can understand my total R, average R, win rate and process quality without confusing them.
3. I can filter my trades, inspect reflections and screenshots, and identify poor decisions even on winning trades.
4. I can inspect mistake patterns and SMT comparisons with correct sample sizes and unknown-data handling.
5. I can complete a weekly review and select one specific rule for the following week.
6. I can assess rule adherence on relevant trades.
7. At the next review, I can see whether I followed the rule and record what I learned.
8. The interface feels polished and readable on an iPhone, with usable browser support.

**Final product principle: The best screen is not the one showing how much I made. It is the one helping me make a better trading decision next week.**
