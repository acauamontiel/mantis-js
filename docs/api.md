# API

Import everything from `mantis-js`: the whole core is one file, `src/index.js`. A page with no bundler maps the
name with `<script type="importmap">{ "imports": { "mantis-js": "/path/to/mantis-js/src/index.js" } }</script>`
and then adds `<link rel="modulepreload" href="/path/to/mantis-js/src/index.js">`, so that the core downloads
together with the page's own modules instead of after them. Keep that order: Firefox ignores an import map that
comes after a module load or preload has started.
The source is plain JavaScript: nothing is checked statically, so misuse throws at run time with a one-line
`[mantis]` message that says what to change. `examples/tabs/` is a complete, tested component.

## Signals

- `signal(initial)` returns `{ get(), set(value) }`. `set` does nothing when `Object.is(value, current)`.
- `computed(fn)` returns `{ get() }`. It is lazy and cached: `fn` runs on the first `get()`, then only when a
  dependency has changed and someone reads it. A result equal to the previous one re-runs nothing downstream.
- `effect(fn)` runs `fn` at once and again whenever a signal or computed it read changes. `fn` may return a
  cleanup function, called before the next run and on dispose. Returns `dispose()`, safe to call twice.
- `batch(fn)` runs dependent effects once, when the outermost `batch` returns. Returns what `fn` returns.
- `untrack(fn)` reads without subscribing. Returns what `fn` returns.

```js
const count = signal(1);
const double = computed(() => count.get() * 2);
const dispose = effect(() => {
	console.log(double.get()); // logs 2 now
});
batch(() => {
	count.set(2);
	count.set(3);
}); // logs 6, once
dispose();
```

Rules:

1. `get()` inside the function of a computed, effect or binding subscribes it. Dependencies are collected on
   every run: only what the latest run read counts. Anywhere else `get()` is a plain read.
2. Effects run synchronously, before `set` returns. Inside `batch`, a `bindEvent` handler or another effect's run,
   they wait until it ends. An effect never sees a computed that disagrees with its sources.
3. Effects and bindings created while `connect()` or a `bindList` bind callback runs are disposed for you, on
   disconnect or when the item goes. Created anywhere else, they live until you call the returned `dispose`.
4. Creating an effect or a binding inside the function of a computed, effect or binding throws.
5. `set` inside a computed throws. A computed that reads itself throws. An effect may write signals, but one that
   keeps re-triggering itself throws after 100 runs.
6. When an effect throws during an update, the other effects still run; the first error is then rethrown.

## Components

A component is a class that extends `Component`, registered with the native `customElements.define`. It adds
behaviour to markup that already exists: it never contains markup and never creates a shadow root.

```html
<x-counter step="5">
	<button data-ref="increment" type="button">Add</button>
	<output data-ref="output">0</output>
</x-counter>
<script type="module" src="./x-counter.js"></script>
```

```js
import { bindClass, bindEvent, bindText, Component, computed, ref, signal } from "mantis-js";

class XCounter extends Component {
	static observedAttributes = ["step"];
	#count = signal(0);
	count = computed(() => this.#count.get()); // public and read-only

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

- `connect()` runs on every connection. Look up refs and create effects and bindings in it; they are disposed on
  disconnect. It must be synchronous: returning anything, a promise included, throws.
- Moving an element disconnects and reconnects it, so state that must survive lives in private signal fields.
- `this.attribute(name)` returns `{ get() }` holding the attribute's string, or `null` while it is absent. `name`
  must be listed in the native `static observedAttributes`.
- Data in: attributes and public methods. Data out: `dispatchEvent(new CustomEvent(...))` and public computeds.
- Load component modules with `<script type="module">` and no `async`, so children exist when `connect()` runs.

## Refs

- `ref(root, name, Type)` returns the one element under `root` with `data-ref="name"`. It throws when there is
  none, more than one, or when the element is not an instance of `Type` (`HTMLButtonElement`, `HTMLElement`, ...).
- `refs(root, name, Type)` returns every match in document order, possibly none.
- `root` is the component (`this`), a `bindList` item or `document`. Lookups never enter a nested custom element
  (any tag with a hyphen): its refs belong to it.

## Bindings

Each binding takes a function, tracks what it reads like an effect, and returns `dispose()`.

- `bindText(element, fn)` sets `textContent`. Use it on an element that has no child elements.
- `bindAttr(element, name, fn)` sets the attribute to the string `fn` returns and removes it for `null`; any other
  value throws. A boolean attribute is `""` or `null`: `bindAttr(panel, "hidden", () => (open.get() ? null : ""))`.
- `bindClass(element, name, fn)` keeps the class present while `fn` returns something truthy.
- `bindEvent(target, type, handler)` listens on an element, `document` or `window`. The handler runs in a `batch`.
- `bindList(container, template, items, key, bind)` keeps one element per item of an array:

```html
<ul data-ref="list"></ul>
<template data-ref="item">
	<li><input data-ref="done" type="checkbox" /> <span data-ref="title"></span></li>
</template>
```

```js
// inside connect(); #todos is signal([]) holding { id, title, done } objects
bindList(
	ref(this, "list", HTMLUListElement),
	ref(this, "item", HTMLTemplateElement), // must have exactly one root element
	() => this.#todos.get(), // tracked: the list updates when it changes
	(todo) => todo.id, // unique and stable
	(element, todo) => {
		// runs once per key; todo is { get() } and receives the new value whenever the array changes
		const done = ref(element, "done", HTMLInputElement);
		bindText(ref(element, "title", HTMLElement), () => todo.get().title);
		bindClass(element, "is-done", () => todo.get().done);
		effect(() => {
			done.checked = todo.get().done; // a property, not an attribute: a plain effect
		});
		bindEvent(done, "change", () => this.toggle(todo.get().id));
	},
);
```

Elements follow the order of the array and come after the children `container` already had, which are left
alone. An element is kept while its key stays. When its key goes, it is removed and its bindings are disposed.
Duplicate keys throw. Disposing the list removes its elements.

## Not provided

- Markup in JavaScript: keep it in HTML, and repeated markup in a `<template>` for `bindList`.
- Conditional rendering: `bindAttr` on `hidden`, or `bindList` over zero or one item.
- Property and two-way bindings: an `effect` writes the property, `bindEvent` reads the event.
- Listener options (`capture`, `passive`, `once`): an `effect` that calls `addEventListener` and returns the
  matching `removeEventListener`.
- Lifecycle hooks other than `connect()`: cleanup is what an `effect` returns.
- Shadow DOM, slots, stores, context, router: a store is a module that exports signals.
