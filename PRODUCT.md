# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Developers who already build with coding agents (Claude Code, Cursor and the like) and pay, every day, for the
tokens, builds and dependencies of frameworks made for people to write. Second: the maintainer's own agents.

## Product Purpose

Mantis is a front-end framework written and maintained by AI agents: signals, Custom Elements in light DOM and
explicit bindings. It exists so that an agent can read the whole framework before a task and ship a page with
no build step and no dependency. Success: an agent builds a working component from the reference alone.

## Positioning

A rival to React and Vue for work that agents write. The whole API is 1,915 tokens and one file of 397 lines;
on the same task list it sends 5.7 kB where Vue sends 26.3 and React 68.1. Neither can say that.

## Operating Context

A visitor evaluates it beside an agent: they paste a prompt, the agent reads `docs/api.md` and builds. Pages
come from a server in any language; the browser runs the files as written.

## Capabilities and Constraints

- 13 exports, zero runtime dependencies, no build, plain JavaScript, Baseline Widely available.
- No router, no server rendering with hydration, no component market. Version 0.0.0, not on npm.
- Writing a component costs more tokens than in React or Vue (969 against 819 and 624 for the task list).
- The component library is `mantis-ui`; it is a base to theme, and the landing page themes it.
- Not decided: where the page is published, the logo, the licence.

## Brand Commitments

- The name is Mantis. Copy is in English and may provoke React and Vue, but claims only what was measured.
- The primary action of the landing page is a prompt the visitor hands to their agent; GitHub is second.

## Evidence on Hand

- `site/compare/`: the same task list in Mantis, React and Vue, with `measure.js` and `bench.js` to run again.
- `docs/api.md` (examples run by a test), `examples/tabs/`, the measurements table in `docs/spec.md`.
- No customers, testimonials or production users: none may be invented.

## Product Principles

1. An agent reads everything before it writes anything.
2. One way to do each thing.
3. What ships is what was written.
4. Every claim has a number that can be run again.
