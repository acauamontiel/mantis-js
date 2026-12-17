#!/bin/sh
# Entry point of the Claude Code Stop hook. Runs scripts/stop-hook.js in the dev container when it is up,
# otherwise with the Node installed on this machine. The hook's JSON arrives on stdin and is passed through.
cd "$(dirname "$0")/.." || exit 1
if [ -n "$(docker compose ps --status running --quiet dev 2>/dev/null)" ]; then
	exec docker compose exec -T dev node scripts/stop-hook.js
fi
exec node scripts/stop-hook.js
