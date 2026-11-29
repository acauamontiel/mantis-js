# Mantis

A minimal front-end framework designed to be written and maintained by AI agents: signals, Custom Elements in
light DOM and explicit bindings, with zero runtime dependencies.

Status: foundation only. The toolchain and the budgets are in place; the core is not implemented yet.
The original jQuery-like library lives in the history of `master`.

## Working on it

The recommended setup is Docker. The container has the pinned Node and the three browser engines:

    docker compose up -d --build
    docker compose exec dev npm ci
    docker compose exec dev npm run check

Without Docker, the same `npm` commands run directly on the Node version in `.node-version`.

[AGENTS.md](AGENTS.md) has the commands and the rules. [docs/api.md](docs/api.md) is the API reference and
[docs/spec.md](docs/spec.md) the design rationale.
