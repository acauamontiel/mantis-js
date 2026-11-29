// Claude Code Stop hook: runs the check when a task ends and hands a failure back to the agent once.
// Input is the hook's JSON on stdin. Exit code 2 blocks the stop and shows stderr to the agent.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

function alreadyContinuing(): boolean {
	try {
		return (JSON.parse(readFileSync(0, "utf8")) as { stop_hook_active?: unknown }).stop_hook_active === true;
	} catch {
		return false;
	}
}

const check = spawnSync("npm", ["run", "check"], {
	cwd: fileURLToPath(new URL("..", import.meta.url)),
	encoding: "utf8",
});

if (check.status !== 0) {
	if (alreadyContinuing()) {
		// The agent has had its attempt. Let it stop and explain instead of looping, and tell the user why.
		console.log(
			JSON.stringify({ systemMessage: "npm run check is still failing. Nothing may be committed until it passes." }),
		);
	} else {
		console.error(`${check.stdout}${check.stderr}`.trim() || `Cannot run npm: ${check.error?.message}`);
		process.exitCode = 2;
	}
}
