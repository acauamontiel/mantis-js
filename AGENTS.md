# AGENTS.md

A minimal front-end framework written and maintained by AI agents: signals, Custom Elements in light DOM and
explicit bindings, with zero runtime dependencies. The source is plain JavaScript (ES modules) in `src/`: no
TypeScript and no build step, the browser runs the files as written. The whole core is one module, `src/index.js`.

## Commands

Develop in Docker: the `dev` container has the pinned Node and the three browser engines. Start it once, then
prefix every command below with `docker compose exec dev`.

- `docker compose up -d --build` builds the image and starts the container. No `brain` network: nothing here
  talks to another project.
- `npm ci` installs the toolchain. Run it on the first start and whenever `package-lock.json` changes.
- `npm run check` is the only verification command: lint, tests in Chromium, size budget and context budget, in
  that order. It prints one line per step, or the first failure and how to fix it.
- `npm run fix` applies formatting and safe lint fixes. Run it before fixing lint failures by hand.
- `npm run check:full` also runs the tests in Firefox and WebKit. CI runs it in this container on every push.
- `npm run demo` serves the demo pages. The container already runs it: http://localhost:8080/examples/tabs/

Where Docker is not available, the same commands run directly on the Node version in `.node-version`.
A Claude Code `Stop` hook runs the check when a task ends, in the container when it is up, and hands a failure
back to the agent once. If it still fails, stop and explain.

## Rules

1. Run `npm run check` before every commit. Never commit while it fails, and never use `--no-verify`.
2. Never make the check pass by weakening it: no disabled lint rule, no skipped or deleted test, no raised
   budget. If you are stuck, stop and explain, with the measured number.
3. No runtime dependencies. A development dependency needs a justification in `docs/spec.md`.
4. One way to do each thing. Before adding an export, an option or an alternative, stop and ask.
5. Write the test first. There is no type checker, so a behaviour without a test is unverified. Tests run in a
   real browser and sit next to the code, one file per topic (`signals.test.js`).
   Focus the element that keys start from, and mount the stop a Tab lands on: engines differ at a document's ends.
6. Errors thrown by the framework say, in one line, what was found and how to fix it.
7. Target Baseline Widely available with no fallback. Anything newer needs feature detection and a fallback of
   at most 20 lines, never a polyfill (`docs/spec.md`, Browsers).
8. Make small commits, one per step that leaves the check green.
9. Write code, identifiers, commits and docs in English. Talk to the maintainer in Portuguese.
10. Every line an agent reads costs tokens: keep code comments, docs and tool output short.

## Budgets

`npm run check` enforces all of them:

- core (`src/index.js`, bundled, minified, gzip -9): 3000 bytes
- `docs/api.md`: 150 lines
- `AGENTS.md`: 60 lines
- line width in both files: 120 characters
- the whole check: 10 seconds

## Docs

- `docs/api.md`: the complete API reference. Read it before writing or changing a component. Its examples
  are executed by a test, so change the code and the reference together.
- `examples/tabs/`: a complete component with its page and keyboard tests. Copy its shape for a new one.
- `site/`: the landing page. `site/compare/README.md` says how to measure again what the page cites.
- `docs/spec.md`: design rationale and decision record, about 3800 tokens. Open a section only when you need the
  reason behind a rule; day-to-day work does not need it.
