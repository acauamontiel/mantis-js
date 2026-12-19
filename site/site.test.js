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

// The stylesheet of the page gives the spheres their box and their colours.
const sheet = document.createElement("style");
sheet.textContent = css.replaceAll("./fonts/", "/site/fonts/");
document.head.append(sheet);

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

test("the task list in the page has the parts of the one that is measured, and its module", () => {
	expect(parts(parse(page).querySelector("x-tasks"))).toEqual(parts(parse(measured).querySelector("x-tasks")));
	// The page fills the list and checks the task in its middle: the display opens on a real event.
	expect(document.querySelector('[data-ref="left"]').textContent).toBe("999");
	expect(document.querySelectorAll("x-tasks li .m-checkbox")).toHaveLength(1000);
});

// The pixels of a sphere that are of a colour: the green of Mantis for a class write, the orange of cost for a
// row rendered again.
const SHADE = {
	mantis: ([, green, blue]) => green > 210 && blue < 120,
	cost: ([red, green, blue]) => red > 170 && green < 120 && blue < 110,
};
const pixels = (display, shade) => {
	const canvas = display.querySelector("canvas");
	const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
	let found = 0;
	// A pixel that is almost transparent has no colour to speak of: its channels are rounding.
	for (let index = 0; index < data.length; index += 4)
		if (data[index + 3] > 128 && SHADE[shade](data.subarray(index, index + 3))) found++;
	return found;
};

test("checking one task is an event of two writes that touch one row", async () => {
	const main = document.querySelector("x-event.main");
	const caption = main.querySelector('[data-ref="caption"]');
	await expect
		.poll(() => caption.textContent)
		.toMatch(/^Event \d+: Task 501 checked\. 2 DOM writes, 1 of 1,000 rows touched\.$/);
	expect([...main.querySelectorAll('[data-ref="labels"] li')].map((label) => label.textContent.trim())).toEqual([
		"bindClass 1 write",
		"bindText 1 write",
	]);
	// The sphere lights the row that was written to, and no row has the colour of cost: none was rendered again.
	await expect.poll(() => pixels(main, "mantis")).toBeGreaterThan(0);
	expect(pixels(main, "cost")).toBe(0);
	const [first] = document.querySelectorAll('[data-ref="log"] tr');
	expect(first.querySelector('[data-ref="name"]').textContent).toBe("Task 501 checked");
	expect(["writes", "touched", "rows"].map((name) => first.querySelector(`[data-ref="${name}"]`).textContent)).toEqual([
		"2",
		"1",
		"1,000",
	]);
});

test("a display with walk paints every row in the colour of cost, and the row that was written to", async () => {
	const [react] = document.querySelectorAll("x-event[walk]");
	await expect.poll(() => pixels(react, "cost")).toBeGreaterThan(500);
	expect(pixels(react, "mantis")).toBeGreaterThan(0);
	expect(react.querySelector('[data-ref="rows"]').textContent).toBe("1,000");
});

test("the button of the display checks the next free task, and a thousand added are a thousand writes", async () => {
	const main = document.querySelector("x-event.main");
	const caption = main.querySelector('[data-ref="caption"]');
	await userEvent.click(main.querySelector('[data-ref="fire"]'));
	await expect.poll(() => caption.textContent).toContain("Task 502 checked");
	await userEvent.click(document.querySelector('[data-ref="seed"]'));
	await expect.poll(() => caption.textContent).toContain("1,000 tasks added. 1,001 DOM writes, 1,000 of 2,000 rows");
	expect(main.querySelector('[data-ref="labels"] li').textContent.trim()).toBe("bindText 1 write");
	expect(main.querySelector('[data-ref="labels"] li:last-child').textContent.trim()).toBe("bindList 1,000 writes");
});

test("the sphere turns while it is on the screen", async () => {
	const canvas = document.querySelector("x-event.main canvas");
	canvas.scrollIntoView();
	await expect.poll(() => pixels(canvas.parentElement, "mantis")).toBeGreaterThan(0);
	const before = canvas.toDataURL();
	await expect.poll(() => canvas.toDataURL()).not.toBe(before);
});

test("the prompt is copied, and its button says so", async () => {
	const copied = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
	const [prompt] = document.querySelectorAll("x-prompt");
	await userEvent.click(prompt.querySelector("button"));
	expect(copied.mock.calls[0][0]).toMatch(
		/^Read https:\/\/raw\.githubusercontent\.com\/acauamontiel\/mantis-js\/\S+\/docs\/api\.md\. /,
	);
	expect(copied.mock.calls[0][0]).not.toMatch(/\s{2}/);
	await expect.poll(() => prompt.querySelector("button").textContent).toBe("Copied");
	copied.mockRestore();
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
	// A task list with nothing in it: the part the message names is not there.
	expect(() => ref(document.createElement("x-tasks"), "title", HTMLElement)).toThrow(quoted.textContent);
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
