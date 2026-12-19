// The landing page: the task list that is measured, the event display that records what it writes to the DOM,
// the prompt to copy, the tabs of mantis-ui and the sources of the three versions.
import "mantis-ui/tabs/tabs.js";
import "./compare/mantis/tasks.js";
import {
	bindAttr,
	bindClass,
	bindEvent,
	bindList,
	bindText,
	Component,
	computed,
	effect,
	ref,
	refs,
	signal,
} from "mantis-js";

// The store: the last events, newest first. x-chamber writes it, every x-event reads it.
const events = signal([]);
const last = computed(() => events.get()[0] ?? null);
let serial = 0;

const BINDING = { attr: "bindAttr", class: "bindClass", text: "bindText", node: "bindList" };
const number = (value) => value.toLocaleString("en");
const plural = (total, word) => `${number(total)} ${word}${total === 1 ? "" : "s"}`;

// What the visitor did, from the event that reached the task list.
const describe = ({ type, target }) => {
	if (type === "submit") return "One task added";
	if (type === "change") {
		const title = target.closest("li")?.querySelector('[data-ref="title"]')?.textContent ?? "Task";
		return `${title} ${target.checked ? "checked" : "unchecked"}`;
	}
	return (
		{
			seed: "1,000 tasks added",
			complete: "All tasks completed",
			clear: "Completed tasks cleared",
			remove: "One task removed",
		}[target.closest("button")?.dataset.ref] ?? ""
	);
};

// The writes in a batch of mutation records, counted by the binding that makes them.
const count = (records) => {
	const writes = { class: 0, attr: 0, text: 0, node: 0 };
	for (const { type, target, attributeName, addedNodes, removedNodes } of records) {
		if (type === "attributes") writes[attributeName === "class" ? "class" : "attr"]++;
		else if (target.localName === "ul") writes.node += addedNodes.length + removedNodes.length;
		else writes.text++;
	}
	return Object.entries(writes)
		.filter(([, value]) => value)
		.map(([kind, value]) => ({ kind, count: value }));
};

// The rows of the list that a batch of mutation records wrote to, added or removed.
const touched = (records) => {
	const rows = new Set();
	for (const { target, addedNodes, removedNodes } of records) {
		if (target.localName === "ul") for (const node of [...addedNodes, ...removedNodes]) rows.add(node);
		else rows.add((target.closest ? target : target.parentElement)?.closest("li") ?? null);
	}
	rows.delete(null);
	return rows.size;
};

// x-chamber: records what its task list writes to the DOM. Each batch of writes becomes an event in the store,
// and the log under the list shows the last ones. fire() checks the first free task from the middle of the list.
class XChamber extends Component {
	connect() {
		const tasks = ref(this, "tasks", HTMLElement);
		const rows = () => tasks.querySelectorAll("li").length;
		let started = 0;
		let before = 0;
		let name = "";
		let observer;
		effect(() => {
			const begin = (event) => {
				before = rows();
				started = performance.now();
				name = describe(event) || name;
			};
			observer = new MutationObserver((records) => {
				const entry = {
					id: ++serial,
					name: name || "A change",
					writes: count(records),
					touched: touched(records),
					// The rows the event had to deal with: those before it or those after it, whichever are more.
					rows: Math.max(before, rows()),
					ms: Math.round((performance.now() - started) * 10) / 10,
				};
				events.set([entry, ...events.get()].slice(0, 5));
			});
			// The capture phase: the clock starts before the handlers of the list run.
			for (const type of ["click", "change", "submit"]) tasks.addEventListener(type, begin, true);
			// Only the two attributes the list binds: a tool that styles the page is not the list writing.
			observer.observe(tasks, {
				subtree: true,
				childList: true,
				characterData: true,
				attributeFilter: ["class", "aria-label"],
			});
			return () => {
				observer.disconnect();
				for (const type of ["click", "change", "submit"]) tasks.removeEventListener(type, begin, true);
			};
		});
		bindList(
			ref(this, "log", HTMLTableSectionElement),
			ref(this, "entry", HTMLTemplateElement),
			() => events.get(),
			(entry) => entry.id,
			(element, entry) => {
				const total = () => entry.get().writes.reduce((sum, write) => sum + write.count, 0);
				bindText(ref(element, "name", HTMLElement), () => entry.get().name);
				bindText(ref(element, "writes", HTMLElement), () => number(total()));
				bindText(ref(element, "touched", HTMLElement), () => number(entry.get().touched));
				bindText(ref(element, "rows", HTMLElement), () => number(entry.get().rows));
				bindText(ref(element, "ms", HTMLElement), () => entry.get().ms.toFixed(1));
			},
		);
		// An empty list is filled, off the record, and one of its tasks is checked: the display opens on a real
		// event. It waits for the task list, which connects after the element that holds it.
		queueMicrotask(() => {
			if (!this.isConnected || rows()) return;
			tasks.querySelector('[data-ref="seed"]').click();
			observer.takeRecords();
			this.fire();
		});
	}

	fire() {
		const boxes = [...ref(this, "tasks", HTMLElement).querySelectorAll('[data-ref="done"]')];
		const middle = Math.floor(boxes.length / 2);
		const free = (each) => !each.checked;
		const box = boxes.slice(middle).find(free) ?? boxes.find(free) ?? boxes[middle];
		if (!box) return;
		box.click();
		// The task comes into view in the list, and the page stays where it is. It waits for the recorder: to
		// measure the list here would count as time of the event.
		queueMicrotask(() => {
			const row = box.closest("li");
			if (row) row.parentElement.scrollTop = row.offsetTop - row.parentElement.clientHeight / 2;
		});
	}
}
customElements.define("x-chamber", XChamber);

// The geometry of the display: the beamline is at 0 0 and the calorimeter starts at FACE.
const FACE = 300;
const BASE = { class: -1.05, attr: -0.2, text: 0.9, node: 2.1 };
const at = (radius, angle) => `${Math.round(radius * Math.cos(angle))} ${Math.round(radius * Math.sin(angle))}`;
// A few writes fan around the place of their kind; many go all the way round.
const angles = (kind, total) =>
	Array.from({ length: Math.min(total, 1000) }, (_, index) =>
		total > 12 ? BASE[kind] + index * 2.39996 : BASE[kind] + (index - (total - 1) / 2) * 0.16,
	);
const track = (angle, index, reach = FACE) =>
	`M0 0Q${at(reach * 0.55, angle + (index % 2 ? 0.5 : -0.5))} ${at(reach, angle)}`;
// Every track has the same length, a little under this: a dash this long draws one from its start.
const LENGTH = 316;
const deposit = (angle, index, many) =>
	`M${at(FACE + 12, angle)}L${at(FACE + (many ? 24 + (index % 4) * 8 : 58), angle)}`;

// x-event: draws the last event of the store. Each write is a track from the beamline to the calorimeter and a
// deposit on it. With the walk attribute it also draws a track for every row in the list, the rows a framework
// that renders the whole list renders again. The labels, the caption and the fire button are optional.
class XEvent extends Component {
	static observedAttributes = ["walk"];

	connect() {
		const walk = this.attribute("walk");
		const writes = computed(() => last.get()?.writes ?? []);
		const total = computed(() => writes.get().reduce((sum, write) => sum + write.count, 0));
		const many = computed(() => total.get() > 12);
		const of = (kinds) => writes.get().filter((write) => kinds.includes(write.kind));
		const path = (name, kinds, draw) =>
			bindAttr(ref(this, name, SVGPathElement), "d", () =>
				of(kinds)
					.flatMap(({ kind, count: size }) => angles(kind, size).map((angle, index) => draw(angle, index, many.get())))
					.join(""),
			);
		path("attr", ["class", "attr"], (angle, index) => track(angle, index));
		path("text", ["text"], (angle, index) => track(angle, index));
		path("node", ["node"], (angle, index) => track(angle, index));
		path("deposit", ["class", "attr", "text", "node"], deposit);
		bindAttr(ref(this, "walked", SVGPathElement), "d", () =>
			walk.get() === null
				? ""
				: angles("node", 1000)
						.slice(0, last.get()?.rows ?? 0)
						.map((angle, index) => track(angle, index, FACE * 0.86))
						.join(""),
		);
		bindClass(this, "is-shower", () => many.get());

		for (const rows of refs(this, "rows", HTMLOutputElement)) bindText(rows, () => number(last.get()?.rows ?? 0));
		for (const caption of refs(this, "caption", HTMLElement))
			bindText(caption, () => {
				const event = last.get();
				if (!event) return "No event yet.";
				const rows = `${number(event.touched)} of ${plural(event.rows, "row")} touched`;
				return `Event ${event.id}: ${event.name}. ${plural(total.get(), "DOM write")}, ${rows}.`;
			});
		for (const labels of refs(this, "labels", HTMLOListElement))
			bindList(
				labels,
				ref(this, "label", HTMLTemplateElement),
				() => writes.get(),
				(write) => write.kind,
				(element, write) => {
					const angle = BASE[write.get().kind];
					element.style.setProperty("--x", `${50 + (Math.cos(angle) * (FACE + 84)) / 8}%`);
					element.style.setProperty("--y", `${50 + (Math.sin(angle) * (FACE + 84)) / 8}%`);
					bindClass(element, "is-end", () => Math.cos(angle) < 0);
					bindAttr(element, "data-kind", () => write.get().kind);
					bindText(ref(element, "binding", HTMLElement), () => BINDING[write.get().kind]);
					bindText(ref(element, "count", HTMLElement), () => plural(write.get().count, "write"));
				},
			);
		for (const fire of refs(this, "fire", HTMLButtonElement))
			bindEvent(fire, "click", () => document.querySelector("x-chamber")?.fire());

		// The one movement of the page: the tracks of a new event are drawn from the beamline, and their deposits
		// appear when they arrive. A display with walk stays still.
		const drawn = ["attr", "text", "node"].map((name) => ref(this, name, SVGPathElement));
		const deposits = ref(this, "deposit", SVGPathElement);
		effect(() => {
			if (!last.get() || walk.get() !== null || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
			for (const each of drawn)
				each.animate(
					{ strokeDasharray: [LENGTH, LENGTH], strokeDashoffset: [LENGTH, 0] },
					{ duration: 450, easing: "cubic-bezier(0.3, 0.7, 0.3, 1)" },
				);
			deposits.animate([{ opacity: 0 }, { opacity: 0, offset: 0.7 }, { opacity: 1 }], { duration: 520 });
		});
	}
}
customElements.define("x-event", XEvent);

// x-prompt: copies the text of its data-ref="text" when its button is pressed, and says so for two seconds.
// Where the clipboard refuses, the text is selected instead, ready to be copied by hand.
class XPrompt extends Component {
	#copied = signal(false);

	connect() {
		const text = ref(this, "text", HTMLElement);
		const copy = ref(this, "copy", HTMLButtonElement);
		bindText(copy, () => (this.#copied.get() ? "Copied" : "Copy prompt"));
		bindEvent(copy, "click", () => {
			navigator.clipboard.writeText(text.textContent.trim().replace(/\s+/g, " ")).then(
				() => this.#copied.set(true),
				() => getSelection().selectAllChildren(text),
			);
		});
		effect(() => {
			if (!this.#copied.get()) return;
			const timer = setTimeout(() => this.#copied.set(false), 2000);
			return () => clearTimeout(timer);
		});
	}
}
customElements.define("x-prompt", XPrompt);

// x-source: shows the text of the file named by its src attribute in the element with data-ref="code".
// A file that does not load leaves the code empty, and the page keeps the link to it.
class XSource extends Component {
	#text = signal("");

	connect() {
		bindText(ref(this, "code", HTMLElement), () => this.#text.get());
		if (this.#text.get()) return;
		fetch(this.getAttribute("src"))
			.then((response) => (response.ok ? response.text() : ""))
			.then(
				(text) => this.#text.set(text.trim()),
				() => {},
			);
	}
}
customElements.define("x-source", XSource);
