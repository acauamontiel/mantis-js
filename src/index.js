// The whole core in one module, so that a page with no build fetches it in one request.
// Everything exported here is public and counts against the size budget. docs/api.md is the reference.

// Signals: values that change, values derived from them, and effects that follow both.
// docs/api.md states the rules. Internally every signal, computed and effect is a node:
//   signal    { value, version, subs }
//   computed  { value, version, subs, fn, deps, checked, mark }
//   effect    { fn, deps, cleanup }
// `deps` maps each node read in the latest run to the version it had; `subs` holds the nodes to notify.

let observer = null; // the computed or effect that is collecting dependencies, or null outside reactive code
let scope = null; // the disposers collected by the running scoped() call, or null
let epoch = 0; // counts signal writes; a computed checked in the current epoch is up to date
let depth = 0; // effects wait in the queue while this is above zero
const queue = new Set(); // effects reached by a write that have not run yet

const STALE = -1; // a computed that has never produced a value, or whose last run threw
const BUSY = -2; // a computed whose function is running

// Every error names what was found and how to fix it (rule 6 in AGENTS.md).
const fail = (message) => {
	throw Error(`[mantis] ${message}`);
};

// Inside untrack the observer is 0: reads are not recorded, yet the code still counts as reactive.
export function untrack(fn) {
	const previous = observer;
	observer = observer && 0;
	try {
		return fn();
	} finally {
		observer = previous;
	}
}

// Hands a disposer to the current scope. Reactive functions may not create effects or bindings.
function own(dispose) {
	if (observer !== null)
		fail(
			"effect() or a binding was created inside a computed, effect or binding function. Create it in connect() or in a bindList bind callback.",
		);
	scope?.push(dispose);
	return dispose;
}

// Runs fn outside reactive code and returns one function that disposes everything fn created.
// connect() and each bindList item run through it.
function scoped(fn) {
	const previous = [observer, scope];
	const disposers = [];
	const dispose = () => {
		for (const each of disposers.splice(0)) each();
	};
	observer = null;
	scope = disposers;
	try {
		fn();
	} catch (error) {
		dispose();
		throw error;
	} finally {
		[observer, scope] = previous;
	}
	return dispose;
}

export function batch(fn) {
	depth++;
	try {
		return fn();
	} finally {
		if (!--depth) flush();
	}
}

// A computed follows its sources only while something follows it, so an unused one can be collected.
function subscribe(node, sub) {
	if (node.subs.has(sub)) return;
	node.subs.add(sub);
	if (node.fn && node.subs.size === 1) for (const dep of node.deps.keys()) subscribe(dep, node);
}

function unsubscribe(node, sub) {
	node.subs.delete(sub);
	if (node.fn && !node.subs.size) for (const dep of node.deps.keys()) unsubscribe(dep, node);
}

// Effects are always followed; a computed is followed when it has subscribers.
const followed = (node) => node.subs?.size !== 0;

// Returns the node's value and records it as a dependency of the running computed or effect.
function read(node) {
	if (observer?.fn && !observer.deps.has(node)) {
		observer.deps.set(node, node.version);
		if (followed(observer)) subscribe(node, observer);
	}
	return node.value;
}

// Runs fn with the node collecting dependencies, then drops the ones it no longer reads.
function track(node, fn) {
	const stale = node.deps;
	const previous = observer;
	node.deps = new Map();
	observer = node;
	try {
		return fn();
	} finally {
		observer = previous;
		if (followed(node)) for (const dep of stale.keys()) if (!node.deps.has(dep)) unsubscribe(dep, node);
	}
}

// Brings a computed up to date. It runs again only if a dependency really changed.
function refresh(node) {
	if (node.checked === epoch) return;
	if (node.checked === BUSY) fail("A computed() reads itself, directly or through other computeds. Break the cycle.");
	if (node.checked === STALE || changed(node)) {
		node.checked = BUSY;
		try {
			const value = track(node, node.fn);
			if (!Object.is(value, node.value)) {
				node.value = value;
				node.version++;
			}
		} catch (error) {
			node.checked = STALE;
			throw error;
		}
	}
	node.checked = epoch;
}

// Dependencies are compared in the order they were read, so a later one is never refreshed needlessly.
function changed(node) {
	for (const [dep, version] of node.deps) {
		if (dep.fn) refresh(dep);
		if (dep.version !== version) return true;
	}
	return false;
}

// Queues every effect downstream of a node. Each computed on the way is visited once per write.
function notify(node) {
	for (const sub of node.subs) {
		if (!sub.subs) queue.add(sub);
		else if (sub.mark !== epoch) {
			sub.mark = epoch;
			notify(sub);
		}
	}
}

function run(node) {
	const cleanup = node.cleanup;
	node.cleanup = undefined;
	if (cleanup) untrack(cleanup);
	const result = track(node, node.fn);
	if (typeof result !== "function") return;
	// An effect that disposed itself during this run will never run its cleanup later, so run it now.
	if (node.fn) node.cleanup = result;
	else untrack(result);
}

// Runs the queued effects, including the ones queued meanwhile. One that throws does not stop the others.
function flush() {
	if (!queue.size) return;
	const runs = new Map();
	let failure;
	depth++;
	for (const node of queue) {
		queue.delete(node);
		try {
			const count = (runs.get(node) ?? 0) + 1;
			runs.set(node, count);
			if (count > 100)
				fail(
					"An effect ran more than 100 times in one update: it writes a signal it reads. Read it in untrack() or use computed().",
				);
			if (changed(node)) run(node);
		} catch (error) {
			failure ??= [error];
		}
	}
	depth--;
	if (failure) throw failure[0];
}

export function signal(value) {
	const node = { value, version: 0, subs: new Set() };
	return {
		get: () => read(node),
		set(next) {
			if (observer?.subs)
				fail(
					"set() was called inside computed(). A computed only derives a value: write from an effect or an event handler.",
				);
			if (Object.is(next, node.value)) return;
			node.value = next;
			node.version++;
			epoch++;
			notify(node);
			if (!depth) flush();
		},
	};
}

export function computed(fn) {
	const node = { fn, value: undefined, version: 0, subs: new Set(), deps: new Map(), checked: STALE, mark: 0 };
	return {
		get() {
			refresh(node);
			return read(node);
		},
	};
}

export function effect(fn) {
	const node = { fn, deps: new Map(), cleanup: undefined };
	const dispose = own(() => {
		if (!node.fn) return;
		node.fn = undefined;
		queue.delete(node);
		for (const dep of node.deps.keys()) unsubscribe(dep, node);
		if (node.cleanup) untrack(node.cleanup);
	});
	// Writes made by the first run wait, like any batch, until the run is over.
	batch(() => {
		try {
			run(node);
		} catch (error) {
			dispose();
			throw error;
		}
	});
	return dispose;
}

// Component: a custom element in light DOM. It owns behaviour, never markup: it finds elements by data-ref and
// binds to them between connect and disconnect.

export class Component extends HTMLElement {
	#dispose;
	#attributes = new Map();

	// Override it: look up refs and create effects and bindings here. It runs on every connection.
	connect() {}

	// The value of an observed attribute as a read-only signal: a string, or null while the attribute is absent.
	attribute(name) {
		if (!this.constructor.observedAttributes?.includes(name))
			fail(`attribute("${name}") in ${this.nodeName}: add "${name}" to static observedAttributes.`);
		if (!this.#attributes.has(name)) this.#attributes.set(name, signal(this.getAttribute(name)));
		return { get: this.#attributes.get(name).get };
	}

	connectedCallback() {
		this.#dispose = scoped(() => {
			if (this.connect())
				fail(
					`connect() in ${this.nodeName} returned a value. It must be synchronous: create every binding before any await.`,
				);
		});
	}

	disconnectedCallback() {
		this.#dispose?.();
	}

	attributeChangedCallback(name, _previous, value) {
		this.#attributes.get(name)?.set(value);
	}
}

// Every element under root with data-ref="name", in document order. Elements inside a nested custom element
// (any tag with a hyphen) belong to that element and are skipped.
export function refs(root, name, Type) {
	if (!Type)
		fail(
			`ref("${name}") in ${root.nodeName} needs the element's class as its third argument, such as HTMLButtonElement.`,
		);
	const found = [];
	for (const element of root.querySelectorAll(`[data-ref="${name}"]`)) {
		let parent = element.parentElement;
		while (parent && parent !== root && !parent.localName.includes("-")) parent = parent.parentElement;
		if (parent && parent !== root) continue;
		if (!(element instanceof Type))
			fail(
				`ref("${name}") in ${root.nodeName}: <${element.localName}> is not a ${Type.name}. Fix the markup or the class.`,
			);
		found.push(element);
	}
	return found;
}

// The one element under root with data-ref="name".
export function ref(root, name, Type) {
	const found = refs(root, name, Type);
	if (found.length !== 1)
		fail(
			`ref("${name}") in ${root.nodeName}: expected 1 element with data-ref="${name}", found ${found.length}. Add the attribute, or use refs() for zero or many.`,
		);
	return found[0];
}

// Bindings: each one is an effect that keeps one piece of the DOM equal to what a function returns. A write that
// would change nothing is skipped: it still costs the browser a mutation and a layout.

export const bindText = (element, fn) =>
	effect(() => {
		const text = fn();
		if (element.textContent !== text) element.textContent = text;
	});

// null removes the attribute. Anything else must be a string: false and undefined would become "false" and
// "undefined", which still count as present for boolean attributes such as hidden.
export const bindAttr = (element, name, fn) =>
	effect(() => {
		const value = fn();
		if (value === null) element.removeAttribute(name);
		else if (typeof value !== "string")
			fail(`bindAttr("${name}") got ${value}. Return a string, or null to remove the attribute.`);
		else if (element.getAttribute(name) !== value) element.setAttribute(name, value);
	});

export const bindClass = (element, name, fn) =>
	effect(() => {
		element.classList.toggle(name, !!fn());
	});

// The handler runs inside batch, so effects see all of its writes at once.
export function bindEvent(target, type, handler) {
	const listener = (event) => batch(() => handler(event));
	const dispose = own(() => target.removeEventListener(type, listener));
	target.addEventListener(type, listener);
	return dispose;
}

// Keeps one clone of the template's root element per item, in order, after the children container already had.
// A key that stays keeps its element and only receives the new value; bind runs once per key, in its own scope.
export function bindList(container, template, items, key, bind) {
	const roots = template.content.children;
	if (roots.length !== 1)
		fail(
			`bindList needs a <template> with exactly 1 root element, found ${roots.length}. Wrap the item markup in one element.`,
		);
	const anchor = container.appendChild(document.createComment(""));
	const rows = new Map(); // key -> { element, item, dispose }
	const drop = (row) => {
		row.dispose();
		row.element.remove();
	};
	let stop;
	const dispose = own(() => {
		stop?.();
		rows.forEach(drop);
		rows.clear();
		anchor.remove();
	});

	const update = () => {
		const values = items();
		const keys = values.map(key);
		const wanted = new Set(keys);
		if (wanted.size < keys.length)
			fail(
				`bindList got the key ${keys.find((each, index) => keys.indexOf(each) < index)} twice. key(item) must return a unique, stable value such as an id.`,
			);
		for (const [each, row] of rows) {
			if (!wanted.has(each)) {
				rows.delete(each);
				drop(row);
			}
		}
		let previous = anchor;
		values.forEach((value, index) => {
			let row = rows.get(keys[index]);
			if (row) row.item.set(value);
			else {
				const item = signal(value);
				const element = document.importNode(roots[0], true);
				row = { element, item, dispose: scoped(() => bind(element, { get: item.get })) };
				rows.set(keys[index], row);
			}
			if (previous.nextSibling !== row.element) previous.after(row.element);
			previous = row.element;
		});
	};

	try {
		stop = effect(update);
	} catch (error) {
		dispose();
		throw error;
	}
	return dispose;
}
