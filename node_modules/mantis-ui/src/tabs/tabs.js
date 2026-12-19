// m-tabs: the WAI-ARIA Authoring Practices tabs pattern over the page's markup. tabs.md is the reference.
import { bindAttr, bindEvent, Component, computed, effect, ref, refs, signal } from "mantis-js";

let instances = 0;

export class MTabs extends Component {
	static observedAttributes = ["activation"];
	#id = `m-tabs-${++instances}`;
	#selected = signal(0);
	#count = 0;

	selected = computed(() => this.#selected.get());

	connect() {
		const list = ref(this, "list", HTMLElement);
		const tabs = refs(list, "tab", HTMLButtonElement);
		const panels = refs(this, "panel", HTMLElement);
		const visible = panels.filter((panel) => !panel.hidden);
		if (!tabs.length || tabs.length !== panels.length)
			throw new Error(
				`[m-tabs] found ${tabs.length} tabs and ${panels.length} panels. Write one panel for each tab, in the same order.`,
			);
		// The stylesheet selects the parts as children, so a wrapper would leave them without styles.
		if ([list, ...panels].some((part) => part.parentNode !== this) || tabs.some((tab) => tab.parentNode !== list))
			throw new Error(
				"[m-tabs] the list and every panel must be a child of <m-tabs>, and every tab a child of the list. Remove the element in between.",
			);
		if (visible.length !== 1)
			throw new Error(
				`[m-tabs] ${visible.length} panels are visible. Leave only the panel that starts selected without hidden.`,
			);
		const activation = this.attribute("activation");
		effect(() => {
			const value = activation.get();
			if (value !== null && value !== "manual")
				throw new Error(
					`[m-tabs] activation="${value}" is not valid. Use activation="manual", or remove the attribute for automatic activation.`,
				);
		});

		this.#count = tabs.length;
		this.#selected.set(panels.indexOf(visible[0]));
		list.setAttribute("role", "tablist");
		// A list that scrolls is a Tab stop of its own in Firefox.
		list.tabIndex = -1;
		tabs.forEach((tab, index) => {
			const panel = panels[index];
			const isSelected = () => this.#selected.get() === index;
			tab.id ||= `${this.#id}-tab-${index + 1}`;
			panel.id ||= `${this.#id}-panel-${index + 1}`;
			tab.setAttribute("role", "tab");
			tab.type = "button";
			tab.setAttribute("aria-controls", panel.id);
			panel.setAttribute("role", "tabpanel");
			panel.setAttribute("aria-labelledby", tab.id);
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
				`[m-tabs] select(${index}): there are ${this.#count} tabs, so the index goes from 0 to ${this.#count - 1}.`,
			);
		if (index === this.#selected.get()) return;
		this.#selected.set(index);
		this.dispatchEvent(new CustomEvent("tabs-change", { detail: { index }, bubbles: true }));
	}
}
customElements.define("m-tabs", MTabs);
