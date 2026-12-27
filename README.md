# Typing Test 2.0

[Typing Test](https://vijayjangra21.github.io/Typing-Test/) is a browser-based speed and accuracy trainer by [Vijay Jangra](https://vijayjangra21.github.io/Portfolio/). Choose an exercise and type the first character to start. No account, backend, external fonts or analytics are required.

![Typing Test by Vijay Jangra](public/preview.png)

## Practice

| Mode | Choices |
| --- | --- |
| Time | 10, 15, 30, 60, 120, 180 or 300 seconds, or a whole number from 1 to 3,600. More words appear as needed. |
| Words | 10, 25, 50 or 100 words, or a whole number from 1 to 5,000. |
| Text | Original paragraphs, public-domain quotations, programming and technical snippets, or your own text up to 50,000 characters. |

The chevron next to the presets opens all lengths. In Text mode the source selector opens a list of passages by category. Easy, Medium and Hard change the word pool or passage. Custom text uses your words exactly after Unicode normalization and whitespace cleanup. Consecutive whitespace and line breaks become one space.

Use the sliders button for numbers, punctuation, case sensitivity, strict typing and correction. Numbers and punctuation apply to generated words. Text mode keeps the source punctuation and numbers. Strict typing records a mistake and waits for the correct key. Turn off correction to disable Backspace. Changing test options starts a fresh exercise.

Settings include light, dark and system themes, four accents, four fonts, type size, caret shape and motion, reduced animations, synthesized key sounds and volume, timer and statistic visibility, focus mode, default mode and difficulty. Sounds are muted by default. The operating system's reduced-motion setting also takes precedence.

### Keyboard and touch

| Input | Action |
| --- | --- |
| Printable character | Start or continue typing. Tap the words to open a phone keyboard. |
| Space or Enter | Submit the current word. Empty submissions are ignored. The final word of a finite test ends automatically on its last character. |
| Backspace | Undo a character or move back over a word boundary when correction is enabled. |
| Escape | Close a dialog, exit fullscreen or restart practice, in that order. |
| Tab then Enter | From the typing field, focus Restart and start a fresh test. |
| Tab or Shift+Tab | Move between controls and the typing field. |
| Enter or Space on a button | Activate the focused control. |

Elapsed time continues when the tab or input loses focus. Tap the words or resume typing to return. Paste into the custom text editor to prepare a passage. Paste, drag and drop, and bulk insertions do not earn typing credit in the practice field.

### Results and progress

- Select the speed or accuracy display to see live counts and progress. The graphs on the results screen show cumulative speed and accuracy over time. Expand **Chart data** for the numeric values.
- Review uncorrected, corrected or blocked, and skipped characters. The missed-key list counts the expected keys on incorrect attempts.
- Repeat the same passage, start another exercise, copy or share the summary, or download the result as CSV or JSON. JSON includes the speed samples. If native sharing is unavailable, Share copies a summary or offers selectable text.
- Progress shows the last 20 tests as a trend, daily averages for the last 30 practice dates, personal bests per mode, today's activity, practice time and paginated history. The streak counts consecutive local calendar days through today or yesterday.
- Achievements are derived from completed history. Speed, precision, consistency, personal best and improvement awards require at least two seconds and ten attempted characters. Completion and streak awards use completed tests. New awards appear after a test finishes.

## Scoring

A standard word is **five characters**, including accepted space separators. Time comes from `performance.now()`. Each edit checks the deadline first. A delayed browser callback cannot extend the scored interval. The refresh interval only updates the display.

| Metric | Definition |
| --- | --- |
| WPM | Correct characters still present ÷ 5 ÷ elapsed minutes, rounded to the nearest integer. |
| Raw WPM | All character attempts ÷ 5 ÷ elapsed minutes, including mistakes, replacements and strict-mode rejections. Backspace and ignored input do not count. |
| Accuracy | 100 × (attempts − wrong attempts) ÷ (attempts + currently skipped characters). Rounded down to one decimal place to reserve 100% for a perfect run. |
| Consistency | 100 × max(0, 1 − population standard deviation ÷ mean) of attempt counts in complete one-second intervals, including idle seconds. Requires two full intervals and a positive mean. |
| Test progress | Time elapsed ÷ duration for timed tests. For fixed passages the cursor position is divided by the target character count, including separators. |
| Personal best and change | Compare scored WPM to the highest and most recent earlier WPM in the same mode. Averages exclude unavailable scores. |

A mistyped character left in the passage is incorrect. Removing it restores the opportunity to earn correct-character credit. Its original attempt still lowers accuracy and remains in raw speed. A strict rejection is recorded alongside corrected errors. Submitting early leaves skipped characters and an incorrect word. Undoing the separator removes those omissions until the word is submitted again.

A timed test credits matches in a partially typed final word without marking that word right or wrong. A fully typed word counts even without a trailing space. Tests shorter than two seconds show counts and accuracy with no WPM or speed record. Chart samples are taken at complete seconds and at the exact finish.

## Local data and privacy

Settings and numeric result summaries use `typing-test.settings.v2` and `typing-test.history.v2` in localStorage. Practice text, key sequences, missed-key details and chart samples stay in memory. Reloading discards the current run and custom text. The app sends no typing data to a server. Sharing and downloading are explicit actions.

Use **Progress → Export history** to create a JSON backup. **Import** validates the schema, limits files to 10 MB and merged history to 20,000 tests, recomputes score checks and skips duplicate IDs. A single-result download has a different format. **Reset history** asks for confirmation and keeps preferences. Storage is local to the browser profile and origin. If storage is blocked, corrupt or full, the app warns you and allows practice in memory. Export before closing the page.

## Development

Use Node.js 24 or newer with npm. From the repository root on the `development` branch, run

```sh
npm ci
npm run dev
```

Open [the development site](http://localhost:5173/Typing-Test/) or the URL printed by Vite. Serve the project through Vite so TypeScript and assets resolve correctly.

### Validation

```sh
npx playwright install chromium
npm run verify
```

`npm run verify` runs lint, unit tests, the type-checked production build and browser tests in order. To run a single stage, use `npm run lint`, `npm test`, `npm run typecheck`, `npm run build` or `npm run test:e2e`.

The browser suite starts a preview of the existing production build on port 4173. On Linux it can use an installed Google Chrome at `/usr/bin/google-chrome` for local tests. CI uses Playwright Chromium. On a Linux runner that needs browser system dependencies, use `npx playwright install --with-deps chromium`. Use `npm run format` for Biome formatting.

The Node tests exercise timing, the scoring formulas, word boundaries, mistakes, replay state, long input, storage validation and awards. Playwright tests exercise the built site, real keyboard and clipboard actions, emulated touch, tab changes, themes, local history, exports and imports, and layouts from 320 pixels through 4K. Automated axe checks cover applicable WCAG 2.0, 2.1 and 2.2 A and AA rules. They supplement manual keyboard, screen-reader and physical device checks.

Run `npm run test:e2e -- tests/responsive.spec.ts` after building to check layout changes. The tests cover both themes at 18 viewport sizes from 280 × 653 to 3840 × 2160, plus short keyboard viewports, simulated safe areas, segmented displays and fullscreen. Playwright writes representative JPEGs to `artifacts/test-results/` and clears that folder on the next run. Browser emulation cannot reproduce every OS keyboard or display hinge.

### Local output

| Folder | Purpose |
| --- | --- |
| `node_modules/` | Local dependencies installed by npm |
| `artifacts/` | Local test results, screenshot galleries and archives |
| `dist/` | Deployable static site generated by Vite |

All three folders are ignored by Git. Run `npm run clean` to remove `dist/` and `artifacts/test-results/`. This keeps dependencies and saved galleries. Rebuild before running preview or browser tests.

### Production and GitHub Pages

```sh
npm run build
npm run preview
```

The build runs TypeScript checking and emits the static site to `dist/`. Preview it at [the production base path](http://localhost:4173/Typing-Test/). All views use the same document. No redirect rules or SPA fallback are needed.

1. In the repository's **Settings → Pages**, select **GitHub Actions** as the build and deployment source.
2. Develop on `development`. The workflow verifies pushes and pull requests targeting `development` or `main`.
3. After review and approval, merge through a pull request into `main`. Only a successful push build on `main` uploads `dist/` and publishes it to the `github-pages` environment.
4. Check the [production URL](https://vijayjangra21.github.io/Typing-Test/) and its asset requests. The repository's sitemap lives at `/Typing-Test/sitemap.xml`. A site-wide robots file for the shared GitHub Pages host must be managed at the domain root.

The workflow uses the built-in Pages token and OIDC. See [GitHub's Pages workflow guide](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages). Keep `dist/`, `node_modules/` and browser traces out of Git.

## Technology and architecture

Strict TypeScript and browser APIs keep the typing engine independent of a framework. Vite bundles the static site with the `/Typing-Test/` base. Plain DOM updates target only changed letters and nearby words. CSS handles the responsive layout and transitions. Charts use SVG with matching data tables. Lucide supplies interface icons, Fontsource supplies self-hosted DM Sans and IBM Plex Mono, and Web Audio synthesizes key clicks. Node's test runner, Playwright, axe and Biome are development tools.

```text
Typing-Test/
├── .github/workflows/pages.yml
├── .gitignore
├── README.md
├── biome.json
├── docs/
│   └── ARTWORK.md
├── index.html
├── package-lock.json
├── package.json
├── playwright.config.ts
├── public/
│   ├── mark.svg
│   ├── night.webp
│   ├── preview.png
│   ├── robots.txt
│   ├── sitemap.xml
│   ├── third-party-notices.txt
│   └── valley.webp
├── src/
│   ├── core/
│   │   ├── engine.ts
│   │   ├── history.ts
│   │   ├── metrics.ts
│   │   ├── passages.ts
│   │   └── storage.ts
│   ├── main.ts
│   ├── style.css
│   └── ui/
│       ├── elements.ts
│       ├── preferences.ts
│       ├── reports.ts
│       └── typing.ts
├── tests/
│   ├── app.spec.ts
│   ├── engine.test.ts
│   ├── history.test.ts
│   └── responsive.spec.ts
├── tsconfig.json
└── vite.config.ts
```

`main.ts` coordinates the current run, settings, navigation, timer and actions. The engine owns the idle, running and completed states. The core modules calculate scores, generate passages and validate data. The UI modules handle input, caret positioning, controls, charts and downloads.

### Adaptive layout

The page, workspace, typing area, dialogs and charts size their contents independently. CSS container queries switch between inline controls, stacked controls and a compact duration menu. History rows show field labels on narrow screens. Larger screens have wider reports and a separate reading width for practice. Settings offers fullscreen when the browser supports it. Focus mode hides navigation while keeping the timer and typing controls available.

The typing surface measures whole visible lines. A resize observer and visual viewport events reposition the caret as fonts load, screens rotate or a keyboard appears. These updates leave the passage and test clock intact. On browsers that expose two screen segments, the controls and exercise occupy separate panes side by side, or share the upper pane when stacked.

## Changes since version 1

Version 2 replaces the single-file app, animated particle background and separate word submission field with direct character-level practice and a bounded rendering window. Scoring is independent of the visible word history, eliminating the old 20-word truncation. Accurate deadlines, partial-word credit, history backups, personalized settings and completion-only awards replace the previous interval counter and temporary milestones.

The quote collection includes excerpts from Edgar Allan Poe, William Shakespeare, Jane Austen, Lord Byron and George Bernard Shaw. Spacing and punctuation are adapted for practice. See [artwork provenance](docs/ARTWORK.md) and [third-party notices](public/third-party-notices.txt).

[Repository](https://github.com/Vijayjangra21/Typing-Test) · [Portfolio](https://vijayjangra21.github.io/Portfolio/) · [LinkedIn](https://www.linkedin.com/in/vijayjangra-ai/)
