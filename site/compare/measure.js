// Prints what each of the three task lists is made of and what a browser downloads for it, as JSON.
// Usage: node site/compare/measure.js   (after `npm install && npm run build` in react/ and vue/)
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const here = fileURLToPath(new URL(".", import.meta.url));
const bytes = (file) => readFileSync(file).length;
const gzip = (file) => gzipSync(readFileSync(file), { level: 9 }).length;
const built = (app) => [
	`${app}/dist/index.html`,
	...readdirSync(join(here, app, "dist/assets")).map((name) => `${app}/dist/assets/${name}`),
];
const apps = {
	// The files a person or an agent writes, then the files a browser downloads.
	mantis: {
		written: ["mantis/index.html", "mantis/tasks.js"],
		shipped: ["mantis/index.html", "mantis/tasks.js", "../../src/index.js"],
	},
	react: {
		written: [
			"react/src/App.jsx",
			"react/src/main.jsx",
			"react/index.html",
			"react/package.json",
			"react/vite.config.js",
		],
		shipped: built("react"),
	},
	vue: {
		written: ["vue/src/App.vue", "vue/src/main.js", "vue/index.html", "vue/package.json", "vue/vite.config.js"],
		shipped: built("vue"),
	},
};

const result = {};
for (const [name, app] of Object.entries(apps)) {
	const lock = join(here, name, "package-lock.json");
	result[name] = {
		written: Object.fromEntries(app.written.map((file) => [file, bytes(join(here, file))])),
		shipped: app.shipped.reduce((sum, file) => sum + gzip(join(here, file)), 0),
		requests: app.shipped.length,
		// Every entry of the lock file but the project itself.
		packages: existsSync(lock) ? Object.keys(JSON.parse(readFileSync(lock, "utf8")).packages).length - 1 : 0,
	};
}
console.log(JSON.stringify(result, null, "\t"));
