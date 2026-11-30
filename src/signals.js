// Signals: values that change and effects that follow them. docs/api.md states the rules.

let observer = null; // the effect that is collecting dependencies, or null outside reactive code
let depth = 0; // effects wait in the queue while this is above zero
const queue = new Set(); // effects reached by a write that have not run yet

function untracked(fn) {
	const previous = observer;
	observer = observer && 0;
	try {
		return fn();
	} finally {
		observer = previous;
	}
}

// Returns the node's value and records it as a dependency of the running effect.
function read(node) {
	if (observer?.fn && !observer.deps.has(node)) {
		observer.deps.set(node, node.version);
		node.subs.add(observer);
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
		for (const dep of stale.keys()) if (!node.deps.has(dep)) dep.subs.delete(node);
	}
}

function changed(node) {
	for (const [dep, version] of node.deps) if (dep.version !== version) return true;
	return false;
}

function run(node) {
	const cleanup = node.cleanup;
	node.cleanup = undefined;
	if (cleanup) untracked(cleanup);
	const result = track(node, node.fn);
	if (typeof result === "function") node.cleanup = result;
}

function flush() {
	depth++;
	try {
		for (const node of queue) {
			queue.delete(node);
			if (changed(node)) run(node);
		}
	} finally {
		depth--;
	}
}

export function signal(value) {
	const node = { value, version: 0, subs: new Set() };
	return {
		get: () => read(node),
		set(next) {
			if (Object.is(next, node.value)) return;
			node.value = next;
			node.version++;
			for (const sub of node.subs) queue.add(sub);
			if (!depth) flush();
		},
	};
}

export function effect(fn) {
	const node = { fn, deps: new Map(), cleanup: undefined };
	const dispose = () => {
		if (!node.fn) return;
		node.fn = undefined;
		queue.delete(node);
		for (const dep of node.deps.keys()) dep.subs.delete(node);
		if (node.cleanup) untracked(node.cleanup);
	};
	depth++;
	try {
		run(node);
	} catch (error) {
		dispose();
		throw error;
	} finally {
		if (!--depth) flush();
	}
	return dispose;
}
