// x-tabs: the WAI-ARIA Authoring Practices tabs pattern over markup that already exists.
//
// Markup: elements with data-ref="tab" (role="tab", aria-controls) and data-ref="panel" (role="tabpanel", id),
//         in the same order. The tab with aria-selected="true" starts selected.
// Input:  activation="manual" makes the arrow keys move focus without selecting.
// Output: a bubbling "tabs-change" event with detail { index }.
// API:    select(index), and selected, a read-only signal of the index.
import { bindAttr, bindEvent, Component, computed, refs, signal } from "../../src/index.js";

export class XTabs extends Component {
	static observedAttributes = ["activation"];
	#selected = signal(0);
	#count = 0;

	selected = computed(() => this.#selected.get());

	connect() {
		const tabs = refs(this, "tab", HTMLElement);
		const panels = refs(this, "panel", HTMLElement);
		if (!tabs.length || tabs.length !== panels.length)
			throw new Error(`[x-tabs] found ${tabs.length} tabs and ${panels.length} panels. Every tab needs one panel.`);
		tabs.forEach((tab, index) => {
			const controls = tab.getAttribute("aria-controls");
			const id = panels[index].id;
			if (!controls || controls !== id)
				throw new Error(
					`[x-tabs] tab ${index + 1} has aria-controls="${controls}" but panel ${index + 1} has id="${id}". They must match.`,
				);
		});

		const activation = this.attribute("activation");
		this.#count = tabs.length;
		this.#selected.set(
			Math.max(
				0,
				tabs.findIndex((tab) => tab.getAttribute("aria-selected") === "true"),
			),
		);

		tabs.forEach((tab, index) => {
			const panel = panels[index];
			const isSelected = () => this.#selected.get() === index;
			// A panel is focusable so that Tab reaches it even when nothing inside it is.
			panel.tabIndex = 0;
			bindAttr(tab, "aria-selected", () => String(isSelected()));
			// Roving tabindex: only the selected tab is in the page's Tab sequence.
			bindAttr(tab, "tabindex", () => (isSelected() ? null : "-1"));
			bindAttr(panel, "hidden", () => (isSelected() ? null : ""));
			bindEvent(tab, "click", () => this.select(index));
			bindEvent(tab, "keydown", (event) => {
				const target = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: -1 }[event.key];
				if (target === undefined) return;
				event.preventDefault();
				const next = (target + tabs.length) % tabs.length;
				tabs[next].focus();
				if (activation.get() !== "manual") this.select(next);
			});
		});
	}

	select(index) {
		if (!(index >= 0 && index < this.#count))
			throw new Error(
				`[x-tabs] select(${index}): there are ${this.#count} tabs, so the index goes from 0 to ${this.#count - 1}.`,
			);
		if (index === this.#selected.get()) return;
		this.#selected.set(index);
		this.dispatchEvent(new CustomEvent("tabs-change", { detail: { index }, bubbles: true }));
	}
}
customElements.define("x-tabs", XTabs);
