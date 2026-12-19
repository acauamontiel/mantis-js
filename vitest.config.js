import { fileURLToPath } from "node:url";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

// Tests run inside real browsers. `npm run check` selects Chromium; `npm run check:full` runs all three engines.
export default defineConfig({
	// A page maps the two names with an import map (docs/api.md); the tests of the site map them here, so that the
	// library runs on this repository's core and not on the copy that npm installs beside it.
	resolve: {
		alias: [
			{ find: "mantis-js", replacement: fileURLToPath(new URL("./src/index.js", import.meta.url)) },
			{ find: /^mantis-ui\//, replacement: fileURLToPath(new URL("./node_modules/mantis-ui/src/", import.meta.url)) },
		],
	},
	// The library is source served as written, not a dependency to bundle before the tests.
	optimizeDeps: { exclude: ["mantis-ui"] },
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
