// Bindings: each one is an effect that keeps one piece of the DOM equal to what a function returns.
import { batch, effect, fail, own, scoped, signal } from "./signals.js";

export const bindText = (element, fn) =>
	effect(() => {
		element.textContent = fn();
	});

// null removes the attribute. Anything else must be a string: false and undefined would become "false" and
// "undefined", which still count as present for boolean attributes such as hidden.
export const bindAttr = (element, name, fn) =>
	effect(() => {
		const value = fn();
		if (value === null) element.removeAttribute(name);
		else if (typeof value === "string") element.setAttribute(name, value);
		else fail(`bindAttr("${name}") got ${value}. Return a string, or null to remove the attribute.`);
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
