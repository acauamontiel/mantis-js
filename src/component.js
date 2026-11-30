// Component: a custom element in light DOM. It owns behaviour, never markup: it finds elements by data-ref and
// binds to them between connect and disconnect.
import { fail, scoped, signal } from "./signals.js";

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
