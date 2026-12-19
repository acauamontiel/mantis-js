import { check } from "mantis-ui/check.js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "mantis-ui/mantis-ui.css";
import library from "mantis-ui/mantis-ui.css?raw";
import tabs from "mantis-ui/tabs/tabs.js?raw";
import { Component, ref } from "../src/index.js";
import core from "../src/index.js?raw";
import measured from "./compare/mantis/index.html?raw";
import tasks from "./compare/mantis/tasks.js?raw";
import page from "./index.html?raw";
import css from "./site.css?raw";
import script from "./site.js?raw";
import "./site.js";

const parse = (html) => new DOMParser().parseFromString(html, "text/html");
// The parts of a task list, those of the item in its template among them.
const parts = (list) =>
	[list, list.querySelector("template").content]
		.flatMap((root) => [...root.querySelectorAll("[data-ref]")])
		.map((part) => `${part.localName} ${part.dataset.ref}`);

beforeEach(() => {
	// The test server compiles the modules it serves: `?raw` asks it for a source of the page as it is written.
	const plain = fetch;
	vi.stubGlobal("fetch", async (url, ...rest) =>
		String(url).startsWith("/site/compare/")
			? new Response((await import(/* @vite-ignore */ `${url}?raw`)).default)
			: plain(url, ...rest),
	);
	// The sources are named from the page, which is one directory above this test's own page.
	document.body.innerHTML = parse(page).body.innerHTML.replaceAll('src="./compare/', 'src="/site/compare/');
});

afterEach(() => {
	vi.unstubAllGlobals();
	document.body.innerHTML = "";
});

test("the markup of the page is what mantis-ui documents", async () => {
	expect(await check(document)).toEqual([]);
});

test("the library runs on the core of this repository", () => {
	expect(Object.getPrototypeOf(customElements.get("m-tabs"))).toBe(Component);
});

test("the task list in the page has the parts of the one that is measured, and its module", async () => {
	expect(parts(document.querySelector("x-tasks"))).toEqual(parts(parse(measured).querySelector("x-tasks")));
	await userEvent.click(document.querySelector('[data-ref="seed"]'));
	expect(document.querySelector('[data-ref="left"]').textContent).toBe("1000");
	expect(document.querySelectorAll("x-tasks li .m-checkbox")).toHaveLength(1000);
});

test("every source the page names is shown", async () => {
	const sources = [...document.querySelectorAll("x-source")];
	expect(sources).toHaveLength(12);
	await expect.poll(() => sources.filter((source) => !source.querySelector("code").textContent)).toEqual([]);
	expect(sources[0].querySelector("code").textContent).toContain('customElements.define("x-tasks", XTasks);');
	// A link to the file stays under it, for a page with no script.
	for (const source of sources)
		expect(`/site${source.querySelector("a").getAttribute("href").slice(1)}`).toBe(source.getAttribute("src"));
});

test("a tab shows the files of its version", async () => {
	const [, react] = document.querySelectorAll('m-tabs [data-ref="tab"]');
	const panels = [...document.querySelectorAll('m-tabs [data-ref="panel"]')];
	await userEvent.click(react);
	expect(panels.map((panel) => panel.hidden)).toEqual([true, false, true]);
});

test("the error the page quotes is the one the framework throws", () => {
	const quoted = [...document.querySelectorAll(".m-prose > pre > code")].find((code) =>
		code.textContent.startsWith("[mantis]"),
	);
	expect(() => ref(document.querySelector("x-tasks"), "title", HTMLElement)).toThrow(quoted.textContent);
});

test("the page weighs less than it says", async () => {
	let bytes = 0;
	for (const file of [page, css, script, tasks, core, library, tabs]) {
		const packed = new Blob([file]).stream().pipeThrough(new CompressionStream("gzip"));
		bytes += (await new Response(packed).arrayBuffer()).byteLength;
	}
	const said = Number(document.querySelector('[data-ref="weight"]').textContent) * 1000;
	expect(bytes).toBeLessThan(said);
	expect(bytes).toBeGreaterThan(said - 5000);
});
