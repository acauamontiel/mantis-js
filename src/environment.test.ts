import { expect, test } from "vitest";
import { userEvent } from "vitest/browser";

// Only a real browser driven by trusted input moves focus on Tab. A simulated DOM or a synthetic event fails here.
// The starting point is focused explicitly: where the first Tab of a fresh page lands differs between engines.
test("tests run in a real browser with trusted keyboard input", async () => {
	const first = document.createElement("button");
	const second = document.createElement("button");
	document.body.append(first, second);
	first.focus();

	await userEvent.tab();

	expect(document.activeElement).toBe(second);
	first.remove();
	second.remove();
});
