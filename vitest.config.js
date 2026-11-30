import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

// Tests run inside real browsers. `npm run check` selects Chromium; `npm run check:full` runs all three engines.
export default defineConfig({
	test: {
		include: ["src/**/*.test.js", "examples/**/*.test.js"],
		browser: {
			enabled: true,
			provider: playwright(),
			headless: true,
			screenshotFailures: false,
			instances: [{ browser: "chromium" }, { browser: "firefox" }, { browser: "webkit" }],
		},
	},
});
