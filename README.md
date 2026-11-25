# Edgebook

**A trading journal that shows you which part of your process actually makes money.** Plan your day, journal each trade in a few taps, and review your week until it ends in one rule for next week. Built with Expo, React Native and TypeScript.

<p>
  <img src="docs/screenshots/welcome.png" width="16%" alt="First start: start from an example or start empty" />
  <img src="docs/screenshots/home.png" width="16%" alt="Home: bias per pair and session clock" />
  <img src="docs/screenshots/journal.png" width="16%" alt="Journal: trades with results" />
  <img src="docs/screenshots/playbook.png" width="16%" alt="Playbook: today's routine and setups" />
  <img src="docs/screenshots/insights.png" width="16%" alt="Insights: total R and statistics" />
  <img src="docs/screenshots/review.png" width="16%" alt="Review: weekly and monthly reviews" />
</p>

*Screenshots use made-up data.*

## What it does

- **Your own setup in three steps** — on first start, begin from a filled-in example (an ICT day-trading setup) or empty, then pick what you trade (forex, gold, indices, crypto or your own instruments), your sessions and your Playbook. Go through it again later from Settings.
- **Home** — a card per instrument with its month, week and today bias; a session clock in your own time zone; this week's rule, open to-dos and the week at a glance.
- **Journal** — add a trade in a few taps from your own lists (instrument, result in R, session, setup, triggers, mistakes), with up to four chart screenshots; search and filter.
- **Playbook** — your morning routine to tick, your setups with their real results, your rules, risk and daily limits.
- **Insights** — total R, win rate, expectancy, drawdown and losing streaks; compare groups (setup, session, …) with honest sample-size warnings instead of conclusions from three trades.
- **Review** — a weekly review that ends in one rule for next week, with a discipline audit; a monthly 80/20 review.
- **Your data stays on your phone** — no account, no server, no tracking. Backups are a file you keep yourself (screenshots included), with restore and undo.

## How it is built

- **Expo SDK 58, React Native, TypeScript (strict)**; Expo Router for screens; runs on iPhone and in the browser through react-native-web.
- **Logic without UI**: all calculations (statistics, reviews, sessions, imports, backups, the first-start setup) are plain TypeScript functions in `src/stats`, `src/review`, `src/import` and `src/data`, covered by over 400 Jest tests.
- **One versioned document** in AsyncStorage with step-by-step migrations, so every older saved state (and every older backup) still loads; unreadable data is never overwritten.
- **Built with AI agents**: Claude Code built each feature on its own branch, Codex reviewed it against the product decisions, and I reviewed and merged every change. Every decision is recorded in `PRODUCT.md`.

Project documents: `PRODUCT.md` (decisions), `DESIGN.md` (screens and visual style), `docs/privacy.md` (privacy policy), `docs/support.md` (help).

## License

© 2026 Ekamveer Garay. All rights reserved. The code is public to read; see `LICENSE`.
