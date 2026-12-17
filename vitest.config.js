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
			// Firefox gives the focus to one window at a time, so its pages take it from one another: one file at a time.
			instances: [{ browser: "chromium" }, { browser: "firefox", fileParallelism: false }, { browser: "webkit" }],
		},
	},
});
