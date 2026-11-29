import { expect, test } from "vitest";
import { userEvent } from "vitest/browser";

// Only a real browser driven by trusted input moves focus on Tab. A simulated DOM or a synthetic event fails here.
test("tests run in a real browser with trusted keyboard input", async () => {
	const button = document.createElement("button");
	document.body.append(button);

	await userEvent.tab();

	expect(document.activeElement).toBe(button);
	button.remove();
});
