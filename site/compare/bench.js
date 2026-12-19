// Measures the same six actions on the three task lists, in Chromium, and prints the medians as JSON.
// Usage: node site/compare/bench.js [runs]   (after `npm install && npm run build` in react/ and vue/)
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const runs = Number(process.argv[2] ?? 25);
const repo = fileURLToPath(new URL("../..", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript" };
// Each app is served from the directory a host would serve: the repository for the page with no build, `dist` for the others.
const apps = {
	mantis: { root: repo, path: "/site/compare/mantis/" },
	react: { root: join(repo, "site/compare/react/dist"), path: "/" },
	vue: { root: join(repo, "site/compare/vue/dist"), path: "/" },
};

function serve(root) {
	const server = createServer(async (request, response) => {
		const path = new URL(request.url, "http://localhost").pathname;
		const file = join(root, path.endsWith("/") ? `${path}index.html` : path);
		try {
			response.writeHead(200, { "content-type": types[extname(file)] }).end(await readFile(file));
		} catch {
			response.writeHead(404).end();
		}
	});
	return new Promise((resolve) => server.listen(0, () => resolve(server)));
}

// Runs in the page: the action, then two frames, so that its result is laid out and painted before the clock is read.
async function act(name) {
	const button = (text) => [...document.querySelectorAll("button")].find((each) => each.textContent.trim() === text);
	const actions = {
		create: () => button("Add 1,000").click(),
		toggle: () => document.querySelector("li:nth-child(500) input").click(),
		append: () => {
			document.querySelector("#task-title").value = "One more";
			document.querySelector("form").requestSubmit();
		},
		remove: () => document.querySelector("li button").click(),
		complete: () => button("Complete all").click(),
		clear: () => button("Clear completed").click(),
	};
	actions[name]();
	await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
	return document.querySelectorAll("li").length;
}

const expected = { create: 1000, toggle: 1000, append: 1001, remove: 1000, complete: 1000, clear: 0 };
const median = (values) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)];
const browser = await chromium.launch();
const results = {};
for (const [name, app] of Object.entries(apps)) {
	const server = await serve(app.root);
	const url = `http://localhost:${server.address().port}${app.path}`;
	const samples = Object.fromEntries(["load", "heap", ...Object.keys(expected)].map((key) => [key, []]));
	for (let run = 0; run < runs; run++) {
		const page = await browser.newPage();
		const session = await page.context().newCDPSession(page);
		await session.send("Performance.enable");
		await page.goto(url, { waitUntil: "load" });
		await page.waitForSelector("form");
		const metric = async (key) =>
			(await session.send("Performance.getMetrics")).metrics.find((each) => each.name === key).value;
		// Script time until the page is ready, in ms.
		samples.load.push((await metric("ScriptDuration")) * 1000);
		for (const [action, rows] of Object.entries(expected)) {
			// The time the main thread worked, in ms: script, style, layout and paint. Waiting for a frame is not counted.
			const before = await metric("TaskDuration");
			const found = await page.evaluate(act, action);
			samples[action].push(((await metric("TaskDuration")) - before) * 1000);
			if (found !== rows) throw new Error(`${name}: ${action} left ${found} rows, expected ${rows}`);
			if (action === "create") {
				await session.send("HeapProfiler.collectGarbage");
				samples.heap.push((await metric("JSHeapUsedSize")) / 1e6);
			}
		}
		await page.close();
	}
	results[name] = Object.fromEntries(Object.entries(samples).map(([key, values]) => [key, +median(values).toFixed(1)]));
	server.close();
}
await browser.close();
console.log(JSON.stringify(results, null, "\t"));
