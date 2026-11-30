import { expect, test } from "vitest";
import { Component, ref, refs } from "./component.js";
import { effect, signal } from "./signals.js";

const source = signal(0);
const log = [];

class TestLifecycle extends Component {
	state = signal("kept");

	connect() {
		log.push("connect");
		effect(() => {
			log.push(`effect ${source.get()}`);
			return () => log.push("cleanup");
		});
	}
}
customElements.define("test-lifecycle", TestLifecycle);

test("connect() runs on every connection and what it creates is disposed on disconnect", () => {
	log.length = 0;
	source.set(0);
	const element = document.createElement("test-lifecycle");
	expect(log).toEqual([]);

	document.body.append(element);
	source.set(1);
	expect(log).toEqual(["connect", "effect 0", "cleanup", "effect 1"]);

	element.remove();
	source.set(2);
	expect(log).toEqual(["connect", "effect 0", "cleanup", "effect 1", "cleanup"]);

	document.body.append(element);
	expect(log.slice(5)).toEqual(["connect", "effect 2"]);
	element.remove();
});

test("moving the element reconnects it, and state kept in fields survives", () => {
	log.length = 0;
	const element = document.createElement("test-lifecycle");
	const first = document.createElement("div");
	const second = document.createElement("div");
	document.body.append(first, second);
	first.append(element);
	element.state.set("changed");

	second.append(element);

	expect(log.filter((entry) => entry === "connect")).toHaveLength(2);
	expect(element.state.get()).toBe("changed");
	first.remove();
	second.remove();
});

class TestAsync extends Component {
	async connect() {
		effect(() => {
			log.push(`async effect ${source.get()}`);
		});
		await Promise.resolve();
	}
}
customElements.define("test-async", TestAsync);

test("connect() must be synchronous: returning a promise throws and disposes what it created", () => {
	log.length = 0;
	source.set(0);
	const element = document.createElement("test-async");

	expect(() => element.connectedCallback()).toThrow(/^\[mantis\] connect\(\) in TEST-ASYNC returned a value/);

	source.set(1);
	expect(log).toEqual(["async effect 0"]);
});

class TestAttribute extends Component {
	static observedAttributes = ["size"];
}
customElements.define("test-attribute", TestAttribute);

test("attribute() is a read-only signal of an observed attribute, null when it is absent", () => {
	const element = document.createElement("test-attribute");
	const size = element.attribute("size");
	const seen = [];
	const dispose = effect(() => {
		seen.push(size.get());
	});

	element.setAttribute("size", "large");
	element.setAttribute("size", "large");
	element.removeAttribute("size");

	expect(seen).toEqual([null, "large", null]);
	expect(size.set).toBeUndefined();
	dispose();
});

test("attribute() reads the value written in the markup", () => {
	document.body.innerHTML = '<test-attribute size="small"></test-attribute>';
	const element = document.body.firstElementChild;

	expect(element.attribute("size").get()).toBe("small");
	expect(element.attribute("size").get()).toBe("small");
	element.remove();
});

test("attribute() throws for a name missing from observedAttributes", () => {
	const element = document.createElement("test-attribute");

	expect(() => element.attribute("colour")).toThrow(
		'[mantis] attribute("colour") in TEST-ATTRIBUTE: add "colour" to static observedAttributes.',
	);
	expect(() => document.createElement("test-lifecycle").attribute("size")).toThrow(/observedAttributes/);
});

function fixture(html) {
	const root = document.createElement("section");
	root.innerHTML = html;
	return root;
}

test("ref() returns the one element with that data-ref, checked against the class", () => {
	const root = fixture('<button data-ref="save">Save</button><input data-ref="name" />');

	const button = ref(root, "save", HTMLButtonElement);

	expect(button.textContent).toBe("Save");
	expect(ref(root, "name", HTMLInputElement)).toBe(root.querySelector("input"));
});

test("ref() throws when there is no match or more than one, and says what to do", () => {
	const root = fixture('<li data-ref="item"></li><li data-ref="item"></li>');

	expect(() => ref(root, "missing", HTMLElement)).toThrow(
		'[mantis] ref("missing") in SECTION: expected 1 element with data-ref="missing", found 0. Add the attribute, or use refs() for zero or many.',
	);
	expect(() => ref(root, "item", HTMLElement)).toThrow(/expected 1 element with data-ref="item", found 2/);
});

test("ref() and refs() throw when an element is not an instance of the class", () => {
	const root = fixture('<div data-ref="save"></div>');
	const message = '[mantis] ref("save") in SECTION: <div> is not a HTMLButtonElement. Fix the markup or the class.';

	expect(() => ref(root, "save", HTMLButtonElement)).toThrow(message);
	expect(() => refs(root, "save", HTMLButtonElement)).toThrow(message);
});

test("ref() and refs() throw when the class is missing", () => {
	const root = fixture('<button data-ref="save"></button>');
	const message =
		'[mantis] ref("save") in SECTION needs the element\'s class as its third argument, such as HTMLButtonElement.';

	expect(() => ref(root, "save")).toThrow(message);
	expect(() => refs(root, "save")).toThrow(message);
});

test("refs() returns every match in document order, or an empty array", () => {
	const root = fixture('<p data-ref="line">1</p><div><p data-ref="line">2</p></div><p data-ref="line">3</p>');

	expect(refs(root, "line", HTMLParagraphElement).map((line) => line.textContent)).toEqual(["1", "2", "3"]);
	expect(refs(root, "none", HTMLElement)).toEqual([]);
});

test("lookups do not descend into a nested custom element", () => {
	const root = fixture(
		'<button data-ref="open">outer</button><nested-thing><button data-ref="open">inner</button></nested-thing>',
	);
	const nested = root.querySelector("nested-thing");

	expect(ref(root, "open", HTMLButtonElement).textContent).toBe("outer");
	expect(ref(nested, "open", HTMLButtonElement).textContent).toBe("inner");
});

test("ref() works from the document", () => {
	document.body.innerHTML = '<main data-ref="page-main"></main>';

	expect(ref(document, "page-main", HTMLElement)).toBe(document.body.firstElementChild);
	expect(() => ref(document, "nothing", HTMLElement)).toThrow(/in #document: expected 1 element/);
	document.body.innerHTML = "";
});
