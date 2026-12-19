import { expect, test } from "vitest";
import { bindAttr, bindClass, bindEvent, bindList, bindText, computed, effect, signal } from "./index.js";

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

test("bindText and bindAttr leave the DOM alone when their value did not change", () => {
	const task = signal({ title: "Write", done: false });
	const item = document.createElement("li");
	bindText(item, () => task.get().title);
	bindAttr(item, "aria-label", () => `Remove ${task.get().title}`);
	const observer = new MutationObserver(() => {});
	observer.observe(item, { attributes: true, childList: true, characterData: true, subtree: true });
	task.set({ title: "Write", done: true });
	expect(observer.takeRecords()).toEqual([]);
	task.set({ title: "Measure", done: true });
	expect(observer.takeRecords()).toHaveLength(2);
	expect(item.textContent).toBe("Measure");
	expect(item.getAttribute("aria-label")).toBe("Remove Measure");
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
	// The scope a page has: the bind callback of a list. Disposing the list disposes what its item created.
	const disposeScope = bindList(
		element("<div></div>"),
		element("<template><i></i></template>"),
		() => [0],
		(item) => item,
		() => {
			bindText(other, () => text.get());
			bindAttr(other, "title", () => text.get());
			bindClass(other, "on", () => text.get() === "b");
		},
	);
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
	const disposeDocument = bindEvent(document, "visibilitychange", () => seen.push("document"));
	const disposeWindow = bindEvent(window, "resize", () => seen.push("window"));

	document.dispatchEvent(new Event("visibilitychange"));
	window.dispatchEvent(new Event("resize"));
	disposeDocument();
	disposeWindow();
	document.dispatchEvent(new Event("visibilitychange"));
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

function list(templateHtml = "<li><span></span></li>") {
	const container = element("<ul><li>static</li></ul>");
	const template = element(`<template>${templateHtml}</template>`);
	return { container, template, texts: () => [...container.children].map((child) => child.textContent) };
}

const bindTitle = (row, item) => bindText(row.firstElementChild, () => item.get().title);

test("bindList renders one clone of the template per item, in order, after the existing children", () => {
	const { container, template, texts } = list();
	const todos = signal([
		{ id: 1, title: "one" },
		{ id: 2, title: "two" },
	]);
	const bound = [];

	bindList(
		container,
		template,
		() => todos.get(),
		(todo) => todo.id,
		(row, item) => {
			bound.push(item.get().id);
			bindTitle(row, item);
		},
	);

	expect(texts()).toEqual(["static", "one", "two"]);
	expect(bound).toEqual([1, 2]);
	expect(container.children[1].outerHTML).toBe("<li><span>one</span></li>");
	expect(template.content.firstElementChild.textContent).toBe("");
});

test("bindList keeps the element of a key that stays, removes the ones that go and creates the new ones", () => {
	const { container, template, texts } = list();
	const todos = signal([
		{ id: 1, title: "one" },
		{ id: 2, title: "two" },
		{ id: 3, title: "three" },
	]);
	let binds = 0;
	bindList(
		container,
		template,
		() => todos.get(),
		(todo) => todo.id,
		(row, item) => {
			binds++;
			bindTitle(row, item);
		},
	);
	const [, one, two, three] = container.children;

	todos.set([
		{ id: 3, title: "three" },
		{ id: 4, title: "four" },
		{ id: 1, title: "one" },
	]);

	expect(texts()).toEqual(["static", "three", "four", "one"]);
	expect(container.children[1]).toBe(three);
	expect(container.children[3]).toBe(one);
	expect(two.isConnected).toBe(false);
	expect(binds).toBe(4);
});

test("bindList passes each item as a read-only signal that receives the new value for its key", () => {
	const { container, template, texts } = list();
	const todos = signal([{ id: 1, title: "one" }]);
	let received;
	bindList(
		container,
		template,
		() => todos.get(),
		(todo) => todo.id,
		(row, item) => {
			received = item;
			bindTitle(row, item);
		},
	);
	const kept = container.children[1];

	todos.set([{ id: 1, title: "uno" }]);

	expect(texts()).toEqual(["static", "uno"]);
	expect(container.children[1]).toBe(kept);
	expect(received.set).toBeUndefined();
});

test("bindList disposes what a removed item created, and reading a signal in bind does not re-run the list", () => {
	const { container, template } = list();
	const todos = signal([{ id: 1, title: "one" }]);
	const theme = signal("light");
	let binds = 0;
	let effectRuns = 0;
	bindList(
		container,
		template,
		() => todos.get(),
		(todo) => todo.id,
		() => {
			binds++;
			theme.get();
			effect(() => {
				theme.get();
				effectRuns++;
			});
		},
	);

	theme.set("dark");
	expect([binds, effectRuns]).toEqual([1, 2]);

	todos.set([]);
	theme.set("light");
	expect([binds, effectRuns]).toEqual([1, 2]);
});

test("bindList throws for duplicate keys and for a template without exactly one root element", () => {
	const { container, template } = list();

	expect(() =>
		bindList(
			container,
			template,
			() => [{ id: 7 }, { id: 7 }],
			(todo) => todo.id,
			() => {},
		),
	).toThrow("[mantis] bindList got the key 7 twice. key(item) must return a unique, stable value such as an id.");
	expect(container.children).toHaveLength(1);

	const two = list("<li></li><li></li>");
	expect(() =>
		bindList(
			two.container,
			two.template,
			() => [],
			(todo) => todo.id,
			() => {},
		),
	).toThrow(
		"[mantis] bindList needs a <template> with exactly 1 root element, found 2. Wrap the item markup in one element.",
	);
});

test("disposing bindList removes its elements and nothing else", () => {
	const { container, template, texts } = list();
	const todos = signal([{ id: 1, title: "one" }]);
	const dispose = bindList(
		container,
		template,
		() => todos.get(),
		(todo) => todo.id,
		bindTitle,
	);

	dispose();
	todos.set([{ id: 2, title: "two" }]);

	expect(texts()).toEqual(["static"]);
	expect(container.childNodes).toHaveLength(1);
});

test("when bind throws, bindList cleans up and rethrows", () => {
	const { container, template, texts } = list();

	expect(() =>
		bindList(
			container,
			template,
			() => [{ id: 1 }, { id: 2 }],
			(todo) => todo.id,
			(_row, item) => {
				if (item.get().id === 2) throw new Error("bind failed");
			},
		),
	).toThrow("bind failed");

	expect(texts()).toEqual(["static"]);
	expect(container.childNodes).toHaveLength(1);
});
