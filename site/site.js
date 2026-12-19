// The landing page: the task list that is measured, the sphere that shows what it writes to the DOM,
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

// What a batch of mutation records did to the list: the writes by the binding that makes them, each with the
// places of the rows it wrote to, and how many rows were written to, added or removed.
const read = (records, list) => {
	const place = new Map([...list.children].map((row, index) => [row, index]));
	const writes = { class: [], attr: [], text: [], node: [] };
	const touched = new Set();
	const add = (kind, row) => {
		writes[kind].push(place.get(row) ?? -1);
		if (row) touched.add(row);
	};
	for (const { type, target, attributeName, addedNodes, removedNodes } of records) {
		if (target === list) for (const node of [...addedNodes, ...removedNodes]) add("node", node);
		else {
			const kind = type === "attributes" ? (attributeName === "class" ? "class" : "attr") : "text";
			add(kind, (target.closest ? target : target.parentElement)?.closest("li") ?? null);
		}
	}
	return {
		touched: touched.size,
		writes: Object.entries(writes)
			.filter(([, rows]) => rows.length)
			.map(([kind, rows]) => ({ kind, count: rows.length, rows: rows.filter((row) => row >= 0) })),
	};
};

// x-chamber: records what its task list writes to the DOM. Each batch of writes becomes an event in the store,
// and the log under the list shows the last ones. fire() checks the first free task from the middle of the list.
class XChamber extends Component {
	connect() {
		const tasks = ref(this, "tasks", HTMLElement);
		const list = tasks.querySelector("ul");
		const rows = () => list.children.length;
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
				// The clock stops before the records are read: reading them is not the list's work.
				const ms = Math.round((performance.now() - started) * 10) / 10;
				const entry = {
					id: ++serial,
					name: name || "A change",
					...read(records, list),
					// The rows the event had to deal with: those before it or those after it, whichever are more.
					rows: Math.max(before, rows()),
					size: rows(),
					ms,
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

// The sphere: a row of the list is a point, and the points wind from one pole to the other in the order of
// the rows. It turns once in 90 seconds, and every sphere on the page is at the same angle.
const TILT = 0.42;
const TURN = (Math.PI * 2) / 90000;
const START = 1.15 - ((500 * 2.39996) % (Math.PI * 2));
// Where the label of each kind of write is pinned, as shares of the display.
const ANCHOR = { class: [0.8, 0.3], attr: [0.8, 0.72], text: [0.2, 0.1], node: [0.2, 0.9] };
const still = matchMedia("(prefers-reduced-motion: reduce)");
const spheres = new Map();
const sphere = (size) => {
	if (!spheres.has(size)) {
		const points = new Float32Array(size * 3);
		for (let index = 0; index < size; index++) {
			// The first row is at the top.
			const y = (2 * (index + 0.5)) / size - 1;
			const radius = Math.sqrt(1 - y * y);
			points.set([radius * Math.cos(index * 2.39996), y, radius * Math.sin(index * 2.39996)], index * 3);
		}
		spheres.set(size, points);
	}
	return spheres.get(size);
};

// Draws the sphere of an event on a canvas: the thread and the points, the rows that were written to lit in
// the colour of their binding, and the counter at the centre. With all, every row is in the colour of cost: rendered again.
const draw = (context, { event, colors, all, labels, age }) => {
	const { width, height } = context.canvas;
	const radius = width * (labels ? 0.32 : 0.42);
	// A point keeps a size that shows on a small sphere.
	const unit = Math.max(width / 600, Math.min(devicePixelRatio, 2) * 0.55);
	const angle = START + (still.matches ? 0 : performance.now() * TURN);
	const size = event?.size ?? 0;
	const points = sphere(size);
	const flat = new Float32Array(size * 3);
	for (let index = 0; index < size; index++) {
		const x = points[index * 3] * Math.cos(angle) - points[index * 3 + 2] * Math.sin(angle);
		const far = points[index * 3] * Math.sin(angle) + points[index * 3 + 2] * Math.cos(angle);
		const y = points[index * 3 + 1] * Math.cos(TILT) - far * Math.sin(TILT);
		const z = points[index * 3 + 1] * Math.sin(TILT) + far * Math.cos(TILT);
		const scale = 3.4 / (3.4 - z);
		flat.set([width / 2 + x * radius * scale, height / 2 + y * radius * scale, z], index * 3);
	}
	const dot = (index, reach) => {
		context.moveTo(flat[index * 3] + reach, flat[index * 3 + 1]);
		context.arc(flat[index * 3], flat[index * 3 + 1], reach, 0, Math.PI * 2);
	};
	context.clearRect(0, 0, width, height);
	context.lineWidth = unit * 0.6;
	// The thread and the points, the far half first and fainter.
	for (const near of [false, true]) {
		context.beginPath();
		for (let index = 1; index < size; index++)
			if (flat[index * 3 + 2] + flat[index * 3 - 1] > 0 === near) {
				context.moveTo(flat[index * 3 - 3], flat[index * 3 - 2]);
				context.lineTo(flat[index * 3], flat[index * 3 + 1]);
			}
		context.strokeStyle = all ? colors.cost : colors.holo;
		context.globalAlpha = near ? 0.4 : 0.12;
		context.stroke();
		context.beginPath();
		for (let index = 0; index < size; index++)
			if (flat[index * 3 + 2] > 0 === near) dot(index, unit * (all ? 2.4 : 1.3) * (1.2 + flat[index * 3 + 2]) * 0.8);
		context.fillStyle = all ? colors.cost : colors.holo;
		context.globalAlpha = near ? 0.95 : 0.35;
		context.fill();
	}
	context.globalAlpha = 1;
	// The writes: a row that was written to, or the counter at the centre when the write is in no row.
	const pulse = Math.min(age / 700, 1);
	for (const { kind, rows } of event?.writes ?? []) {
		const color = colors[kind];
		const few = rows.length <= 12;
		const [first] = rows;
		const from = first === undefined ? [width / 2, height / 2] : [flat[first * 3], flat[first * 3 + 1]];
		context.fillStyle = color;
		context.strokeStyle = color;
		context.shadowColor = color;
		context.shadowBlur = few ? unit * 18 : 0;
		context.beginPath();
		if (first === undefined) context.arc(from[0], from[1], unit * 7, 0, Math.PI * 2);
		for (const row of rows) dot(row, unit * (few ? 6 : 2.2));
		context.fill();
		context.shadowBlur = 0;
		context.lineWidth = unit * 1.2;
		if (few) {
			// The ring of a write opens once, when its event arrives.
			context.globalAlpha = 0.7;
			context.beginPath();
			for (const row of rows) dot(row, unit * (6 + 9 * pulse));
			context.stroke();
			context.globalAlpha = 1;
		}
		if (labels) {
			const [x, y] = ANCHOR[kind];
			context.beginPath();
			context.moveTo(from[0], from[1]);
			context.lineTo((x < 0.5 ? x + 0.07 : x - 0.07) * width, y * height);
			context.lineTo((x < 0.5 ? x + 0.01 : x - 0.01) * width, y * height);
			context.stroke();
		}
	}
};

// x-event: draws the last event of the store as a sphere. With the walk attribute every row has the colour of cost, the rows a
// framework that renders the whole list renders again. The labels, the caption and the fire button are optional.
class XEvent extends Component {
	static observedAttributes = ["walk"];

	connect() {
		const walk = this.attribute("walk");
		const writes = computed(() => last.get()?.writes ?? []);
		const total = computed(() => writes.get().reduce((sum, write) => sum + write.count, 0));
		const canvas = ref(this, "sphere", HTMLCanvasElement);
		const context = canvas.getContext("2d");
		const labels = refs(this, "labels", HTMLOListElement);
		const wide = matchMedia("(min-width: 48rem)");
		const style = getComputedStyle(this);
		const color = (name) => style.getPropertyValue(name).trim();
		const colors = { holo: color("--holo"), cost: color("--cost"), class: color("--mantis"), attr: color("--mantis") };
		Object.assign(colors, { text: color("--orchid"), node: color("--m-text") });
		let frame = 0;
		let seen = false;
		let stamp = 0;
		const paint = (now) => {
			frame = 0;
			draw(context, {
				event: last.get(),
				colors,
				all: walk.get() !== null,
				labels: labels.length > 0 && wide.matches,
				age: still.matches ? 700 : now - stamp,
			});
			if (seen && !still.matches) frame = requestAnimationFrame(paint);
		};
		const ask = () => {
			frame ||= requestAnimationFrame(paint);
		};
		// The canvas has the pixels of its box, and the sphere turns only while it is on the screen.
		effect(() => {
			const sized = new ResizeObserver(() => {
				const scale = Math.min(devicePixelRatio, 2);
				canvas.width = canvas.clientWidth * scale;
				canvas.height = canvas.clientHeight * scale;
				ask();
			});
			const shown = new IntersectionObserver(([entry]) => {
				seen = entry.isIntersecting;
				ask();
			});
			sized.observe(canvas);
			shown.observe(canvas);
			return () => {
				sized.disconnect();
				shown.disconnect();
				cancelAnimationFrame(frame);
			};
		});
		effect(() => {
			last.get();
			walk.get();
			stamp = performance.now();
			ask();
		});

		for (const rows of refs(this, "rows", HTMLOutputElement)) bindText(rows, () => number(last.get()?.rows ?? 0));
		for (const caption of refs(this, "caption", HTMLElement))
			bindText(caption, () => {
				const event = last.get();
				if (!event) return "No event yet.";
				const rows = `${number(event.touched)} of ${plural(event.rows, "row")} touched`;
				return `Event ${event.id}: ${event.name}. ${plural(total.get(), "DOM write")}, ${rows}.`;
			});
		for (const list of labels)
			bindList(
				list,
				ref(this, "label", HTMLTemplateElement),
				() => writes.get(),
				(write) => write.kind,
				(element, write) => {
					const [x, y] = ANCHOR[write.get().kind];
					element.style.setProperty("--x", `${x * 100}%`);
					element.style.setProperty("--y", `${y * 100}%`);
					bindClass(element, "is-end", () => x < 0.5);
					bindAttr(element, "data-kind", () => write.get().kind);
					bindText(ref(element, "binding", HTMLElement), () => BINDING[write.get().kind]);
					bindText(ref(element, "count", HTMLElement), () => plural(write.get().count, "write"));
				},
			);
		for (const fire of refs(this, "fire", HTMLButtonElement))
			bindEvent(fire, "click", () => document.querySelector("x-chamber")?.fire());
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
