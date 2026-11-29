# Spec

Status: approved on 2026-11-29 with every recommendation in section 6. The foundation (Phase 2) is built; the core
(Phase 3) is not. Working name: `mantis`. The name, the package and the repository may change; nothing below depends on them.

This file records what we are building, why, and which decisions are still open.
The day-to-day reference will be `docs/api.md`; agents should not need this file to write components.

## 1. Principles

| | Principle | Consequence in this spec |
|---|---|---|
| P1 | Close to the platform | Custom Elements in light DOM, native `customElements.define`, `<template>`, `CustomEvent`. Zero runtime dependencies. |
| P2 | Signals, direct DOM updates | `signal`, `computed`, `effect`, `batch`. Each binding is one effect writing to one DOM node. No virtual DOM, no re-render. |
| P3 | Explicit over magic | Bindings are function calls in TypeScript, never expressions inside HTML attributes. One ambient rule remains (ownership, R7); see decision D1. |
| P4 | One way to do each thing | 13 exports. Section 2.7 lists what is deliberately absent and the single way to do it instead. |
| P5 | Machine-verifiable | Strict TypeScript, lint, tests in real browsers, size and context budgets, errors that say how to fix. One command: `check`. |
| P6 | The component owns behaviour, not markup | Components contain no markup. They bind to elements found by `data-ref`, in HTML that already exists or that `bindList` clones from a `<template>`. |

Out of scope for now: SSR, backend, OpenAPI contract, component library, scaffold CLI, skills, MCP.

## 2. Public API

### 2.1 Surface

Everything is exported from one entry, `src/index.ts`: 13 values and 3 types.

```ts
// Signals
function signal<T>(initial: T): Signal<T>;
function computed<T>(fn: () => T): ReadonlySignal<T>;
function effect(fn: () => void | Dispose): Dispose;
function batch<T>(fn: () => T): T;
function untrack<T>(fn: () => T): T;

// Component
abstract class Component extends HTMLElement {
	protected abstract connect(): void;
	protected attribute(name: string): ReadonlySignal<string | null>;
}
function ref<T extends Element>(root: ParentNode, name: string, type: new () => T): T;
function refs<T extends Element>(root: ParentNode, name: string, type: new () => T): T[];

// Bindings
function bindText(element: Element, fn: () => string): Dispose;
function bindAttr(element: Element, name: string, fn: () => string | null): Dispose;
function bindClass(element: Element, name: string, fn: () => boolean): Dispose;
function bindEvent<K extends keyof HTMLElementEventMap>(
	target: HTMLElement, // overloads for Document and Window with their own event maps
	type: K,
	handler: (event: HTMLElementEventMap[K]) => void,
): Dispose;
function bindList<T>(
	container: Element,
	template: HTMLTemplateElement,
	items: () => readonly T[],
	key: (item: T) => string | number,
	bind: (element: Element, item: ReadonlySignal<T>) => void,
): Dispose;

// Types
interface ReadonlySignal<T> { get(): T }
interface Signal<T> extends ReadonlySignal<T> { set(value: T): void }
type Dispose = () => void;
```

The TypeScript blocks in sections 2.1 to 2.4 were extracted from this file and type-checked with `tsc` 7.0.2 under
`strict`, `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`, as declarations only, in a scratch project.

### 2.2 Signals

```ts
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
<script type="module" src="./x-counter.ts"></script>
```

```ts
import { bindClass, bindEvent, bindText, Component, ref, signal } from "mantis";

export class XCounter extends Component {
	static observedAttributes = ["step"];
	readonly #count = signal(0);

	protected connect(): void {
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

```ts
// inside connect(); #todos is signal<readonly Todo[]>([])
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
- R6. `effect(fn)` runs `fn` immediately. `fn` may return a cleanup function, which runs before the next run and on dispose. Calling the returned `Dispose` twice is harmless.
- R7. Ownership, the only ambient rule: effects and bindings created while `connect()` or a `bindList` `bind` callback is running are disposed automatically, when the component disconnects or the item is removed. Created anywhere else, they live until the caller invokes the returned `Dispose`.
- R8. Reactive functions do not create effects: calling `effect` or any `bind*` inside the function of a `computed`, `effect` or binding throws.
- R9. `computed` functions are pure: calling `set` inside one throws. An effect that keeps re-triggering itself throws after 100 runs in one flush. If an effect throws during a flush, the remaining effects still run and the first error is rethrown afterwards.

Components

- R10. A component is a class extending `Component`, registered with the native `customElements.define`. It never creates a shadow root and never contains markup.
- R11. `connect()` runs on every connection and must be synchronous (returning a promise throws). Disconnection disposes everything created in it. Moving the element is a disconnect followed by a connect, so state that must survive lives in private signal fields, not in `connect()` locals.
- R12. Data in: attributes, declared with the native `static observedAttributes` and read with `this.attribute(name)`, or public methods. Data out: native `CustomEvent`s through `dispatchEvent`, or public read-only signals. Both are typed with the standard `HTMLElementTagNameMap` and `HTMLElementEventMap` augmentations.
- R13. The markup contract is `data-ref`. `ref(root, name, Type)` returns the single descendant of `root` with `data-ref="name"` and checks it with `instanceof Type`; no match, several matches or a wrong type throw. `refs` returns every match in document order, possibly none. Lookups never descend into another custom element (any tag name containing a hyphen), so nested components do not see each other's refs.
- R14. Scripts that define components load with `<script type="module">` and without `async`, so the element's children are parsed before `connect()` runs.

Bindings

- R15. Every binding takes a function, never a value or a signal, and tracks it like an effect. Every binding returns `Dispose` and follows R7.
- R16. `bindText` sets `textContent`, so its target is a leaf element. `bindAttr` sets the attribute, or removes it when the function returns `null` (boolean attributes are `""` or `null`). `bindClass` toggles one class. Nothing is coerced: the caller converts numbers and booleans.
- R17. `bindEvent` adds a listener and removes it on dispose. The handler runs inside `batch`.
- R18. `bindList` keeps one element per item inside `container`, in the order of `items`, after any children that were already there, which it never touches. A new key clones the single root element of `template`, calls `bind(element, item)` once in its own scope, then inserts the element. An existing key keeps its element, and its `item` signal receives the new value. A key that disappears has its element removed and its scope disposed. Duplicate keys throw. Disposing the binding removes all of its elements.
- R19. Everything else is an `effect` that writes to the DOM directly: properties such as `input.value`, focus, observers. Two-way form state is `bindEvent` (event to signal) plus `effect` (signal to property).

### 2.6 Errors

Every error the framework throws names the call, states what it found and says how to fix it, in one line:

```
[mantis] ref("increment") in <x-counter>: expected 1 element with data-ref="increment", found 0. Add the attribute, or use refs() if the element is optional.
```

Planned errors: `ref` count mismatch; `ref`/`refs` wrong type; `attribute()` name missing from `observedAttributes`;
`connect()` returned a promise; effect or binding created inside a reactive function; `set` inside `computed`;
a `computed` that reads itself; effect loop; `bindList` template without exactly one root element; `bindList` duplicate key.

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

Removed on this branch in the first commit of Phase 2. The history stays on `master`. There is no `legacy/` directory.

| Path | Action |
|---|---|
| `src/*.js`, `mantis.js`, `mantis.min.js` | Remove: ES5 source and committed build output. |
| `gulpfile.js`, `.jshintrc`, `bower.json` | Remove: dead toolchain (gulp 3, JSHint, Bower). |
| `README.md` | Rewrite in about 15 lines: what this is, `npm ci`, `npm run check`, link to `docs/`. |
| `package.json` | Rewrite: `"private": true` and version `0.0.0`, because `mantis-js@0.20.1` is published on npm and nothing here may be published by accident. No `dependencies`. No `main` until there is a build. |
| `.gitignore` | Rewrite. |
| `.editorconfig` | Keep: tabs, LF and final newline already match the formatter defaults. |
| `logo.png` | Keep: binary, costs no context. It goes or stays with the naming decision. |

## 4. Toolchain

### 4.1 What this session's environment provides (measured 2026-11-29)

- Docker CLI 29.9.3 and Compose 5.7.1 are installed. The daemon is not running by default; `service docker start` fails (`ulimit: Operation not permitted`), starting `dockerd` directly works.
- Node 22.23.5 is on `PATH` (npm 10.9.9). Node 24.22.3 is installed at `/opt/node24` (npm 11.19.1) but is not on `PATH`. Node 26, the current LTS, is not installed. pnpm 10.28 and Bun are present.
- Chromium is pre-installed for Playwright 1.63.0 (`PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers`). It launches headless in 0.3 s and accepts trusted keyboard input.
- Firefox 155 and WebKit 26.6 (the Playwright 1.63.0 builds) are not pre-installed. The network allows the download (8 s for both). Firefox then runs as is. WebKit needs 11 system libraries (`apt-get update`, then `playwright install-deps webkit`, 17 s) and then runs.
- The npm registry and nodejs.org are reachable.

So `check` needs no setup in this image, and `check:full` needs a one-off install per session.

### 4.2 Measurements

Fixture: two source files, three tests, one of them driving a custom element with real key presses. 4 vCPUs, warm runs, wall-clock.

| Step | Recommended | Time | Alternatives measured |
|---|---|---|---|
| Typecheck | `tsc` 7.0.2 (native) | 0.09 s | `tsc` 6.0.2: 0.45 s |
| Lint and format | Biome 2.6.9 | 0.05 s | oxlint 1.95: 0.04 s (lint only). ESLint 10.16 with typescript-eslint 8.74 `strictTypeChecked`: 1.0 s, and it cannot run on TypeScript 7 (peer range `<6.1.0`) |
| Tests, Chromium | Vitest 5.1.2 browser mode | 1.3 s | Playwright Test: 0.95 s. Web Test Runner 1.0: 1.0 s. Hand-rolled esbuild + Playwright script: 0.47 s |
| Tests, three engines | same | 2.7 s | |
| Size | esbuild 0.28.2 + gzip | 0.08 s | Vite library build: 0.2 s, and it does not minify whitespace for ES output (590 B against 492 B) |

Sum for `check`: about 1.5 s of the 10 s budget. Every tool above ran identically on Node 22.23.5 and 24.22.3.

### 4.3 Development dependencies

No runtime dependencies. Eight direct development dependencies, all pinned to exact versions. Seven are installed;
`vite` is declared in Phase 3, together with `npm run demo`:

| Package | Version | Why it is needed |
|---|---|---|
| `typescript` | 7.0.2 | Typecheck. |
| `@biomejs/biome` | 2.6.9 | Lint and format in one binary with no plugins. |
| `vitest` | 5.1.2 | Test runner. Familiar `test`/`expect` API, one config for one or three engines. |
| `@vitest/browser-playwright` | 5.1.2 | Runs the tests inside real browsers and gives them trusted keyboard input (`userEvent`), which the tabs tests require. |
| `playwright` | 1.63.0 | Browser drivers for the provider. Pinned to the version whose Chromium build ships in the agent image (decision D12). |
| `vite` | 8.4.0 | Already installed by Vitest. Declared because `npm run demo` serves the demo pages straight from TypeScript source. |
| `esbuild` | 0.28.2 | Defines "min" in the size budget: bundle and minify `src/index.ts`. |
| `@types/node` | 22.x | Types for `scripts/`. |

That is 57 installed packages plus the host's platform binaries (142 lockfile entries, 85 of them optional per-platform binaries).

Package manager: npm, the one that ships with the pinned Node, so there is nothing else to install or pin.
`package-lock.json` is committed, installs use `npm ci`, and `.npmrc` sets `save-exact=true` and `ignore-scripts=true`
(the whole toolchain works without install scripts). pnpm would add a second pinned tool to gain strict
`node_modules` and faster installs, neither of which matters at this size.

Node: 22.23.5, pinned in `.node-version` (exact) and enforced by `devEngines` in `package.json` (same major, at least
that version). npm refuses to run any script on another major with `EBADDEVENGINES`. Bump the three places together:
`.node-version`, `devEngines` and the image tag in `compose.yaml`.

### 4.4 `check` and `check:full`

`npm run check` runs `node scripts/check.ts` (Node strips the types; no extra tool). Steps, in this order, stopping at the first failure:

1. Typecheck: `tsc` over two projects, the library (`tsconfig.json`: `src/`, DOM lib, no Node types) and the tooling (`scripts/tsconfig.json`: `scripts/` and config files, Node types, no DOM). `examples/` gets its own project in Phase 3.
2. Lint: `biome ci`, which also fails on formatting. Warnings are errors. Markdown is excluded because the formatter pads tables, which costs tokens.
3. Tests: `vitest run` on Chromium.
4. Size budget: esbuild bundles `src/index.ts` (`--bundle --minify --format=esm --target=es2023`), then `gzip -9`. Limit: 3000 bytes. The same step fails if the bundle has any external import or `package.json` has a `dependencies` field.
5. Context budget: `docs/api.md` has at most 150 lines and `AGENTS.md` at most 60, and no line in either is wider than 120 characters, so the line count cannot be gamed.

The script times itself and fails if the whole run took more than 10 s. On success it prints one line per step with its
time and its measured number. On failure it prints the failing tool's output without colour codes, cut at 60 lines,
followed by a one-line hint, and exits 1. `npm run fix` applies formatting and safe lint fixes.

`npm run check:full` is the same script with `--full`: step 3 runs on Chromium, Firefox and WebKit, and the 10 s limit
is reported but not enforced. It is meant for CI.

Both run directly on the pinned Node, as will `npm run demo`. `AGENTS.md` states that this replaces the global
"always through Docker Compose" instruction for this repository.

A Claude Code `Stop` hook (`.claude/settings.json`, `scripts/stop-hook.ts`) runs `npm run check` when a task ends. A
passing check prints nothing. A failing check blocks the stop and returns its output to the agent once; if it still
fails on the next stop, the agent may stop and explain, and the user sees a warning.

TypeScript flags beyond the three required ones: `noImplicitOverride`, `noFallthroughCasesInSwitch`,
`verbatimModuleSyntax`, `erasableSyntaxOnly` (no enums, namespaces or parameter properties: the source stays JavaScript
plus types) and, in `src/` only, `isolatedDeclarations` (every export carries an explicit type). Two changes from the
draft: `noPropertyAccessFromIndexSignature` was dropped because it demands `env["X"]` while Biome's recommended
`useLiteralKeys` demands `env.X`; and `isolatedDeclarations` does not apply to components, where it would force an
annotation on every `static observedAttributes`.

Lint rules: Biome's `recommended` set, plus `noShadow`, `noParameterAssign`, `useAwait`, `noImportCycles`,
`noDefaultExport` (config files excepted, because the tools require a default export) and `noConsole` in `src/`.
No nursery rules. This list is fixed; later changes may only add rules. Lines are 120 columns wide.

### 4.5 Token measurements

Taken on 2026-11-29 with a local tokenizer as a proxy, so only the ratios matter.

- The same three files cost 784 tokens as plain JavaScript, 903 as TypeScript (+15%) and 1050 as JavaScript with JSDoc
  types (+34%). Component code costs 2% to 9% more in TypeScript; the generic core costs 29% more.
- The emitted code is byte-identical in the three cases: types cost nothing at run time.
- One bug costs 28 tokens when `tsc` reports it and about 375 when only a browser test does.
- A lint failure printed with colour codes cost 4119 tokens; the same text without them, 271.
- Formatting at 120 columns instead of 80 costs 4.6% fewer tokens.

### 4.6 Layout

```
src/index.ts            the only entry; re-exports the public API
src/signals.ts          signal, computed, effect, batch, untrack
src/component.ts        Component, ref, refs
src/bindings.ts         bindText, bindAttr, bindClass, bindEvent, bindList
src/*.test.ts           tests sit next to the file they test
examples/tabs/          tabs.ts, index.html (the demo page), tabs.test.ts
scripts/check.ts, scripts/stop-hook.ts
docs/spec.md, docs/api.md
AGENTS.md, CLAUDE.md, .claude/settings.json, compose.yaml
```

The tabs tests mount the markup of `examples/tabs/index.html`, so the demo page is what gets tested and cannot drift.
The proof component exercises `refs` over existing HTML, an attribute input, `bindAttr`, `bindEvent` and a custom
event. `bindList` is not needed by tabs and gets its own tests.

## 5. Browser policy

- Target: Baseline Widely available. No fallback, no polyfill and no transpilation for it. On 2026-11-29 that means Chrome and Edge 125, Firefox 126, Safari 17.5 (May 2024). The target moves with Baseline, not with this file.
- Newer features are allowed only with all of: feature detection, a fallback of at most 20 lines, no polyfill, tests that cover both paths, and a row in the table below.
- Features with limited availability and no possible fallback are not used.

Enforcement:

- JavaScript built-ins: `lib` and `target` are `ES2023`, so newer built-ins are type errors. Verified: `Set.prototype.union` and `Object.groupBy` are rejected.
- DOM and CSS: there is no machine check for these. Before using a platform feature that `src/` does not already use, look up its Baseline status (webstatus.dev or the `web-features` data) and name it in the commit message. `check:full` runs the suite on current Chromium, Firefox and WebKit, which catches features missing from one engine but does not test the Baseline floor.

Everything the design relies on is Widely available: autonomous custom elements, `<template>`, ES modules, classes
with private fields, `classList`, `CustomEvent`, ARIA attribute reflection (since 2026-04).

| Newer feature | Status on 2026-11-29 | Use | Fallback |
|---|---|---|---|
| `Element.moveBefore()` | Limited: Chrome 133, Firefox 144, no Safari (confirmed absent in WebKit 26.6) | Not used in Phase 3. Candidate for reordering in `bindList` without resetting element state | `insertBefore`, one line |
| Customized built-ins (`is=""`) | Limited: no Safari | Never | None possible |
| Top-level `await`, import attributes, `Set` methods, iterator helpers | Newly available | Not used | Not needed |

## 6. Decisions

Every recommendation below was approved on 2026-11-29. Each row keeps what the alternative would have cost.

API

| | Decision | Recommendation | Cost of the alternative |
|---|---|---|---|
| D1 | Who owns effects and bindings | Ambient scope (R7): free functions, disposed with the `connect()` or list item that created them. `connect()` must be synchronous, enforced at runtime. | Explicit scope object (`connect(scope)`, `scope.bindText()`): no ambient rule and safe after `await`, but every call carries `scope.`, helpers need it threaded through, and there are two ways to create an effect (`effect` and `scope.effect`). This is the one place where the recommendation bends P3 in favour of P4. |
| D2 | Signal access | `get()` and `set()`: reads and writes are greppable calls, and the names match the TC39 Signals proposal. | `.value`: shorter and familiar from Preact and Vue, but a property with side effects, destructuring silently drops reactivity, and `count.value++` hides a read and a write. |
| D3 | Where markup lives | HTML only. Lists clone a `<template>`. | Markup in JavaScript (tagged template or render function): components become self-contained files, at the price of a parser or DSL in the core, two sources of markup and a direct conflict with P6. A component library will reopen this. |
| D4 | Effects created inside reactive functions | Throw (R8). | Own them and dispose them on re-run, as Solid does: allows conditional sub-effects without `bindList`, costs bytes and a second ownership rule. |
| D5 | `untrack` | Export it as the fifth signals function. The list binding needs it internally anyway. | Keep the four you listed: an effect has no way to read a signal without subscribing to it. |
| D6 | Attribute inputs (`this.attribute(name)`) | Include in Phase 3, about 15 lines. Without it the API page has no answer to "how does data get in". | Defer: components can only read attributes once, at connect. |
| D7 | Error messages | Full text, always present, single build. Estimated 0.4 to 0.6 kB of the 3 kB. | Error codes with a table in the docs: saves most of those bytes, but an agent has to look each one up. Separate dev and production builds: two artefacts to test. |
| D8 | Batching in `bindEvent` handlers | Automatic (R17). | Explicit `batch` in each handler: nothing hidden, but a forgotten `batch` lets effects observe a half-updated state. |

Toolchain

| | Decision | Recommendation | Cost of the alternative |
|---|---|---|---|
| D9 | Node version to pin | 22.23.5, the version on `PATH` in the agent image: `check` and the hook work with no setup. It reaches end of life on 2027-04-30, so the pin moves when the image's default does. | 24.22.3 (supported until 2028-04): installed at `/opt/node24` but not on `PATH`, so every shell and the hook need a `PATH` prefix or the environment has to change. 26 (current LTS): a download in every session. |
| D10 | Test runner | Vitest browser mode. | Playwright Test: 0.3 s faster, but tests run in Node and reach the page through `evaluate`, which is awkward for signal unit tests, and we would own the TypeScript serving. Hand-rolled runner: 0.8 s faster, and about 150 lines of test framework to maintain with no reporter, watch mode or filtering. |
| D11 | Lint | Biome. | ESLint with typescript-eslint: the richest type-aware rules, but 96 more packages, 1.0 s, and it requires staying on TypeScript 6 until it supports 7. |
| D12 | Playwright version | 1.63.0, matching the Chromium pre-installed in the image. | Latest (1.65.1): a Chromium download in every session (allowed by the network, a few seconds). |
| D13 | Optional `compose.yaml` | One service that only wraps `npm run check:full`. No ports, no `brain` network. As built: the official Playwright image ships Node 24, not the pin, so the service uses `node:22.23.5-bookworm` and installs the browsers and their system libraries at start. Measured 57 s on the first run and 39 s afterwards. A Dockerfile that bakes them in would be faster but could not be built in the agent session without proxy-specific lines. | No compose: `check:full` needs `playwright install --with-deps firefox webkit` on every machine (25 s per session in this image, with root and apt). |
| D14 | CI workflow | Not in any phase yet. Add it after Phase 3, as its own step. | Now: Actions runs on every push of this branch before there is anything to protect. |
| D15 | Budget definitions | 3 kB is 3000 bytes of `gzip -9` over the esbuild bundle of everything `src/index.ts` exports, error messages included. `check` time is wall-clock for the whole command. I also suggest capping `AGENTS.md` at 60 lines. | 3072 bytes, or measuring signals alone: a looser number that no longer describes what a page downloads. |

Risk to flag now: my estimate for the core is 2.2 to 2.6 kB (signals about 1.0, component and refs 0.4, bindings and
list 0.6, errors 0.4 to 0.6). That is an estimate, not a measurement. If Phase 3 measures above 3000 bytes I will
report the number and stop, as agreed.

## 7. Delivery

Phase 2 (done), one commit per step, each leaving `check` green: remove legacy; the `check` command with typecheck;
lint; tests in a real browser; size budget; context budget; `AGENTS.md` and `CLAUDE.md`; the `Stop` hook;
`compose.yaml`. Measured on the empty project: `check` 1.6 s, core 20 bytes, `AGENTS.md` 50 lines.

Phase 3, tests first: signals (R1 to R9); component and refs (R10 to R14); bindings (R15 to R19); tabs with keyboard
tests and the demo page; `docs/api.md`.
