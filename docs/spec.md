# Spec: decisions and rationale

The code, its tests and `docs/api.md` say what this project does. This file keeps only what they cannot say: why
it is this way, what each alternative would have cost, and the policies that no tool enforces.
Working name: `mantis`. The name, the package and the repository may change.

## Principles

1. Close to the platform: Custom Elements in light DOM, `customElements.define`, `<template>`, `CustomEvent`, and
   plain JavaScript modules that the browser runs as written. Zero runtime dependencies.
2. Signals with direct DOM updates. No virtual DOM.
3. Explicit over magic: bindings are function calls in JavaScript, never expressions inside HTML attributes.
4. One way to do each thing. The whole API fits on one page.
5. Machine-verifiable: lint, tests in real browsers, budgets and run-time errors that say how to fix.
6. The component owns behaviour, not markup.

Out of scope for now: SSR, backend, OpenAPI contract, component library, scaffold CLI, skills, MCP.

## Decisions

Approved or made by the maintainer on 2026-11-29 and 30; D19 and D20 on 2026-12-12; D21 on 2026-12-17. D22 to D25
were made while building the landing page on 2026-12-19 and wait for review.

| | Decision | Chosen | Cost of the alternative |
|---|---|---|---|
| D1 | Who owns effects and bindings | An ambient scope: whatever `connect()` or a list item creates is disposed with it. `connect()` must be synchronous. | An explicit scope object passed around: no ambient rule and safe after `await`, but every call carries it and there are two ways to create an effect. The one place where principle 4 won over principle 3. |
| D2 | Signal access | `get()` and `set()`: greppable calls, named as in the TC39 Signals proposal. | `.value`: shorter and familiar, but a property with side effects; destructuring drops reactivity; `count.value++` hides a read and a write. |
| D3 | Where markup lives | In HTML only. Lists clone a `<template>`. | Markup in JavaScript: self-contained component files, at the price of a parser or DSL in the core and two sources of markup. A component library will reopen this. |
| D4 | Effects created inside reactive functions | Throw. | Own them and dispose them on re-run, as Solid does: conditional sub-effects without `bindList`, for more bytes and a second ownership rule. |
| D5 | `untrack` | Exported. The list binding needs it anyway. | Without it an effect cannot read a signal without subscribing. |
| D6 | Attribute inputs | `this.attribute(name)`, a read-only signal. | Components could read an attribute only once, at connect. |
| D7 | Error messages | Full text, always present, one build. | Error codes with a table: fewer bytes, but an agent has to look each one up. Dev and production builds: two artefacts to test. |
| D8 | `bindEvent` handlers | Run inside `batch`. | Explicit `batch` in each handler: a forgotten one lets effects see a half-updated state. |
| D9 | Node version | 22.23.5, the one on `PATH` in the agent image. End of life 2027-04-30. Bump `.node-version`, `devEngines` and the `Dockerfile` together. | 24: not on `PATH` in the agent image. 26: a download in every agent session. |
| D10 | Test runner | Vitest browser mode with Playwright: tests run inside real browsers with trusted keyboard input. | Playwright Test: 0.3 s faster, but tests run in Node and reach the page through `evaluate`. A hand-rolled runner: 0.8 s faster and 150 lines of test framework to own. |
| D11 | Lint and format | Biome: one binary, 0.05 s. | ESLint: 96 more packages and 1.0 s. |
| D12 | Playwright version | 1.63.0, matching the Chromium pre-installed in the agent image. | Latest: a Chromium download in every agent session. |
| D14 | CI | Every push runs `check:full` inside the dev container, which also builds the committed `Dockerfile` on a clean machine. | Native runner steps: no image build, but a second definition of the environment. |
| D15 | Budgets | 3 kB is 3000 bytes of `gzip -9` over the esbuild bundle of everything `src/index.js` exports, messages included. `check` time is wall-clock for the whole command. | 3072 bytes, or measuring signals alone: a number that no longer describes what a page downloads. |
| D16 | Language | Plain JavaScript with no type checker: no transpile step, and 13% fewer tokens than TypeScript. Lint, browser tests and run-time errors carry the verification. | TypeScript, or JSDoc types checked by `tsc`: wrong argument types are rejected before any test runs (28 tokens per bug instead of about 375), for a transpile step and 15% more tokens, or 34% more tokens. |
| D17 | Development environment | Docker recommended: one `dev` service with the pinned Node and three browser engines. The local Node still works. | Local Node only: Firefox, WebKit and their system libraries on every machine. |
| D18 | `tabindex` on tab panels | Set by `x-tabs`, because Biome's recommended `noNoninteractiveTabindex` rejects it in the markup. | Disabling the rule for that page: the markup stays complete without script, and the lint gets weaker. |
| D19 | Distribution | Installable by name: `exports` points at `src/index.js`, and only `src/` without tests and `docs/api.md` are packed, so an agent in a project that installs the core reads the reference of that exact version. The package stays `private`, so it cannot reach npm by accident. A page without a bundler maps the name with an import map. | Publishing to npm: simplest for consumers, but it needs the final name and is hard to undo. |
| D20 | Source layout | One module, `src/index.js`: a page with no build fetches the core in 1 request of 4361 bytes, and one `modulepreload` line lets it download together with the page's modules. Tests stay split by topic and import only this file. | Three files by topic behind an index: smaller files to read, for 4 requests, 4999 bytes and one more round trip on every page with no build. |
| D21 | Firefox in the tests | Its test files run one at a time (`fileParallelism: false` on its instance), and no test lets Tab leave its document. Firefox gives the focus to one window at a time, so pages that run together take it from one another: in `mantis-ui`, 38 of 180 tests lost the focus of their window in one run, and a key press lost its second half. | Parallel files: 2 to 3 s less in `check:full`, and a failure now and then that no change explains. |
| D22 | What a binding writes | `bindText` and `bindAttr` compare with the DOM and skip a write that would change nothing. A list whose items are replaced by equal ones, as the reference teaches, then costs no mutation and no layout: completing 1000 tasks took 25 ms before and 8 ms after, level with React and Vue. | Remembering the last value in the binding: a few bytes less, and an element changed from outside would stay wrong. Leaving it: 3 times slower than React where every item of a list changes. |
| D23 | The landing page | `site/` is a page with no build, made with the core and with `mantis-ui` (D24). `site/compare/` holds the same task list in Mantis, React and Vue with the two scripts that measure them, and the page shows those files and cites those numbers; tests hold the page to the files. React and Vue are installed only inside `site/compare/`, by whoever measures again: the repository's `package.json` does not name them (rule 3). For them Biome reads Vue files (`experimentalFullSupportEnabled`) and lets a config file in any directory export a default, and the tests map the name `mantis-js` as a page's import map does. | Numbers with no sources: nobody can check them. The comparison in another repository: the page and what it cites drift apart. A tokenizer as a dependency to verify token counts: one more package for a proxy. |
| D24 | `mantis-ui` as a development dependency | The landing page is made with the component library, installed from GitHub by commit and served from `node_modules` as written. Its test runs the library's page check on it. The library names the core as a peer, so npm installs an older copy beside it that nothing loads: the tests alias both names. | A copy of the library in `site/`: a second source that drifts. Publishing still needs a step that copies the library's `src` next to the page. |
| D25 | The look of the landing page | A hologram of the task list, dark only and green (the green of a mantis, the pink of an orchid mantis for the second kind of write, orange for cost; chosen by the maintainer from four variations), with the library themed by tokens in `site/site.css` and two self-hosted variable fonts (63 kB). One change is one lit point: a `MutationObserver` on the measured task list counts what the bindings write (`class`, `aria-label`, text, rows), and a sphere drawn on a canvas, one point per row, lights the rows that were written to; the spheres of React and Vue are red, every row rendered again. The spheres turn only on screen and stand still under reduced motion. The times next to React and Vue are the measured medians as text; a time read in the visitor's browser appears only in the event log. The token figure the page leads with is the size of each API reference; what it costs to write is said once, under costs. The first action is a prompt to hand to an agent; its address serves the reference once the rebuild is on `master`. `PRODUCT.md`, `DESIGN.md` and `.impeccable/` are the design tool's records. | The three other directions sketched for the maintainer (concept reveal, context window, category standard). The first drawing, a collider event display in SVG, and three flat ones (matrix, timeline, plane): the maintainer asked for something more futuristic. A live time in the headline figure: a cold run read 31 ms against a median of 3.5. System fonts: the display face is the identity. |

## Policies

### Browsers

- Target: Baseline Widely available, with no fallback, polyfill or transpilation. On 2026-11-29 that means Chrome
  and Edge 125, Firefox 126, Safari 17.5. The target moves with Baseline.
- A newer feature needs all of: feature detection, a fallback of at most 20 lines, no polyfill, tests for both
  paths, and a row in the table below. A feature with limited availability and no possible fallback is not used.
- No tool checks the floor. Before using a JavaScript built-in, DOM API or CSS feature that `src/` does not use yet,
  look up its status (webstatus.dev or the `web-features` data) and name it in the commit message. `check:full`
  runs on current Chromium, Firefox and WebKit: it catches what one engine lacks, not what old versions lack.

| Newer feature | Status on 2026-11-29 | Use |
|---|---|---|
| `Element.moveBefore()` | Limited: no Safari | Not used. Candidate for reordering in `bindList` without resetting element state; fallback `insertBefore`. |
| Customized built-ins (`is=""`) | Limited: no Safari | Never. |
| Top-level `await` in `src/`, import attributes, `Set` methods, iterator helpers | Newly available | Not used. |

### Development dependencies

No runtime dependencies and no build step: the source is what ships. Each development dependency is pinned to an
exact version and justified here. `.npmrc` sets `ignore-scripts=true`; the toolchain works without install scripts.

| Package | Why it is needed |
|---|---|
| `@biomejs/biome` 2.6.9 | Lint and format. |
| `vitest` 5.1.2 | Test runner. |
| `@vitest/browser-playwright` 5.1.2 | Runs the tests in real browsers and gives them trusted keyboard input. |
| `playwright` 1.63.0 | Browser drivers for that provider. |
| `esbuild` 0.28.2 | Defines "minified" in the size budget. It measures; it builds nothing that ships. |
| `mantis-ui`, pinned by commit | The components of the landing page (D24). It is source served as written; the core does not load it. |

### Lint

Biome's `recommended` set plus `noUndeclaredVariables` (a misspelled name is the first thing a type checker would
have caught), `noShadow`, `noParameterAssign`, `useAwait`, `noImportCycles`, `noDefaultExport` outside config files
and `noConsole` in `src/`. No nursery rules. Rules may be added, never removed. Markdown is excluded because the
formatter pads tables. Lines are 120 columns wide, which costs 4.6% fewer tokens than 80.

## Measurements

At the end of Phase 3: 4 vCPUs, wall-clock.

| What | Measured | Limit |
|---|---|---|
| Core: 13 exports and every error message | 2336 bytes (2317 before D22) | 3000 |
| The same core as a page with no build downloads it: the file as written, gzip -9 | 4428 bytes, 1 request | none |
| `docs/api.md` | 148 lines | 150 |
| `check`, warm, 83 tests, then 97 and 101 with the landing page | 2.0 to 2.4 s, then 2.6 to 3.0 s, then 3.8 to 5.1 s (D25: a test page holds 1000 rows) | 10 s |
| `check`, first run after a cold start | 8.4 s locally, 14.9 s in a new container | 10 s |
| `check:full`, warm, 249 tests on three engines, then 291 and 303 and 306 | 7.7 to 8.7 s (5.6 s with the files of Firefox in parallel, D21), then 8.3 to 10.1 s, then 12.8 to 18.3 s (D25) | none |
| The same task list against React 19.3.1 and Vue 3.5.48, on 2026-12-19 (`site/compare/`, Chromium 153) | Downloaded, gzip: 5741 bytes, against 68 070 and 26 257. Script until ready: 1.3 ms, against 16.6 and 4.7. One task of 1000 checked: 3.5 ms, against 10.4 and 9.2; all 1000 created, completed or cleared: level. Tokens written: 969, against 819 and 624. Tokens of the implementation: 3099, against 151 480 and 112 235. Tokens of the API reference: 1915, against 372 422 (react.dev, `react` and `react-dom`) and 57 642 (vuejs.org). | none |
| What the tests of the landing page found | Firefox keeps the bubble of a field it refused over the page after the test ends, where the next test clicks: the test takes the focus away. A time read after a timer sometimes includes a frame: the benchmark reads the main thread's task time instead. | none |
| CI run on a GitHub runner, of which 57 s build the image | 74 s | none |

Token counts use a local tokenizer as a proxy, so only the ratios matter:

- The same three files cost 784 tokens as JavaScript, 903 as TypeScript and 1050 as JavaScript with JSDoc types.
  The code that reaches the browser is byte-identical in the three cases.
- A lint failure printed with colour codes cost 4119 tokens; the same text without them, 271.

## Known limits

- The first `check` in a container that has just started exceeds the time budget once: the browser's first launch.
- The image cannot be built inside the agent's cloud session as committed, because that session reaches the
  network through a proxy with its own certificate authority. There it is built from a copy of the `Dockerfile`
  with two extra lines that trust that authority; the copy is not in the repository. CI builds the real one.
- `bindList` moves elements with a simple forward pass, not the minimal number of moves.
- `x-tabs` implements horizontal tabs only: no `aria-orientation="vertical"`, no Delete key.
