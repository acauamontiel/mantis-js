# Spec

Status: approved on 2026-11-29. The foundation (Phase 2) and the core with its proof component (Phase 3) are built.
Working name: `mantis`. The name, the package and the repository may change; nothing below depends on them.

This file records what we are building and why. The day-to-day reference is `docs/api.md`; agents should not need
this file to write components.

## 1. Principles

| | Principle | Consequence in this spec |
|---|---|---|
| P1 | Close to the platform | Custom Elements in light DOM, native `customElements.define`, `<template>`, `CustomEvent`. Plain JavaScript modules that the browser runs as written. Zero runtime dependencies. |
| P2 | Signals, direct DOM updates | `signal`, `computed`, `effect`, `batch`. Each binding is one effect writing to one DOM node. No virtual DOM, no re-render. |
| P3 | Explicit over magic | Bindings are function calls in JavaScript, never expressions inside HTML attributes. One ambient rule remains (ownership, R7); see decision D1. |
| P4 | One way to do each thing | 13 exports. Section 2.7 lists what is deliberately absent and the single way to do it instead. |
| P5 | Machine-verifiable | Lint, tests in real browsers, size and context budgets, run-time errors that say how to fix. One command: `check`. There is no type checker (decision D16). |
| P6 | The component owns behaviour, not markup | Components contain no markup. They bind to elements found by `data-ref`, in HTML that already exists or that `bindList` clones from a `<template>`. |

Out of scope for now: SSR, backend, OpenAPI contract, component library, scaffold CLI, skills, MCP.

## 2. Public API

### 2.1 Surface

Everything is exported from one entry, `src/index.js`: 13 exports. The comments describe each argument and result;
nothing checks them statically.

```js
// Signals
signal(initial)                  // -> { get(), set(value) }
computed(fn)                     // -> { get() }; fn returns the value
effect(fn)                       // -> dispose(); fn may return a cleanup function
batch(fn)                        // -> whatever fn returns
untrack(fn)                      // -> whatever fn returns

// Component
class Component extends HTMLElement {
	connect() {}                   // override it: look up refs and create bindings here
	attribute(name) {}             // -> { get() } holding the attribute's string, or null
}
ref(root, name, Type)            // -> the one element with data-ref="name"; it must be an instance of Type
refs(root, name, Type)           // -> every such element, in document order

// Bindings: each returns dispose()
bindText(element, fn)            // fn returns a string
bindAttr(element, name, fn)      // fn returns a string, or null to remove the attribute
bindClass(element, name, fn)     // fn returns a boolean
bindEvent(target, type, handler) // target is an element, document or window
bindList(container, template, items, key, bind)
                                 // items() returns an array; key(item) returns a string or number;
                                 // bind(element, item) receives the item as { get() }
```

### 2.2 Signals

```js
const count = signal(0);
const double = computed(() => count.get() * 2); // lazy: nothing has run yet

const dispose = effect(() => {
	document.title = `Count: ${double.get()}`; // runs now, and again whenever `double` changes
});

batch(() => {
	count.set(1);
	count.set(2);
}); // the effect runs once, with 4

effect(() => {
	console.log(query.get(), untrack(() => page.get())); // re-runs for `query`, not for `page`
});

effect(() => {
	const id = setInterval(tick, 1000);
	return () => clearInterval(id); // cleanup: before the next run and on dispose
});

dispose();
```

### 2.3 A component over HTML that already exists

```html
<x-counter step="5">
	<button data-ref="increment" type="button">Add</button>
	<output data-ref="output">0</output>
</x-counter>
<script type="module" src="./x-counter.js"></script>
```

```js
import { bindClass, bindEvent, bindText, Component, ref, signal } from "mantis";

export class XCounter extends Component {
	static observedAttributes = ["step"];
	#count = signal(0);

	connect() {
		const step = this.attribute("step");
		const output = ref(this, "output", HTMLOutputElement);

		bindEvent(ref(this, "increment", HTMLButtonElement), "click", () => {
			this.#count.set(this.#count.get() + Number(step.get() ?? 1));
			this.dispatchEvent(new CustomEvent("counter-change", { detail: this.#count.get(), bubbles: true }));
		});
		bindText(output, () => String(this.#count.get()));
		bindClass(output, "is-zero", () => this.#count.get() === 0);
	}
}
customElements.define("x-counter", XCounter);
```

### 2.4 A list rendered from data on the client

```html
<x-todos>
	<p data-ref="remaining"></p>
	<ul data-ref="list"></ul>
	<template data-ref="item">
		<li><input data-ref="done" type="checkbox" /> <span data-ref="title"></span></li>
	</template>
</x-todos>
```

```js
// inside connect(); #todos is signal([]) holding { id, title, done } objects
const remaining = computed(() => this.#todos.get().filter((todo) => !todo.done).length);
bindText(ref(this, "remaining", HTMLElement), () => `${remaining.get()} left`);

bindList(
	ref(this, "list", HTMLUListElement),
	ref(this, "item", HTMLTemplateElement),
	() => this.#todos.get(),
	(todo) => todo.id,
	(element, todo) => {
		const done = ref(element, "done", HTMLInputElement);
		bindText(ref(element, "title", HTMLElement), () => todo.get().title);
		bindClass(element, "is-done", () => todo.get().done);
		effect(() => {
			done.checked = todo.get().done; // a property, not an attribute: plain effect (R19)
		});
		bindEvent(done, "change", () => this.#toggle(todo.get().id));
	},
);
```

### 2.5 Rules

These are the complete semantics. Phase 3 tests map to them one to one.

Signals

- R1. `get()` inside the function of a `computed`, `effect` or binding subscribes it to that signal. Anywhere else it is a plain read. `untrack(fn)` reads without subscribing.
- R2. `set(value)` does nothing when `Object.is(value, current)`. Otherwise dependent effects run synchronously before `set` returns; inside `batch` they run once, when the outermost `batch` returns.
- R3. `computed` is lazy and cached: its function first runs on the first `get()`, and runs again only when a dependency has changed and someone reads it. If the new result is `Object.is`-equal to the previous one, dependents do not re-run.
- R4. No glitches: no `computed` or `effect` observes a mix of old and new values. In a diamond (`a` feeds `b` and `c`, both feed `d`), one write to `a` evaluates `d` once and runs an effect on `d` once.
- R5. Dependencies are dynamic: they are collected again on every run, and a signal not read in the latest run is no longer a dependency.
- R6. `effect(fn)` runs `fn` immediately. `fn` may return a cleanup function, which runs before the next run and on dispose. Calling the returned `dispose` twice is harmless.
- R7. Ownership, the only ambient rule: effects and bindings created while `connect()` or a `bindList` `bind` callback is running are disposed automatically, when the component disconnects or the item is removed. Created anywhere else, they live until the caller invokes the returned `dispose`.
- R8. Reactive functions do not create effects: calling `effect` or any `bind*` inside the function of a `computed`, `effect` or binding throws.
- R9. `computed` functions are pure: calling `set` inside one throws. An effect that keeps re-triggering itself throws after 100 runs in one flush. If an effect throws during a flush, the remaining effects still run and the first error is rethrown afterwards.

Components

- R10. A component is a class extending `Component`, registered with the native `customElements.define`. It never creates a shadow root and never contains markup.
- R11. `connect()` runs on every connection and must be synchronous (returning a promise throws). Disconnection disposes everything created in it. Moving the element is a disconnect followed by a connect, so state that must survive lives in private signal fields, not in `connect()` locals.
- R12. Data in: attributes, declared with the native `static observedAttributes` and read with `this.attribute(name)`, or public methods. Data out: native `CustomEvent`s through `dispatchEvent`, or a public `computed`, which has no `set` and is therefore read-only at run time.
- R13. The markup contract is `data-ref`. `ref(root, name, Type)` returns the single descendant of `root` with `data-ref="name"` and checks it with `instanceof Type`; no match, several matches or a wrong type throw. `refs` returns every match in document order, possibly none. Lookups never descend into another custom element (any tag name containing a hyphen), so nested components do not see each other's refs.
- R14. Scripts that define components load with `<script type="module">` and without `async`, so the element's children are parsed before `connect()` runs.

Bindings

- R15. Every binding takes a function, never a value or a signal, and tracks it like an effect. Every binding returns `dispose` and follows R7.
- R16. `bindText` sets `textContent`, so its target is a leaf element. `bindAttr` sets the attribute, or removes it when the function returns `null` (boolean attributes are `""` or `null`); any other value that is not a string throws, because `false` and `undefined` would silently become the attribute values `"false"` and `"undefined"`. `bindClass` toggles one class.
- R17. `bindEvent` adds a listener and removes it on dispose. The handler runs inside `batch`.
- R18. `bindList` keeps one element per item inside `container`, in the order of `items`, after any children that were already there, which it never touches. A new key clones the single root element of `template`, calls `bind(element, item)` once in its own scope, then inserts the element. An existing key keeps its element, and its `item` signal receives the new value. A key that disappears has its element removed and its scope disposed. Duplicate keys throw. Disposing the binding removes all of its elements.
- R19. Everything else is an `effect` that writes to the DOM directly: properties such as `input.value`, focus, observers. Two-way form state is `bindEvent` (event to signal) plus `effect` (signal to property).

### 2.6 Errors

Without a type checker, misuse is caught when the code runs, so every error the framework throws names the call,
states what it found and says how to fix it, in one line:

```
[mantis] ref("increment") in X-COUNTER: expected 1 element with data-ref="increment", found 0. Add the attribute, or use refs() for zero or many.
```

Planned errors: `ref` count mismatch; `ref`/`refs` wrong type; `attribute()` name missing from `observedAttributes`;
`connect()` returned a promise; effect or binding created inside a reactive function; `set` inside `computed`;
a `computed` that reads itself; effect loop; `bindAttr` value that is neither a string nor `null`; `bindList`
template without exactly one root element; `bindList` duplicate key.

There is one build. Messages are always present (decision D7) and count against the size budget.

### 2.7 Deliberately absent

| Not provided | The one way to do it |
|---|---|
| Templates, JSX or HTML strings in JavaScript | Markup lives in HTML. Repeated markup is a `<template>` cloned by `bindList`. |
| Conditional rendering | `bindAttr` on the `hidden` attribute. When the subtree must not exist, `bindList` over zero or one item. |
| Property and two-way bindings | `effect` and `bindEvent` (R19). |
| Listener options (`capture`, `passive`, `once`) | An `effect` that calls the native `addEventListener` and returns the matching `removeEventListener`. |
| Item index in `bindList` | Put the index in the item data. |
| `.value`, `peek()`, `update()` | `get()`, `set()`, `untrack()`. |
| Lifecycle hooks other than `connect()` | Cleanup is whatever an `effect` returns. |
| Shadow DOM, slots, customized built-ins (`is=""`) | Light DOM, autonomous elements only. |
| Stores, context, router, scheduler, dev and production builds | Out of scope. A store is a module that exports signals. |

## 3. Legacy code

The ES5 library, its committed build output and its gulp, JSHint and Bower files were removed from this branch; the
history stays on `master`. `package.json` is `"private": true` at version `0.0.0`, because `mantis-js@0.20.1` is
published on npm and nothing here may be published by accident. `logo.png` stays until the naming decision.

## 4. Toolchain

### 4.1 Development dependencies

No runtime dependencies, and no build step: the source is what ships. Five direct development dependencies, all
pinned to exact versions:

| Package | Version | Why it is needed |
|---|---|---|
| `@biomejs/biome` | 2.6.9 | Lint and format in one binary with no plugins. |
| `vitest` | 5.1.2 | Test runner. Familiar `test`/`expect` API, one config for one or three engines. |
| `@vitest/browser-playwright` | 5.1.2 | Runs the tests inside real browsers and gives them trusted keyboard input (`userEvent`), which the tabs tests require. |
| `playwright` | 1.63.0 | Browser drivers for the provider (decision D12). |
| `esbuild` | 0.28.2 | Defines "min" in the size budget: bundle and minify `src/index.js`. It measures; it does not build anything that ships. |

Package manager: npm, the one that ships with Node. `package-lock.json` is committed, installs use `npm ci`, and
`.npmrc` sets `save-exact=true` and `ignore-scripts=true` (the whole toolchain works without install scripts).

Node: 22.23.5. Bump the three places together: `.node-version`, `devEngines` in `package.json` (npm refuses to run
scripts on another major) and the `FROM` line of the `Dockerfile`.

### 4.2 `check` and `check:full`

`npm run check` runs `node scripts/check.js`. Steps, in this order, stopping at the first failure:

1. Lint: `biome ci`, which also fails on formatting. Warnings are errors. Markdown is excluded because the formatter pads tables, which costs tokens.
2. Tests: `vitest run` on Chromium.
3. Size budget: esbuild bundles `src/index.js` (`--bundle --minify --format=esm --target=es2023`), then `gzip -9`. Limit: 3000 bytes. The same step fails if the bundle has any external import or `package.json` has a `dependencies` field.
4. Context budget: `docs/api.md` has at most 150 lines and `AGENTS.md` at most 60, and no line in either is wider than 120 characters, so the line count cannot be gamed.

The script times itself and fails if the whole run took more than 10 s. On success it prints one line per step with its
time and its measured number. On failure it prints the failing tool's output without colour codes, cut at 60 lines,
followed by a one-line hint, and exits 1. `npm run fix` applies formatting and safe lint fixes. A tool that runs
longer than 30 s (120 s with `--full`) is killed and its step fails, so code that loops forever cannot hang the check.

`npm run check:full` is the same script with `--full`: the tests run on Chromium, Firefox and WebKit, and the 10 s
limit is reported but not enforced.

Lint rules: Biome's `recommended` set, plus `noUndeclaredVariables` (a misspelled identifier is the first thing a
type checker would have caught), `noShadow`, `noParameterAssign`, `useAwait`, `noImportCycles`, `noDefaultExport`
(config files excepted, because the tools require a default export) and `noConsole` in `src/`. No nursery rules.
This list is fixed; later changes may only add rules. Lines are 120 columns wide.

### 4.3 Development environment

Docker is the recommended way to work on the repository (decision D17). `compose.yaml` has one service, `dev`, built
from the `Dockerfile`: Node 22.23.5 on the slim image plus Chromium, Firefox and WebKit with their system libraries
(2.8 GB). The repository is mounted at `/repo` and `node_modules` lives in a named volume.

```
docker compose up -d --build
docker compose exec dev npm ci           # first start, and whenever package-lock.json changes
docker compose exec dev npm run check
```

The container runs `npm run demo`, a 40-line static server with no dependencies, and publishes it on port 8080:
the demo is at `http://localhost:8080/examples/tabs/`. It joins no shared network. Where Docker is not available, the
same `npm` commands run directly on the pinned Node; Chromium then comes from `npx playwright install chromium`.

A Claude Code `Stop` hook (`.claude/settings.json`) runs the check when a task ends. `scripts/stop-hook.sh` picks the
`dev` container when it is running and the local Node otherwise, then `scripts/stop-hook.js` runs `npm run check`. A
passing check prints nothing. A failing check blocks the stop and returns its output to the agent once; if it still
fails on the next stop, the agent may stop and explain, and the user sees a warning.

### 4.4 Measurements

Wall-clock, 4 vCPUs, at the end of Phase 3 (82 tests).

| What | Measured | Limit |
|---|---|---|
| Core: 13 exports and every error message, minified, `gzip -9` | 2277 bytes | 3000 |
| `docs/api.md` | 144 lines | 150 |
| `AGENTS.md` | 58 lines | 60 |
| `check` on the local Node, warm | 2.0 to 2.2 s | 10 s |
| `check` through `docker compose exec dev`, warm | 2.2 to 2.4 s | 10 s |
| `check`, first run after a cold start | 8.4 s locally, 14.9 s in a new container | 10 s |
| `check:full` in the container, 246 tests on three engines, warm | 4.3 to 5.0 s | none |
| Image build, first time | about 2 minutes | none |

The cold figure is the browser's first launch; in a container that has just started it exceeds the budget once.

Alternatives measured on a small fixture before choosing: Playwright Test 0.95 s, Web Test Runner 1.0 s and a
hand-rolled esbuild plus Playwright script 0.47 s against Vitest's 1.3 s; oxlint 0.04 s (lint only) and ESLint 1.0 s
against Biome's 0.05 s.

Token measurements, taken with a local tokenizer as a proxy, so only the ratios matter:

- The same three files cost 784 tokens as plain JavaScript, 903 as TypeScript (+15%) and 1050 as JavaScript with
  JSDoc types (+34%). The code that reaches the browser is byte-identical in the three cases.
- One bug costs 28 tokens when a type checker reports it and about 375 when only a browser test does.
- A lint failure printed with colour codes cost 4119 tokens; the same text without them, 271.
- Formatting at 120 columns instead of 80 costs 4.6% fewer tokens.

### 4.5 Layout

```
src/index.js            the only entry; re-exports the public API
src/signals.js          signal, computed, effect, batch, untrack
src/component.js        Component, ref, refs
src/bindings.js         bindText, bindAttr, bindClass, bindEvent, bindList
src/*.test.js           tests sit next to the file they test
examples/tabs/          tabs.js, index.html (the demo page), tabs.test.js
scripts/                check.js, serve.js, stop-hook.sh, stop-hook.js
docs/spec.md, docs/api.md
AGENTS.md, CLAUDE.md, .claude/settings.json, Dockerfile, compose.yaml
```

The demo page loads `src/` directly with `<script type="module">`; `npm run demo` serves it. The tabs tests
mount the markup of `examples/tabs/index.html`, so the demo page is what gets tested and cannot drift. The proof
component exercises `refs` over existing HTML, an attribute input, `bindAttr`, `bindEvent` and a custom event.
`bindList` is not needed by tabs and gets its own tests. `src/api-doc.test.js` extracts the examples of
`docs/api.md` and runs them, so the reference cannot drift from the code.

## 5. Browser policy

- Target: Baseline Widely available. No fallback, no polyfill and no transpilation for it. On 2026-11-29 that means Chrome and Edge 125, Firefox 126, Safari 17.5 (May 2024). The target moves with Baseline, not with this file.
- Newer features are allowed only with all of: feature detection, a fallback of at most 20 lines, no polyfill, tests that cover both paths, and a row in the table below.
- Features with limited availability and no possible fallback are not used.

Enforcement: there is no machine check for the Baseline floor. Before using a JavaScript built-in, a DOM API or a CSS
feature that `src/` does not already use, look up its Baseline status (webstatus.dev or the `web-features` data) and
name it in the commit message. `check:full` runs the suite on current Chromium, Firefox and WebKit, which catches
features missing from one engine but does not test the floor.

Everything the design relies on is Widely available: autonomous custom elements, `<template>`, ES modules, classes
with private fields, `classList`, `CustomEvent`, ARIA attribute reflection (since 2026-04).

| Newer feature | Status on 2026-11-29 | Use | Fallback |
|---|---|---|---|
| `Element.moveBefore()` | Limited: Chrome 133, Firefox 144, no Safari (confirmed absent in WebKit 26.6) | Not used in Phase 3. Candidate for reordering in `bindList` without resetting element state | `insertBefore`, one line |
| Customized built-ins (`is=""`) | Limited: no Safari | Never | None possible |
| Top-level `await` in `src/`, import attributes, `Set` methods, iterator helpers | Newly available | Not used | Not needed |

## 6. Decisions

All approved or decided by the maintainer on 2026-11-29. Each row keeps what the alternative would have cost.

API

| | Decision | Chosen | Cost of the alternative |
|---|---|---|---|
| D1 | Who owns effects and bindings | Ambient scope (R7): free functions, disposed with the `connect()` or list item that created them. `connect()` must be synchronous, enforced at run time. | Explicit scope object (`connect(scope)`, `scope.bindText()`): no ambient rule and safe after `await`, but every call carries `scope.`, helpers need it threaded through, and there are two ways to create an effect. This is the one place where the choice bends P3 in favour of P4. |
| D2 | Signal access | `get()` and `set()`: reads and writes are greppable calls, and the names match the TC39 Signals proposal. | `.value`: shorter and familiar from Preact and Vue, but a property with side effects, destructuring silently drops reactivity, and `count.value++` hides a read and a write. |
| D3 | Where markup lives | HTML only. Lists clone a `<template>`. | Markup in JavaScript (tagged template or render function): components become self-contained files, at the price of a parser or DSL in the core, two sources of markup and a direct conflict with P6. A component library will reopen this. |
| D4 | Effects created inside reactive functions | Throw (R8). | Own them and dispose them on re-run, as Solid does: allows conditional sub-effects without `bindList`, costs bytes and a second ownership rule. |
| D5 | `untrack` | Exported as the fifth signals function. The list binding needs it internally anyway. | Only the original four: an effect has no way to read a signal without subscribing to it. |
| D6 | Attribute inputs (`this.attribute(name)`) | Included in Phase 3, about 15 lines. Without it the API page has no answer to "how does data get in". | Defer: components can only read attributes once, at connect. |
| D7 | Error messages | Full text, always present, single build. Estimated 0.4 to 0.6 kB of the 3 kB. | Error codes with a table in the docs: saves most of those bytes, but an agent has to look each one up. Separate dev and production builds: two artefacts to test. |
| D8 | Batching in `bindEvent` handlers | Automatic (R17). | Explicit `batch` in each handler: nothing hidden, but a forgotten `batch` lets effects observe a half-updated state. |

Toolchain

| | Decision | Chosen | Cost of the alternative |
|---|---|---|---|
| D9 | Node version | 22.23.5, the version on `PATH` in the agent image, so the local fallback works there with no setup. It reaches end of life on 2027-04-30. | 24.22.3 (supported until 2028-04): not on `PATH` in the agent image. 26 (current LTS): a download in every session. |
| D10 | Test runner | Vitest browser mode. | Playwright Test: 0.3 s faster, but tests run in Node and reach the page through `evaluate`, which is awkward for signal unit tests. Hand-rolled runner: 0.8 s faster, and about 150 lines of test framework to maintain with no reporter, watch mode or filtering. |
| D11 | Lint | Biome. | ESLint: 96 more packages and 1.0 s against 0.05 s. |
| D12 | Playwright version | 1.63.0, matching the Chromium pre-installed in the agent image, so the local fallback needs no download there. | Latest (1.65.1): a Chromium download in every agent session. |
| D14 | CI workflow | Not in any phase yet. Add it after Phase 3, as its own step. | Now: Actions runs on every push of this branch before there is anything to protect. |
| D15 | Budget definitions | 3 kB is 3000 bytes of `gzip -9` over the esbuild bundle of everything `src/index.js` exports, error messages included. `check` time is wall-clock for the whole command. `AGENTS.md` is capped at 60 lines. | 3072 bytes, or measuring signals alone: a looser number that no longer describes what a page downloads. |
| D16 | Language | Plain JavaScript with no type checker, decided by the maintainer: no transpile step, the browser runs the source, and 13% fewer tokens than TypeScript. Lint, browser tests and run-time errors carry the verification. | TypeScript, or JSDoc types checked by `tsc`: wrong argument types and newer-than-Baseline built-ins are rejected before any test runs (28 tokens per bug instead of about 375). TypeScript costs a transpile step and 15% more tokens; JSDoc types cost 34% more tokens. |
| D17 | Development environment | Docker recommended: one `dev` service with the pinned Node and the three engines; commands run through `docker compose exec dev`. Running on the local Node stays possible. Replaces D13, the one-shot `check` service, which reinstalled system libraries on every run (39 s). | Local Node only: `check:full` needs Firefox, WebKit and their system libraries installed on every machine. |

Two limits to keep in view:

- The core measures 2277 of 3000 bytes, which leaves 723 for whatever comes next. Signals take about 1100,
  component and refs 550, bindings 630. Error messages are a large share of each.
- The image cannot be built inside the agent's cloud session as committed: that session reaches the network through
  a proxy with its own certificate authority. It was verified there from a copy of the `Dockerfile` with two extra
  lines that trust that authority; the copy is not in the repository.

## 7. Delivery

Phase 2 (done): legacy removed; `check` with lint, browser tests, size budget and context budget; `AGENTS.md` and
`CLAUDE.md`; the `Stop` hook; plain JavaScript throughout; the Docker development environment.

Phase 3 (done), tests first: signals (R1 to R9); component and refs (R10 to R14); bindings (R15 to R19); accessible
tabs with keyboard tests on three engines and the demo page; `docs/api.md`.
