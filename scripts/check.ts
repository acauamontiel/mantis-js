// The single verification command: runs every step in order and stops at the first failure.
// Usage: node scripts/check.ts [--full]
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { stripVTControlCharacters } from "node:util";
import { gzipSync } from "node:zlib";

/** Limits enforced by this script. They change only with the maintainer's approval. */
const BUDGET = { checkMs: 10_000, coreBytes: 3000, docLineWidth: 120 } as const;

/** Files an agent reads on every task. The width limit keeps the line budget honest. */
const DOCS = [
	{ path: "docs/api.md", maxLines: 150 },
	{ path: "AGENTS.md", maxLines: 60 },
] as const;

/** Failure output is cut here so one broken step cannot flood the reader's context. */
const MAX_FAILURE_LINES = 60;

const TS_PROJECTS = ["tsconfig.json", "scripts/tsconfig.json"] as const;

interface Outcome {
	ok: boolean;
	/** Shown next to a passing step. */
	detail: string;
	/** Tool output, shown when the step fails. */
	output: string;
	/** What to do about a failure. */
	hint: string;
}

interface Step {
	name: string;
	run: () => Outcome | Promise<Outcome>;
}

const full = process.argv.includes("--full");
const BROWSERS = full ? ["chromium", "firefox", "webkit"] : ["chromium"];
process.chdir(fileURLToPath(new URL("..", import.meta.url)));

function exec(command: string, args: readonly string[]): { ok: boolean; output: string } {
	const result = spawnSync(command, args, { encoding: "utf8" });
	if (result.error)
		return { ok: false, output: `Cannot run ${command}: ${result.error.message}. Run \`npm ci\` first.` };
	// Colour codes cost far more tokens than the text they decorate, and some tools emit them even into a pipe.
	return { ok: result.status === 0, output: stripVTControlCharacters(`${result.stdout}${result.stderr}`).trim() };
}

function typecheck(): Outcome {
	const failures = new Set<string>();
	for (const project of TS_PROJECTS) {
		const result = exec("node_modules/.bin/tsc", ["-p", project]);
		if (!result.ok) failures.add(result.output);
	}
	return {
		ok: failures.size === 0,
		detail: `${TS_PROJECTS.length} projects`,
		output: [...failures].join("\n"),
		hint: "Fix the type errors. Never loosen a type or a tsconfig option to pass.",
	};
}

function lint(): Outcome {
	// `ci` never writes. It checks lint rules and formatting; warnings fail, informational notes stay hidden.
	const result = exec("node_modules/.bin/biome", [
		"ci",
		"--error-on-warnings",
		"--diagnostic-level=warn",
		"--max-diagnostics=5",
	]);
	return {
		ok: result.ok,
		detail: `${/Checked (\d+) files?/.exec(result.output)?.[1] ?? "?"} files`,
		output: result.output,
		hint: "`npm run fix` applies formatting and safe fixes; fix the rest by hand. Never disable a rule.",
	};
}

function test(): Outcome {
	const result = exec("node_modules/.bin/vitest", ["run", ...BROWSERS.map((browser) => `--project=${browser}`)]);
	return {
		ok: result.ok,
		detail: `${/Tests\s+(\d+) passed/.exec(result.output)?.[1] ?? "?"} passed on ${BROWSERS.join(", ")}`,
		output: result.output,
		hint: "Fix the code or the test. Never skip, weaken or delete a test to pass. A missing browser is installed with `npx playwright install`.",
	};
}

async function size(): Promise<Outcome> {
	const { build } = await import("esbuild");
	const result = await build({
		entryPoints: ["src/index.ts"],
		bundle: true,
		minify: true,
		format: "esm",
		target: "es2023",
		packages: "external",
		metafile: true,
		write: false,
		logLevel: "silent",
	});
	const bytes = gzipSync(result.outputFiles[0]?.contents ?? "", { level: 9 }).length;
	const external = Object.values(result.metafile.outputs).flatMap((output) =>
		output.imports.map((entry) => entry.path),
	);
	const manifest = JSON.parse(readFileSync("package.json", "utf8")) as { dependencies?: unknown };

	const problems: string[] = [];
	if (bytes > BUDGET.coreBytes) problems.push(`The core is ${bytes} bytes; the budget is ${BUDGET.coreBytes}.`);
	if (external.length > 0) problems.push(`src/ imports packages: ${external.join(", ")}.`);
	if (manifest.dependencies !== undefined) problems.push('package.json has a "dependencies" field.');
	return {
		ok: problems.length === 0,
		detail: `${bytes} of ${BUDGET.coreBytes} bytes (minified, gzip -9)`,
		output: problems.join("\n"),
		hint: "The core has no runtime dependencies and a fixed size budget. Never raise it; report the measured size instead.",
	};
}

function context(): Outcome {
	const problems: string[] = [];
	const details: string[] = [];
	for (const doc of DOCS) {
		if (!existsSync(doc.path)) {
			problems.push(`${doc.path} is missing.`);
			continue;
		}
		const lines = readFileSync(doc.path, "utf8").trimEnd().split("\n");
		const wide = lines.findIndex((line) => line.length > BUDGET.docLineWidth);
		if (lines.length > doc.maxLines)
			problems.push(`${doc.path} has ${lines.length} lines; the budget is ${doc.maxLines}.`);
		if (wide !== -1) problems.push(`${doc.path}:${wide + 1} is wider than ${BUDGET.docLineWidth} characters.`);
		details.push(`${doc.path} ${lines.length} of ${doc.maxLines} lines`);
	}
	return {
		ok: problems.length === 0,
		detail: details.join(", "),
		output: problems.join("\n"),
		hint: "These files are read on every task, so every line costs tokens. Shorten the text. Never raise a budget; report the measured number instead.",
	};
}

const steps: readonly Step[] = [
	{ name: "typecheck", run: typecheck },
	{ name: "lint", run: lint },
	{ name: "test", run: test },
	{ name: "size", run: size },
	{ name: "context", run: context },
];

function report(name: string, status: string, ms: number, detail: string): void {
	console.log(`${name.padEnd(10)}${status.padEnd(6)}${(ms / 1000).toFixed(2).padStart(5)}s  ${detail}`.trimEnd());
}

function reportFailure(outcome: Outcome): void {
	const lines = outcome.output.split("\n");
	console.log(lines.slice(0, MAX_FAILURE_LINES).join("\n"));
	if (lines.length > MAX_FAILURE_LINES) console.log(`... ${lines.length - MAX_FAILURE_LINES} more lines not shown`);
	console.log(`Fix: ${outcome.hint}`);
}

async function main(): Promise<number> {
	const started = performance.now();
	for (const step of steps) {
		const stepStarted = performance.now();
		const outcome = await step.run();
		const elapsed = performance.now() - stepStarted;
		if (!outcome.ok) {
			report(step.name, "FAIL", elapsed, "");
			reportFailure(outcome);
			return 1;
		}
		report(step.name, "ok", elapsed, outcome.detail);
	}
	const total = performance.now() - started;
	const overBudget = !full && total > BUDGET.checkMs;
	report(
		"check",
		overBudget ? "FAIL" : "ok",
		total,
		`budget ${BUDGET.checkMs / 1000}s${full ? ", not enforced with --full" : ""}`,
	);
	if (overBudget)
		console.log("Fix: find the slow step above. Never raise the time budget; report the measured time instead.");
	return overBudget ? 1 : 0;
}

process.exitCode = await main();
