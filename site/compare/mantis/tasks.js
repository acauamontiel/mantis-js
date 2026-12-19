// x-tasks: a task list over markup that already exists.
import { bindAttr, bindClass, bindEvent, bindList, bindText, Component, effect, ref, signal } from "mantis-js";

class XTasks extends Component {
	#tasks = signal([]);
	#next = 1;

	connect() {
		const form = ref(this, "form", HTMLFormElement);
		const input = ref(this, "input", HTMLInputElement);
		bindEvent(form, "submit", (event) => {
			event.preventDefault();
			this.#add([input.value]);
			form.reset();
		});
		bindEvent(ref(this, "seed", HTMLButtonElement), "click", () => {
			this.#add(Array.from({ length: 1000 }, (_, index) => `Task ${index + 1}`));
		});
		bindEvent(ref(this, "complete", HTMLButtonElement), "click", () => {
			this.#tasks.set(this.#tasks.get().map((task) => ({ ...task, done: true })));
		});
		bindEvent(ref(this, "clear", HTMLButtonElement), "click", () => {
			this.#tasks.set(this.#tasks.get().filter((task) => !task.done));
		});
		bindText(ref(this, "left", HTMLOutputElement), () => String(this.#tasks.get().filter((task) => !task.done).length));
		bindList(
			ref(this, "list", HTMLUListElement),
			ref(this, "item", HTMLTemplateElement),
			() => this.#tasks.get(),
			(task) => task.id,
			(element, task) => {
				const done = ref(element, "done", HTMLInputElement);
				const remove = ref(element, "remove", HTMLButtonElement);
				bindText(ref(element, "title", HTMLElement), () => task.get().title);
				bindClass(element, "is-done", () => task.get().done);
				bindAttr(remove, "aria-label", () => `Remove ${task.get().title}`);
				effect(() => {
					done.checked = task.get().done;
				});
				bindEvent(done, "change", () => {
					const { id } = task.get();
					this.#tasks.set(
						this.#tasks.get().map((other) => (other.id === id ? { ...other, done: done.checked } : other)),
					);
				});
				bindEvent(remove, "click", () => {
					const { id } = task.get();
					this.#tasks.set(this.#tasks.get().filter((other) => other.id !== id));
				});
			},
		);
	}

	#add(titles) {
		this.#tasks.set([...this.#tasks.get(), ...titles.map((title) => ({ id: this.#next++, title, done: false }))]);
	}
}
customElements.define("x-tasks", XTasks);
