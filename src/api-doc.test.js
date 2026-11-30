import { expect, test, vi } from "vitest";
import doc from "../docs/api.md?raw";

// The reference must not rot: its examples are taken from docs/api.md as written and executed here.
const blocks = (language) =>
	[...doc.matchAll(new RegExp(`\`\`\`${language}\\n([\\s\\S]*?)\`\`\``, "g"))].map((match) => match[1]);
const [signalsExample, counterExample, listExample] = blocks("js");
const [counterMarkup, listMarkup] = blocks("html");

const api = `${location.origin}/src/index.js`;
const run = (code) => import(/* @vite-ignore */ URL.createObjectURL(new Blob([code], { type: "text/javascript" })));

test("the signals example logs what its comments say", async () => {
	const log = vi.spyOn(console, "log").mockImplementation(() => {});

	await run(`import { batch, computed, effect, signal } from "${api}";\n${signalsExample}`);

	expect(log.mock.calls).toEqual([[2], [6]]);
	log.mockRestore();
});

test("the component example works on its markup", async () => {
	await run(counterExample.replace("../src/index.js", api));
	document.body.innerHTML = counterMarkup.replace(/<script.*<\/script>/, "");
	const counter = document.querySelector("x-counter");
	const output = counter.querySelector("output");
	const changes = [];
	counter.addEventListener("counter-change", (event) => changes.push(event.detail));
	expect(output.className).toBe("is-zero");

	counter.querySelector("button").click();

	expect(output.textContent).toBe("5");
	expect(output.className).toBe("");
	expect(changes).toEqual([5]);
	expect(counter.count.get()).toBe(5);
	document.body.innerHTML = "";
});

test("the bindList example works on its markup", async () => {
	await run(`
		import { bindClass, bindEvent, bindList, bindText, Component, effect, ref, signal } from "${api}";
		class DocTodos extends Component {
			#todos = signal([{ id: 1, title: "Write the docs", done: false }]);
			toggle(id) {
				this.#todos.set(this.#todos.get().map((todo) => (todo.id === id ? { ...todo, done: !todo.done } : todo)));
			}
			connect() {
				${listExample}
			}
		}
		customElements.define("doc-todos", DocTodos);`);
	document.body.innerHTML = `<doc-todos>${listMarkup}</doc-todos>`;
	const item = document.querySelector("doc-todos li");
	expect(item.textContent.trim()).toBe("Write the docs");

	item.querySelector("input").click();

	expect(item.className).toBe("is-done");
	expect(item.querySelector("input").checked).toBe(true);
	document.body.innerHTML = "";
});
