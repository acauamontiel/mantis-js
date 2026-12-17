import { afterEach, beforeEach, expect, test } from "vitest";
import { userEvent } from "vitest/browser";
import page from "./index.html?raw";
import "./tabs.js";

// The tests run against the markup of the demo page, so the page cannot drift from what is verified.
const markup = new DOMParser().parseFromString(page, "text/html").querySelector("main").innerHTML;

let automatic;
let manual;

beforeEach(() => {
	document.body.innerHTML = markup;
	automatic = parts(document.querySelector("#automatic"));
	manual = parts(document.querySelector("#manual"));
});

afterEach(() => {
	document.body.innerHTML = "";
});

function parts(host) {
	return {
		host,
		tabs: [...host.querySelectorAll('[role="tab"]')],
		panels: [...host.querySelectorAll('[role="tabpanel"]')],
	};
}

// What a user perceives: which tab is selected, which tabs are in the Tab sequence, which panels are visible.
function state({ tabs, panels }) {
	return {
		selected: tabs.map((tab) => tab.getAttribute("aria-selected")),
		tabindex: tabs.map((tab) => tab.getAttribute("tabindex")),
		visible: panels.map((panel) => !panel.hidden),
	};
}

const second = { selected: ["false", "true", "false"], tabindex: ["-1", null, "-1"], visible: [false, true, false] };

test("the tab marked as selected in the markup is the initial state", () => {
	expect(state(automatic)).toEqual({
		selected: ["true", "false", "false"],
		tabindex: [null, "-1", "-1"],
		visible: [true, false, false],
	});

	const template = document.createElement("template");
	template.innerHTML = markup;
	const tabs = template.content.querySelectorAll('#automatic [role="tab"]');
	tabs[0].setAttribute("aria-selected", "false");
	tabs[1].setAttribute("aria-selected", "true");
	document.body.replaceChildren(template.content);

	expect(state(parts(document.querySelector("#automatic")))).toEqual(second);
});

test("clicking a tab selects it and shows its panel", async () => {
	await userEvent.click(automatic.tabs[1]);

	expect(state(automatic)).toEqual(second);
	expect(document.activeElement).toBe(automatic.tabs[1]);
});

test("ArrowRight and ArrowLeft move focus and select, wrapping at both ends", async () => {
	automatic.tabs[0].focus();

	await userEvent.keyboard("{ArrowRight}");
	expect(document.activeElement).toBe(automatic.tabs[1]);
	expect(state(automatic)).toEqual(second);

	await userEvent.keyboard("{ArrowRight}{ArrowRight}");
	expect(document.activeElement).toBe(automatic.tabs[0]);
	expect(state(automatic).selected).toEqual(["true", "false", "false"]);

	await userEvent.keyboard("{ArrowLeft}");
	expect(document.activeElement).toBe(automatic.tabs[2]);
	expect(state(automatic).visible).toEqual([false, false, true]);
});

test("Home and End go to the first and the last tab", async () => {
	automatic.tabs[1].focus();

	await userEvent.keyboard("{End}");
	expect(document.activeElement).toBe(automatic.tabs[2]);
	expect(state(automatic).selected).toEqual(["false", "false", "true"]);

	await userEvent.keyboard("{Home}");
	expect(document.activeElement).toBe(automatic.tabs[0]);
	expect(state(automatic).selected).toEqual(["true", "false", "false"]);
});

test("Tab leaves the tab list for the visible panel, and Shift+Tab returns to the selected tab only", async () => {
	// A stop before the tabs: a Tab that leaves the document moves the focus to the browser, some time later.
	automatic.host.insertAdjacentHTML("beforebegin", '<button type="button">before</button>');
	await userEvent.click(automatic.tabs[1]);

	await userEvent.tab();
	expect(document.activeElement).toBe(automatic.panels[1]);

	await userEvent.tab({ shift: true });
	expect(document.activeElement).toBe(automatic.tabs[1]);

	await userEvent.tab({ shift: true });
	expect(document.activeElement).toBe(automatic.host.previousElementSibling);
});

test("other keys are left to the browser", async () => {
	automatic.tabs[0].focus();
	let prevented = true;
	automatic.host.addEventListener("keydown", (event) => {
		prevented = event.defaultPrevented;
	});

	await userEvent.keyboard("{ArrowDown}");

	expect(prevented).toBe(false);
	expect(document.activeElement).toBe(automatic.tabs[0]);
	expect(state(automatic).selected).toEqual(["true", "false", "false"]);
});

test("with activation=manual the arrow keys only move focus; Enter and Space select", async () => {
	manual.tabs[0].focus();

	await userEvent.keyboard("{ArrowRight}");
	expect(document.activeElement).toBe(manual.tabs[1]);
	expect(state(manual)).toEqual({ selected: ["true", "false"], tabindex: [null, "-1"], visible: [true, false] });

	await userEvent.keyboard("{Enter}");
	expect(state(manual)).toEqual({ selected: ["false", "true"], tabindex: ["-1", null], visible: [false, true] });

	await userEvent.keyboard("{Home}");
	await userEvent.keyboard(" ");
	expect(state(manual).selected).toEqual(["true", "false"]);
});

test("changing the activation attribute takes effect at once", async () => {
	manual.host.removeAttribute("activation");
	manual.tabs[0].focus();

	await userEvent.keyboard("{ArrowRight}");

	expect(state(manual).selected).toEqual(["false", "true"]);
});

test("selecting dispatches tabs-change with the index, once per change", async () => {
	const indexes = [];
	const listening = new AbortController();
	document.body.addEventListener("tabs-change", (event) => indexes.push(event.detail.index), listening);

	await userEvent.click(automatic.tabs[2]);
	await userEvent.click(automatic.tabs[2]);
	automatic.host.select(0);
	listening.abort();

	expect(indexes).toEqual([2, 0]);
});

test("select() and the read-only selected signal are the component's public API", () => {
	automatic.host.select(1);

	expect(state(automatic)).toEqual(second);
	expect(automatic.host.selected.get()).toBe(1);
	expect(automatic.host.selected.set).toBeUndefined();
	expect(() => automatic.host.select(3)).toThrow(
		"[x-tabs] select(3): there are 3 tabs, so the index goes from 0 to 2.",
	);
});

test("each tab must name its panel with aria-controls", () => {
	const broken = document.createElement("x-tabs");
	broken.innerHTML = `
		<button role="tab" aria-controls="wrong" data-ref="tab">One</button>
		<div role="tabpanel" id="panel-one" data-ref="panel"></div>`;

	expect(() => broken.connectedCallback()).toThrow(
		'[x-tabs] tab 1 has aria-controls="wrong" but panel 1 has id="panel-one". They must match.',
	);

	broken.innerHTML = '<button role="tab" data-ref="tab">One</button>';
	expect(() => broken.connectedCallback()).toThrow("[x-tabs] found 1 tabs and 0 panels. Every tab needs one panel.");
});

test("a disconnected component does nothing, and reconnecting keeps the selection", async () => {
	automatic.host.select(1);
	const parent = automatic.host.parentNode;
	const next = automatic.host.nextSibling;

	automatic.host.remove();
	automatic.tabs[2].click();
	expect(state(automatic)).toEqual(second);

	parent.insertBefore(automatic.host, next);
	expect(state(automatic)).toEqual(second);

	await userEvent.click(automatic.tabs[2]);
	expect(state(automatic).selected).toEqual(["false", "false", "true"]);
});
