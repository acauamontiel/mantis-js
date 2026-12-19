// The landing page: the task list that is measured, the tabs of mantis-ui and the sources of the three versions.
import "mantis-ui/tabs/tabs.js";
import "./compare/mantis/tasks.js";
import { bindText, Component, ref, signal } from "mantis-js";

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
