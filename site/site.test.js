import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
import tabs from "../examples/tabs/tabs.js?raw";
import { ref } from "../src/index.js";
import core from "../src/index.js?raw";
import measured from "./compare/mantis/index.html?raw";
import tasks from "./compare/mantis/tasks.js?raw";
import page from "./index.html?raw";
import css from "./site.css?raw";
import script from "./site.js?raw";
import "./site.js";

const parse = (html) => new DOMParser().parseFromString(html, "text/html");
const squeeze = (html) => html.replace(/\s+/g, " ").replace(/> </g, "><").trim();

beforeEach(() => {
	// The test server compiles the modules it serves: `?raw` asks it for a file as it is written.
	vi.stubGlobal("fetch", async (url) => new Response((await import(/* @vite-ignore */ `${url}?raw`)).default));
	// The sources are named from the page, which is one directory above this test's own page.
	document.body.innerHTML = parse(page).body.innerHTML.replaceAll('src="./compare/', 'src="/site/compare/');
});

afterEach(() => {
	vi.unstubAllGlobals();
	document.body.innerHTML = "";
});

test("the task list that runs in the page is the one that is measured", async () => {
	expect(squeeze(parse(page).querySelector("x-tasks").innerHTML)).toBe(
		squeeze(parse(measured).querySelector("x-tasks").innerHTML),
	);
	await userEvent.click(document.querySelector('[data-ref="seed"]'));
	expect(document.querySelector('[data-ref="left"]').textContent).toBe("1000");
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
	const [mantis, react] = document.querySelectorAll('[role="tabpanel"]');
	await userEvent.click(document.querySelector("#v-tab-2"));
	expect([mantis.hidden, react.hidden]).toEqual([true, false]);
});

test("the error the page quotes is the one the framework throws", () => {
	const quoted = [...document.querySelectorAll("main > section pre > code")].find((code) =>
		code.textContent.startsWith("[mantis]"),
	);
	expect(() => ref(document.querySelector("x-tasks"), "title", HTMLElement)).toThrow(quoted.textContent);
});

test("the page weighs less than it says", async () => {
	let bytes = 0;
	for (const file of [page, css, script, tasks, tabs, core]) {
		const packed = new Blob([file]).stream().pipeThrough(new CompressionStream("gzip"));
		bytes += (await new Response(packed).arrayBuffer()).byteLength;
	}
	expect(bytes).toBeLessThan(Number(document.querySelector('[data-ref="weight"]').textContent) * 1000);
	expect(bytes).toBeGreaterThan(10_000);
});
