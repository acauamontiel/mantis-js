import { fileURLToPath } from "node:url";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

// Tests run inside real browsers. `npm run check` selects Chromium; `npm run check:full` runs all three engines.
export default defineConfig({
	// A page maps the name with an import map (docs/api.md); the tests of the site map it here.
	resolve: { alias: { "mantis-js": fileURLToPath(new URL("./src/index.js", import.meta.url)) } },
	test: {
		include: ["src/**/*.test.js", "examples/**/*.test.js", "site/**/*.test.js"],
		browser: {
			enabled: true,
			provider: playwright(),
			headless: true,
			screenshotFailures: false,
			// Firefox gives the focus to one window at a time, so its pages take it from one another: one file at a time.
			instances: [{ browser: "chromium" }, { browser: "firefox", fileParallelism: false }, { browser: "webkit" }],
		},
	},
});
