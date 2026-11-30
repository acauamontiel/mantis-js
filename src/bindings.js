// Bindings: each one is an effect that keeps one piece of the DOM equal to what a function returns.
import { batch, effect, fail, own } from "./signals.js";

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
