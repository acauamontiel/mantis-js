import { expect, test } from "vitest";
import { bindAttr, bindClass, bindEvent, bindText } from "./bindings.js";
import { computed, effect, scoped, signal } from "./signals.js";

function element(html) {
	const template = document.createElement("template");
	template.innerHTML = html;
	return template.content.firstElementChild;
}

test("bindText keeps textContent equal to what the function returns", () => {
	const name = signal("Ada");
	const output = element("<output>old</output>");

	bindText(output, () => `Hello ${name.get()}`);
	expect(output.textContent).toBe("Hello Ada");

	name.set("Grace");
	expect(output.textContent).toBe("Hello Grace");
});

test("bindAttr sets the attribute and removes it when the function returns null", () => {
	const label = signal("Close");
	const button = element("<button></button>");

	bindAttr(button, "aria-label", () => label.get());
	expect(button.getAttribute("aria-label")).toBe("Close");

	label.set(null);
	expect(button.hasAttribute("aria-label")).toBe(false);

	label.set("");
	expect(button.getAttribute("aria-label")).toBe("");
});

test("bindAttr throws for a value that is neither a string nor null", () => {
	const hidden = signal("");
	const panel = element("<div></div>");
	bindAttr(panel, "hidden", () => hidden.get());

	expect(() => hidden.set(false)).toThrow(
		'[mantis] bindAttr("hidden") got false. Return a string, or null to remove the attribute.',
	);
	expect(() => bindAttr(panel, "title", () => undefined)).toThrow(/bindAttr\("title"\) got undefined/);
	expect(() => bindAttr(panel, "tabindex", () => 0)).toThrow(/bindAttr\("tabindex"\) got 0/);
});

test("bindClass adds the class while the function returns something truthy", () => {
	const count = signal(0);
	const item = element('<li class="row"></li>');

	bindClass(item, "is-empty", () => count.get() === 0);
	expect(item.className).toBe("row is-empty");

	count.set(3);
	expect(item.className).toBe("row");

	count.set(0);
	expect(item.className).toBe("row is-empty");
});

test("bindClass with undefined removes the class instead of toggling it", () => {
	const flag = signal(undefined);
	const item = element('<li class="on"></li>');

	bindClass(item, "on", () => flag.get());
	expect(item.className).toBe("");

	flag.set(null);
	expect(item.className).toBe("");
});

test("a binding follows computeds and re-runs only when the result can change", () => {
	const count = signal(1);
	const parity = computed(() => (count.get() % 2 ? "odd" : "even"));
	const output = element("<output></output>");
	let runs = 0;

	bindText(output, () => {
		runs++;
		return parity.get();
	});
	count.set(3);

	expect(output.textContent).toBe("odd");
	expect(runs).toBe(1);
});

test("every binding returns a dispose function and is disposed with its scope", () => {
	const text = signal("a");
	const output = element("<output></output>");
	const other = element("<output></output>");

	const dispose = bindText(output, () => text.get());
	const disposeScope = scoped(() => {
		bindText(other, () => text.get());
		bindAttr(other, "title", () => text.get());
		bindClass(other, "on", () => text.get() === "b");
	});
	dispose();
	disposeScope();
	text.set("b");

	expect(output.textContent).toBe("a");
	expect(other.outerHTML).toBe('<output title="a">a</output>');
});

test("creating a binding inside an effect throws", () => {
	const output = element("<output></output>");

	expect(() =>
		effect(() => {
			bindText(output, () => "x");
		}),
	).toThrow(/^\[mantis\] effect\(\) or a binding was created inside/);
});

test("bindEvent calls the handler with the event until it is disposed", () => {
	const button = element("<button></button>");
	const types = [];

	const dispose = bindEvent(button, "click", (event) => types.push(event.type));
	button.click();
	dispose();
	button.click();

	expect(types).toEqual(["click"]);
});

test("a bindEvent handler runs inside a batch", () => {
	const first = signal(0);
	const second = signal(0);
	const button = element("<button></button>");
	const seen = [];
	effect(() => {
		seen.push(first.get() + second.get());
	});

	bindEvent(button, "click", () => {
		first.set(1);
		second.set(1);
	});
	button.click();

	expect(seen).toEqual([0, 2]);
});

test("bindEvent listens on the document and the window too", () => {
	const seen = [];
	const dispose = scoped(() => {
		bindEvent(document, "visibilitychange", () => seen.push("document"));
		bindEvent(window, "resize", () => seen.push("window"));
	});

	document.dispatchEvent(new Event("visibilitychange"));
	window.dispatchEvent(new Event("resize"));
	dispose();
	window.dispatchEvent(new Event("resize"));

	expect(seen).toEqual(["document", "window"]);
});

test("bindEvent inside an effect throws and leaves no listener behind", () => {
	const button = element("<button></button>");
	let clicks = 0;

	expect(() =>
		effect(() => {
			bindEvent(button, "click", () => clicks++);
		}),
	).toThrow(/^\[mantis\] effect\(\) or a binding was created inside/);

	button.click();
	expect(clicks).toBe(0);
});
